import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const akmCompanyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks (Tamil Nadu - 33)

async function request(app, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: normalizedHeaders,
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  let responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Phase 7 — Sales, Invoices, GST Engine, Quotations & Credit Notes', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  // ==========================================
  // 1. GST & Tax Engine Tests
  // ==========================================
  describe('1. Authoritative GST & Tax Engine (calculate-tax)', () => {
    it('calculates intra-state GST (CGST + SGST split) when place of supply matches supplier state (33)', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Ragi Laddu 150g',
              quantity: 2,
              unitPrice: 95.0,
              taxPercent: 5.0, // 5% GST
            },
            {
              productName: 'Varagu Ribbon Pakoda 150g',
              quantity: 1,
              unitPrice: 100.0,
              taxPercent: 5.0,
            },
          ],
        },
      });

      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.isInterState).toBe(false);
      expect(data.subtotal).toBe(290.0); // 2*95 + 100 = 290
      expect(data.cgstTotal).toBe(7.25); // 2.5% of 290
      expect(data.sgstTotal).toBe(7.25); // 2.5% of 290
      expect(data.igstTotal).toBe(0.0);
      expect(data.taxTotal).toBe(14.5);
      expect(data.grandTotal).toBe(305.0); // 290 + 14.50 = 304.50 -> rounded to 305
      expect(data.roundOff).toBe(0.5);
    });

    it('calculates inter-state GST (IGST only) when place of supply is outside Tamil Nadu (e.g. 29-Karnataka)', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          placeOfSupply: '29-Karnataka',
          items: [
            {
              productName: 'Millet Cookies Gift Box',
              quantity: 2,
              unitPrice: 200.0,
              taxPercent: 12.0, // 12% IGST
            },
          ],
        },
      });

      expect(res.status).toBe(200);
      const data = res.body.data;
      expect(data.isInterState).toBe(true);
      expect(data.subtotal).toBe(400.0);
      expect(data.cgstTotal).toBe(0.0);
      expect(data.sgstTotal).toBe(0.0);
      expect(data.igstTotal).toBe(48.0); // 12% of 400
      expect(data.taxTotal).toBe(48.0);
      expect(data.grandTotal).toBe(448.0);
    });

    it('supports tax-inclusive line item pricing', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Millet Snack Combo (Tax Inclusive)',
              quantity: 1,
              unitPrice: 105.0,
              taxPercent: 5.0,
              isTaxInclusive: true,
            },
          ],
        },
      });

      expect(res.status).toBe(200);
      const item = res.body.data.items[0];
      expect(item.taxableValue).toBe(100.0);
      expect(item.totalTax).toBe(5.0);
      expect(item.lineTotal).toBe(105.0);
      expect(res.body.data.grandTotal).toBe(105.0);
    });

    it('satisfies Section 10.9 regression cases: 10% discount on ₹290, no tax, nearest-rupee round-off = ₹261', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Ragi Laddu 150g',
              quantity: 2,
              unitPrice: 95.0,
              taxPercent: 0,
            },
            {
              productName: 'Varagu Ribbon Pakoda 150g',
              quantity: 1,
              unitPrice: 100.0,
              taxPercent: 0,
            },
          ],
          extraDiscount: 29.0, // 10% on 290
          roundOff: true,
        },
      });

      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(290.0);
      expect(res.body.data.extraDiscount).toBe(29.0);
      expect(res.body.data.grandTotal).toBe(261.0);
    });

    it('satisfies Section 10.9 regression cases: 12.5% discount on ₹290 = ₹254 due after rounding ₹253.75', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices/calculate-tax', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Millet Bundle',
              quantity: 1,
              unitPrice: 290.0,
              taxPercent: 0,
            },
          ],
          extraDiscount: 36.25, // 12.5% of 290
          roundOff: true,
        },
      });

      expect(res.status).toBe(200);
      expect(res.body.data.subtotal).toBe(290.0);
      expect(res.body.data.rawGrandTotal).toBe(253.75);
      expect(res.body.data.roundOff).toBe(0.25);
      expect(res.body.data.grandTotal).toBe(254.0);
    });
  });

  // ==========================================
  // 2. Server Financial Authority & Invoice Issuance
  // ==========================================
  describe('2. Server Calculation Authority & Immutable Snapshots', () => {
    let createdInvoiceId;

    it('rejects client attempt to submit an artificially low grand total', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          customerName: 'Tamper Tester',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Thinai Murukku 200g',
              quantity: 10,
              unitPrice: 100.0, // Total 1000 + 50 tax = 1050
              taxPercent: 5.0,
            },
          ],
          grandTotal: 500.0, // Client tries to maliciously pass ₹500
        },
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('SERVER_CALCULATION_MISMATCH');
    });

    it('successfully creates invoice with server-authoritative calculations and freezes immutable issue_snapshot', async () => {
      const res = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          customerName: 'Sri Krishna Sweets & Catering',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Ragi Laddu 150g',
              quantity: 4,
              unitPrice: 95.0,
              taxPercent: 5.0,
            },
          ],
        },
      });

      expect(res.status).toBe(201);
      const inv = res.body.data;
      createdInvoiceId = inv.id;
      expect(inv.invoice_number).toMatch(/^AKM-\d{4}$/);
      expect(Number(inv.subtotal)).toBe(380.0); // 4 * 95
      expect(Number(inv.tax_total)).toBe(19.0); // 5% of 380
      expect(Number(inv.grand_total)).toBe(399.0);
      expect(inv.status).toBe('ISSUED');

      // Verify immutable snapshot
      expect(inv.issue_snapshot).toBeDefined();
      const snapshot = typeof inv.issue_snapshot === 'string' ? JSON.parse(inv.issue_snapshot) : inv.issue_snapshot;
      expect(snapshot.snapshotVersion).toBe('1.0');
      expect(snapshot.invoiceNumber).toBe(inv.invoice_number);
      expect(snapshot.company.name).toBe('AK Millet Snacks');
      expect(snapshot.financials.grandTotal).toBe(399.0);
      expect(snapshot.items.length).toBe(1);
    });

    it('retrieves invoice with its frozen snapshot', async () => {
      const res = await request(app, 'GET', `/api/v1/invoices/${createdInvoiceId}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(createdInvoiceId);
      expect(res.body.data.status).toBe('ISSUED');
      expect(res.body.data.issue_snapshot).toBeDefined();
    });
  });

  // ==========================================
  // 3. Controlled Invoice Cancellation
  // ==========================================
  describe('3. Controlled Invoice Cancellation with Mandatory Reason', () => {
    let cancelTestInvoiceId;

    beforeAll(async () => {
      const res = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          customerName: 'Cancellation Test Client',
          items: [{ productName: 'Sample Millet Item', quantity: 1, unitPrice: 150, taxPercent: 0 }],
        },
      });
      cancelTestInvoiceId = res.body.data.id;
    });

    it('rejects cancellation request without a mandatory reason (minimum 5 characters)', async () => {
      const res = await request(app, 'POST', `/api/v1/invoices/${cancelTestInvoiceId}/cancel`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: { reason: 'No' }, // Less than 5 chars
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('CANCELLATION_REASON_REQUIRED');
    });

    it('cancels invoice when valid reason is provided, updating status and audit trail', async () => {
      const res = await request(app, 'POST', `/api/v1/invoices/${cancelTestInvoiceId}/cancel`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: { reason: 'Customer requested cancellation due to duplicate order.' },
      });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('CANCELLED');
      expect(res.body.data.cancellation_reason).toBe('Customer requested cancellation due to duplicate order.');
      expect(res.body.data.cancelled_at).toBeDefined();

      // Verify audit event
      const auditRes = await db.query(
        `SELECT * FROM audit_events
         WHERE action = 'INVOICE_CANCELLED'
           AND (target_id = $1 OR target_id = (SELECT id::text FROM invoices WHERE public_id = $1::uuid));`,
        [cancelTestInvoiceId]
      );
      expect(auditRes.rows.length).toBeGreaterThan(0);
    });

    it('blocks repeated cancellation of an already cancelled invoice', async () => {
      const res = await request(app, 'POST', `/api/v1/invoices/${cancelTestInvoiceId}/cancel`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: { reason: 'Second cancellation attempt.' },
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVOICE_ALREADY_CANCELLED');
    });
  });

  // ==========================================
  // 4. Quotations Lifecycle & 1-Click Conversion
  // ==========================================
  describe('4. Quotations Lifecycle and 1-Click Convert to Invoice', () => {
    let quotationId;

    it('creates quotation with sequence QUO-2026-XXXX and draft status', async () => {
      const res = await request(app, 'POST', '/api/v1/quotations', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          customerName: 'Saravana Bhavan Caterers',
          placeOfSupply: '33-Tamil Nadu',
          expiryDays: 30,
          items: [
            {
              productName: 'Kambu Murukku 200g',
              quantity: 50,
              unitPrice: 80.0, // 4000
              taxPercent: 5.0, // 200
            },
          ],
          notes: 'Special event quotation with 30-day price lock.',
        },
      });

      expect(res.status).toBe(201);
      const quo = res.body.data;
      quotationId = quo.id;
      expect(quo.quotation_number).toMatch(/^AKQ-\d{4}$/);
      expect(quo.status).toBe('DRAFT');
      expect(Number(quo.subtotal)).toBe(4000.0);
      expect(Number(quo.tax_total)).toBe(200.0);
      expect(Number(quo.grand_total)).toBe(4200.0);
    });

    it('updates quotation status to SENT and ACCEPTED', async () => {
      const sentRes = await request(app, 'PATCH', `/api/v1/quotations/${quotationId}/status`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: { status: 'SENT' },
      });
      expect(sentRes.status).toBe(200);
      expect(sentRes.body.data.status).toBe('SENT');

      const acceptRes = await request(app, 'PATCH', `/api/v1/quotations/${quotationId}/status`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: { status: 'ACCEPTED' },
      });
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.data.status).toBe('ACCEPTED');
    });

    it('converts accepted quotation into a real sales invoice with 1-click convert', async () => {
      const res = await request(app, 'POST', `/api/v1/quotations/${quotationId}/convert`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });

      expect(res.status).toBe(200);
      const { quotation, invoice } = res.body.data;

      // Check Quotation transitioned to CONVERTED
      expect(quotation.status).toBe('CONVERTED');
      expect(quotation.converted_invoice_id).toBe(invoice.id);

      // Check generated Invoice
      expect(invoice.id).toBeDefined();
      expect(invoice.invoice_number).toMatch(/^AKM-\d{4}$/);
      expect(invoice.customer_name).toBe('Saravana Bhavan Caterers');
      expect(Number(invoice.grand_total)).toBe(4200.0);
      expect(invoice.status).toBe('ISSUED');
      expect(invoice.issue_snapshot).toBeDefined();
    });

    it('prevents double-conversion of an already converted quotation', async () => {
      const res = await request(app, 'POST', `/api/v1/quotations/${quotationId}/convert`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('QUOTATION_ALREADY_CONVERTED');
    });
  });

  // ==========================================
  // 5. Credit & Debit Notes
  // ==========================================
  describe('5. Credit and Debit Notes linked to Source Invoices', () => {
    let invoiceForNotesId;
    let creditNoteId;

    beforeAll(async () => {
      const res = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          customerName: 'Returns & Credit Test Store',
          items: [{ productName: 'Organic Millet Sweets 1kg', quantity: 2, unitPrice: 500, taxPercent: 5 }],
        },
      });
      invoiceForNotesId = res.body.data.id;
    });

    it('creates credit note (CN-...) tied to invoice with reason SALES_RETURN', async () => {
      const res = await request(app, 'POST', '/api/v1/credit-notes', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          invoiceId: invoiceForNotesId,
          noteType: 'CREDIT',
          reason: 'SALES_RETURN',
          reasonDetails: 'One packet was damaged during transit.',
          subtotal: 500.0,
          taxTotal: 25.0,
          grandTotal: 525.0,
          notes: 'Credit granted for return of damaged sweet box.',
        },
      });

      expect(res.status).toBe(201);
      const cn = res.body.data;
      creditNoteId = cn.id;
      expect(cn.note_number).toMatch(/^CN-2026-\d{4}$/);
      expect(cn.note_type).toBe('CREDIT');
      expect(cn.invoice_id).toBe(invoiceForNotesId);
      expect(cn.reason).toBe('SALES_RETURN');
      expect(Number(cn.grand_total)).toBe(525.0);
      expect(cn.status).toBe('ISSUED');
    });

    it('creates debit note (DN-...) with reason CORRECTION', async () => {
      const res = await request(app, 'POST', '/api/v1/credit-notes', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          invoiceId: invoiceForNotesId,
          noteType: 'DEBIT',
          reason: 'CORRECTION',
          reasonDetails: 'Under-billed packing charges.',
          subtotal: 50.0,
          taxTotal: 0.0,
          grandTotal: 50.0,
        },
      });

      expect(res.status).toBe(201);
      expect(res.body.data.note_number).toMatch(/^DN-2026-\d{4}$/);
      expect(res.body.data.note_type).toBe('DEBIT');
    });

    it('lists credit notes with filtering by invoice and note type', async () => {
      const res = await request(app, 'GET', `/api/v1/credit-notes?invoiceId=${invoiceForNotesId}&noteType=CREDIT`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0].id).toBe(creditNoteId);
    });

    it('fails to create credit note with invalid invoice id', async () => {
      const res = await request(app, 'POST', '/api/v1/credit-notes', {
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: {
          invoiceId: '00000000-0000-0000-0000-000000000000',
          reason: 'OTHER',
          grandTotal: 100,
        },
      });

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('INVOICE_NOT_FOUND');
    });
  });
});
