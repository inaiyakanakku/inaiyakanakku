import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { compileTemplateHtml } from '../server/services/documentEngine.js';

let db;
let app;
let token;
let invoiceId;
let templateId;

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

describe('Invoice Template Preview - Complete Tokens & Visual Elements', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = login.body.data.token;

    // Create a customer
    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        displayName: 'Aarav Retailers Madurai',
        phone: '9787200271',
        email: 'aarav@madurai.com',
        billingAddress: '306B, Green lakes apartment, Urapakkam',
        gstin: '33AABCA1234F1Z8',
        notes: 'Handle with care: Millet snacks fragile packages.',
      },
    });
    expect(custRes.status).toBe(201);
    const customerId = custRes.body.data.id;

    // Create an invoice with items and notes
    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        customerId,
        customerName: 'Aarav Retailers Madurai',
        placeOfSupply: '33-Tamil Nadu',
        notes: 'Payment terms: Net 15 days. Subject to local jurisdiction.',
        termsConditions: 'Goods once sold cannot be returned without prior authorization.',
        items: [
          {
            name: 'Barnyard Millet Flakes 500g',
            description: 'Roasted crisp organic flakes',
            hsn: '19041090',
            quantity: 5,
            unitPrice: 80.0,
            unit: 'PKT',
            taxRate: 5,
          },
          {
            name: 'Foxtail Millet Cookies 200g',
            description: 'Jaggery baked cookies',
            hsn: '19053100',
            quantity: 2,
            unitPrice: 70.0,
            unit: 'BOX',
            taxRate: 5,
          },
        ],
      },
    });
    expect(invRes.status).toBe(201);
    invoiceId = invRes.body.data.id;

    // Create a custom template with rich document editor tokens
    const tmplRes = await request(app, 'POST', '/api/v1/templates', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        name: 'Editor Visual Preview Test Template',
        moduleApiName: 'invoices',
        documentPurpose: 'INVOICE',
        outputFormat: 'PDF',
        pageSize: 'A4',
        contentHtml: `
          <div class="test-preview-doc">
            <div class="customer-section">
              <span class="c-name">\${customers.customer_name}</span>
              <span class="c-addr">\${customers.address}</span>
              <span class="c-gstin">\${customers.gstin}</span>
              <span class="c-phone">\${customers.phone}</span>
            </div>
            <div class="invoice-section">
              <span class="i-num">\${invoices.invoice_number}</span>
              <span class="i-date">\${invoices.issue_date}</span>
              <span class="i-due">\${invoices.due_date}</span>
            </div>
            <div class="notes-section">
              <span class="i-notes">\${invoices.notes}</span>
              <span class="d-notes">\${document.notes}</span>
            </div>
            <table class="items-table">
              <tbody>
                {{#lines}}
                <tr>
                  <td class="col-num">\${lines.item_number}</td>
                  <td class="col-name">\${lines.product_name}</td>
                  <td class="col-qty">\${lines.quantity}</td>
                  <td class="col-rate">\${lines.unit_price}</td>
                  <td class="col-tot">\${lines.line_total}</td>
                </tr>
                {{/lines}}
              </tbody>
            </table>
            <div class="signature-section">
              <div class="sig-stamp">\${signature.image_url}</div>
              <div class="sig-name">\${signature.signer_name}</div>
            </div>
          </div>
        `,
        contentCss: 'body { font-family: sans-serif; }',
      },
    });
    expect(tmplRes.status).toBe(201);
    templateId = tmplRes.body.data.id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. POST /api/v1/templates/:id/preview populates customer details correctly', async () => {
    const res = await request(app, 'POST', `/api/v1/templates/${templateId}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { entityId: invoiceId },
    });

    expect(res.status).toBe(200);
    const html = res.body.data.html;
    expect(html).toBeDefined();

    // Customer Name
    expect(html).toContain('Aarav Retailers Madurai');
    // Customer Address
    expect(html).toContain('306B, Green lakes apartment, Urapakkam');
    // Customer GSTIN
    expect(html).toContain('33AABCA1234F1Z8');
    // Customer Phone
    expect(html).toContain('9787200271');
  });

  it('2. POST /api/v1/templates/:id/preview populates invoice details correctly', async () => {
    const res = await request(app, 'POST', `/api/v1/templates/${templateId}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { entityId: invoiceId },
    });

    expect(res.status).toBe(200);
    const html = res.body.data.html;

    // Invoice number (AK Millet Snacks uses seeded 'AKM-' sequence from V003)
    expect(html).toMatch(/AKM-\d{4}/);
    // Neither ${invoices.invoice_number} nor ${invoices.issue_date} should be empty or raw token
    expect(html).not.toContain('${invoices.invoice_number}');
    expect(html).not.toContain('${invoices.issue_date}');
    expect(html).not.toContain('${invoices.due_date}');
  });

  it('3. POST /api/v1/templates/:id/preview populates line items without empty rows', async () => {
    const res = await request(app, 'POST', `/api/v1/templates/${templateId}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { entityId: invoiceId },
    });

    expect(res.status).toBe(200);
    const html = res.body.data.html;

    expect(html).toContain('Barnyard Millet Flakes 500g');
    expect(html).toContain('Foxtail Millet Cookies 200g');
    expect(html).not.toContain('${lines.product_name}');
    expect(html).not.toContain('${lines.unit_price}');
    expect(html).not.toContain('${lines.line_total}');
  });

  it('4. POST /api/v1/templates/:id/preview renders visual signature image and never dumps raw SVG text', async () => {
    const res = await request(app, 'POST', `/api/v1/templates/${templateId}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { entityId: invoiceId },
    });

    expect(res.status).toBe(200);
    const html = res.body.data.html;

    // Raw SVG data URI string should NEVER be dumped into text directly
    expect(html).not.toContain('&lt;svg');
    expect(html).not.toContain('data:image/svg+xml;utf8,<svg');

    // Visual img tag must be rendered
    expect(html).toContain('<img src="data:image/svg+xml;base64,');
    expect(html).toContain('alt="Authorized Signature"');
    expect(html).toContain('Sundar Pichappa');
  });

  it('5. POST /api/v1/templates/:id/preview loads customer notes and terms', async () => {
    const res = await request(app, 'POST', `/api/v1/templates/${templateId}/preview`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { entityId: invoiceId },
    });

    expect(res.status).toBe(200);
    const html = res.body.data.html;

    expect(html).toContain('Payment terms: Net 15 days');
    expect(html).not.toContain('${invoices.notes}');
    expect(html).not.toContain('${document.notes}');
  });

  it('6. compileTemplateHtml expands freestanding <tr> with lines.* even without {{#lines}} tags', () => {
    const htmlSnippet = `
      <table>
        <tbody>
          <tr>
            <td>\${lines.item_number}</td>
            <td><strong>\${lines.product_name}</strong></td>
            <td>₹\${lines.unit_price}</td>
            <td>\${lines.quantity}</td>
            <td>₹\${lines.line_total}</td>
          </tr>
        </tbody>
      </table>
    `;

    const rendered = compileTemplateHtml(htmlSnippet, '', {
      lines: [
        {
          item_number: 1,
          product_name: 'Barnyard Flakes',
          unit_price: '80.00',
          quantity: 2,
          line_total: '160.00',
        },
        {
          item_number: 2,
          product_name: 'Foxtail Cookies',
          unit_price: '50.00',
          quantity: 3,
          line_total: '150.00',
        },
      ],
    });

    expect(rendered).toContain('Barnyard Flakes');
    expect(rendered).toContain('Foxtail Cookies');
    expect(rendered).toContain('₹80.00');
    expect(rendered).toContain('₹50.00');
    expect(rendered).not.toContain('${lines.product_name}');
  });
});
