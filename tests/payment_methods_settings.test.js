import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let token;
let companyId;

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
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Payment Methods Configuration & Invoice Creation', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // 1. Login
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });

    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  describe('Company Settings API - Payment Methods', () => {
    it('returns standard default payment methods (Bank, Cash pay, UPI) on initial GET', async () => {
      const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(getRes.status).toBe(200);
      expect(Array.isArray(getRes.body.data.payment_methods)).toBe(true);

      const methods = getRes.body.data.payment_methods;
      expect(methods.length).toBe(3);
      expect(methods.map((m) => m.name)).toEqual(['Bank', 'Cash pay', 'UPI']);
      expect(methods[0].type).toBe('BANK');
      expect(methods[0].is_default).toBe(true);
      expect(methods[1].type).toBe('CASH');
      expect(methods[2].type).toBe('UPI');
    });

    it('saves custom payment methods via PUT /api/v1/companies/:id/settings', async () => {
      const updatedMethods = [
        { id: 'bank', name: 'Bank Transfer', type: 'BANK', enabled: true, is_default: false, details: 'HDFC Current A/C' },
        { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: true, is_default: true, details: 'Cash on counter' },
        { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: 'akmillet@okhdfcbank' },
        { id: 'card-1', name: 'Credit Card', type: 'CARD', enabled: true, is_default: false, details: 'PineLabs POS' },
      ];

      const putRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: { payment_methods: updatedMethods },
      });

      expect(putRes.status).toBe(200);
      expect(putRes.body.data.payment_methods).toHaveLength(4);
      expect(putRes.body.data.payment_methods.find((m) => m.name === 'Credit Card')).toBeDefined();
      expect(putRes.body.data.payment_methods.find((m) => m.name === 'Cash pay')?.is_default).toBe(true);

      // Verify persistence via GET
      const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.payment_methods).toHaveLength(4);
      expect(getRes.body.data.payment_methods[3].name).toBe('Credit Card');
    });

    it('saves toggled and updated methods via PATCH /api/v1/companies/:id/settings', async () => {
      const patchMethods = [
        { id: 'bank', name: 'Bank', type: 'BANK', enabled: true, is_default: true, details: '' },
        { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: false, is_default: false, details: '' },
        { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: '' },
      ];

      const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: { payment_methods: patchMethods },
      });

      expect(patchRes.status).toBe(200);
      const cashMethod = patchRes.body.data.payment_methods.find((m) => m.name === 'Cash pay');
      expect(cashMethod?.enabled).toBe(false);
    });
  });

  describe('Invoice Creation with Configured Payment Method', () => {
    it('creates an invoice with paymentMode: "Cash pay" and upfront settlement cleanly without DB constraint errors', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Swayam Retail',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Organic Millet Flakes 500g',
              quantity: 2,
              unitPrice: 100,
              discountPercent: 0,
              taxPercent: 5,
            },
          ],
          paymentMode: 'Cash pay',
          amountPaid: 210,
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data).toBeDefined();
      expect(createRes.body.data.payment_mode).toBe('Cash pay');
      expect(Number(createRes.body.data.amount_paid)).toBe(210);

      // Verify the payment record was created with normalized type 'CASH'
      const payListRes = await request(app, 'GET', '/api/v1/payments', {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(payListRes.status).toBe(200);
      const payments = Array.isArray(payListRes.body.data) ? payListRes.body.data : [];
      const matchingPay = payments.find(
        (p) => p.invoice_number === createRes.body.data.invoice_number
      );
      expect(matchingPay).toBeDefined();
      expect(matchingPay.payment_method).toBe('CASH');
    });

    it('creates an invoice with paymentMode: "Bank" and upfront settlement cleanly', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Anand Stores',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Ragi Murukku Crisps 200g',
              quantity: 5,
              unitPrice: 60,
              discountPercent: 5,
              taxPercent: 5,
            },
          ],
          paymentMode: 'Bank',
          amountPaid: 299.25,
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.payment_mode).toBe('Bank');

      // Verify payment was recorded with normalized method 'BANK_TRANSFER'
      const payListRes = await request(app, 'GET', '/api/v1/payments', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payments = Array.isArray(payListRes.body.data) ? payListRes.body.data : [];
      const matchingPay = payments.find(
        (p) => p.invoice_number === createRes.body.data.invoice_number
      );
      expect(matchingPay).toBeDefined();
      expect(matchingPay.payment_method).toBe('BANK_TRANSFER');
    });

    it('creates an invoice with paymentMode: "UPI" without upfront payment', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Kaveri Traders',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Millet Cookies',
              quantity: 1,
              unitPrice: 150,
              discountPercent: 0,
              taxPercent: 5,
            },
          ],
          paymentMode: 'UPI',
          amountPaid: 0,
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.payment_mode).toBe('UPI');
      expect(Number(createRes.body.data.amount_paid)).toBe(0);
      expect(Number(createRes.body.data.balance_due)).toBe(158);
    });
  });
});
