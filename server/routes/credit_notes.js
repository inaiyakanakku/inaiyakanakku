import express from 'express';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';

export function createCreditNotesRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/credit-notes - List credit and debit notes
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { noteType, invoiceId, search } = req.query;

      let query = `
        SELECT cn.*
        FROM credit_notes cn
        WHERE cn.company_id = $1
      `;
      const params = [companyId];
      let pIdx = 2;

      if (noteType && noteType !== 'ALL') {
        query += ` AND cn.note_type = $${pIdx++}`;
        params.push(noteType.toUpperCase());
      }

      if (invoiceId) {
        query += ` AND cn.invoice_id = $${pIdx++}`;
        params.push(invoiceId);
      }

      if (search && search.trim()) {
        query += ` AND (cn.note_number ILIKE $${pIdx} OR cn.customer_name ILIKE $${pIdx} OR cn.invoice_number ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY cn.issue_date DESC, cn.created_at DESC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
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

      const lookup = buildRecordLookup(id, 'cn');
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT * FROM credit_notes cn WHERE cn.company_id = $1 AND ${lookup.clause};`,
        [companyId, lookup.param]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'CREDIT_NOTE_NOT_FOUND', message: 'Credit note not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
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

      // Check invoice
      const invRes = await db.query(
        `SELECT * FROM invoices WHERE company_id = $1 AND id = $2;`,
        [companyId, invoiceId]
      );

      if (invRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Source invoice not found.' } });
      }

      const invoice = invRes.rows[0];

      const prefix = noteType.toUpperCase() === 'DEBIT' ? 'DN' : 'CN';
      const countRes = await db.query(
        `SELECT COUNT(*) FROM credit_notes WHERE company_id = $1 AND note_type = $2;`,
        [companyId, noteType.toUpperCase()]
      );
      const nextNum = parseInt(countRes.rows[0].count) + 1;
      const noteNumber = `${prefix}-${new Date().getFullYear()}-${String(nextNum).padStart(4, '0')}`;

      const finalGrandTotal = grandTotal !== undefined ? parseFloat(grandTotal) : (parseFloat(subtotal) || 0) + (parseFloat(taxTotal) || 0);

      const publicId = generatePublicId();
      const orgRecordId = await allocateOrgRecordId(companyId, 'credit_notes', db);

      const insertRes = await db.query(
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
          noteType.toUpperCase(),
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

      const createdNote = insertRes.rows[0];

      // Audit event
      try {
        await db.query(
          `INSERT INTO audit_events (
            company_id, actor_user_id, action, target_type, target_id, details
          ) VALUES ($1, $2, 'CREDIT_NOTE_CREATED', 'credit_notes', $3, $4);`,
          [
            companyId,
            req.user?.id || null,
            createdNote.id,
            JSON.stringify({ noteNumber, invoiceNumber: invoice.invoice_number, noteType, grandTotal: finalGrandTotal }),
          ]
        );
      } catch (auditErr) {
        console.warn('[CreditNotesRoute] Audit logging error:', auditErr);
      }

      return res.status(201).json({ data: serializeRecord(createdNote) });
    } catch (err) {
      console.error('[CreditNotesRoute] Error creating credit note:', err);
      return res.status(500).json({ error: { code: 'CREDIT_NOTE_CREATE_ERROR', message: 'Failed to create credit note.' } });
    }
  });

  return router;
}
