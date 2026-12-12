import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { runMigrations } from '../server/db/migrate.js';

let db;
let app;
let ownerToken;
let companyId;
let ownerUserId;

async function request(targetApp, method, url, { body, headers = {} } = {}) {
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
    socket: { remoteAddress: '127.0.0.1' },
    connection: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      send(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      end(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
    };

    targetApp.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Audit Log Timeline Backend Filtering & Facets', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(login.status).toBe(200);
    ownerToken = login.body.data.token;
    ownerUserId = login.body.data.user.id;
    companyId = login.body.data.activeCompany.id;

    // Seed diverse audit events across user & system actors, modules, operations, and dates
    await db.query(
      `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details, occurred_at)
       VALUES
         ($1, $2, 'INVOICE_CREATE', 'invoice', 'inv-101', '{"invoiceNumber":"INV-TIMELINE-101"}'::jsonb, '2026-12-12T10:15:00Z'),
         ($1, $2, 'CUSTOMER_UPDATE', 'customer', 'cust-202', '{"displayName":"Alpha Foods"}'::jsonb, '2026-12-11T14:30:00Z'),
         ($1, NULL, 'SCHEDULER_RUN', 'scheduler', 'daily-tick', '{"processed":3}'::jsonb, '2026-12-12T04:00:00Z'),
         ($1, $2, 'PRODUCT_DELETE', 'product', 'prod-303', '{"productName":"Millet Cookies"}'::jsonb, '2026-12-09T09:00:00Z');`,
      [companyId, ownerUserId]
    );
  });

  it('1. Filters by module, operation, actor (user vs SYSTEM), date range, and search with facets', async () => {
    // Module filter = INVOICES
    const invRes = await request(app, 'GET', '/api/v1/audit-events?module=INVOICES&includeFacets=1', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(invRes.status).toBe(200);
    expect(invRes.body.data.some((e) => e.target_id === 'inv-101')).toBe(true);
    expect(invRes.body.data.every((e) => ['invoice', 'invoices'].includes(String(e.target_type).toLowerCase()))).toBe(true);
    expect(invRes.body.facets.actors.length).toBeGreaterThanOrEqual(1);
    expect(invRes.body.facets.hasSystemEvents).toBe(true);

    // Operation filter = DELETED
    const delRes = await request(app, 'GET', '/api/v1/audit-events?operation=DELETED', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.some((e) => e.target_id === 'prod-303')).toBe(true);
    expect(delRes.body.data.some((e) => e.target_id === 'inv-101')).toBe(false);

    // Actor filter = SYSTEM
    const sysRes = await request(app, 'GET', '/api/v1/audit-events?actor=SYSTEM', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(sysRes.status).toBe(200);
    expect(sysRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(sysRes.body.data.every((e) => e.actor_user_id === null)).toBe(true);

    // Actor filter = specific user UUID
    const userRes = await request(app, 'GET', `/api/v1/audit-events?actor=${ownerUserId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(userRes.status).toBe(200);
    expect(userRes.body.data.every((e) => e.actor_user_id === ownerUserId)).toBe(true);

    // Single date filter = 2026-12-11
    const dateRes = await request(app, 'GET', '/api/v1/audit-events?date=2026-12-11', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(dateRes.status).toBe(200);
    expect(dateRes.body.data.some((e) => e.target_id === 'cust-202')).toBe(true);
    expect(dateRes.body.data.some((e) => e.target_id === 'prod-303')).toBe(false);

    // Date range filter + search
    const rangeSearchRes = await request(
      app,
      'GET',
      '/api/v1/audit-events?startDate=2026-12-10&endDate=2026-12-12&search=INV-TIMELINE-101',
      { headers: { authorization: `Bearer ${ownerToken}` } }
    );
    expect(rangeSearchRes.status).toBe(200);
    expect(rangeSearchRes.body.data.length).toBe(1);
    expect(rangeSearchRes.body.data[0].target_id).toBe('inv-101');
  });

  it('2. Enriches customer and subscription target_label cleanly instead of raw UUIDs', async () => {
    const custCreate = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Kaveri Millet Stores',
        phone: '9876511122',
      },
    });
    expect(custCreate.status).toBe(201);
    const custId = custCreate.body.data.id;

    // Insert historical-style customer update & subscription audit rows with empty details + UUID target_id
    await db.query(
      `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
       VALUES
         ($1, $2, 'CUSTOMER_UPDATE', 'customer', $3, '{}'::jsonb),
         ($1, $2, 'SUBSCRIPTION_PLAN_CHANGED', 'company_subscription', $1::text, '{"planId":"growth"}'::jsonb);`,
      [companyId, ownerUserId, String(custId)]
    );

    const custAudit = await request(app, 'GET', '/api/v1/audit-events?module=CUSTOMERS&limit=10', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(custAudit.status).toBe(200);
    const updatedRow = custAudit.body.data.find((e) => e.action === 'CUSTOMER_UPDATE' && e.target_id === String(custId));
    expect(updatedRow).toBeTruthy();
    expect(updatedRow.target_label).toBe('Kaveri Millet Stores');

    const subAudit = await request(app, 'GET', '/api/v1/audit-events?module=BILLING&limit=10', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(subAudit.status).toBe(200);
    const subRow = subAudit.body.data.find((e) => e.action === 'SUBSCRIPTION_PLAN_CHANGED');
    expect(subRow).toBeTruthy();
    expect(subRow.target_label).toBe('Growth Plan');
  });
});
