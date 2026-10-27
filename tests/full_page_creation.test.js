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

describe('Full-Page Creation & Database Field Integrity', () => {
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

  it('1. POST /api/v1/invoices creates full invoice with items, headers, bank, and signature', async () => {
    const payload = {
      customerName: 'Ratan TATA',
      invoiceType: 'Regular',
      invoiceNumberSequence: '1',
      issueDate: '2026-10-25',
      dueDate: '2026-11-10',
      reference: 'PO-9921',
      customHeaders: {
        'Vehicle No': 'TN 59 AB 1234',
        'Sales Person': 'Sundar',
      },
      items: [
        {
          productName: 'Thinai Adhirasam 250g',
          hsnSac: '1905',
          quantity: 2,
          unit: 'BOX',
          unitPrice: 165,
          taxPercent: 5,
          discountPercent: 0,
          total: 330,
        },
      ],
      subtotal: 330,
      taxTotal: 16.5,
      extraDiscount: 0,
      roundOff: 0.5,
      grandTotal: 347,
      amountPaid: 347,
      bankName: 'Indian Bank (788368647)',
      paymentMode: 'UPI',
      signatureName: 'Karunakaran S',
      notes: 'Thank you for your business.',
      termsConditions: 'Goods once sold cannot be returned.',
    };

    const res = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: payload,
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.customer_name).toBe('Ratan TATA');
    expect(res.body.data.bank_name).toBe('Indian Bank (788368647)');
    expect(res.body.data.payment_mode).toBe('UPI');
    expect(res.body.data.status).toBe('PAID');
    expect(Number(res.body.data.balance_due)).toBe(0);
  });

  it('2. POST /api/v1/customers creates customer with billing and shipping address', async () => {
    const payload = {
      customerCode: 'CUST-FULL-01',
      displayName: 'Aditi Sweets & Bakers',
      legalName: 'Aditi Foodworks Private Limited',
      phone: '9840198401',
      email: 'aditi@example.com',
      customerType: 'WHOLESALE',
      gstin: '33AABCA1234A1Z5',
      billingAddress: '42 South Veli Street, Madurai, TN - 625001',
      shippingAddress: '42 South Veli Street, Madurai, TN - 625001',
      notes: 'Credit limit 15 days.',
    };

    const res = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: payload,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.display_name).toBe('Aditi Sweets & Bakers');
    expect(res.body.data.gstin).toBe('33AABCA1234A1Z5');
    expect(res.body.data.customer_type).toBe('WHOLESALE');
  });

  it('3. POST /api/v1/products creates product matching Item Creator fields', async () => {
    const payload = {
      name: 'Varagu Ribbon Pakoda 200g',
      description: 'Crispy cold-pressed groundnut oil millet snack',
      sku: 'SKU-VAR-RIB-200',
      hsnSac: '2106',
      measurementType: 'QUANTITY',
      saleStatus: 'AVAILABLE',
      taxRate: 5.0,
      pricingProfile: {
        sellingMode: 'UNIT_RATE',
        unitRate: 140.0,
        unitLabel: 'PAC',
      },
      salesOptions: [],
    };

    const res = await request(app, 'POST', '/api/v1/products', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: payload,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Varagu Ribbon Pakoda 200g');
    expect(res.body.data.sku).toBe('SKU-VAR-RIB-200');
    expect(res.body.data.hsn_sac).toBe('2106');
  });

  it('4. POST /api/v1/invoices handles discounted items when discount is applied to all items', async () => {
    // 2 items @ 200 each = 400. 10% discount = 40. Subtotal = 360. 5% tax = 18. Grand total = 378
    const payload = {
      customerName: 'Bulk Discount Customer',
      invoiceType: 'Regular',
      invoiceNumberSequence: '2',
      issueDate: '2026-10-25',
      dueDate: '2026-11-10',
      items: [
        {
          productName: 'Kambu Laddoo 250g',
          hsnSac: '1905',
          quantity: 2,
          unit: 'BOX',
          unitPrice: 200,
          taxPercent: 5,
          discountPercent: 10,
          total: 360,
        },
      ],
      subtotal: 360,
      taxTotal: 18,
      extraDiscount: 0,
      roundOff: 0,
      grandTotal: 378,
      amountPaid: 0,
    };

    const res = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: payload,
    });

    expect(res.status).toBe(201);
    expect(Number(res.body.data.grand_total)).toBe(378);
    expect(Number(res.body.data.subtotal)).toBe(360);
  });

  it('5. PUT /api/v1/products/:id updates product master record with name, price, tax rate, and HSN', async () => {
    // 1. Create a product first
    const createRes = await request(app, 'POST', '/api/v1/products', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Initial Millet Cookies',
        sku: 'SKU-INIT-01',
        hsnSac: '1904',
        measurementType: 'QUANTITY',
        taxRate: 5,
        pricingProfile: {
          unitRate: 150,
          unitLabel: 'BOX',
        },
      },
    });
    expect(createRes.status).toBe(201);
    const prodId = createRes.body.data.id;

    // 2. Update the product via PUT
    const updateRes = await request(app, 'PUT', `/api/v1/products/${prodId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Organic Millet Cookies Premium 250g',
        sellingPrice: 175,
        taxPercent: 12,
        unit: 'PAC',
        hsnSac: '1905',
        sku: 'SKU-PREM-01',
        description: 'Crispy millet cookies enriched with almond and cardamom',
      },
    });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.data.name).toBe('Organic Millet Cookies Premium 250g');
    expect(updateRes.body.data.sku).toBe('SKU-PREM-01');
    expect(updateRes.body.data.hsn_sac).toBe('1905');
    expect(Number(updateRes.body.data.selling_price)).toBe(175);
    expect(Number(updateRes.body.data.tax_rate)).toBe(12);
  });

  it('6. GET and PUT /api/v1/companies/:companyId/settings configures default_customer_mode', async () => {
    const meRes = await request(app, 'GET', '/api/v1/me', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const targetCompanyId = meRes.body.data.activeCompany.id;

    // 1. Initial get should default to EMPTY
    const getRes = await request(app, 'GET', `/api/v1/companies/${targetCompanyId}/settings`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.default_customer_mode).toBe('EMPTY');

    // 2. Update to COUNTER_LOGIN
    const putRes = await request(app, 'PUT', `/api/v1/companies/${targetCompanyId}/settings`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { default_customer_mode: 'COUNTER_LOGIN' },
    });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.default_customer_mode).toBe('COUNTER_LOGIN');

    // 3. Verify get returns COUNTER_LOGIN
    const verifyRes = await request(app, 'GET', `/api/v1/companies/${targetCompanyId}/settings`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.default_customer_mode).toBe('COUNTER_LOGIN');

    // 4. Reset back to EMPTY
    await request(app, 'PUT', `/api/v1/companies/${targetCompanyId}/settings`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { default_customer_mode: 'EMPTY' },
    });
  });

  it('7. GET /api/v1/products?frequent=true lists products sorted by billing frequency', async () => {
    const res = await request(app, 'GET', '/api/v1/products?frequent=true', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    // Highest billing frequency should be first
    const frequencies = res.body.data.map((p) => Number(p.billing_frequency || 0));
    for (let i = 0; i < frequencies.length - 1; i++) {
      expect(frequencies[i]).toBeGreaterThanOrEqual(frequencies[i + 1]);
    }
  });
});
