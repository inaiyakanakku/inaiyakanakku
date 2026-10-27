import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  evaluateFilenameFormula,
  DEFAULT_FORMULA,
} from '../src/lib/filenameFormula.js';

let db;
let app;
let token;
let companyId;
let testInvoiceId;
let testInvoiceNumber;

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

describe('Invoice Preview and Download Options API Flow', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // Login with seeded admin
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;

    // Create an invoice with items
    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        customerName: 'Swayam Organic Store',
        placeOfSupply: '33-Tamil Nadu',
        items: [
          {
            name: 'Kozhukattai White 100g',
            hsn: '1904',
            quantity: 62,
            unitPrice: 12.0,
            unit: 'PCS',
            taxRate: 5,
          },
        ],
      },
    });

    expect(invRes.status).toBe(201);
    testInvoiceId = invRes.body.data.id;
    testInvoiceNumber = invRes.body.data.invoice_number;
  });

  it('1. GET /api/v1/invoices/:id returns full line items and snapshot for preview', async () => {
    const res = await request(app, 'GET', `/api/v1/invoices/${testInvoiceId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(testInvoiceId);
    expect(res.body.data.invoice_number).toBe(testInvoiceNumber);
    expect(res.body.data.items).toBeDefined();

    const items = typeof res.body.data.items === 'string'
      ? JSON.parse(res.body.data.items)
      : res.body.data.items;
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].productName).toBe('Kozhukattai White 100g');
  });

  it('2. POST /api/v1/documents/generate handles case-insensitive moduleApiName and returns download URL', async () => {
    const filename = `INVOICE_${testInvoiceNumber}`;
    const res = await request(app, 'POST', '/api/v1/documents/generate', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        moduleApiName: 'INVOICES', // uppercase test
        entityId: testInvoiceId,
        documentNumber: testInvoiceNumber,
        filename,
        data: {
          document: {
            copy_title: 'ORIGINAL FOR RECIPIENT',
          },
        },
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.downloadUrl).toBeDefined();
    expect(res.body.data.documentNumber).toBe(testInvoiceNumber);
  });

  it('3. Successfully generates documents for all 4 copy types (Customer, Transporter, Supplier, Delivery Challan)', async () => {
    const copyTypes = [
      { id: 'Customer', subtitle: 'ORIGINAL FOR RECIPIENT' },
      { id: 'Transport', subtitle: 'DUPLICATE FOR TRANSPORTER' },
      { id: 'Supplier', subtitle: 'TRIPLICATE FOR SUPPLIER' },
      { id: 'Delivery Challan', subtitle: 'DELIVERY CHALLAN' },
    ];

    for (const copy of copyTypes) {
      const filename = `INVOICE_${testInvoiceNumber}_${copy.id}`;
      const res = await request(app, 'POST', '/api/v1/documents/generate', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          moduleApiName: 'invoices',
          entityId: testInvoiceId,
          documentNumber: testInvoiceNumber,
          filename,
          data: {
            document: {
              copy_title: copy.subtitle,
            },
          },
        },
      });

      expect(res.status).toBe(201);
      expect(res.body.data.downloadUrl).toBeDefined();
    }
  });

  it('4. Resolves filename formula correctly with copyType for each download option', () => {
    const context = {
      invoiceNumber: 'INV-2026-0042',
      customerName: 'Swayam Organic',
      companyName: 'AK Enterprises',
      issueDate: '2026-10-26T00:00:00.000Z',
      dueDate: '2026-10-26T00:00:00.000Z',
      grandTotal: '744.00',
      docType: 'Transport',
    };

    const formula = '{invoice_number}_{customer_name}_{doc_type}';
    const resolved = evaluateFilenameFormula(formula, context, 'YYYY-MM-DD');
    expect(resolved).toContain('INV-2026-0042');
    expect(resolved).toContain('Swayam Organic');
    expect(resolved).toContain('Transport');
  });
});
