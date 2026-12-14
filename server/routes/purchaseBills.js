import express from 'express';
import { withTransaction } from '../db/connection.js';
import { validateOptionalGstinInput } from '../lib/fieldValidation.js';
import {
  calculatePurchaseBillTotals,
  finalizePurchaseBillAccounting,
  recordVendorPaymentTx,
  storePurchaseBillAttachment,
  syncPurchaseBillInventory,
} from '../services/purchaseBillService.js';

function serializePurchaseBill(row) {
  if (!row) return row;
  return {
    ...row,
    tax_amount: row.tax_total,
    cgst_amount: row.cgst_total,
    sgst_amount: row.sgst_total,
    igst_amount: row.igst_total,
    total_amount: row.grand_total,
  };
}

export function createPurchaseBillsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/purchase-bills - List purchase bills & payables summary
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { vendorId, status, search } = req.query;

      const params = [companyId];
      const conds = ['pb.company_id = $1', 'pb.deleted_at IS NULL'];
      if (vendorId) {
        params.push(String(vendorId).trim());
        conds.push(`pb.vendor_id::text = $${params.length}`);
      }
      if (status && status !== 'ALL') {
        params.push(String(status).trim().toUpperCase());
        conds.push(`pb.status = $${params.length}`);
      }
      if (search && String(search).trim()) {
        params.push(`%${String(search).trim().toLowerCase()}%`);
        conds.push(
          `(LOWER(pb.bill_number) LIKE $${params.length} OR LOWER(pb.vendor_name) LIKE $${params.length} OR LOWER(COALESCE(pb.vendor_invoice_number, '')) LIKE $${params.length})`
        );
      }

      const [rowsRes, summaryRes] = await Promise.all([
        db.query(
          `SELECT pb.*, v.email AS vendor_email, v.phone AS vendor_phone
           FROM purchase_bills pb
           LEFT JOIN vendors v ON v.id = pb.vendor_id
           WHERE ${conds.join(' AND ')}
           ORDER BY pb.bill_date DESC, pb.created_at DESC
           LIMIT 200;`,
          params
        ),
        db.query(
          `SELECT
             COUNT(*) FILTER (WHERE status != 'CANCELLED')::int AS total_bills,
             COALESCE(SUM(grand_total) FILTER (WHERE status NOT IN ('DRAFT', 'CANCELLED')), 0) AS total_billed,
             COALESCE(SUM(balance_due) FILTER (WHERE status NOT IN ('DRAFT', 'CANCELLED', 'PAID')), 0) AS total_payable,
             COALESCE(SUM(tax_total) FILTER (WHERE status NOT IN ('DRAFT', 'CANCELLED') AND is_itc_eligible = true), 0) AS total_eligible_itc,
             COUNT(*) FILTER (WHERE status = 'OVERDUE' OR (due_date < CURRENT_DATE AND balance_due > 0 AND status NOT IN ('PAID', 'CANCELLED')))::int AS overdue_count
           FROM purchase_bills
           WHERE company_id = $1 AND deleted_at IS NULL;`,
          [companyId]
        ),
      ]);

      return res.status(200).json({
        data: rowsRes.rows.map(serializePurchaseBill),
        summary: summaryRes.rows[0] || {
          total_bills: 0,
          total_billed: 0,
          total_payable: 0,
          total_eligible_itc: 0,
          overdue_count: 0,
        },
      });
    } catch (err) {
      console.error('[PurchaseBillsRoute] List error:', err);
      return res.status(500).json({ error: { code: 'PURCHASE_BILLS_LIST_ERROR', message: 'Failed to load purchase bills.' } });
    }
  });

  // 2. GET /api/v1/purchase-bills/vendor-payments - List vendor payouts
  router.get('/vendor-payments', async (req, res) => {
    try {
      const companyId = req.company.id;
      const vendorId = req.query.vendorId ? String(req.query.vendorId).trim() : null;
      const params = [companyId];
      const conds = ['company_id = $1', 'deleted_at IS NULL'];
      if (vendorId) {
        params.push(vendorId);
        conds.push(`vendor_id::text = $${params.length}`);
      }
      const r = await db.query(
        `SELECT * FROM vendor_payments WHERE ${conds.join(' AND ')} ORDER BY payment_date DESC, created_at DESC LIMIT 100;`,
        params
      );
      return res.status(200).json({ data: r.rows });
    } catch (err) {
      console.error('[PurchaseBillsRoute] Vendor payments error:', err);
      return res.status(500).json({ error: { code: 'VENDOR_PAYMENTS_ERROR', message: 'Failed to load vendor payments.' } });
    }
  });

  // 3. POST /api/v1/purchase-bills/vendor-payments - Record vendor settlement against bills
  router.post('/vendor-payments', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const b = req.body || {};

      const vendorPayment = await withTransaction(db, async (client) => {
        return recordVendorPaymentTx(client, {
          companyId,
          userId,
          vendorId: b.vendorId || null,
          vendorName: b.vendorName || '',
          amount: b.amount,
          paymentMethod: b.paymentMethod || 'BANK_TRANSFER',
          paymentAccountId: b.paymentAccountId || null,
          paymentDate: b.paymentDate || null,
          referenceNumber: b.referenceNumber || '',
          allocations: Array.isArray(b.allocations) ? b.allocations : [],
          notes: b.notes || '',
        });
      });

      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'vendor_payment.recorded', 'vendor_payment', $3, $4);`,
        [companyId, userId, vendorPayment.id, JSON.stringify({ paymentNumber: vendorPayment.payment_number, amount: vendorPayment.amount })]
      ).catch(() => {});

      return res.status(201).json({ data: vendorPayment });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({ error: { code: err.code || 'VENDOR_PAYMENT_CREATE_ERROR', message: err.message } });
    }
  });

  // 4. POST /api/v1/purchase-bills/attachments - Upload vendor bill scan/PDF to R2
  router.post('/attachments', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { dataUrl } = req.body || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Attachment file data is required.' } });
      }
      const url = await storePurchaseBillAttachment(companyId, dataUrl);
      return res.status(201).json({ data: { url } });
    } catch (err) {
      console.error('[PurchaseBillsRoute] Attachment error:', err);
      return res.status(500).json({ error: { code: 'BILL_ATTACHMENT_ERROR', message: 'Failed to store attachment.' } });
    }
  });

  // 5. GET /api/v1/purchase-bills/:id - Single purchase bill + payment allocations
  router.get('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const billRes = await db.query(
        `SELECT * FROM purchase_bills WHERE company_id = $1 AND id::text = $2 AND deleted_at IS NULL LIMIT 1;`,
        [companyId, id]
      );
      if (billRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Purchase bill not found.' } });
      }
      const allocRes = await db.query(
        `SELECT vpa.*, vp.payment_number, vp.payment_date, vp.payment_method, vp.reference_number
         FROM vendor_payment_allocations vpa
         JOIN vendor_payments vp ON vp.id = vpa.vendor_payment_id
         WHERE vpa.company_id = $1 AND vpa.purchase_bill_id = $2 AND vp.deleted_at IS NULL
         ORDER BY vp.payment_date DESC;`,
        [companyId, id]
      );
      return res.status(200).json({ data: { ...serializePurchaseBill(billRes.rows[0]), payments: allocRes.rows } });
    } catch (err) {
      console.error('[PurchaseBillsRoute] Get detail error:', err);
      return res.status(500).json({ error: { code: 'PURCHASE_BILL_FETCH_ERROR', message: 'Failed to load purchase bill.' } });
    }
  });

  // 6. POST /api/v1/purchase-bills - Create multi-line Purchase Bill with stock & GL posting
  router.post('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const b = req.body || {};

      const items = Array.isArray(b.items) ? b.items : [];
      if (items.length === 0) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'At least one purchase line item is required.' } });
      }

      let resolvedVendorId = null;
      let resolvedVendorName = String(b.vendorName || '').trim();
      let resolvedVendorGstin = String(b.vendorGstin || '').trim().toUpperCase();
      let resolvedVendorAddr = '';

      if (b.vendorId) {
        const vRes = await db.query(
          `SELECT id, display_name, gstin, address
           FROM vendors
           WHERE company_id = $1
             AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
             AND deleted_at IS NULL
           LIMIT 1;`,
          [companyId, String(b.vendorId).trim()]
        );
        if (vRes.rows.length === 0) {
          return res.status(404).json({ error: { code: 'VENDOR_NOT_FOUND', message: 'Selected vendor not found.' } });
        }
        const v = vRes.rows[0];
        resolvedVendorId = v.id;
        resolvedVendorName = resolvedVendorName || v.display_name;
        resolvedVendorGstin = resolvedVendorGstin || String(v.gstin || '').toUpperCase();
        resolvedVendorAddr = v.address || '';
      }

      if (!resolvedVendorName) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Vendor name is required.' } });
      }

      if (resolvedVendorGstin) {
        const gstCheck = validateOptionalGstinInput(resolvedVendorGstin);
        if (!gstCheck.valid) {
          return res.status(400).json({ error: { code: 'INVALID_GSTIN', message: gstCheck.error } });
        }
        resolvedVendorGstin = gstCheck.value || '';
      }

      const taxSummary = await calculatePurchaseBillTotals(db, {
        companyId,
        items,
        vendorGstin: resolvedVendorGstin,
        vendorAddress: resolvedVendorAddr,
        placeOfSupply: b.placeOfSupply || '',
        roundOff: b.roundOff !== false,
      });

      const attachmentUrl = b.attachmentUrl
        ? await storePurchaseBillAttachment(companyId, b.attachmentUrl)
        : null;

      const requestedStatus = ['DRAFT', 'OPEN'].includes(String(b.status || '').toUpperCase())
        ? String(b.status).toUpperCase()
        : 'OPEN';

      const created = await withTransaction(db, async (client) => {
        const cntRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM purchase_bills WHERE company_id = $1;`,
          [companyId]
        );
        const seq = Number(cntRes.rows[0]?.cnt || 0) + 1;
        const billNumber = `BILL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(seq).padStart(
          4,
          '0'
        )}`;

        const ins = await client.query(
          `INSERT INTO purchase_bills (
            company_id, bill_number, vendor_invoice_number, vendor_id, vendor_name, vendor_gstin,
            bill_date, due_date, place_of_supply, status, is_itc_eligible, reverse_charge,
            items, subtotal, cgst_total, sgst_total, igst_total, tax_total, round_off,
            grand_total, amount_paid, balance_due, attachment_url, notes, created_by_user_id
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            COALESCE($7::date, CURRENT_DATE), $8, $9, $10, $11, $12,
            $13::jsonb, $14, $15, $16, $17, $18, $19,
            $20, 0.00, $20, $21, $22, $23
          ) RETURNING *;`,
          [
            companyId,
            billNumber,
            b.vendorInvoiceNumber || null,
            resolvedVendorId,
            resolvedVendorName,
            resolvedVendorGstin || null,
            b.billDate || null,
            b.dueDate || null,
            taxSummary.placeOfSupply || null,
            requestedStatus,
            b.isItcEligible !== false,
            Boolean(b.reverseCharge),
            JSON.stringify(taxSummary.items),
            taxSummary.subtotal,
            taxSummary.cgstTotal,
            taxSummary.sgstTotal,
            taxSummary.igstTotal,
            taxSummary.taxTotal,
            taxSummary.roundOff,
            taxSummary.grandTotal,
            attachmentUrl,
            b.notes || null,
            userId,
          ]
        );

        const billRow = ins.rows[0];
        if (requestedStatus === 'OPEN') {
          await syncPurchaseBillInventory(client, { companyId, bill: billRow, userId, mode: 'RECEIVE' });
          await finalizePurchaseBillAccounting(client, { companyId, bill: billRow, userId });
          billRow.stock_synced = true;
        }
        return billRow;
      });

      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'purchase_bill.created', 'purchase_bill', $3, $4);`,
        [
          companyId,
          userId,
          created.id,
          JSON.stringify({ billNumber: created.bill_number, vendorName: created.vendor_name, grandTotal: created.grand_total }),
        ]
      ).catch(() => {});

      return res.status(201).json({ data: serializePurchaseBill(created) });
    } catch (err) {
      console.error('[PurchaseBillsRoute] Create error:', err);
      return res.status(err.statusCode || 500).json({ error: { code: err.code || 'PURCHASE_BILL_CREATE_ERROR', message: err.message } });
    }
  });

  // 7. PATCH /api/v1/purchase-bills/:id - Update status / compliance fields / quick edit
  router.patch('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { id } = req.params;
      const b = req.body || {};

      const updated = await withTransaction(db, async (client) => {
        const curRes = await client.query(
          `SELECT * FROM purchase_bills WHERE company_id = $1 AND id::text = $2 AND deleted_at IS NULL FOR UPDATE;`,
          [companyId, id]
        );
        const cur = curRes.rows[0];
        if (!cur) {
          const err = new Error('Purchase bill not found.');
          err.statusCode = 404;
          throw err;
        }

        const sets = [];
        const vals = [];
        const push = (col, val) => {
          vals.push(val);
          sets.push(`${col} = $${vals.length}`);
        };

        if (b.vendorInvoiceNumber !== undefined) push('vendor_invoice_number', b.vendorInvoiceNumber || null);
        if (b.dueDate !== undefined) push('due_date', b.dueDate || null);
        if (b.isItcEligible !== undefined) push('is_itc_eligible', Boolean(b.isItcEligible));
        if (b.reverseCharge !== undefined) push('reverse_charge', Boolean(b.reverseCharge));
        if (b.notes !== undefined) push('notes', b.notes || null);
        if (b.vendorGstin !== undefined) {
          const check = validateOptionalGstinInput(b.vendorGstin);
          if (!check.valid) {
            const err = new Error(check.error);
            err.statusCode = 400;
            throw err;
          }
          push('vendor_gstin', check.value || null);
        }

        let nextStatus = cur.status;
        if (b.status !== undefined) {
          nextStatus = String(b.status).toUpperCase();
          push('status', nextStatus);
        }

        if (sets.length === 0) return cur;
        sets.push('updated_at = now()');
        vals.push(id, companyId);

        const updRes = await client.query(
          `UPDATE purchase_bills SET ${sets.join(', ')} WHERE id::text = $${vals.length - 1} AND company_id = $${vals.length} RETURNING *;`,
          vals
        );
        const billRow = updRes.rows[0];

        if (cur.status === 'DRAFT' && nextStatus === 'OPEN') {
          if (!billRow.stock_synced) {
            await syncPurchaseBillInventory(client, { companyId, bill: billRow, userId, mode: 'RECEIVE' });
          }
          await finalizePurchaseBillAccounting(client, { companyId, bill: billRow, userId });
        } else if (cur.status !== 'CANCELLED' && nextStatus === 'CANCELLED' && billRow.stock_synced) {
          await syncPurchaseBillInventory(client, { companyId, bill: billRow, userId, mode: 'REVERSE' });
        }

        return billRow;
      });

      return res.status(200).json({ data: serializePurchaseBill(updated) });
    } catch (err) {
      return res.status(err.statusCode || 500).json({ error: { code: 'PURCHASE_BILL_UPDATE_ERROR', message: err.message } });
    }
  });

  // 8. DELETE /api/v1/purchase-bills/:id - Soft delete bill & reverse synced stock if needed
  router.delete('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { id } = req.params;

      const deleted = await withTransaction(db, async (client) => {
        const delRes = await client.query(
          `UPDATE purchase_bills
           SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
           WHERE company_id = $1 AND id::text = $2 AND deleted_at IS NULL
           RETURNING *;`,
          [companyId, id, userId]
        );
        const row = delRes.rows[0];
        if (!row) return null;
        if (row.stock_synced) {
          await syncPurchaseBillInventory(client, { companyId, bill: row, userId, mode: 'REVERSE' });
        }
        return row;
      });

      if (!deleted) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Purchase bill not found.' } });
      }
      return res.status(200).json({ data: { deleted: true, id: deleted.id } });
    } catch (err) {
      console.error('[PurchaseBillsRoute] Delete error:', err);
      return res.status(500).json({ error: { code: 'PURCHASE_BILL_DELETE_ERROR', message: 'Failed to delete purchase bill.' } });
    }
  });

  return router;
}
