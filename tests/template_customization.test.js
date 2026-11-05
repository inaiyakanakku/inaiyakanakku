import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;

async function request(app, method, url, { body, headers = {} } = {}) {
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

describe('Customized Template Page, Module-Wise Listing & Categorized Merge Fields', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });

    ownerToken = loginRes.body.data.token;
  });

  afterAll(async () => {
    if (db?.close) await db.close();
  });

  it('1. Module-wise Listing: Returns templates with description and supports module filtering', async () => {
    const listRes = await request(app, 'GET', '/api/v1/templates', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toBeInstanceOf(Array);
    expect(listRes.body.data.length).toBeGreaterThan(0);

    // Each template has module_api_name and description
    listRes.body.data.forEach((tmpl) => {
      expect(tmpl).toHaveProperty('id');
      expect(tmpl).toHaveProperty('name');
      expect(tmpl).toHaveProperty('module_api_name');
      expect(tmpl).toHaveProperty('description');
    });

    // Filter by module invoices
    const invoiceFilterRes = await request(app, 'GET', '/api/v1/templates?moduleApiName=invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(invoiceFilterRes.status).toBe(200);
    invoiceFilterRes.body.data.forEach((tmpl) => {
      expect(tmpl.module_api_name).toBe('invoices');
    });
  });

  it('2. Create Template: Asks for Name, Module, and Description and persists them cleanly', async () => {
    const createPayload = {
      name: 'Custom Customer Account Statement',
      moduleApiName: 'customers',
      description: 'Monthly statement template with account balance, invoice list, and company bank details',
      documentPurpose: 'CUSTOM',
      outputFormat: 'PDF',
      pageSize: 'A4',
      orientation: 'PORTRAIT',
      contentHtml: '<div><h1>Customer Statement</h1><p>${customers.customer_name}</p></div>',
      contentCss: 'body { font-family: sans-serif; }',
    };

    const createRes = await request(app, 'POST', '/api/v1/templates', {
      body: createPayload,
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toBeDefined();
    expect(createRes.body.data.name).toBe('Custom Customer Account Statement');
    expect(createRes.body.data.module_api_name).toBe('customers');
    expect(createRes.body.data.description).toBe(
      'Monthly statement template with account balance, invoice list, and company bank details'
    );

    const templateId = createRes.body.data.id;

    // Verify GET /:id returns description
    const getRes = await request(app, 'GET', `/api/v1/templates/${templateId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.description).toBe(
      'Monthly statement template with account balance, invoice list, and company bank details'
    );

    // Verify PATCH /:id can update description
    const patchRes = await request(app, 'PATCH', `/api/v1/templates/${templateId}`, {
      body: {
        description: 'Updated statement description with customer ledger details',
      },
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.description).toBe(
      'Updated statement description with customer ledger details'
    );

    // Verify POST /:id/duplicate preserves description
    const dupRes = await request(app, 'POST', `/api/v1/templates/${templateId}/duplicate`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.description).toBe(
      'Updated statement description with customer ledger details'
    );

    // Verify POST /api/v1/templates accepts snake_case properties from editorData
    const snakeRes = await request(app, 'POST', '/api/v1/templates', {
      body: {
        name: 'Snake Case Editor Template',
        description: 'Created with snake_case fields from editorData',
        module_api_name: 'invoices',
        document_purpose: 'INVOICE',
        output_format: 'PDF',
        page_size: 'A4',
        orientation: 'PORTRAIT',
        is_default: false,
        content_html: '<div><h1>Tax Invoice</h1><p>Test content</p></div>',
        content_css: 'body { color: #333; }',
      },
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(snakeRes.status).toBe(201);
    expect(snakeRes.body.data.name).toBe('Snake Case Editor Template');
    expect(snakeRes.body.data.module_api_name).toBe('invoices');
    expect(snakeRes.body.data.content_html).toBe('<div><h1>Tax Invoice</h1><p>Test content</p></div>');

    // Verify PATCH accepts snake_case properties
    const patchSnakeRes = await request(app, 'PATCH', `/api/v1/templates/${snakeRes.body.data.id}`, {
      body: {
        content_html: '<div><h1>Tax Invoice Updated</h1></div>',
        page_size: 'A5',
      },
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(patchSnakeRes.status).toBe(200);
    expect(patchSnakeRes.body.data.content_html).toBe('<div><h1>Tax Invoice Updated</h1></div>');
    expect(patchSnakeRes.body.data.page_size).toBe('A5');
  });

  it('3. Merge Fields for Invoices: Returns Given Module, Related Module, and Global details', async () => {
    const res = await request(app, 'GET', '/api/v1/templates/merge-fields/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    const groups = res.body.data.groups;
    expect(groups).toBeInstanceOf(Array);

    // Categorized groups
    const givenGroups = groups.filter((g) => g.category === 'GIVEN_MODULE');
    const relatedGroups = groups.filter((g) => g.category === 'RELATED_MODULE');
    const globalGroups = groups.filter((g) => g.category === 'GLOBAL');

    expect(givenGroups.length).toBeGreaterThan(0);
    expect(relatedGroups.length).toBeGreaterThan(0);
    expect(globalGroups.length).toBeGreaterThan(0);

    // Given module fields for invoices: document number, subtotal, grand total, amount in words
    const givenTokens = givenGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(givenTokens).toContain('${document.document_number}');
    expect(givenTokens).toContain('${document.grand_total}');
    expect(givenTokens).toContain('${document.amount_in_words}');

    // Related module fields: customer name, repeating line items
    const relatedTokens = relatedGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(relatedTokens).toContain('${customers.customer_name}');
    expect(relatedTokens).toContain('${customers.gstin}');
    expect(relatedTokens).toContain('${lines.product_name}');
    expect(relatedTokens).toContain('${lines.line_total}');

    // Global details: company profile, current user, authorized signatures
    const globalTokens = globalGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(globalTokens).toContain('${company.legal_name}');
    expect(globalTokens).toContain('${company.gstin}');
    expect(globalTokens).toContain('${company.bank_account_no}');
    expect(globalTokens).toContain('${current_user.display_name}');
    expect(globalTokens).toContain('${signature.signer_name}');
  });

  it('4. Merge Fields for Customers: Returns Given Customer fields, Related Invoices, and Global details', async () => {
    const res = await request(app, 'GET', '/api/v1/templates/merge-fields/customers', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    const groups = res.body.data.groups;

    const givenGroups = groups.filter((g) => g.category === 'GIVEN_MODULE');
    const relatedGroups = groups.filter((g) => g.category === 'RELATED_MODULE');
    const globalGroups = groups.filter((g) => g.category === 'GLOBAL');

    expect(givenGroups.length).toBe(1);
    expect(givenGroups[0].name).toBe('Customer Details');

    const givenTokens = givenGroups[0].tokens.map((t) => t.token);
    expect(givenTokens).toContain('${customers.customer_name}');
    expect(givenTokens).toContain('${customers.gstin}');

    const relatedTokens = relatedGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(relatedTokens).toContain('${invoices.total_invoiced}');
    expect(relatedTokens).toContain('${invoices.outstanding_balance}');

    const globalTokens = globalGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(globalTokens).toContain('${company.legal_name}');
    expect(globalTokens).toContain('${current_user.display_name}');
  });

  it('5. Merge Fields for Products: Returns Given Product fields, Related Inventory, and Global details', async () => {
    const res = await request(app, 'GET', '/api/v1/templates/merge-fields/products', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    const groups = res.body.data.groups;

    const givenGroups = groups.filter((g) => g.category === 'GIVEN_MODULE');
    const relatedGroups = groups.filter((g) => g.category === 'RELATED_MODULE');
    const globalGroups = groups.filter((g) => g.category === 'GLOBAL');

    expect(givenGroups.length).toBe(1);
    expect(givenGroups[0].name).toBe('Product Details');

    const givenTokens = givenGroups[0].tokens.map((t) => t.token);
    expect(givenTokens).toContain('${products.name}');
    expect(givenTokens).toContain('${products.base_price}');

    const relatedTokens = relatedGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(relatedTokens).toContain('${inventory.stock_on_hand}');

    const globalTokens = globalGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(globalTokens).toContain('${company.legal_name}');
  });

  it('6. Module Registry: Invoices and Payments are named "Invoices" and "Payments"', async () => {
    const res = await request(app, 'GET', '/api/v1/modules', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    const modules = res.body.data;
    const invoiceMod = modules.find((m) => m.module_key === 'invoices');
    const paymentMod = modules.find((m) => m.module_key === 'payments');

    expect(invoiceMod).toBeDefined();
    expect(invoiceMod.display_name).toBe('Invoices');

    expect(paymentMod).toBeDefined();
    expect(paymentMod.display_name).toBe('Payments');
  });

  it('7. Merge Fields for Payments: Returns Given Payment fields, Related Customer & Invoice, and Global details', async () => {
    const res = await request(app, 'GET', '/api/v1/templates/merge-fields/payments', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    const groups = res.body.data.groups;

    const givenGroups = groups.filter((g) => g.category === 'GIVEN_MODULE');
    const relatedGroups = groups.filter((g) => g.category === 'RELATED_MODULE');
    const globalGroups = groups.filter((g) => g.category === 'GLOBAL');

    expect(givenGroups.length).toBe(1);
    expect(givenGroups[0].name).toBe('Payment Details');

    const givenTokens = givenGroups[0].tokens.map((t) => t.token);
    expect(givenTokens).toContain('${payments.payment_number}');
    expect(givenTokens).toContain('${payments.amount}');
    expect(givenTokens).toContain('${payments.payment_mode}');

    const relatedTokens = relatedGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(relatedTokens).toContain('${customers.name}');
    expect(relatedTokens).toContain('${invoices.invoice_number}');

    const globalTokens = globalGroups.flatMap((g) => g.tokens.map((t) => t.token));
    expect(globalTokens).toContain('${company.legal_name}');
  });
});

