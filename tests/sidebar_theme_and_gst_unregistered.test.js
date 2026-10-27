import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks

async function request(theApp, method, url, { body, headers = {} } = {}) {
  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...headers },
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

    theApp.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('GST Unregistered Profile & Sidebar Theme Integration', () => {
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

  it('1. Successfully saves GST profile as UNREGISTERED without requiring GSTIN', async () => {
    const putRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        tradeName: 'AK Millet Snacks',
        registrationType: 'UNREGISTERED',
        isComposition: false,
      },
    });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.registration_type).toBe('UNREGISTERED');
    expect(putRes.body.data.gstin).toBeNull();
  });

  it('2. GET /api/v1/companies/:companyId/gst-profile returns UNREGISTERED status', async () => {
    const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.registration_type).toBe('UNREGISTERED');
    expect(getRes.body.data.gstin).toBeNull();
  });

  it('3. Can switch back to REGULAR with valid 15-character GSTIN', async () => {
    const putRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        tradeName: 'AK Millet Snacks',
        registrationType: 'REGULAR',
        gstin: '33AAACA1234A1Z5',
        isComposition: false,
      },
    });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.registration_type).toBe('REGULAR');
    expect(putRes.body.data.gstin).toBe('33AAACA1234A1Z5');
  });

  it('4. Rejects invalid GSTIN when registrationType is REGULAR', async () => {
    const badRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        registrationType: 'REGULAR',
        gstin: 'INVALID_GSTIN_123',
      },
    });

    expect(badRes.status).toBe(400);
    expect(badRes.body.error.code).toBe('INVALID_GSTIN_FORMAT');
  });
});
