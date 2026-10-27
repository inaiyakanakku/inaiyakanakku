import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId = '11111111-1111-1111-1111-111111111111';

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

describe('Company Logo Management API', () => {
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

  it('1. GET /api/v1/companies/:id/logo returns initial state', async () => {
    const res = await request(app, 'GET', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });

  it('2. PUT /api/v1/companies/:id/logo updates and stores edited company logo', async () => {
    const sampleLogoData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const sampleSettings = {
      aspectRatio: '1:1',
      zoom: 1.2,
      rotation: 0,
      brightness: 10,
      contrast: 5,
      shape: 'squircle',
    };

    const res = await request(app, 'PUT', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        logoData: sampleLogoData,
        logoSettings: sampleSettings,
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.logoUrl).toBe(sampleLogoData);
    expect(res.body.data.settings).toEqual(sampleSettings);

    // Verify company profile returns this logo
    const profRes = await request(app, 'GET', `/api/v1/companies/${companyId}/profile`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.logo_file_id).toBe(sampleLogoData);
  });

  it('3. GET /api/v1/companies/:id/logo retrieves the updated logo & settings', async () => {
    const res = await request(app, 'GET', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.logoUrl).toContain('data:image/png;base64');
    expect(res.body.data.logoSettings.shape).toBe('squircle');
  });

  it('4. Validation: rejects empty logo data', async () => {
    const res = await request(app, 'PUT', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { logoData: '' },
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('5. DELETE /api/v1/companies/:id/logo removes the logo and settings', async () => {
    const delRes = await request(app, 'DELETE', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.success).toBe(true);

    const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.logoUrl).toBeNull();
  });
});
