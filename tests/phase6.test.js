import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let zenithToken;
const akmCompanyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks
const a4TemplateId = 'a3333333-3333-3333-3333-333333333333';
const thermalTemplateId = 'a2222222-2222-2222-2222-222222222222';
const signatureAssetId = '90909090-9090-9090-9090-909090909001';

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

describe('Phase 6 — Template Builder, PDF Engine, File Snapshots and Digital Signatures', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;

    const zenithLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'zenith.admin@zenith.com', password: 'Password123!' },
    });
    zenithToken = zenithLogin.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  // 1. List Seeded Templates
  it('1. Templates: Lists seeded templates for AK Millets (Default Invoice for orders)', async () => {
    const res = await request(app, 'GET', '/api/v1/templates', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);

    const names = res.body.data.map((t) => t.name);
    expect(names).toContain('Default Invoice for orders');

    const a4 = res.body.data.find((t) => t.id === a4TemplateId);
    expect(a4.output_format).toBe('PDF');
    expect(a4.page_size).toBe('A4');
    expect(a4.is_default).toBe(true);
  });

  // 2. Merge Fields Allowlist
  it('2. Merge Fields: Returns categorized token dictionary for invoices module', async () => {
    const res = await request(app, 'GET', '/api/v1/templates/merge-fields/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.moduleApiName).toBe('invoices');
    expect(res.body.data.groups).toBeInstanceOf(Array);

    const groupNames = res.body.data.groups.map((g) => g.name);
    expect(groupNames).toContain('Company & Tax Profile');
    expect(groupNames).toContain('Repeating Line Items');
    expect(groupNames).toContain('Authorized Signatures');

    const lineGroup = res.body.data.groups.find((g) => g.name === 'Repeating Line Items');
    const tokens = lineGroup.tokens.map((t) => t.token);
    expect(tokens).toContain('${lines.product_name}');
    expect(tokens).toContain('${lines.line_total}');
  });

  // 3. Template Preview with HTML Escaping & SHA-256
  it('3. Preview: Compiles template HTML, escapes malicious input, and computes SHA-256 digest', async () => {
    const maliciousPayload = {
      customers: {
        customer_name: '<script>alert("XSS")</script>Madurai Mart',
      },
    };

    const res = await request(app, 'POST', `/api/v1/templates/${a4TemplateId}/preview`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { data: maliciousPayload },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.checksumSha256).toBeDefined();
    expect(res.body.data.checksumSha256.length).toBe(64); // SHA-256 hex length
    expect(res.body.data.html).toContain('&lt;script&gt;alert(&quot;XSS&quot;)&lt;/script&gt;Madurai Mart');
    expect(res.body.data.html).not.toContain('<script>');
  });

  // 4. Create Custom Template with Version 1
  let newTemplateId;
  it('4. Create Template: Adds custom quotation template and initializes version 1 snapshot', async () => {
    const res = await request(app, 'POST', '/api/v1/templates', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'AKM B2B Export Quotation (A4)',
        moduleApiName: 'invoices',
        documentPurpose: 'QUOTATION',
        outputFormat: 'PDF',
        pageSize: 'A4',
        contentHtml: '<h1>Quotation: ${document.document_number}</h1><p>Client: ${customers.customer_name}</p>',
        contentCss: 'body { font-family: sans-serif; }',
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeDefined();
    expect(res.body.data.version).toBe(1);
    newTemplateId = res.body.data.id;

    // Verify version 1 row in DB
    const verRes = await db.query(
      `SELECT * FROM document_template_versions
       WHERE template_id = (SELECT id FROM document_templates WHERE public_id = $1::uuid OR id = $1::uuid LIMIT 1);`,
      [newTemplateId]
    );
    expect(verRes.rows.length).toBe(1);
    expect(verRes.rows[0].version_number).toBe(1);
  });

  // 5. Update Template & Verify Auto-Versioning
  it('5. Update Template: Increments version to 2 and preserves immutable history', async () => {
    const res = await request(app, 'PATCH', `/api/v1/templates/${newTemplateId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        contentHtml: '<h1>Quotation V2: ${document.document_number}</h1><p>Client: ${customers.customer_name}</p><p>Validity: 30 days</p>',
        changeSummary: 'Added quotation validity disclaimer',
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.version).toBe(2);

    // Verify both versions exist in database
    const verRes = await db.query(
      `SELECT version_number, change_summary FROM document_template_versions
       WHERE template_id = (SELECT id FROM document_templates WHERE public_id = $1::uuid OR id = $1::uuid LIMIT 1)
       ORDER BY version_number ASC`,
      [newTemplateId]
    );
    expect(verRes.rows.length).toBe(2);
    expect(verRes.rows[0].version_number).toBe(1);
    expect(verRes.rows[1].version_number).toBe(2);
    expect(verRes.rows[1].change_summary).toBe('Added quotation validity disclaimer');
  });

  // 6. Duplicate Template
  it('6. Duplicate: Duplicates template with unique name', async () => {
    const res = await request(app, 'POST', `/api/v1/templates/${newTemplateId}/duplicate`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.name).toContain('AKM B2B Export Quotation (A4) (Copy');
    expect(res.body.data.version).toBe(1);
  });

  // 7. Generate Immutable Document (Render Job)
  let generatedDocId;
  let originalChecksum;
  it('7. Render Job: Issues immutable document snapshot with SHA-256 and binary PDF', async () => {
    const res = await request(app, 'POST', '/api/v1/documents/render-jobs', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        templateId: a4TemplateId,
        moduleApiName: 'invoices',
        documentNumber: 'AKM-2026-INV01',
        documentPurpose: 'INVOICE',
        pageSize: 'A4',
        data: {
          customers: {
            customer_name: 'Sundar Traders Trichy',
            gstin: '33AABCT9988Z1Z5',
          },
          lines: [
            {
              item_number: 1,
              product_name: 'Organic Barnyard Flakes 1kg',
              quantity: '50',
              unit_price: '140.00',
              tax_rate: '5',
              line_total: '7000.00',
            },
          ],
          document: {
            subtotal: '7000.00',
            cgst_total: '175.00',
            sgst_total: '175.00',
            grand_total: '7350.00',
          },
        },
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeDefined();
    expect(res.body.data.documentNumber).toBe('AKM-2026-INV01');
    expect(res.body.data.checksumSha256).toBeDefined();
    expect(res.body.data.fileSizeBytes).toBeGreaterThan(500);

    generatedDocId = res.body.data.id;
    originalChecksum = res.body.data.checksumSha256;
  });

  // 8. Snapshot Immutability Verification
  it('8. Immutability: Subsequent template edits do not alter the issued document snapshot', async () => {
    // Modify template content
    await request(app, 'PATCH', `/api/v1/templates/${a4TemplateId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        contentHtml: '<div>MODIFIED TEMPLATE CONTENT AFTER ISSUANCE</div>',
      },
    });

    // Retrieve generated document
    const docRes = await request(app, 'GET', `/api/v1/documents/${generatedDocId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(docRes.status).toBe(200);
    expect(docRes.body.data.checksum_sha256).toBe(originalChecksum);
    expect(docRes.body.data.content_snapshot_html).toContain('Sundar Traders Trichy');
    expect(docRes.body.data.content_snapshot_html).not.toContain('MODIFIED TEMPLATE CONTENT AFTER ISSUANCE');
  });

  // 9. Document Internal Sign-Off & Verification
  it('9. Sign-off: Records internal sign-off cryptographically bound to document checksum', async () => {
    const res = await request(app, 'POST', `/api/v1/documents/${generatedDocId}/sign-off`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        signatureAssetId: signatureAssetId,
        signerName: 'Sundar Pichappa',
        signoffType: 'INTERNAL_APPROVAL',
        consentText: 'I hereby confirm that this invoice is approved for release.',
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('VERIFIED');
    expect(res.body.data.verifiedDocumentHash).toBe(originalChecksum);

    // List sign-offs
    const listRes = await request(app, 'GET', `/api/v1/documents/${generatedDocId}/signoffs`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(1);
    expect(listRes.body.data[0].signer_name).toBe('Sundar Pichappa');
  });

  // 10. Signature Assets List
  it('10. Signatures: Lists company signature assets and verifies default indicator', async () => {
    const res = await request(app, 'GET', '/api/v1/signatures', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data[0].id).toBe(signatureAssetId);
    expect(res.body.data[0].signer_name).toBe('Sundar Pichappa');
    expect(res.body.data[0].is_default).toBe(true);
  });

  // 11. Strict Tenant Isolation
  it('11. Tenant Isolation: Zenith company user cannot access AK Millets documents or templates', async () => {
    // Attempt to access AK Millets template
    const tmplRes = await request(app, 'GET', `/api/v1/templates/${a4TemplateId}`, {
      headers: { Authorization: `Bearer ${zenithToken}` },
    });
    expect(tmplRes.status).toBe(404);

    // Attempt to access AK Millets document
    const docRes = await request(app, 'GET', `/api/v1/documents/${generatedDocId}`, {
      headers: { Authorization: `Bearer ${zenithToken}` },
    });
    expect(docRes.status).toBe(404);

    // Attempt to sign AK Millets document
    const signRes = await request(app, 'POST', `/api/v1/documents/${generatedDocId}/sign-off`, {
      headers: { Authorization: `Bearer ${zenithToken}` },
      body: { signerName: 'Zenith Intruder' },
    });
    expect(signRes.status).toBe(404);
  });
});
