import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let adminToken;
let staffToken;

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

describe('Data Administration Recycle Bin & Module Bulk Delete', () => {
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

    const staffLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'staff@akmillets.com', password: 'Password123!' },
    });
    expect(staffLogin.status).toBe(200);
    staffToken = staffLogin.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('soft-deletes single & bulk records across modules into Recycle Bin and hides them from lists, details, and exports', async () => {
    // 1. Create 2 customers
    const c1 = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { customerCode: 'RB-CUST-1', displayName: 'Recycle Alpha Buyer', phone: '9000011111' },
    });
    const c2 = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { customerCode: 'RB-CUST-2', displayName: 'Recycle Beta Buyer', phone: '9000022222' },
    });
    expect(c1.status).toBe(201);
    expect(c2.status).toBe(201);

    // 2. Create 1 invoice and 1 expense
    const inv = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: {
        customerId: c1.body.data.id,
        customerName: 'Recycle Alpha Buyer',
        grandTotal: 1500,
        subtotal: 1500,
        taxTotal: 0,
        status: 'ISSUED',
        issueDate: '2026-12-01',
        items: [{ title: 'Millet Mix', quantity: 5, unitPrice: 300, amount: 1500 }],
      },
    });
    expect(inv.status).toBe(201);

    // 3. Create custom module + record
    const modRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { apiName: 'recycle_batches', labelSingular: 'Recycle Batch', labelPlural: 'Recycle Batches' },
    });
    expect([200, 201]).toContain(modRes.status);
    await request(app, 'POST', '/api/v1/custom-modules/recycle_batches/fields', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { apiName: 'batch_name', label: 'Batch Name', fieldType: 'TEXT', isRequired: true },
    });
    const crRes = await request(app, 'POST', '/api/v1/modules/recycle_batches/records', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { data: { batch_name: 'Batch Zero Waste' } },
    });
    expect(crRes.status).toBe(201);

    // 4. Bulk delete customers & single delete invoice + custom record
    const bulkCustDel = await request(app, 'POST', '/api/v1/customers/bulk-delete', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { ids: [c1.body.data.id, c2.body.data.id] },
    });
    expect(bulkCustDel.status).toBe(200);
    expect(bulkCustDel.body.data.deletedCount).toBe(2);

    const invDel = await request(app, 'DELETE', `/api/v1/invoices/${inv.body.data.id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(invDel.status).toBe(200);

    const crDel = await request(app, 'DELETE', `/api/v1/modules/recycle_batches/records/${crRes.body.data.id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(crDel.status).toBe(200);

    // 5. Verify hidden from list & detail & export
    const custList = await request(app, 'GET', '/api/v1/customers?status=ALL', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(custList.status).toBe(200);
    expect(custList.body.data.some((r) => r.id === c1.body.data.id || r.id === c2.body.data.id)).toBe(false);

    const invDetail = await request(app, 'GET', `/api/v1/invoices/${inv.body.data.id}`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(invDetail.status).toBe(404);

    const crList = await request(app, 'GET', '/api/v1/modules/recycle_batches/records?status=ALL', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(crList.status).toBe(200);
    expect(crList.body.data.length).toBe(0);

    const exportRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { exportType: 'CUSTOMERS_CSV', format: 'CSV' },
    });
    expect(exportRes.status).toBe(201);
    expect(exportRes.body.data.payload).not.toContain('Recycle Alpha Buyer');
  });

  it('filters Recycle Bin by module, search, and date range, restores selected records, and permanently purges', async () => {
    // 1. RBAC guard: staff cannot view recycle bin
    const staffTry = await request(app, 'GET', '/api/v1/data/recycle-bin', {
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(staffTry.status).toBe(403);

    // 2. Admin lists all Recycle Bin items
    const allRes = await request(app, 'GET', '/api/v1/data/recycle-bin', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(allRes.status).toBe(200);
    expect(allRes.body.data.totalCount).toBeGreaterThanOrEqual(4);

    // 3. Module-wise filter
    const custBin = await request(app, 'GET', '/api/v1/data/recycle-bin?module=customers', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(custBin.status).toBe(200);
    expect(custBin.body.data.items.length).toBe(2);
    expect(custBin.body.data.items.every((it) => it.module === 'customers')).toBe(true);

    const customBin = await request(app, 'GET', '/api/v1/data/recycle-bin?module=custom:recycle_batches', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(customBin.status).toBe(200);
    expect(customBin.body.data.items.length).toBe(1);

    // 4. Search filter
    const searchBin = await request(app, 'GET', '/api/v1/data/recycle-bin?search=Beta+Buyer', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(searchBin.status).toBe(200);
    expect(searchBin.body.data.items.length).toBe(1);
    const betaItem = searchBin.body.data.items[0];

    // 5. Out-of-range date filter returns 0 items
    const futureBin = await request(app, 'GET', '/api/v1/data/recycle-bin?startDate=2099-01-01&endDate=2099-01-31', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(futureBin.status).toBe(200);
    expect(futureBin.body.data.items.length).toBe(0);

    // 6. Restore selected customer back to active list
    const restoreRes = await request(app, 'POST', '/api/v1/data/recycle-bin/restore', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { scope: 'SELECTED', items: [{ module: betaItem.module, id: betaItem.id }] },
    });
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.restoredCount).toBe(1);

    const activeCheck = await request(app, 'GET', '/api/v1/customers?search=Recycle+Beta', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(activeCheck.status).toBe(200);
    expect(activeCheck.body.data.some((c) => c.display_name === 'Recycle Beta Buyer')).toBe(true);

    // 7. Permanent delete matching search query ("Alpha Buyer")
    const filteredDel = await request(app, 'POST', '/api/v1/data/recycle-bin/permanent-delete', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { scope: 'FILTERED', search: 'Alpha Buyer' },
    });
    expect(filteredDel.status).toBe(200);
    expect(filteredDel.body.data.deletedCount).toBe(2); // Customer Alpha + Invoice for Recycle Alpha Buyer

    // 8. Empty all remaining data from Recycle Bin
    const emptyAll = await request(app, 'POST', '/api/v1/data/recycle-bin/permanent-delete', {
      headers: { authorization: `Bearer ${adminToken}` },
      body: { scope: 'ALL' },
    });
    expect(emptyAll.status).toBe(200);
    expect(emptyAll.body.data.deletedCount).toBeGreaterThanOrEqual(1);

    const afterEmpty = await request(app, 'GET', '/api/v1/data/recycle-bin', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(afterEmpty.status).toBe(200);
    expect(afterEmpty.body.data.totalCount).toBe(0);
  });
});
