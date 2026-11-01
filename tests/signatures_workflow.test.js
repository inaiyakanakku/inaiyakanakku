import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;

async function request(app, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }
  normalizedHeaders['content-type'] = normalizedHeaders['content-type'] || 'application/json';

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
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Signatures Workflow API & Default Management', () => {
  let adminToken;
  let companyId;
  let createdSigId1;
  let createdSigId2;

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: {
        email: 'admin@akmillets.com',
        password: 'Password123!',
      },
    });

    expect(loginRes.status).toBe(200);
    adminToken = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. Register signature from drawn notepad canvas', async () => {
    const res = await request(app, 'POST', '/api/v1/signatures', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Managing Director Drawn Stamp',
        signerName: 'Sundaresan K',
        signerDesignation: 'Managing Director',
        imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        isDefault: true,
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.title).toBe('Managing Director Drawn Stamp');
    expect(res.body.data.signer_name).toBe('Sundaresan K');
    expect(res.body.data.signer_designation).toBe('Managing Director');
    expect(res.body.data.is_default).toBe(true);
    createdSigId1 = res.body.data.id;
  });

  it('2. Register signature from uploaded file', async () => {
    const res = await request(app, 'POST', '/api/v1/signatures', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: {
        title: 'Partner Uploaded Stamp',
        signerName: 'Karthik Raja',
        signerDesignation: 'Executive Partner',
        imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        isDefault: false,
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.title).toBe('Partner Uploaded Stamp');
    expect(res.body.data.is_default).toBe(false);
    createdSigId2 = res.body.data.id;
  });

  it('3. PATCH /api/v1/signatures/:id/default - Toggle default signature', async () => {
    const patchRes = await request(app, 'PATCH', `/api/v1/signatures/${createdSigId2}/default`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.id).toBe(createdSigId2);
    expect(patchRes.body.data.is_default).toBe(true);

    // Verify list reflects only 1 default
    const listRes = await request(app, 'GET', '/api/v1/signatures', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.status).toBe(200);
    const sig1 = listRes.body.data.find((s) => s.id === createdSigId1);
    const sig2 = listRes.body.data.find((s) => s.id === createdSigId2);
    expect(sig2.is_default).toBe(true);
    expect(sig1.is_default).toBe(false);
  });

  it('4. DELETE /api/v1/signatures/:id - Deletes signature asset', async () => {
    const delRes = await request(app, 'DELETE', `/api/v1/signatures/${createdSigId2}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delRes.status).toBe(200);

    const listRes = await request(app, 'GET', '/api/v1/signatures', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const exists = listRes.body.data.some((s) => s.id === createdSigId2);
    expect(exists).toBe(false);
  });
});
