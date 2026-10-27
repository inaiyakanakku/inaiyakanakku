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

describe('Sales Persons Management API', () => {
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

  it('fetches pre-seeded sales persons with Anand Kumar as default', async () => {
    const res = await request(app, 'GET', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(4);

    const defaultRep = res.body.data.find((sp) => sp.is_default);
    expect(defaultRep).toBeDefined();
    expect(defaultRep.name).toBe('Anand Kumar');
  });

  it('creates a new sales person via POST', async () => {
    const res = await request(app, 'POST', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Deepak Narayanan',
        code: 'SP-005',
        email: 'deepak@akmillets.com',
        phone: '+91 98405 55667',
        commissionRate: 3.5,
        isActive: true,
        isDefault: false,
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Deepak Narayanan');
    expect(res.body.data.code).toBe('SP-005');
    expect(Number(res.body.data.commission_rate)).toBe(3.5);
  });

  it('updates an existing sales person and sets as new default', async () => {
    const listRes = await request(app, 'GET', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    const kavitha = listRes.body.data.find((sp) => sp.name === 'Kavitha M.');
    expect(kavitha).toBeDefined();

    const updateRes = await request(app, 'PUT', `/api/v1/sales-persons/${kavitha.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Kavitha Murugesan',
        code: 'SP-003',
        email: 'kavitha.m@akmillets.com',
        phone: kavitha.phone,
        commissionRate: 4.0,
        isActive: true,
        isDefault: true,
      },
    });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.data.name).toBe('Kavitha Murugesan');
    expect(updateRes.body.data.is_default).toBe(true);

    // Verify Anand Kumar is no longer default
    const verifyList = await request(app, 'GET', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const anand = verifyList.body.data.find((sp) => sp.name === 'Anand Kumar');
    expect(anand.is_default).toBe(false);
  });

  it('filters active sales persons only', async () => {
    // 1. Deactivate Suresh Raina
    const listRes = await request(app, 'GET', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const suresh = listRes.body.data.find((sp) => sp.name === 'Suresh Raina');
    expect(suresh).toBeDefined();

    await request(app, 'PUT', `/api/v1/sales-persons/${suresh.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: suresh.name,
        isActive: false,
        isDefault: false,
      },
    });

    // 2. Fetch with activeOnly=true
    const activeRes = await request(app, 'GET', '/api/v1/sales-persons?activeOnly=true', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.some((sp) => sp.name === 'Suresh Raina')).toBe(false);
  });

  it('deletes a sales person', async () => {
    const listRes = await request(app, 'GET', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const deepak = listRes.body.data.find((sp) => sp.name === 'Deepak Narayanan');
    expect(deepak).toBeDefined();

    const delRes = await request(app, 'DELETE', `/api/v1/sales-persons/${deepak.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(delRes.status).toBe(200);
    expect(delRes.body.success).toBe(true);

    const verifyList = await request(app, 'GET', '/api/v1/sales-persons', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(verifyList.body.data.some((sp) => sp.name === 'Deepak Narayanan')).toBe(false);
  });
});
