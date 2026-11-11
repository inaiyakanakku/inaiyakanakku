import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  compileTemplateHtml,
  numberToWords,
} from '../server/services/documentEngine.js';

let db;
let app;
let token;
const companyId = '11111111-1111-1111-1111-111111111111';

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

describe('Default Swipe Clean Grid Invoice Template', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  // 1. Verify default invoice template in database
  it('1. Retrieves default invoice template with is_default = true having Swipe grid structure', async () => {
    const res = await request(app, 'GET', '/api/v1/templates?moduleApiName=invoices', {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();

    // Default template should be first or have is_default === true
    const defaultTemplate = res.body.data.find((t) => t.is_default);
    expect(defaultTemplate).toBeDefined();
    expect(defaultTemplate.name).toBe('Default Invoice for orders');
    expect(defaultTemplate.is_default).toBe(true);
    expect(defaultTemplate.output_format).toBe('PDF');
    expect(defaultTemplate.page_size).toBe('A4');

    // Fetch full template content
    const detailRes = await request(app, 'GET', `/api/v1/templates`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(detailRes.status).toBe(200);

    const tmplRow = await db.query(
      `SELECT content_html, content_css FROM document_templates WHERE id = $1`,
      [defaultTemplate.id]
    );
    const html = tmplRow.rows[0].content_html;
    const css = tmplRow.rows[0].content_css;

    // Verify key template sections matching screenshot (watermark removed)
    expect(html).not.toContain('SWIPE');
    expect(html).toContain('INVOICE');
    expect(html).toContain('${document.copy_title}');
    expect(html).toContain('Customer Details:');
    expect(html).toContain('Bill To:');
    expect(html).toContain('Bank Details:');
    expect(html).toContain('Amount Payable');
    expect(html).toContain('{{#lines}}');
    expect(css).toContain('.swipe-invoice-sheet');
    expect(css).not.toContain('.watermark-overlay');

    // Verify other pre-populated templates were purged
    const allTemplates = await db.query(
      `SELECT id, name FROM document_templates WHERE company_id = $1 AND deleted_at IS NULL`,
      [companyId]
    );
    expect(allTemplates.rows.find((t) => t.name === 'AKM Standard GST Tax Invoice (A4)')).toBeUndefined();
    expect(allTemplates.rows.find((t) => t.name.includes('Thermal'))).toBeUndefined();
  });

  // 2. numberToWords unit conversion
  it('2. numberToWords converts numerical amounts to standard Indian English words', () => {
    expect(numberToWords(744)).toBe('Seven Hundred And Forty-Four Rupees Only');
    expect(numberToWords('744.00')).toBe('Seven Hundred And Forty-Four Rupees Only');
    expect(numberToWords(100)).toBe('One Hundred Rupees Only');
    expect(numberToWords(2695)).toBe('Two Thousand Six Hundred And Ninety-Five Rupees Only');
    expect(numberToWords(0)).toBe('Zero Rupees Only');
  });

  // 3. Compiles template HTML with live invoice context
  it('3. compileTemplateHtml renders dynamic invoice data, items, and bank details', async () => {
    const tmplRow = await db.query(
      `SELECT content_html, content_css FROM document_templates WHERE is_default = true AND module_api_name IN ('orders', 'invoices') LIMIT 1`
    );
    const templateHtml = tmplRow.rows[0].content_html;
    const templateCss = tmplRow.rows[0].content_css;

    const dataContext = {
      company: {
        legal_name: 'AK ENTERPRISES',
        contact_phone: '+91 9841788855',
        contact_email: 'akmilletsnacks@gmail.com',
        bank_name: 'Indian Bank',
        bank_account_holder: 'Karunakaran Srinivasan',
        bank_account_no: '788368647',
        bank_ifsc: 'IDIB000R053',
        bank_branch: 'RAJAKILPAKKAM',
        bank_gpay: '9841788855',
      },
      customers: {
        customer_name: 'Swayam Organic',
        address: 'Bhavani Amman Koil St, MGR Nagar, Pallikaranai, Medavakkam\nChennai, TAMIL NADU, 600100',
        phone: '8973645044',
      },
      document: {
        document_number: 'InvoiceNo-105',
        issue_date: '21 Oct 2026',
        due_date: '21 Oct 2026',
        grand_total: '744.00',
        copy_title: 'ORIGINAL FOR RECIPIENT',
      },
      lines: [
        {
          item_number: 1,
          product_name: 'kozhukattai White',
          hsn_code: '-',
          unit_price: '12.00',
          discount: '-',
          quantity: '62',
          uom: 'PCS',
          line_total: '744.00',
        },
      ],
    };

    const compiled = compileTemplateHtml(templateHtml, templateCss, dataContext);

    expect(compiled).toContain('AK ENTERPRISES');
    expect(compiled).toContain('Swayam Organic');
    expect(compiled).toContain('InvoiceNo-105');
    expect(compiled).toContain('kozhukattai White');
    expect(compiled).toContain('62 PCS');
    expect(compiled).toContain('744.00');
    expect(compiled).toContain('Indian Bank');
    expect(compiled).toContain('Karunakaran Srinivasan');
    expect(compiled).toContain('Seven Hundred And Forty-Four Rupees Only');
    expect(compiled).toContain('ORIGINAL FOR RECIPIENT');
    expect(compiled).not.toContain('SWIPE');
  });

  // 4. Default document generation uses this default template without needing templateId
  it('4. Generates immutable document snapshot using default template when templateId is omitted', async () => {
    const res = await request(app, 'POST', '/api/v1/documents/generate', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        moduleApiName: 'invoices',
        documentNumber: 'InvoiceNo-105',
        data: {
          customers: {
            customer_name: 'Swayam Organic',
          },
          document: {
            grand_total: '744.00',
          },
          lines: [
            {
              item_number: 1,
              product_name: 'kozhukattai White',
              unit_price: '12.00',
              quantity: '62',
              line_total: '744.00',
            },
          ],
        },
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.documentNumber).toBe('InvoiceNo-105');
    expect(res.body.data.checksumSha256).toBeDefined();
    expect(res.body.data.fileSizeBytes).toBeGreaterThan(500);

    // Verify HTML snapshot contains the Swipe grid elements
    const docRow = await db.query(
      `SELECT content_snapshot_html FROM generated_documents WHERE id = $1`,
      [res.body.data.id]
    );
    const snapHtml = docRow.rows[0].content_snapshot_html;
    expect(snapHtml).toContain('swipe-invoice-sheet');
    expect(snapHtml).not.toContain('SWIPE');
    expect(snapHtml).toContain('Swayam Organic');
    expect(snapHtml).toContain('kozhukattai White');
    expect(snapHtml).toContain('Bank Details:');
  });

  // 5. Verify GET /api/v1/templates/default and POST /api/v1/templates/default/preview
  it('5. Resolves default template for invoices via GET /api/v1/templates/default?module=invoices', async () => {
    const res = await request(app, 'GET', '/api/v1/templates/default?module=invoices', {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.is_default).toBe(true);
    expect(res.body.data.module_api_name.toLowerCase()).toBe('invoices');
    expect(res.body.data.name).toBe('Default Invoice for orders');
  });

  it('6. Compiles default template preview dynamically via POST /api/v1/templates/default/preview with copy subtitle', async () => {
    const res = await request(app, 'POST', '/api/v1/templates/default/preview', {
      headers: { Authorization: `Bearer ${token}` },
      body: {
        moduleApiName: 'invoices',
        data: {
          document: {
            copy_title: 'DUPLICATE FOR TRANSPORTER',
            document_number: 'INV-2026-TEST',
          },
          customers: {
            customer_name: 'Fast Track Logistics',
          },
        },
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.html).toBeDefined();
    expect(res.body.data.html).toContain('swipe-invoice-sheet');
    expect(res.body.data.html).toContain('DUPLICATE FOR TRANSPORTER');
    expect(res.body.data.html).toContain('Fast Track Logistics');
  });
});
