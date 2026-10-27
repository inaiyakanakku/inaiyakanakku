import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import bcrypt from 'bcryptjs';

let db;
let app;
let ownerToken;
let staffToken;
const companyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks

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

describe('Saved Views & RBAC Visibility API', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // 1. Login as Company Owner/Admin
    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;

    // 2. Login as existing seeded Staff user (Billing role)
    const staffLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'staff@akmillets.com', password: 'Password123!' },
    });
    staffToken = staffLogin.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. Admin can see both PUBLIC views and high-level ADMIN_ONLY views', async () => {
    const res = await request(app, 'GET', '/api/v1/saved-views?entityType=INVOICES', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.meta.isAdmin).toBe(true);
    const viewNames = res.body.data.map(v => v.name);
    expect(viewNames).toContain('All Invoices');
    expect(viewNames).toContain('High-Value Deals (> ₹10,000)');

    const adminView = res.body.data.find(v => v.visibility === 'ADMIN_ONLY');
    expect(adminView).toBeDefined();
    expect(adminView.name).toBe('High-Value Deals (> ₹10,000)');
    expect(adminView.criteria.conditions[0].field).toBe('total');
  });

  it('2. Non-admin staff cannot see ADMIN_ONLY high-level views in view list', async () => {
    const res = await request(app, 'GET', '/api/v1/saved-views?entityType=INVOICES', {
      headers: { authorization: `Bearer ${staffToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.meta.isAdmin).toBe(false);
    const viewNames = res.body.data.map(v => v.name);
    expect(viewNames).toContain('All Invoices');
    expect(viewNames).not.toContain('High-Value Deals (> ₹10,000)');

    const hasAdminOnly = res.body.data.some(v => v.visibility === 'ADMIN_ONLY');
    expect(hasAdminOnly).toBe(false);
  });

  it('3. Non-admin staff direct GET on ADMIN_ONLY view is rejected with 403 Forbidden', async () => {
    // First get admin view ID using admin token
    const adminList = await request(app, 'GET', '/api/v1/saved-views?entityType=INVOICES', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const adminView = adminList.body.data.find(v => v.visibility === 'ADMIN_ONLY');
    expect(adminView).toBeDefined();

    // Staff attempts to access this view ID directly
    const staffAttempt = await request(app, 'GET', `/api/v1/saved-views/${adminView.id}`, {
      headers: { authorization: `Bearer ${staffToken}` },
    });

    expect(staffAttempt.status).toBe(403);
    expect(staffAttempt.body.error.code).toBe('FORBIDDEN_ADMIN_ONLY');
  });

  it('4. Non-admin staff cannot create an ADMIN_ONLY view', async () => {
    const res = await request(app, 'POST', '/api/v1/saved-views', {
      headers: { authorization: `Bearer ${staffToken}` },
      body: {
        entityType: 'INVOICES',
        name: 'Unauthorized Admin View',
        visibility: 'ADMIN_ONLY',
        criteria: { match: 'AND', conditions: [{ field: 'total', operator: 'greater_than', value: 50000 }] },
      },
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN_ADMIN_ONLY');
  });

  it('5. Admin can create new custom views with ADMIN_ONLY permission', async () => {
    const res = await request(app, 'POST', '/api/v1/saved-views', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'INVOICES',
        name: 'VIP Super Deals (> ₹50,000)',
        description: 'Critical contracts viewable by Admin only',
        visibility: 'ADMIN_ONLY',
        criteria: { match: 'AND', conditions: [{ field: 'total', operator: 'greater_than', value: 50000 }] },
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('VIP Super Deals (> ₹50,000)');
    expect(res.body.data.visibility).toBe('ADMIN_ONLY');
  });

  it('6. Non-admin staff can create a PUBLIC view and it becomes visible in list', async () => {
    const res = await request(app, 'POST', '/api/v1/saved-views', {
      headers: { authorization: `Bearer ${staffToken}` },
      body: {
        entityType: 'INVOICES',
        name: 'Staff Review Invoices',
        description: 'Public review queue',
        visibility: 'PUBLIC',
        criteria: { match: 'AND', conditions: [{ field: 'status', operator: 'equals', value: 'draft' }] },
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Staff Review Invoices');
    expect(res.body.data.visibility).toBe('PUBLIC');

    // Both staff and admin should now see this view
    const listRes = await request(app, 'GET', '/api/v1/saved-views?entityType=INVOICES', {
      headers: { authorization: `Bearer ${staffToken}` },
    });
    expect(listRes.body.data.some(v => v.name === 'Staff Review Invoices')).toBe(true);
  });

  it('7. Module-specific saved views work across QUOTATIONS, ORDERS, EXPENSES, PAYMENTS', async () => {
    const modules = ['QUOTATIONS', 'ORDERS', 'EXPENSES', 'PAYMENTS'];
    for (const mod of modules) {
      const res = await request(app, 'GET', `/api/v1/saved-views?entityType=${mod}`, {
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0].entity_type).toBe(mod);
    }
  });

  it('8. Cannot delete system seed default views', async () => {
    const listRes = await request(app, 'GET', '/api/v1/saved-views?entityType=INVOICES', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const defaultView = listRes.body.data.find(v => v.is_default && v.created_by === null);
    expect(defaultView).toBeDefined();

    const delRes = await request(app, 'DELETE', `/api/v1/saved-views/${defaultView.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(delRes.status).toBe(400);
    expect(delRes.body.error.code).toBe('SYSTEM_VIEW_PROTECTED');
  });

  it('9. Can update and delete a user-created custom view', async () => {
    // Create view
    const createRes = await request(app, 'POST', '/api/v1/saved-views', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'PRODUCTS',
        name: 'Temporary View to Delete',
        visibility: 'PUBLIC',
      },
    });
    const newId = createRes.body.data.id;

    // Update
    const updateRes = await request(app, 'PUT', `/api/v1/saved-views/${newId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { name: 'Renamed View' },
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Renamed View');

    // Delete
    const deleteRes = await request(app, 'DELETE', `/api/v1/saved-views/${newId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);
  });
});
