import express from 'express';
import { withTransaction } from '../db/connection.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import { allocateDocumentNumber } from '../services/documentSequence.js';
import { publishOutboxEvent } from '../services/outboxService.js';

export function createCreditNotesRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/credit-notes - List credit and debit notes
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { noteType, invoiceId, search } = req.query;

      let query = `
        SELECT cn.*,
               COALESCE(inv.public_id, cn.invoice_id) AS public_invoice_id,
               inv.org_record_id AS invoice_org_record_id
        FROM credit_notes cn
        LEFT JOIN invoices inv ON cn.invoice_id = inv.id
        WHERE cn.company_id = $1 AND cn.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (noteType && noteType !== 'ALL') {
        query += ` AND cn.note_type = $${pIdx++}`;
        params.push(noteType.toUpperCase());
      }

      if (invoiceId) {
        const invLookup = buildRecordLookup(String(invoiceId), 'inv', pIdx);
        if (!invLookup.isValid) {
          return res.status(invLookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: invLookup.error } });
        }
        query += ` AND ${invLookup.clause}`;
        params.push(invLookup.param);
        pIdx++;
      }

      if (search && search.trim()) {
        query += ` AND (cn.note_number ILIKE $${pIdx} OR cn.customer_name ILIKE $${pIdx} OR cn.invoice_number ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY cn.issue_date DESC, cn.created_at DESC;`;

      const result = await db.query(query, params);
      const formatted = result.rows.map(({ public_invoice_id, ...row }) => ({
        ...row,
        invoice_id: public_invoice_id || row.invoice_id,
      }));
      return res.status(200).json({ data: serializeRecord(formatted) });
    } catch (err) {
      console.error('[CreditNotesRoute] Error listing notes:', err);
      return res.status(500).json({ error: { code: 'CREDIT_NOTES_FETCH_ERROR', message: 'Failed to fetch credit notes.' } });
    }
  });

  // 2. GET /api/v1/credit-notes/:id - Get single note
  router.get('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, 'cn', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT cn.*,
                COALESCE(inv.public_id, cn.invoice_id) AS public_invoice_id,
                inv.org_record_id AS invoice_org_record_id
         FROM credit_notes cn
         LEFT JOIN invoices inv ON cn.invoice_id = inv.id
         WHERE cn.company_id = $1 AND ${lookup.clause} AND cn.deleted_at IS NULL;`,
        [companyId, lookup.param]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'CREDIT_NOTE_NOT_FOUND', message: 'Credit note not found.' } });
      }

      const { public_invoice_id, ...noteRow } = result.rows[0];
      return res.status(200).json({
        data: serializeRecord({
          ...noteRow,
          invoice_id: public_invoice_id || noteRow.invoice_id,
        }),
      });
    } catch (err) {
      console.error('[CreditNotesRoute] Error fetching note:', err);
      return res.status(500).json({ error: { code: 'CREDIT_NOTE_FETCH_ERROR', message: 'Failed to fetch credit note.' } });
    }
  });

  // 3. POST /api/v1/credit-notes - Create credit or debit note linked to invoice
  router.post('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        invoiceId,
        noteType = 'CREDIT',
        reason,
        reasonDetails = '',
        items = [],
        subtotal = 0,
        taxTotal = 0,
        grandTotal,
        notes = '',
      } = req.body;

      if (!invoiceId) {
        return res.status(400).json({ error: { code: 'INVOICE_REQUIRED', message: 'Source invoice ID is required.' } });
      }

      const validReasons = ['SALES_RETURN', 'POST_SALE_DISCOUNT', 'DEFICIENCY_IN_SERVICES', 'CORRECTION', 'OTHER'];
      if (!reason || !validReasons.includes(reason)) {
        return res.status(400).json({
          error: {
            code: 'INVALID_REASON',
            message: `Reason must be one of: ${validReasons.join(', ')}.`,
          },
        });
      }

      // Check invoice (supports internal UUID, public_id UUIDv7, or 12-30 digit org_record_id)
      const invLookup = buildRecordLookup(String(invoiceId), '', 2);
      if (!invLookup.isValid) {
        return res.status(invLookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: invLookup.error } });
      }
      const invRes = await db.query(
        `SELECT * FROM invoices WHERE company_id = $1 AND ${invLookup.clause};`,
        [companyId, invLookup.param]
      );

      if (invRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Source invoice not found.' } });
      }

      const invoice = invRes.rows[0];

      const normalizedNoteType = noteType.toUpperCase();
      const prefix = normalizedNoteType === 'DEBIT' ? 'DN' : 'CN';
      const finalGrandTotal = grandTotal !== undefined ? parseFloat(grandTotal) : (parseFloat(subtotal) || 0) + (parseFloat(taxTotal) || 0);

      const createdNote = await withTransaction(db, async (tx) => {
        const noteSeqAlloc = await allocateDocumentNumber(
          tx,
          companyId,
          normalizedNoteType === 'CREDIT' ? 'CREDIT_NOTE' : null,
          {
            tableName: 'credit_notes',
            numberColumn: 'note_number',
            fallbackFilterColumn: 'note_type',
            fallbackFilterValue: normalizedNoteType,
            fallbackPrefix: `${prefix}-${new Date().getFullYear()}-`,
            fallbackPaddingWidth: 4,
            manualNumber: req.body.noteNumber || null,
          }
        );
        const noteNumber = noteSeqAlloc.number;

        const publicId = generatePublicId();
        const orgRecordId = await allocateOrgRecordId(companyId, 'credit_notes', tx);

        const insertRes = await tx.query(
          `INSERT INTO credit_notes (
            company_id, note_number, note_type, invoice_id, invoice_number,
            customer_id, customer_name, issue_date, reason, reason_details,
            items, subtotal, tax_total, grand_total, status, notes,
            public_id, org_record_id
          ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, CURRENT_DATE, $8, $9,
            $10, $11, $12, $13, 'ISSUED', $14,
            $15, $16
          )
          RETURNING *;`,
          [
            companyId,
            noteNumber,
            normalizedNoteType,
            invoice.id,
            invoice.invoice_number,
            invoice.customer_id,
            invoice.customer_name,
            reason,
            reasonDetails,
            JSON.stringify(items || []),
            parseFloat(subtotal) || 0,
            parseFloat(taxTotal) || 0,
            finalGrandTotal,
            notes,
            publicId,
            orgRecordId,
          ]
        );

        const noteRow = insertRes.rows[0];

        await tx.query(
          `INSERT INTO audit_events (
            company_id, actor_user_id, action, target_type, target_id, details
          ) VALUES ($1, $2, 'CREDIT_NOTE_CREATED', 'credit_notes', $3, $4);`,
          [
            companyId,
            req.user?.id || null,
            noteRow.id,
            JSON.stringify({ noteNumber, invoiceNumber: invoice.invoice_number, noteType, grandTotal: finalGrandTotal }),
          ]
        );

        await publishOutboxEvent(tx, {
          companyId,
          aggregateType: 'credit_note',
          aggregateId: noteRow.id,
          eventType: 'CREDIT_NOTE_ISSUED',
          deduplicationKey: `credit-note-issued:${noteRow.id}`,
          payload: {
            creditNoteId: noteRow.id,
            noteNumber,
            noteType: normalizedNoteType,
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoice_number,
            grandTotal: finalGrandTotal,
          },
        });

        return noteRow;
      });

      return res.status(201).json({
        data: serializeRecord({
          ...createdNote,
          invoice_id: invoice.public_id || invoice.id,
          invoice_org_record_id: invoice.org_record_id || null,
        }),
      });
    } catch (err) {
      console.error('[CreditNotesRoute] Error creating credit note:', err);
      return res.status(500).json({ error: { code: 'CREDIT_NOTE_CREATE_ERROR', message: 'Failed to create credit note.' } });
    }
  });

  return router;
}
