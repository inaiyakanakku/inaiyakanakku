import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let adminToken;
let viewerToken;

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
  const responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      getHeader(k) { return responseHeaders[k.toLowerCase()]; },
      removeHeader(k) { delete responseHeaders[k.toLowerCase()]; },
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

describe('Invoice Already-Paid Reversal & Payment Allocation Revert', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const adminLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.token;

    const viewerLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'viewer@akmillets.com', password: 'Password123!' },
    });
    if (viewerLogin.status === 200) {
      viewerToken = viewerLogin.body.data.token;
    }
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('reverses direct-paid invoice via POST /reverse-payment and updates snapshot + audit log', async () => {
    const createRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Direct Mistake Buyer',
        issueDate: '2026-12-01',
        dueDate: '2026-12-15',
        paymentMode: 'UPI',
        grandTotal: 1500,
        amountPaid: 1500,
        status: 'PAID',
        items: [{ productName: 'Millet Flour', quantity: 3, unitPrice: 500, total: 1500 }],
      },
    });
    expect(createRes.status).toBe(201);
    const invId = createRes.body.data.id;
    expect(createRes.body.data.status).toBe('PAID');
    expect(Number(createRes.body.data.amount_paid)).toBe(1500);
    expect(Number(createRes.body.data.balance_due)).toBe(0);

    // Reverse paid amount
    const revRes = await request(app, 'POST', `/api/v1/invoices/${invId}/reverse-payment`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { reason: 'Entered paid amount on wrong invoice' },
    });
    expect(revRes.status).toBe(200);
    expect(Number(revRes.body.data.amount_paid)).toBe(0);
    expect(Number(revRes.body.data.balance_due)).toBe(1500);
    expect(revRes.body.data.status).toBe('ISSUED');
    expect(revRes.body.data.payments).toEqual([]);

    // Verify GET reflects updated snapshot and zero paid amount
    const getRes = await request(app, 'GET', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(Number(getRes.body.data.amount_paid)).toBe(0);
    expect(Number(getRes.body.data.balance_due)).toBe(1500);
    expect(getRes.body.data.status).toBe('ISSUED');
    if (getRes.body.data.issue_snapshot?.financials) {
      expect(Number(getRes.body.data.issue_snapshot.financials.amountPaid)).toBe(0);
      expect(Number(getRes.body.data.issue_snapshot.financials.balanceDue)).toBe(1500);
    }

    // Verify audit event logged (API exposes public_id as id while audit_events.target_id records DB id)
    const invRow = await db.query(`SELECT id FROM invoices WHERE public_id = $1::uuid OR id = $1::uuid;`, [invId]);
    const auditRows = await db.query(
      `SELECT action FROM audit_events WHERE target_id = $1 AND action = 'INVOICE_PAYMENT_REVERSED';`,
      [invRow.rows[0].id]
    );
    expect(auditRows.rows.length).toBe(1);
  });

  it('soft-deletes dedicated receipt on DELETE /amount-paid and detaches multi-invoice allocations without harming sibling invoices', async () => {
    // Invoice A (single dedicated payment) + Invoice B & C (shared split payment)
    const invA = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Split Client',
        issueDate: '2026-12-01',
        grandTotal: 1000,
        amountPaid: 0,
        status: 'ISSUED',
        items: [{ productName: 'Item A', quantity: 1, unitPrice: 1000, total: 1000 }],
      },
    });
    const invB = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Split Client',
        issueDate: '2026-12-01',
        grandTotal: 2000,
        amountPaid: 0,
        status: 'ISSUED',
        items: [{ productName: 'Item B', quantity: 2, unitPrice: 1000, total: 2000 }],
      },
    });
    const invC = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Split Client',
        issueDate: '2026-12-01',
        grandTotal: 1200,
        amountPaid: 0,
        status: 'ISSUED',
        items: [{ productName: 'Item C', quantity: 1, unitPrice: 1200, total: 1200 }],
      },
    });
    expect(invA.status).toBe(201);
    expect(invB.status).toBe(201);
    expect(invC.status).toBe(201);

    const idA = invA.body.data.id;
    const idB = invB.body.data.id;
    const idC = invC.body.data.id;

    // Dedicated single-invoice payment on A (₹600)
    const pmtSingle = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Split Client',
        amount: 600,
        paymentMethod: 'UPI',
        invoiceId: idA,
      },
    });
    expect(pmtSingle.status).toBe(201);
    const pmtSingleId = pmtSingle.body.data.id;

    // Multi-invoice split payment across B (₹1500) and C (₹1200)
    const pmtSplit = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Split Client',
        amount: 2700,
        paymentMethod: 'BANK_TRANSFER',
        allocations: [
          { invoiceId: idB, amount: 1500 },
          { invoiceId: idC, amount: 1200 },
        ],
      },
    });
    expect(pmtSplit.status).toBe(201);
    const pmtSplitId = pmtSplit.body.data.id;

    // Verify GET invoice A shows linked receipt before reversal
    const getABefore = await request(app, 'GET', `/api/v1/invoices/${idA}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(getABefore.status).toBe(200);
    expect(getABefore.body.data.status).toBe('PARTIALLY_PAID');
    expect(getABefore.body.data.payments.length).toBe(1);
    expect(Number(getABefore.body.data.payments[0].allocated_amount)).toBe(600);

    // Reverse A via DELETE /amount-paid -> dedicated payment soft-deleted to Recycle Bin
    const delResA = await request(app, 'DELETE', `/api/v1/invoices/${idA}/amount-paid`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(delResA.status).toBe(200);
    expect(Number(delResA.body.data.amount_paid)).toBe(0);
    expect(Number(delResA.body.data.balance_due)).toBe(1000);
    expect(delResA.body.data.status).toBe('ISSUED');

    const singlePmtRow = await db.query(`SELECT deleted_at FROM payments WHERE public_id = $1::uuid OR id = $1::uuid;`, [pmtSingleId]);
    expect(singlePmtRow.rows[0].deleted_at).not.toBeNull();

    // Reverse B via POST /reverse-payment -> split allocation detached, ₹1500 returned to unallocated_amount, C stays PAID
    const revResB = await request(app, 'POST', `/api/v1/invoices/${idB}/reverse-payment`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(revResB.status).toBe(200);
    expect(Number(revResB.body.data.amount_paid)).toBe(0);
    expect(Number(revResB.body.data.balance_due)).toBe(2000);
    expect(revResB.body.data.status).toBe('ISSUED');

    const splitPmtRow = await db.query(`SELECT deleted_at, unallocated_amount FROM payments WHERE public_id = $1::uuid OR id = $1::uuid;`, [pmtSplitId]);
    expect(splitPmtRow.rows[0].deleted_at).toBeNull();
    expect(Number(splitPmtRow.rows[0].unallocated_amount)).toBe(1500);

    const getC = await request(app, 'GET', `/api/v1/invoices/${idC}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(getC.status).toBe(200);
    expect(getC.body.data.status).toBe('PAID');
    expect(Number(getC.body.data.amount_paid)).toBe(1200);

    // Deleting the remaining split payment receipt directly reverts invoice C too
    const delSplitPmt = await request(app, 'DELETE', `/api/v1/payments/${pmtSplitId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(delSplitPmt.status).toBe(200);

    const getCAfter = await request(app, 'GET', `/api/v1/invoices/${idC}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(getCAfter.status).toBe(200);
    expect(Number(getCAfter.body.data.amount_paid)).toBe(0);
    expect(Number(getCAfter.body.data.balance_due)).toBe(1200);
    expect(getCAfter.body.data.status).toBe('ISSUED');
  });

  it('recalculates balance_due and status when editing amountPaid via PATCH /invoices/:id and blocks viewer role', async () => {
    const inv = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerName: 'Patch Reversal Client',
        issueDate: '2026-12-01',
        grandTotal: 900,
        amountPaid: 900,
        status: 'PAID',
        items: [{ productName: 'Millet Snack', quantity: 9, unitPrice: 100, total: 900 }],
      },
    });
    expect(inv.status).toBe(201);
    const invId = inv.body.data.id;

    if (viewerToken) {
      const forbidden = await request(app, 'POST', `/api/v1/invoices/${invId}/reverse-payment`, {
        headers: { authorization: `Bearer ${viewerToken}` },
      });
      expect(forbidden.status).toBe(403);
    }

    const patchRes = await request(app, 'PATCH', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { amountPaid: 0 },
    });
    expect(patchRes.status).toBe(200);
    expect(Number(patchRes.body.data.amount_paid)).toBe(0);
    expect(Number(patchRes.body.data.balance_due)).toBe(900);
    expect(patchRes.body.data.status).toBe('ISSUED');
  });
});
