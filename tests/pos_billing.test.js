import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111';

async function request(appInstance, method, url, { body, headers = {} } = {}) {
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

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      end(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
    };

    try {
      appInstance.handle(req, res, (err) => {
        if (err) reject(err);
        else resolve({ status: 404, headers: responseHeaders, body: null });
      });
    } catch (e) {
      reject(e);
    }
  });
}

describe('POS Billing Terminal & Company Settings On/Off Toggle', () => {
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

  it('defaults pos_billing_enabled to true and persists company On/Off toggle via /settings', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    const initialRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(initialRes.status).toBe(200);
    expect(initialRes.body.data.pos_billing_enabled).toBe(true);

    const turnOffRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: { pos_billing_enabled: false },
    });
    expect(turnOffRes.status).toBe(200);
    expect(turnOffRes.body.data.pos_billing_enabled).toBe(false);

    const afterOffRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(afterOffRes.status).toBe(200);
    expect(afterOffRes.body.data.pos_billing_enabled).toBe(false);

    const turnOnRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: { pos_billing_enabled: true },
    });
    expect(turnOnRes.status).toBe(200);
    expect(turnOnRes.body.data.pos_billing_enabled).toBe(true);
  });

  it('creates an immediately settled PAID POS invoice with Walk-in Customer, discount, and GST breakdown', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    const posSale = await request(app, 'POST', '/api/v1/invoices', {
      headers: authHeaders,
      body: {
        customerName: 'Walk-in Customer',
        placeOfSupply: '33-Tamil Nadu',
        status: 'PAID',
        amountPaid: 148,
        paymentMode: 'UPI',
        extraDiscount: 10,
        roundOff: true,
        items: [
          {
            productName: 'Adhirasam 250g',
            quantity: 1,
            unitPrice: 165,
            discountPercent: 10,
            taxPercent: 5,
            isTaxInclusive: true,
          },
        ],
      },
    });

    expect(posSale.status).toBe(201);
    const inv = posSale.body.data;
    expect(inv.status).toBe('PAID');
    expect(inv.customer_name).toBe('Walk-in Customer');
    expect(inv.payment_mode).toBe('UPI');
    expect(Number(inv.discount_total)).toBe(26.5);
    expect(Number(inv.balance_due)).toBe(0);
  });
});
