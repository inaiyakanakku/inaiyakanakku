import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;

async function request(app, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...normalizedHeaders },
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
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Invoice Bulk Operations & List Management', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('creates invoices and performs bulk-status mark as PAID', async () => {
    const inv1 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Customer Alpha',
        issueDate: '2026-10-25',
        dueDate: '2026-11-10',
        paymentMode: 'UPI',
        grandTotal: 1000,
        amountPaid: 0,
        items: [{ productName: 'Millet Grain', quantity: 2, unitPrice: 500, total: 1000 }],
      },
    });
    expect(inv1.status).toBe(201);

    const inv2 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Customer Beta',
        issueDate: '2026-10-25',
        dueDate: '2026-11-10',
        paymentMode: 'UPI',
        grandTotal: 2500,
        amountPaid: 500,
        items: [{ productName: 'Millet Cookies', quantity: 5, unitPrice: 500, total: 2500 }],
      },
    });
    expect(inv2.status).toBe(201);

    const id1 = inv1.body.data.id;
    const id2 = inv2.body.data.id;

    // Both should initially not be fully settled PAID
    expect(inv1.body.data.status).toBe('ISSUED');
    expect(Number(inv1.body.data.balance_due)).toBe(1000);

    // Bulk status update to PAID
    const bulkStatusRes = await request(app, 'POST', '/api/v1/invoices/bulk-status', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceIds: [id1, id2],
        status: 'PAID',
      },
    });

    expect(bulkStatusRes.status).toBe(200);
    expect(bulkStatusRes.body.data.updatedCount).toBe(2);

    // Verify DB update
    const check1 = await request(app, 'GET', `/api/v1/invoices/${id1}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(check1.body.data.status).toBe('PAID');
    expect(Number(check1.body.data.balance_due)).toBe(0);
    expect(Number(check1.body.data.amount_paid)).toBe(1000);

    const check2 = await request(app, 'GET', `/api/v1/invoices/${id2}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(check2.body.data.status).toBe('PAID');
    expect(Number(check2.body.data.balance_due)).toBe(0);
    expect(Number(check2.body.data.amount_paid)).toBe(2500);
  });

  it('performs bulk-update on payment mode, due date, and notes', async () => {
    const inv3 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Customer Gamma',
        issueDate: '2026-10-25',
        dueDate: '2026-11-10',
        paymentMode: 'UPI',
        grandTotal: 1500,
        amountPaid: 0,
        items: [{ productName: 'Millet Dosa Mix', quantity: 3, unitPrice: 500, total: 1500 }],
      },
    });
    expect(inv3.status).toBe(201);
    const id3 = inv3.body.data.id;

    const bulkUpdateRes = await request(app, 'POST', '/api/v1/invoices/bulk-update', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceIds: [id3],
        updates: {
          paymentMode: 'CASH',
          dueDate: '2026-11-20',
          notes: 'Settled via cash counter terminal',
        },
      },
    });

    expect(bulkUpdateRes.status).toBe(200);
    expect(bulkUpdateRes.body.data.updatedCount).toBe(1);

    const check3 = await request(app, 'GET', `/api/v1/invoices/${id3}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(check3.body.data.payment_mode).toBe('CASH');
    expect(new Date(check3.body.data.due_date).toISOString().slice(0, 10)).toBe('2026-11-20');
    expect(check3.body.data.notes).toBe('Settled via cash counter terminal');
  });

  it('supports single DELETE /api/v1/invoices/:id and bulk DELETE /api/v1/invoices/bulk-delete', async () => {
    const invA = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Delete Test A',
        issueDate: '2026-10-25',
        dueDate: '2026-11-10',
        grandTotal: 500,
        amountPaid: 0,
        items: [{ productName: 'Ragi Flour', quantity: 1, unitPrice: 500, total: 500 }],
      },
    });
    const invB = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Delete Test B',
        issueDate: '2026-10-25',
        dueDate: '2026-11-10',
        grandTotal: 700,
        amountPaid: 0,
        items: [{ productName: 'Bajra Flour', quantity: 1, unitPrice: 700, total: 700 }],
      },
    });

    const idA = invA.body.data.id;
    const idB = invB.body.data.id;

    // Single delete
    const delSingle = await request(app, 'DELETE', `/api/v1/invoices/${idA}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(delSingle.status).toBe(200);

    const checkA = await request(app, 'GET', `/api/v1/invoices/${idA}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(checkA.status).toBe(404);

    // Bulk delete
    const delBulk = await request(app, 'POST', '/api/v1/invoices/bulk-delete', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceIds: [idB],
      },
    });
    expect(delBulk.status).toBe(200);
    expect(delBulk.body.data.deletedCount).toBe(1);

    const checkB = await request(app, 'GET', `/api/v1/invoices/${idB}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(checkB.status).toBe(404);
  });
});
