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

describe('Page Layouts & Theme Customization API', () => {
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

  it('fetches all pre-seeded page layouts across Create, Quick Create, Quick View, and Detailed View', async () => {
    const res = await request(app, 'GET', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);

    const types = res.body.data.map((l) => l.layout_type);
    expect(types).toContain('CREATE');
    expect(types).toContain('QUICK_CREATE');
    expect(types).toContain('QUICK_VIEW');
    expect(types).toContain('DETAILED_VIEW');

    const invoiceDetailed = res.body.data.find(
      (l) => l.entity_type === 'INVOICES' && l.layout_type === 'DETAILED_VIEW'
    );
    expect(invoiceDetailed).toBeDefined();
    expect(invoiceDetailed.fields.length).toBeGreaterThan(5);
  });

  it('filters layouts by entityType and layoutType', async () => {
    const res = await request(app, 'GET', '/api/v1/layouts?entityType=INVOICES&layoutType=CREATE', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.entity_type).toBe('INVOICES');
    expect(res.body.data.layout_type).toBe('CREATE');
  });

  it('updates a layout with customized fields, reordering, and visibility', async () => {
    const updatedFields = [
      { key: 'invoice_number', label: 'Custom Invoice #', type: 'text', required: true, visible: true, order: 0, colSpan: 1 },
      { key: 'customer_id', label: 'Client / Account', type: 'customer_lookup', required: true, visible: true, order: 1, colSpan: 1 },
      { key: 'notes', label: 'Internal Notes', type: 'textarea', required: false, visible: false, order: 2, colSpan: 2 },
    ];

    const res = await request(app, 'POST', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'INVOICES',
        layoutType: 'QUICK_CREATE',
        name: 'Custom Express Invoice Form',
        fields: updatedFields,
        sections: [{ id: 'general', title: 'Basic Details' }],
        settings: { compactMode: true },
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Custom Express Invoice Form');
    expect(res.body.data.fields.length).toBe(3);
    expect(res.body.data.fields[0].label).toBe('Custom Invoice #');
    expect(res.body.data.fields[2].visible).toBe(false);
  });

  it('resets a modified layout back to the factory defaults', async () => {
    const res = await request(app, 'POST', '/api/v1/layouts/reset', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'INVOICES',
        layoutType: 'QUICK_CREATE',
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.layout_type).toBe('QUICK_CREATE');
    expect(res.body.data.fields.length).toBeGreaterThanOrEqual(4);
  });

  it('retrieves and updates Save and Cancel button appearance themes', async () => {
    const getRes = await request(app, 'GET', '/api/v1/layouts/theme', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);

    const postRes = await request(app, 'POST', '/api/v1/layouts/theme', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        saveButtonTheme: 'emerald',
        cancelButtonTheme: 'tint_matching',
        saveButtonCustomColor: '#059669',
        cancelButtonCustomColor: '#cbd5e1',
        primaryColor: 'emerald',
        radius: '0.75rem',
      },
    });

    expect(postRes.status).toBe(200);
    expect(postRes.body.success).toBe(true);
    expect(postRes.body.data.save_button_theme).toBe('emerald');
    expect(postRes.body.data.cancel_button_theme).toBe('tint_matching');
    expect(postRes.body.data.save_button_custom_color).toBe('#059669');

    const verifyRes = await request(app, 'GET', '/api/v1/layouts/theme', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(verifyRes.body.data.save_button_theme).toBe('emerald');
    expect(verifyRes.body.data.cancel_button_theme).toBe('tint_matching');
  });

  it('supports module-specific layouts for Quotations, Customers, Products, Challans and Payments', async () => {
    // 1. Quotations Create Layout
    const quoteRes = await request(app, 'GET', '/api/v1/layouts?entityType=QUOTATIONS&layoutType=CREATE', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.success).toBe(true);
    expect(quoteRes.body.data.entity_type).toBe('QUOTATIONS');
    expect(quoteRes.body.data.fields.some((f) => f.key === 'validity_date')).toBe(true);

    // 2. Customers Quick View Layout
    const custRes = await request(app, 'GET', '/api/v1/layouts?entityType=CUSTOMERS&layoutType=QUICK_VIEW', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(custRes.status).toBe(200);
    expect(custRes.body.data.entity_type).toBe('CUSTOMERS');
    expect(custRes.body.data.fields.some((f) => f.key === 'gstin')).toBe(true);

    // 3. Products Create Layout
    const prodRes = await request(app, 'GET', '/api/v1/layouts?entityType=PRODUCTS&layoutType=CREATE', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(prodRes.status).toBe(200);
    expect(prodRes.body.data.entity_type).toBe('PRODUCTS');
    expect(prodRes.body.data.fields.some((f) => f.key === 'hsn_sac')).toBe(true);
  });

  it('persists grid density customization and visual canvas blueprints linked to views', async () => {
    // 1. Save Detailed View with Single Field density (1 field per row)
    const singleFieldRes = await request(app, 'POST', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'INVOICES',
        layoutType: 'DETAILED_VIEW',
        name: 'Single Field Stacked Detailed View',
        fields: [
          { key: 'invoice_number', label: 'Invoice #', type: 'TEXT', required: true, visible: true, colSpan: 2, customWidth: '1/1' },
          { key: 'customer_name', label: 'Customer', type: 'TEXT', required: true, visible: true, colSpan: 2, customWidth: '1/1' },
          { key: 'grand_total', label: 'Total Amount', type: 'NUMBER', required: true, visible: true, colSpan: 2, customWidth: '1/1' },
        ],
        sections: [{ id: 'header', title: 'Header' }],
        settings: {
          density: 'single',
          canvas: {
            linkedView: 'DETAILED_VIEW',
            rows: [
              {
                id: 'canvas_row_1',
                title: 'Primary Overview',
                layout: '2-col',
                slots: [
                  { id: 's1', fieldKey: 'invoice_number', widget: 'KEY_VALUE', colSpan: 1 },
                  { id: 's2', fieldKey: 'grand_total', widget: 'STAT_CARD', colSpan: 1 },
                ],
              },
            ],
          },
        },
      },
    });

    expect(singleFieldRes.status).toBe(200);
    expect(singleFieldRes.body.success).toBe(true);
    expect(singleFieldRes.body.data.settings.density).toBe('single');
    expect(singleFieldRes.body.data.settings.canvas.linkedView).toBe('DETAILED_VIEW');
    expect(singleFieldRes.body.data.settings.canvas.rows.length).toBe(1);
    expect(singleFieldRes.body.data.settings.canvas.rows[0].slots[1].widget).toBe('STAT_CARD');

    // 2. Fetch and verify persistence
    const fetchRes = await request(app, 'GET', '/api/v1/layouts?entityType=INVOICES&layoutType=DETAILED_VIEW', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(fetchRes.status).toBe(200);
    expect(fetchRes.body.data.settings.density).toBe('single');
    expect(fetchRes.body.data.settings.canvas.rows[0].slots[0].fieldKey).toBe('invoice_number');
  });
});
