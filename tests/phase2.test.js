import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks

async function request(app, method, url, { body, headers = {} } = {}) {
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

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Phase 2 — Company Settings, Users, Roles & Dashboard v1', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // Login as AK Millet Owner
    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. GET & PUT /api/v1/companies/:companyId/profile saves business address and phone', async () => {
    const putRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        addressLine1: '99 South Boag Road',
        city: 'Chennai',
        stateRegion: 'Tamil Nadu',
        postalCode: '600017',
        contactPhone: '+91 94444 11223',
        contactEmail: 'contact@akmillets.com',
        website: 'https://akmillets.com',
        financialYearStartMonth: 4
      }
    });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.city).toBe('Chennai');
    expect(putRes.body.data.postal_code).toBe('600017');

    const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/profile`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.address_line1).toBe('99 South Boag Road');
  });

  it('2. GST Profile: Rejects invalid GSTIN formats', async () => {
    const invalidRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        gstin: 'INVALID123' // clearly bad format
      }
    });

    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('INVALID_GSTIN_FORMAT');
  });

  it('3. GST Profile: Accepts valid 15-character GSTIN and resolves state code', async () => {
    const validRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/gst-profile`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        legalName: 'AK Millet Snacks Private Limited',
        tradeName: 'AK Millet Snacks',
        gstin: '33AAACA1234A1Z5',
        registrationType: 'REGULAR',
        isComposition: false
      }
    });

    expect(validRes.status).toBe(200);
    expect(validRes.body.data.gstin).toBe('33AAACA1234A1Z5');
    expect(validRes.body.data.state_code).toBe('33');
    expect(validRes.body.data.state_name).toBe('Tamil Nadu');
    expect(validRes.body.data.verification_status).toBe('FORMAT_VALID');
  });

  it('4. Document Sequences: Sets prefix and padding width', async () => {
    const seqRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        prefix: 'AKM-',
        paddingWidth: 4,
        nextNumber: 1
      }
    });

    expect(seqRes.status).toBe(200);
    expect(seqRes.body.data.prefix).toBe('AKM-');
    expect(seqRes.body.data.padding_width).toBe(4);
    expect(seqRes.body.data.next_number).toBe(1);
  });

  it('5. Users Management: Invites new user with role', async () => {
    // Ensure workspace is on Growth plan so team member quota accommodates the invite
    await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { planId: 'growth', billingCycle: 'MONTHLY', idempotencyKey: 'phase2-growth-upgrade' }
    });

    const inviteRes = await request(app, 'POST', `/api/v1/companies/${companyId}/users`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        email: 'accountant@akmillets.com',
        displayName: 'Ravi (Accountant)',
        roleId: '00000000-0000-0000-0000-000000000004' // Accountant role
      }
    });

    expect(inviteRes.status).toBe(201);
    expect(inviteRes.body.data.email).toBe('accountant@akmillets.com');

    // List users
    const listRes = await request(app, 'GET', `/api/v1/companies/${companyId}/users`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some(u => u.email === 'accountant@akmillets.com')).toBe(true);
  });

  it('6. Lockout Prevention: Prevents demoting or removing the only active Owner', async () => {
    // Current owner ID is 33333333-3333-3333-3333-333333333333
    const demoteRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/users/33333333-3333-3333-3333-333333333333`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        status: 'SUSPENDED'
      }
    });

    expect(demoteRes.status).toBe(400);
    expect(demoteRes.body.error.code).toBe('OWNER_LOCKOUT_PREVENTED');

    const deleteRes = await request(app, 'DELETE', `/api/v1/companies/${companyId}/users/33333333-3333-3333-3333-333333333333`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(deleteRes.status).toBe(400);
    expect(deleteRes.body.error.code).toBe('OWNER_LOCKOUT_PREVENTED');
  });

  it('7. Dashboard Setup Status: Calculates checklist and progress percentage', async () => {
    const setupRes = await request(app, 'GET', '/api/v1/dashboard/setup-status', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(setupRes.status).toBe(200);
    expect(setupRes.body.data.checklist).toBeDefined();
    expect(setupRes.body.data.progressPercent).toBeGreaterThanOrEqual(80);
    expect(setupRes.body.data.completedCount).toBeGreaterThanOrEqual(4);
  });
});
