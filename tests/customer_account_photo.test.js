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

describe('Photo Field Support for Customers and Accounts', () => {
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

  it('1. creates a customer with photo (imageUrl) via POST /api/v1/customers', async () => {
    const samplePhoto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

    const createRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Ratan Tata Enterprises',
        phone: '9840199999',
        customerType: 'WHOLESALE',
        imageUrl: samplePhoto,
        billingAddressLine1: 'No 45 Cathedral Road',
        billingPincode: '600086',
        billingCity: 'Chennai',
        billingState: 'Tamil Nadu',
      },
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toBeDefined();
    expect(createRes.body.data.display_name).toBe('Ratan Tata Enterprises');
    expect(createRes.body.data.image_url).toBe(samplePhoto);

    // Verify it is returned in GET /api/v1/customers
    const listRes = await request(app, 'GET', '/api/v1/customers?search=Ratan', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThan(0);
    const found = listRes.body.data.find(c => c.id === createRes.body.data.id);
    expect(found).toBeDefined();
    expect(found.image_url).toBe(samplePhoto);
  });

  it('2. updates customer photo via PATCH /api/v1/customers/:id', async () => {
    // Create customer first
    const createRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Sundar Store',
        phone: '9840288888',
        customerType: 'RETAIL',
      },
    });
    expect(createRes.status).toBe(201);
    const custId = createRes.body.data.id;
    expect(createRes.body.data.image_url).toBeNull();

    // Now update photo
    const updatedPhotoUrl = 'https://images.unsplash.com/photo-customer-avatar.jpg';
    const patchRes = await request(app, 'PATCH', `/api/v1/customers/${custId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        imageUrl: updatedPhotoUrl,
      },
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.image_url).toBe(updatedPhotoUrl);
  });

  it('3. creates a ledger account with photo / logo via POST /api/v1/accounts', async () => {
    const bankLogo = 'https://example.com/hdfc-bank-logo.png';
    const accCode = `ACC-${Date.now().toString().slice(-4)}`;

    const createRes = await request(app, 'POST', '/api/v1/accounts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        accountCode: accCode,
        accountName: 'HDFC Current Operating Account',
        accountType: 'ASSET',
        classification: 'BANK',
        initialBalance: 250000,
        imageUrl: bankLogo,
      },
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toBeDefined();
    expect(createRes.body.data.account_code).toBe(accCode);
    expect(createRes.body.data.image_url).toBe(bankLogo);

    // Verify it is returned in GET /api/v1/accounts
    const listRes = await request(app, 'GET', '/api/v1/accounts?type=ASSET', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(listRes.status).toBe(200);
    const found = listRes.body.data.find(a => a.id === createRes.body.data.id);
    expect(found).toBeDefined();
    expect(found.image_url).toBe(bankLogo);
  });

  it('4. updates ledger account photo via PATCH /api/v1/accounts/:id', async () => {
    const accCode = `ACC-${Date.now().toString().slice(-4)}`;
    const createRes = await request(app, 'POST', '/api/v1/accounts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        accountCode: accCode,
        accountName: 'ICICI Petty Cash Account',
        accountType: 'ASSET',
        classification: 'CASH',
        initialBalance: 15000,
      },
    });
    expect(createRes.status).toBe(201);
    const accId = createRes.body.data.id;
    expect(createRes.body.data.image_url).toBeNull();

    // Update photo
    const newLogo = 'https://example.com/icici-logo.png';
    const patchRes = await request(app, 'PATCH', `/api/v1/accounts/${accId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        imageUrl: newLogo,
        accountName: 'ICICI Main Branch Vault',
      },
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.image_url).toBe(newLogo);
    expect(patchRes.body.data.account_name).toBe('ICICI Main Branch Vault');
  });
});

