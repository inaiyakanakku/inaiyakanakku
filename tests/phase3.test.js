import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks
const ragiLadduId = 'b1111111-1111-1111-1111-111111111111';
const varaguPakodaId = 'b2222222-2222-2222-2222-222222222222';
const adhirasamId = 'b3333333-3333-3333-3333-333333333333';
const drinkId = 'b4444444-4444-4444-4444-444444444444';
const cookiesId = 'b5555555-5555-5555-5555-555555555555';
const snacksCategoryId = 'a1111111-1111-1111-1111-111111111111';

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

describe('Phase 3 — System Modules, Products & Pricing Engine, Tasks', () => {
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

  // 1. Customers CRUD & Normalization
  it('1. Customers: Creates customer with normalized phone and prevents duplicate codes', async () => {
    const createRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerCode: 'CUST-TEST-01',
        displayName: 'Aarav Patel',
        phone: '98401 23456',
        email: 'aarav@example.com',
        customerType: 'RETAIL'
      }
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.customer_code).toBe('CUST-TEST-01');
    expect(createRes.body.data.phone).toBe('9840123456');

    // Duplicate code must be rejected
    const dupRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerCode: 'CUST-TEST-01',
        displayName: 'Duplicate Patel',
        phone: '98401 99999'
      }
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_CODE');
  });

  it('2. Customers: Lists and archives customer records', async () => {
    const listRes = await request(app, 'GET', '/api/v1/customers?search=Aarav', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
    const custId = listRes.body.data[0].id;

    // Archive
    const archiveRes = await request(app, 'DELETE', `/api/v1/customers/${custId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.status).toBe('ARCHIVED');
  });

  // 2. Vendors CRUD
  it('3. Vendors: Creates vendor with GSTIN and payment terms', async () => {
    const createRes = await request(app, 'POST', '/api/v1/vendors', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        vendorCode: 'VEND-TEST-01',
        displayName: 'Madurai Spice Mills',
        contactPerson: 'Senthil Kumar',
        phone: '94422 33445',
        email: 'spices@madurai.com',
        gstin: '33BBBBB1234B1Z2',
        paymentTerms: 'Net 30'
      }
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.vendor_code).toBe('VEND-TEST-01');
    expect(createRes.body.data.gstin).toBe('33BBBBB1234B1Z2');
  });

  // 3. Category Safe Deletion
  it('4. Categories: Blocks deletion when products are linked, allows deleting empty category', async () => {
    // Attempt to delete snacks category which has seeded products
    const delInUse = await request(app, 'DELETE', `/api/v1/products/categories/${snacksCategoryId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(delInUse.status).toBe(400);
    expect(delInUse.body.error.code).toBe('CATEGORY_HAS_PRODUCTS');

    // Create a temporary empty category
    const createCat = await request(app, 'POST', '/api/v1/products/categories', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { name: 'Temporary Empty Category', measurementType: 'WEIGHT' }
    });
    expect(createCat.status).toBe(201);
    const tempCatId = createCat.body.data.id;

    // Delete empty category succeeds
    const delEmpty = await request(app, 'DELETE', `/api/v1/products/categories/${tempCatId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(delEmpty.status).toBe(200);
  });

  // 4. Counter Pricing Engine Regression Formulas
  it('5. Pricing Engine: Fixed pack mode: 2 × 150g Ragi Laddu (@ ₹95) + 1 × 150g Varagu Pakoda (@ ₹100) = ₹290', async () => {
    // 2 x 150g Ragi Laddu
    const res1 = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: ragiLadduId, optionCode: '150G', count: 2 }
    });
    expect(res1.status).toBe(200);
    expect(res1.body.data.unitPrice).toBe(95);
    expect(res1.body.data.totalAmount).toBe(190);

    // 1 x 150g Varagu Pakoda
    const res2 = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: varaguPakodaId, optionCode: '150G', count: 1 }
    });
    expect(res2.status).toBe(200);
    expect(res2.body.data.unitPrice).toBe(100);
    expect(res2.body.data.totalAmount).toBe(100);

    // Combined cart sum
    expect(res1.body.data.totalAmount + res2.body.data.totalAmount).toBe(290);
  });

  it('6. Pricing Engine: Thinai Adhirasam 250g @ ₹650/kg = ₹162.50', async () => {
    const res = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: adhirasamId, weightGrams: 250, count: 1 }
    });
    expect(res.status).toBe(200);
    expect(res.body.data.totalAmount).toBe(162.50);
  });

  it('7. Pricing Engine: Ragi Laddu 300g × 2 @ ₹700/kg = ₹420.00', async () => {
    const res = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: ragiLadduId, weightGrams: 300, count: 2 }
    });
    expect(res.status).toBe(200);
    expect(res.body.data.totalAmount).toBe(420.00);
  });

  it('8. Pricing Engine: Volume explicit sizes: 500ml Spiced Drink = ₹50.00', async () => {
    const res = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: drinkId, optionCode: '500ML', count: 1 }
    });
    expect(res.status).toBe(200);
    expect(res.body.data.totalAmount).toBe(50.00);
  });

  it('9. Pricing Engine: Quantity unit rate: 4 × Cookies @ ₹15 = ₹60.00', async () => {
    const res = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: cookiesId, count: 4 }
    });
    expect(res.status).toBe(200);
    expect(res.body.data.totalAmount).toBe(60.00);
  });

  it('10. Pricing Engine: Rejects UNAVAILABLE or ARCHIVED items from being billed', async () => {
    // Set Cookies to UNAVAILABLE
    const statusRes = await request(app, 'PATCH', `/api/v1/products/${cookiesId}/status`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { saleStatus: 'UNAVAILABLE' }
    });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.sale_status).toBe('UNAVAILABLE');

    // Attempt calculate-price on UNAVAILABLE item
    const calcRes = await request(app, 'POST', '/api/v1/products/calculate-price', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { productId: cookiesId, count: 2 }
    });
    expect(calcRes.status).toBe(400);
    expect(calcRes.body.error.code).toBe('PRODUCT_UNAVAILABLE');

    // Restore to AVAILABLE
    await request(app, 'PATCH', `/api/v1/products/${cookiesId}/status`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { saleStatus: 'AVAILABLE' }
    });
  });

  // 5. Tasks & Collaboration
  it('11. Tasks: Rejects assigning task to non-member, allows assigning to company member', async () => {
    // Non-existent or outside user UUID
    const nonMemberId = '99999999-9999-9999-9999-999999999999';
    const failRes = await request(app, 'POST', '/api/v1/tasks', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        title: 'Unauthorized Task Assignment',
        assignedTo: nonMemberId
      }
    });
    expect(failRes.status).toBe(400);
    expect(failRes.body.error.code).toBe('CROSS_TENANT_ASSIGNMENT');

    // Valid member: '44444444-4444-4444-4444-444444444444' (Manager)
    const validRes = await request(app, 'POST', '/api/v1/tasks', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        title: 'Clean and sanitize packaging counter',
        priority: 'MEDIUM',
        assignedTo: '44444444-4444-4444-4444-444444444444',
        dueDate: '2026-10-30'
      }
    });
    expect(validRes.status).toBe(201);
    expect(validRes.body.data.title).toBe('Clean and sanitize packaging counter');
    const taskId = validRes.body.data.id;

    // Add comment
    const commentRes = await request(app, 'POST', `/api/v1/tasks/${taskId}/comments`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { commentText: 'Completed morning sanitation checklist.' }
    });
    expect(commentRes.status).toBe(201);
    expect(commentRes.body.data.comment_text).toBe('Completed morning sanitation checklist.');

    // Complete task
    const completeRes = await request(app, 'PATCH', `/api/v1/tasks/${taskId}/complete`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data.status).toBe('COMPLETED');
    expect(completeRes.body.data.completed_at).toBeDefined();
  });
});
