import express from 'express';
import { calculateInvoiceTaxes, resolveItemsTaxInclusivity } from '../services/taxEngine.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
  resolveCustomerId,
} from '../services/idAllocator.js';
import { allocateDocumentNumber } from '../services/documentSequence.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';

export function createQuotationsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/quotations - List quotations / estimates
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { status, search } = req.query;

      let query = `
        SELECT q.*,
               inv.invoice_number as converted_invoice_number,
               inv.public_id as converted_invoice_public_id,
               inv.org_record_id as converted_invoice_org_record_id
        FROM quotations q
        LEFT JOIN invoices inv ON q.converted_invoice_id = inv.id
        WHERE q.company_id = $1 AND q.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (status && status !== 'ALL') {
        query += ` AND q.status = $${pIdx++}`;
        params.push(status);
      }

      if (search && search.trim()) {
        query += ` AND (q.quotation_number ILIKE $${pIdx} OR q.customer_name ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY q.issue_date DESC, q.created_at DESC;`;

      const result = await db.query(query, params);
      const formatted = result.rows.map(({ converted_invoice_public_id, ...row }) => ({
        ...row,
        converted_invoice_id: converted_invoice_public_id || row.converted_invoice_id,
      }));
      return res.status(200).json({ data: serializeRecord(formatted) });
    } catch (err) {
      console.error('[QuotationsRoute] Error listing quotations:', err);
      return res.status(500).json({ error: { code: 'QUOTATIONS_FETCH_ERROR', message: 'Failed to fetch quotations.' } });
    }
  });

  // 2. GET /api/v1/quotations/:id - Get single quotation
  const handleGetQuotation = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, 'q', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT q.*,
                inv.invoice_number as converted_invoice_number,
                inv.public_id as converted_invoice_public_id,
                inv.org_record_id as converted_invoice_org_record_id
         FROM quotations q
         LEFT JOIN invoices inv ON q.converted_invoice_id = inv.id
         WHERE q.company_id = $1 AND ${lookup.clause} AND q.deleted_at IS NULL;`,
        [companyId, lookup.param]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'QUOTATION_NOT_FOUND', message: 'Quotation not found.' } });
      }

      const { converted_invoice_public_id, ...qRow } = result.rows[0];
      return res.status(200).json({
        data: serializeRecord({
          ...qRow,
          converted_invoice_id: converted_invoice_public_id || qRow.converted_invoice_id,
        }),
      });
    } catch (err) {
      console.error('[QuotationsRoute] Error fetching quotation:', err);
      return res.status(500).json({ error: { code: 'QUOTATION_FETCH_ERROR', message: 'Failed to fetch quotation.' } });
    }
  };

  router.get('/:id', handleGetQuotation);
  router.get('/:id/edit', handleGetQuotation);

  // 3. POST /api/v1/quotations - Create quotation
  const handleCreateQuotation = async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        customerName,
        customerId,
        placeOfSupply = '33-Tamil Nadu',
        expiryDays = 15,
        expiryDate,
        status = 'DRAFT',
        items = [],
        notes = '',
        termsConditions = '',
        extraDiscount = 0,
        roundOff = true,
      } = req.body;

      if (!customerName || !customerName.trim()) {
        return res.status(400).json({ error: { code: 'INVALID_QUOTATION', message: 'Customer name is required.' } });
      }

      // Fetch company state
      const compRes = await db.query(
        `SELECT c.country_code, g.gstin, g.state_code, g.state_name, g.registration_type
         FROM companies c
         LEFT JOIN company_gst_profiles g ON c.id = g.company_id
         WHERE c.id = $1;`,
        [companyId]
      );
      const company = compRes.rows[0] || {};
      const gstEnabled = company.registration_type !== 'UNREGISTERED';
      const supplierState = company.gstin || (company.state_code ? `${company.state_code}-${company.state_name || 'State'}` : null) || '33-Tamil Nadu';

      const resolvedItems = await resolveItemsTaxInclusivity(db, companyId, items);
      const calcResult = calculateInvoiceTaxes({
        items: resolvedItems,
        placeOfSupply,
        supplierState,
        extraDiscount,
        roundOff,
        gstEnabled,
      });

      // Sequence numbering (uses Settings -> Document Sequences when configured)
      const quoSeqAlloc = await allocateDocumentNumber(db, companyId, 'QUOTATION', {
        tableName: 'quotations',
        numberColumn: 'quotation_number',
        fallbackPrefix: `QUO-${new Date().getFullYear()}-`,
        fallbackPaddingWidth: 4,
        manualNumber: req.body.quotationNumber || null,
      });
      const quotationNumber = quoSeqAlloc.number;

      // Calculate expiry date if not provided
      let finalExpiry = expiryDate;
      if (!finalExpiry) {
        const d = new Date();
        d.setDate(d.getDate() + (parseInt(expiryDays, 10) || 15));
        finalExpiry = d.toISOString().split('T')[0];
      }

      const publicId = generatePublicId();
      const orgRecordId = await allocateOrgRecordId(companyId, 'quotations', db);

      // Safely resolve customerId across UUID, public_id, org_record_id, 'SHOP_SALES', or name match
      const resolvedCustomerId = await resolveCustomerId(companyId, customerId, customerName, db);

      const insertRes = await db.query(
        `INSERT INTO quotations (
          company_id, quotation_number, customer_id, customer_name, place_of_supply,
          issue_date, expiry_date, status, subtotal, tax_total, discount_total,
          grand_total, round_off, items, notes, terms_conditions,
          public_id, org_record_id
        ) VALUES (
          $1, $2, $3, $4, $5,
          CURRENT_DATE, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15,
          $16, $17
        )
        RETURNING *;`,
        [
          companyId,
          quotationNumber,
          resolvedCustomerId,
          customerName.trim(),
          placeOfSupply,
          finalExpiry,
          status,
          calcResult.subtotal,
          calcResult.taxTotal,
          calcResult.totalDiscount,
          calcResult.grandTotal,
          calcResult.roundOff,
          JSON.stringify(calcResult.items || []),
          notes,
          termsConditions,
          publicId,
          orgRecordId,
        ]
      );

      return res.status(201).json({ data: serializeRecord(insertRes.rows[0]) });
    } catch (err) {
      console.error('[QuotationsRoute] Error creating quotation:', err);
      return res.status(500).json({ error: { code: 'QUOTATION_CREATE_ERROR', message: 'Failed to create quotation.' } });
    }
  };

  router.post('/', handleCreateQuotation);
  router.post('/create', handleCreateQuotation);

  // 4. PATCH /api/v1/quotations/:id - Partial or status update for quotation
  const handleUpdateQuotation = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const { status, expiryDate, issueDate, placeOfSupply, notes, termsConditions } = req.body || {};

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const updates = [];
      const params = [companyId, lookup.param];
      let pIdx = 3;

      if (status !== undefined) {
        const validStatuses = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Invalid quotation status.' } });
        }
        updates.push(`status = $${pIdx++}`);
        params.push(status);
      }
      if (expiryDate !== undefined) {
        updates.push(`expiry_date = $${pIdx++}`);
        params.push(expiryDate === '' || expiryDate === null ? null : expiryDate);
      }
      if (issueDate !== undefined && issueDate !== '' && issueDate !== null) {
        updates.push(`issue_date = $${pIdx++}`);
        params.push(issueDate);
      }
      if (placeOfSupply !== undefined) {
        updates.push(`place_of_supply = $${pIdx++}`);
        params.push(placeOfSupply ? String(placeOfSupply).trim() : null);
      }
      if (notes !== undefined) {
        updates.push(`notes = $${pIdx++}`);
        params.push(notes === null ? null : String(notes));
      }
      if (termsConditions !== undefined) {
        updates.push(`terms_conditions = $${pIdx++}`);
        params.push(termsConditions === null ? null : String(termsConditions));
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: { code: 'NO_CHANGES', message: 'No updatable fields provided.' } });
      }
      updates.push(`updated_at = now()`);

      const result = await db.query(
        `UPDATE quotations
         SET ${updates.join(', ')}
         WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
         RETURNING *;`,
        params
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'QUOTATION_NOT_FOUND', message: 'Quotation not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[QuotationsRoute] Error updating quotation:', err);
      return res.status(500).json({ error: { code: 'QUOTATION_UPDATE_ERROR', message: 'Failed to update quotation.' } });
    }
  };

  router.patch('/:id/status', handleUpdateQuotation);
  router.patch('/:id', handleUpdateQuotation);
  router.put('/:id', handleUpdateQuotation);
  router.post('/:id/edit', handleUpdateQuotation);
  router.patch('/:id/edit', handleUpdateQuotation);
  router.put('/:id/edit', handleUpdateQuotation);

  // 5. POST /api/v1/quotations/:id/convert - 1-Click Convert Quotation to Sales Invoice
  router.post('/:id/convert', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const qRes = await db.query(
        `SELECT * FROM quotations WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [companyId, lookup.param]
      );

      if (qRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'QUOTATION_NOT_FOUND', message: 'Quotation not found.' } });
      }

      const quotation = qRes.rows[0];

      if (quotation.status === 'CONVERTED' || quotation.converted_invoice_id) {
        return res.status(400).json({
          error: {
            code: 'QUOTATION_ALREADY_CONVERTED',
            message: `Quotation ${quotation.quotation_number} has already been converted to an invoice.`,
          },
        });
      }

      // Generate invoice sequence number (uses Settings -> Document Sequences when configured)
      const invSeqAlloc = await allocateDocumentNumber(db, companyId, 'INVOICE', {
        tableName: 'invoices',
        numberColumn: 'invoice_number',
        fallbackPrefix: `INV-${new Date().getFullYear()}-`,
        fallbackPaddingWidth: 4,
      });
      const invoiceNumber = invSeqAlloc.number;

      const items = Array.isArray(quotation.items) ? quotation.items : JSON.parse(quotation.items || '[]');

      // Fetch company profile for immutable snapshot
      const compRes = await db.query(
        `SELECT c.id, c.display_name as name, c.legal_name,
                g.gstin, g.state_code, g.state_name
         FROM companies c
         LEFT JOIN company_gst_profiles g ON c.id = g.company_id
         WHERE c.id = $1;`,
        [companyId]
      );
      const company = compRes.rows[0] || {};

      const subtotal = parseFloat(quotation.subtotal) || 0;
      const taxTotal = parseFloat(quotation.tax_total) || 0;
      const grandTotal = parseFloat(quotation.grand_total) || 0;
      const roundOff = parseFloat(quotation.round_off) || 0;
      const discountTotal = parseFloat(quotation.discount_total) || 0;

      const issueSnapshot = {
        snapshotVersion: '1.0',
        issuedAt: new Date().toISOString(),
        invoiceNumber,
        sourceQuotationNumber: quotation.quotation_number,
        placeOfSupply: quotation.place_of_supply,
        company: {
          id: company.id,
          name: company.name,
          legalName: company.legal_name,
          gstin: company.gstin,
        },
        customer: {
          id: quotation.customer_id,
          name: quotation.customer_name,
          placeOfSupply: quotation.place_of_supply,
        },
        items,
        financials: {
          subtotal,
          taxTotal,
          discountTotal,
          roundOff,
          grandTotal,
          amountPaid: 0,
          balanceDue: grandTotal,
        },
      };

      const invoicePublicId = generatePublicId();
      const invoiceOrgRecordId = await allocateOrgRecordId(companyId, 'invoices', db);

      // Create the invoice
      const invRes = await db.query(
        `INSERT INTO invoices (
          company_id, invoice_number, customer_id, customer_name, place_of_supply,
          issue_date, due_date, status, subtotal, tax_total, discount_total,
          grand_total, amount_paid, balance_due, notes, terms_conditions,
          items, round_off, issue_snapshot,
          public_id, org_record_id
        ) VALUES (
          $1, $2, $3, $4, $5,
          CURRENT_DATE, CURRENT_DATE + interval '15 days', 'ISSUED', $6, $7, $8,
          $9, 0.00, $9, $10, $11,
          $12, $13, $14,
          $15, $16
        )
        RETURNING *;`,
        [
          companyId,
          invoiceNumber,
          quotation.customer_id,
          quotation.customer_name,
          quotation.place_of_supply,
          subtotal,
          taxTotal,
          discountTotal,
          grandTotal,
          quotation.notes ? `${quotation.notes} (Converted from Quotation ${quotation.quotation_number})` : `Converted from Quotation ${quotation.quotation_number}`,
          quotation.terms_conditions,
          JSON.stringify(items),
          roundOff,
          JSON.stringify(issueSnapshot),
          invoicePublicId,
          invoiceOrgRecordId,
        ]
      );

      const createdInvoice = invRes.rows[0];

      // Update quotation with converted state and linked invoice
      const updatedQRes = await db.query(
        `UPDATE quotations
         SET status = 'CONVERTED',
             converted_invoice_id = $1,
             updated_at = now()
         WHERE company_id = $2 AND id = $3
         RETURNING *;`,
        [createdInvoice.id, companyId, quotation.id]
      );

      return res.status(200).json({
        data: {
          quotation: serializeRecord({
            ...updatedQRes.rows[0],
            converted_invoice_id: createdInvoice.public_id || createdInvoice.id,
            converted_invoice_number: createdInvoice.invoice_number,
            converted_invoice_org_record_id: createdInvoice.org_record_id || null,
          }),
          invoice: serializeRecord(createdInvoice),
        },
      });
    } catch (err) {
      console.error('[QuotationsRoute] Error converting quotation:', err);
      return res.status(500).json({ error: { code: 'CONVERT_QUOTATION_ERROR', message: 'Failed to convert quotation.' } });
    }
  });

  // 6. POST /api/v1/quotations/bulk-delete & DELETE /api/v1/quotations/:id - Soft delete to Recycle Bin
  router.post('/bulk-delete', async (req, res) => {
    try {
      const ids = req.body?.quotationIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'quotations',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'QUOTATION_BULK_DELETE_ERROR', message: 'Failed to delete selected quotations.' } });
    }
  });

  const handleDeleteQuotation = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const delRes = await db.query(
        `UPDATE quotations
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
          WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
          RETURNING id, public_id;`,
        [companyId, lookup.param, req.user?.id || null]
      );
      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Quotation not found.' } });
      }
      return res.status(200).json({ success: true, message: 'Quotation moved to Recycle Bin.', data: { id: delRes.rows[0].public_id || delRes.rows[0].id } });
    } catch (err) {
      console.error('[QuotationsRoute] Error deleting quotation:', err);
      return res.status(500).json({ error: { code: 'QUOTATION_DELETE_ERROR', message: 'Failed to delete quotation.' } });
    }
  };

  router.delete('/:id', handleDeleteQuotation);
  router.delete('/:id/delete', handleDeleteQuotation);
  router.post('/:id/delete', handleDeleteQuotation);

  return router;
}
