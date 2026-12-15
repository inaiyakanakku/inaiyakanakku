import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import fs from 'fs';
import path from 'path';

let db: any;
let app: any;
let ownerToken: string;

async function request(appInstance: any, method: string, url: string, { body, headers = {} }: { body?: any; headers?: any } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req: any = {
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
  const responseHeaders: Record<string, string> = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: string) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    appInstance.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Edit Invoice Full Page Flow', () => {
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

  it('InvoicesView renders CreateInvoiceView in Edit Mode and removes the old 3-field modal', () => {
    const invoicesViewPath = path.resolve(__dirname, '../src/components/views/InvoicesView.tsx');
    const invoicesViewCode = fs.readFileSync(invoicesViewPath, 'utf8');

    // Verify CreateInvoiceView is rendered with initialInvoice when editing
    expect(invoicesViewCode).toContain('if (editingInvoice) {');
    expect(invoicesViewCode).toContain('<CreateInvoiceView');
    expect(invoicesViewCode).toContain('initialInvoice={editingInvoice}');

    // Verify the old 3-field modal is removed
    expect(invoicesViewCode).not.toContain('Internal Notes & Remarks');
    expect(invoicesViewCode).not.toContain('handleSaveInvoiceEdit');
  });

  it('CreateInvoiceView supports initialInvoice prop and edit mode submission', () => {
    const createInvoicePath = path.resolve(__dirname, '../src/components/views/CreateInvoiceView.tsx');
    const createInvoiceCode = fs.readFileSync(createInvoicePath, 'utf8');

    expect(createInvoiceCode).toContain('initialInvoice?: any;');
    expect(createInvoiceCode).toContain('const isEditMode = Boolean(initialInvoice);');
    expect(createInvoiceCode).toContain("isEditMode ? 'Edit Invoice' : 'Create Invoice'");
    expect(createInvoiceCode).toContain("isEditMode ? 'Update Invoice \\u2192' : 'Save Invoice \\u2192'");
    expect(createInvoiceCode).toContain("const url = isEditMode ? `/api/v1/invoices/${initialInvoice.id}` : '/api/v1/invoices';");
    expect(createInvoiceCode).toContain("const method = isEditMode ? 'PUT' : 'POST';");
    expect(createInvoiceCode).toContain('issueDate: invoiceDate,');
  });

  it('PUT /api/v1/invoices/:id performs full invoice editing with recalculations', async () => {
    // 1. Create initial invoice
    const createRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Original Customer',
        placeOfSupply: '33-Tamil Nadu',
        issueDate: '2026-11-20',
        dueDate: '2026-12-01',
        paymentMode: 'Bank',
        items: [
          { productName: 'Initial Item A', quantity: 2, unitPrice: 100, taxPercent: 0, discountPercent: 0, total: 200 },
        ],
        notes: 'Initial notes',
      },
    });

    expect(createRes.status).toBe(201);
    const created = createRes.body.data;
    const invId = created.id;
    expect(Number(created.grand_total)).toBe(200);
    expect(new Date(created.issue_date).toISOString().slice(0, 10)).toBe('2026-11-20');

    // 2. Full Edit via PUT /api/v1/invoices/:id
    const updateRes = await request(app, 'PUT', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Updated Customer Name',
        placeOfSupply: '33-Tamil Nadu',
        issueDate: '2026-12-10',
        dueDate: '2026-12-15',
        paymentMode: 'UPI',
        items: [
          { productName: 'Thinai Adhirasam 250g', quantity: 5, unitPrice: 165, taxPercent: 0, discountPercent: 22, total: 643.5 },
          { productName: 'Varagu Ribbon Pakoda 150g', quantity: 2, unitPrice: 95, taxPercent: 0, discountPercent: 22, total: 148.2 },
        ],
        notes: 'Updated operational notes from full editor',
        termsConditions: 'Updated terms and conditions',
      },
    });

    expect(updateRes.status).toBe(200);
    const updated = updateRes.body.data;
    expect(updated.customer_name).toBe('Updated Customer Name');
    expect(new Date(updated.issue_date).toISOString().slice(0, 10)).toBe('2026-12-10');
    expect(new Date(updated.due_date).toISOString().slice(0, 10)).toBe('2026-12-15');
    expect(updated.payment_mode).toBe('UPI');
    expect(updated.notes).toBe('Updated operational notes from full editor');
    expect(updated.terms_conditions).toBe('Updated terms and conditions');

    // Line items should reflect the new items
    const parsedItems = typeof updated.items === 'string' ? JSON.parse(updated.items) : updated.items;
    expect(parsedItems.length).toBe(2);
    expect(parsedItems[0].productName).toBe('Thinai Adhirasam 250g');
    expect(Number(parsedItems[0].quantity)).toBe(5);

    // Total should be recalculated authoritatively
    expect(Number(updated.grand_total)).toBeGreaterThan(700);

    // 3. Fetch to confirm persistence
    const getRes = await request(app, 'GET', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.customer_name).toBe('Updated Customer Name');
    expect(new Date(getRes.body.data.issue_date).toISOString().slice(0, 10)).toBe('2026-12-10');
    expect(getRes.body.data.notes).toBe('Updated operational notes from full editor');

    // 4. Reject invalid issueDate cleanly
    const badDateRes = await request(app, 'PUT', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Updated Customer Name',
        issueDate: '2026-02-30',
        items: [
          { productName: 'Thinai Adhirasam 250g', quantity: 1, unitPrice: 100, taxPercent: 0, discountPercent: 0, total: 100 },
        ],
      },
    });
    expect(badDateRes.status).toBe(400);
  });

  it('PATCH /api/v1/invoices/:id supports quick partial issueDate updates', async () => {
    const createRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Quick Issue Date Customer',
        issueDate: '2026-12-01',
        items: [{ productName: 'Sample Widget', quantity: 1, unitPrice: 100, total: 100 }],
      },
    });
    expect(createRes.status).toBe(201);
    const invId = createRes.body.data.id;

    const patchRes = await request(app, 'PATCH', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { issueDate: '2026-12-18' },
    });
    expect(patchRes.status).toBe(200);
    expect(new Date(patchRes.body.data.issue_date).toISOString().slice(0, 10)).toBe('2026-12-18');
  });

  it('PATCH /api/v1/invoices/:id still supports quick partial status updates for backward compatibility', async () => {
    // Create invoice
    const createRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Quick Status Customer',
        items: [{ productName: 'Sample Widget', quantity: 1, unitPrice: 50, total: 50 }],
      },
    });
    const invId = createRes.body.data.id;

    // Quick status update without items
    const patchRes = await request(app, 'PATCH', `/api/v1/invoices/${invId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { status: 'CANCELLED', notes: 'Cancelled by customer' },
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('CANCELLED');
    expect(patchRes.body.data.notes).toBe('Cancelled by customer');
  });
});
