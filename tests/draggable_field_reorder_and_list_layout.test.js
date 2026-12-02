import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId = '11111111-1111-1111-1111-111111111111'; // Seed company

async function request(theApp, method, url, { body, headers = {} } = {}) {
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

    theApp.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Draggable Field Reorder and LIST_VIEW Layout Integration', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // Login as owner
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: {
        email: 'admin@akmillets.com',
        password: 'Password123!',
      },
    });
    expect(loginRes.status).toBe(200);
    ownerToken = loginRes.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('allows saving and retrieving a LIST_VIEW layout with customized field sequence', async () => {
    const customFields = [
      { key: 'price', label: 'Selling Price (₹)', order: 1, visible: true, required: false },
      { key: 'sku', label: 'SKU / Barcode', order: 2, visible: true, required: true },
      { key: 'name', label: 'Product Name', order: 3, visible: true, required: true },
      { key: 'actions', label: 'Actions', order: 4, visible: true, required: true },
      { key: 'category_name', label: 'Category', order: 5, visible: false, required: false },
    ];

    const saveRes = await request(app, 'POST', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'PRODUCTS',
        layoutType: 'LIST_VIEW',
        name: 'Custom Product List View',
        fields: customFields,
        settings: { density: 'single' },
      },
    });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);
    expect(saveRes.body.data.layout_type).toBe('LIST_VIEW');
    expect(saveRes.body.data.fields.length).toBe(5);
    expect(saveRes.body.data.fields[0].key).toBe('price');
    expect(saveRes.body.data.fields[1].key).toBe('sku');

    // Fetch back the layout
    const getRes = await request(app, 'GET', '/api/v1/layouts?entityType=PRODUCTS&layoutType=LIST_VIEW', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);
    expect(getRes.body.data.is_saved).toBe(true);
    expect(getRes.body.data.layout_type).toBe('LIST_VIEW');
    expect(getRes.body.data.fields[0].key).toBe('price');
    expect(getRes.body.data.fields[4].visible).toBe(false);
  });

  it('returns is_saved: false for unsaved entity LIST_VIEW default fallback', async () => {
    const getRes = await request(app, 'GET', '/api/v1/layouts?entityType=EXPENSES&layoutType=LIST_VIEW', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);
    expect(getRes.body.data.layout_type).toBe('LIST_VIEW');
    expect(getRes.body.data.is_saved).toBe(false);
  });

  it('allows saving and retrieving LIST_VIEW for invoices entity', async () => {
    const invoiceFields = [
      { key: 'invoice_number', label: 'Invoice #', order: 1, visible: true, required: true },
      { key: 'total_amount', label: 'Amount', order: 2, visible: true, required: true },
      { key: 'customer_name', label: 'Customer', order: 3, visible: true, required: true },
      { key: 'status', label: 'Status', order: 4, visible: true, required: true },
    ];

    const saveRes = await request(app, 'POST', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'INVOICES',
        layoutType: 'LIST_VIEW',
        name: 'Invoices Table Columns',
        fields: invoiceFields,
      },
    });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);
    expect(saveRes.body.data.layout_type).toBe('LIST_VIEW');
    expect(saveRes.body.data.entity_type).toBe('INVOICES');
  });

  it('ensures V024 migration allows LIST_VIEW layout_type in check constraint', async () => {
    const checkRes = await db.query(
      `SELECT conname, pg_get_constraintdef(oid) as def 
       FROM pg_constraint 
       WHERE conrelid = 'page_layouts'::regclass AND conname = 'page_layouts_layout_type_check'`
    );
    expect(checkRes.rows.length).toBe(1);
    expect(checkRes.rows[0].def).toContain('LIST_VIEW');
  });
});
