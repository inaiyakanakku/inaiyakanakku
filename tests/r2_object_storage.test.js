import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  getR2Config,
  isR2Configured,
  signR2Request,
  resolveAssetUrlForStorage,
  isAllowedR2PublicUrl,
} from '../server/services/objectStorage.js';
import { inlineHtmlAssetsForPdf } from '../server/services/documentEngine.js';

let db;
let app;
let token;
let companyId;

const ORIGINAL_ENV = {
  R2_BUCKET: process.env.R2_BUCKET,
  R2_ENDPOINT: process.env.R2_ENDPOINT,
  R2_PUBLIC_URL: process.env.R2_PUBLIC_URL,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
};

function restoreEnv() {
  for (const [k, v] of Object.entries(ORIGINAL_ENV)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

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
  const responseHeaders = {};
  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      end(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      redirect(codeOrUrl, maybeUrl) {
        const loc = maybeUrl || codeOrUrl;
        const code = maybeUrl ? codeOrUrl : 302;
        resolve({ status: code, headers: { ...responseHeaders, location: loc }, body: null });
      },
    };
    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

const SAMPLE_PNG_DATA_URI =
  'data:image/png;base64,' +
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('Cloudflare R2 Object Storage Integration', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  afterEach(() => {
    restoreEnv();
    vi.restoreAllMocks();
  });

  it('normalizes R2 config & computes deterministic AWS SigV4 request headers', () => {
    process.env.R2_BUCKET = 'inaiya-kanakku';
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com/inaiya-kanakku/';
    process.env.R2_PUBLIC_URL = 'pub-demo123.r2.dev/';
    process.env.R2_ACCESS_KEY_ID = 'AKIA_TEST_KEY';
    process.env.R2_SECRET_ACCESS_KEY = 'secret_test_value';

    const cfg = getR2Config();
    expect(isR2Configured()).toBe(true);
    expect(cfg.endpoint).toBe('https://acct123.r2.cloudflarestorage.com');
    expect(cfg.publicUrl).toBe('https://pub-demo123.r2.dev');

    const signed = signR2Request({
      method: 'PUT',
      key: 'tenants/c1/logos/logo_1.png',
      payloadBuffer: Buffer.from('hello'),
      contentType: 'image/png',
      now: new Date('2026-12-10T01:00:00.000Z'),
    });

    expect(signed.url).toBe('https://acct123.r2.cloudflarestorage.com/inaiya-kanakku/tenants/c1/logos/logo_1.png');
    expect(signed.headers['x-amz-date']).toBe('20261210T010000Z');
    expect(signed.headers.authorization).toContain('AWS4-HMAC-SHA256 Credential=AKIA_TEST_KEY/20261210/auto/s3/aws4_request');
    expect(signed.headers.authorization).toContain('SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date');
  });

  it('falls back cleanly to inline Data URI when R2 is unconfigured or errors', async () => {
    delete process.env.R2_BUCKET;
    delete process.env.R2_ENDPOINT;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;

    expect(isR2Configured()).toBe(false);
    const localRes = await resolveAssetUrlForStorage(SAMPLE_PNG_DATA_URI, { companyId, folder: 'logos' });
    expect(localRes.storage).toBe('inline');
    expect(localRes.url).toBe(SAMPLE_PNG_DATA_URI);

    // Configured R2 returning 500 degrades gracefully without losing user upload
    process.env.R2_BUCKET = 'inaiya-kanakku';
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
    process.env.R2_PUBLIC_URL = 'https://pub-demo123.r2.dev';
    process.env.R2_ACCESS_KEY_ID = 'AKIA_TEST';
    process.env.R2_SECRET_ACCESS_KEY = 'SECRET_TEST';

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Error', { status: 500 })));
    const fallbackRes = await resolveAssetUrlForStorage(SAMPLE_PNG_DATA_URI, { companyId, folder: 'logos' });
    expect(fallbackRes.storage).toBe('inline-fallback');
    expect(fallbackRes.url).toBe(SAMPLE_PNG_DATA_URI);
  });

  it('uploads company logo, product photo, customer photo, and template image to R2 and stores short R2 URLs in Postgres', async () => {
    process.env.R2_BUCKET = 'inaiya-kanakku';
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
    process.env.R2_PUBLIC_URL = 'https://pub-demo123.r2.dev';
    process.env.R2_ACCESS_KEY_ID = 'AKIA_TEST';
    process.env.R2_SECRET_ACCESS_KEY = 'SECRET_TEST';

    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    // 1. Company logo upload
    const logoRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { logoData: SAMPLE_PNG_DATA_URI },
    });
    expect(logoRes.status).toBe(200);
    expect(logoRes.body.data.logoUrl).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/logos\/.+\.png$/);

    // 2. Product photo upload
    const prodRes = await request(app, 'POST', '/api/v1/products', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        name: 'R2 Millet Biscuits',
        sellingPrice: 120,
        unitOfMeasure: 'PAC',
        imageUrl: SAMPLE_PNG_DATA_URI,
      },
    });
    expect(prodRes.status).toBe(201);
    expect(prodRes.body.data.imageUrl).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/products\/.+\.png$/);

    // 3. Customer photo upload
    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        displayName: 'R2 Customer Store',
        phone: '9876511122',
        imageUrl: SAMPLE_PNG_DATA_URI,
      },
    });
    expect(custRes.status).toBe(201);
    expect(custRes.body.data.image_url).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/customers\/.+\.png$/);

    // 4. Template image upload
    const tplImgRes = await request(app, 'POST', '/api/v1/templates/images', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: { imageData: SAMPLE_PNG_DATA_URI, filename: 'header-banner.png' },
    });
    expect(tplImgRes.status).toBe(201);
    expect(tplImgRes.body.data.storage).toBe('r2');
    expect(tplImgRes.body.data.url).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/templates\/img_.*\.png$/);

    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('inlineHtmlAssetsForPdf fetches allowed R2_PUBLIC_URL images only (SSRF-safe)', async () => {
    process.env.R2_BUCKET = 'inaiya-kanakku';
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
    process.env.R2_PUBLIC_URL = 'https://pub-demo123.r2.dev';
    process.env.R2_ACCESS_KEY_ID = 'AKIA_TEST';
    process.env.R2_SECRET_ACCESS_KEY = 'SECRET_TEST';

    expect(isAllowedR2PublicUrl('https://pub-demo123.r2.dev/tenants/1/logos/logo.png')).toBe(true);
    expect(isAllowedR2PublicUrl('https://evil.internal/metadata')).toBe(false);

    const pngBytes = Buffer.from(SAMPLE_PNG_DATA_URI.split(',')[1], 'base64');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(pngBytes, { status: 200, headers: { 'content-type': 'image/png' } })
    );
    vi.stubGlobal('fetch', fetchMock);

    const html = `<div><img src="https://pub-demo123.r2.dev/tenants/1/logos/logo.png" /><img src="https://untrusted.example.com/pixel.png" /></div>`;
    const inlined = await inlineHtmlAssetsForPdf(html, db);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://pub-demo123.r2.dev/tenants/1/logos/logo.png');
    expect(inlined).toContain('src="data:image/png;base64,');
    expect(inlined).toContain('src="https://untrusted.example.com/pixel.png"');
  });

  it('migrates pre-existing inline Postgres assets (logo, product, customer, signature, template) to R2 idempotently', async () => {
    delete process.env.R2_BUCKET;
    delete process.env.R2_ENDPOINT;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;

    // Seed existing inline assets directly in DB while R2 is still unconfigured
    await request(app, 'PUT', `/api/v1/companies/${companyId}/logo`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { logoData: SAMPLE_PNG_DATA_URI },
    });
    const prod = await request(app, 'POST', '/api/v1/products', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: { name: 'Legacy Inline Product', sellingPrice: 90, unitOfMeasure: 'BOX', imageUrl: SAMPLE_PNG_DATA_URI },
    });
    const cust = await request(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: { displayName: 'Legacy Inline Buyer', phone: '9876540000', imageUrl: SAMPLE_PNG_DATA_URI },
    });
    await request(app, 'POST', '/api/v1/signatures', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: { title: 'Legacy Sig', signerName: 'Sundar', imageData: SAMPLE_PNG_DATA_URI },
    });

    // Enable R2 credentials
    process.env.R2_BUCKET = 'inaiya-kanakku';
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
    process.env.R2_PUBLIC_URL = 'https://pub-demo123.r2.dev';
    process.env.R2_ACCESS_KEY_ID = 'AKIA_TEST';
    process.env.R2_SECRET_ACCESS_KEY = 'SECRET_TEST';

    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    // 1. Dry-run must count pending rows without mutating or calling fetch
    const dryRes = await request(app, 'POST', `/api/v1/companies/${companyId}/storage/migrate-r2`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { dryRun: true, limit: 100 },
    });
    expect(dryRes.status).toBe(200);
    expect(dryRes.body.data.dryRun).toBe(true);
    expect(dryRes.body.data.pendingBefore).toBeGreaterThanOrEqual(4);
    expect(fetchMock).not.toHaveBeenCalled();

    // 2. Live migration offloads all pending inline rows and rewrites DB URLs
    const liveRes = await request(app, 'POST', `/api/v1/companies/${companyId}/storage/migrate-r2`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { dryRun: false, limit: 100 },
    });
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.data.migrated).toBeGreaterThanOrEqual(4);
    expect(liveRes.body.data.remaining).toBe(0);
    expect(liveRes.body.data.failed).toBe(0);

    const fetchedProd = await request(app, 'GET', `/api/v1/products/${prod.body.data.id}`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
    });
    expect(fetchedProd.status).toBe(200);
    expect(fetchedProd.body.data.image_url || fetchedProd.body.data.imageUrl).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/products\/.+\.png$/);

    const fetchedCust = await request(app, 'GET', `/api/v1/customers/${cust.body.data.id}`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
    });
    expect(fetchedCust.status).toBe(200);
    expect(fetchedCust.body.data.image_url).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/customers\/.+\.png$/);

    // 3. Re-running migration is idempotent (0 pending remaining)
    const secondRun = await request(app, 'POST', `/api/v1/companies/${companyId}/storage/migrate-r2`, {
      headers: { Authorization: `Bearer ${token}` },
      body: { dryRun: false, limit: 100 },
    });
    expect(secondRun.status).toBe(200);
    expect(secondRun.body.data.pendingBefore).toBe(0);
    expect(secondRun.body.data.migrated).toBe(0);
  });

  it('stores template HTML/CSS/header/footer bundles as R2 files while hydrating list, detail, update, duplicate, preview, and document render', async () => {
    process.env.R2_BUCKET = 'inaiya-kanakku';
    process.env.R2_ENDPOINT = 'https://acct123.r2.cloudflarestorage.com';
    process.env.R2_PUBLIC_URL = 'https://pub-demo123.r2.dev';
    process.env.R2_ACCESS_KEY_ID = 'AKIA_TEST';
    process.env.R2_SECRET_ACCESS_KEY = 'SECRET_TEST';

    const r2Objects = new Map();
    const fetchMock = vi.fn(async (url, opts = {}) => {
      const method = String(opts.method || 'GET').toUpperCase();
      if (method === 'PUT') {
        const keyPart = String(url).split(`/${process.env.R2_BUCKET}/`)[1];
        const publicUrl = `${process.env.R2_PUBLIC_URL}/${keyPart}`;
        r2Objects.set(publicUrl, Buffer.isBuffer(opts.body) ? opts.body.toString('utf8') : String(opts.body || ''));
        return new Response(null, { status: 200 });
      }
      if (method === 'GET') {
        const stored = r2Objects.get(String(url));
        if (stored !== undefined) {
          return new Response(stored, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } });
        }
        return new Response('Not Found', { status: 404 });
      }
      return new Response(null, { status: 405 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Create template -> content saved as R2 JSON file, Postgres columns cleared
    const createRes = await request(app, 'POST', '/api/v1/templates', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        name: 'R2 File Invoice V1',
        moduleApiName: 'invoices',
        contentHtml: '<div><h1>Invoice ${document.document_number}</h1><p>${customers.customer_name}</p></div>',
        contentCss: 'h1 { color: #059669; }',
        headerHtml: '<div>Header R2</div>',
        footerHtml: '<div>Footer R2</div>',
      },
    });
    expect(createRes.status).toBe(201);
    const tplId = createRes.body.data.id;
    expect(createRes.body.data.content_r2_url).toMatch(/^https:\/\/pub-demo123\.r2\.dev\/tenants\/.+\/templates\/content\/.+\/v1_[a-f0-9]{8}\.json$/);
    expect(createRes.body.data.content_html).toContain('Invoice ${document.document_number}');

    const rawDbRow = await db.query(
      `SELECT content_html, content_css, header_html, footer_html, content_r2_url FROM document_templates WHERE id = $1 OR public_id = $1`,
      [tplId]
    );
    expect(rawDbRow.rows[0].content_r2_url).toBe(createRes.body.data.content_r2_url);
    expect(rawDbRow.rows[0].content_html).toBe('');
    expect(rawDbRow.rows[0].content_css).toBe('');
    expect(rawDbRow.rows[0].header_html).toBe('');
    expect(rawDbRow.rows[0].footer_html).toBe('');

    const rawVerRow = await db.query(
      `SELECT content_html, content_r2_url FROM document_template_versions
       WHERE template_id = (SELECT id FROM document_templates WHERE id = $1 OR public_id = $1 LIMIT 1)
         AND version_number = 1`,
      [tplId]
    );
    expect(rawVerRow.rows[0].content_r2_url).toBe(createRes.body.data.content_r2_url);
    expect(rawVerRow.rows[0].content_html).toBe('');

    // 2. Detail + List + Preview + Document Render all hydrate from R2 seamlessly
    const detailRes = await request(app, 'GET', `/api/v1/templates/${tplId}`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
    });
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.content_html).toContain('Invoice ${document.document_number}');
    expect(detailRes.body.data.content_css).toContain('#059669');

    const previewRes = await request(app, 'POST', `/api/v1/templates/${tplId}/preview`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: { data: { document: { document_number: 'INV-R2-01' }, customers: { customer_name: 'R2 Client' } } },
    });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.html).toContain('<h1>Invoice ');
    expect(previewRes.body.data.html).toContain('R2 Client');
    expect(previewRes.body.data.html).toContain('#059669');

    const renderRes = await request(app, 'POST', '/api/v1/documents/render-jobs', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        templateId: tplId,
        moduleApiName: 'invoices',
        documentNumber: 'R2-DOC-001',
        data: { customers: { customer_name: 'R2 Buyer Co' }, lines: [] },
      },
    });
    expect(renderRes.status).toBe(201);
    expect(renderRes.body.data.fileSizeBytes).toBeGreaterThan(200);

    // 3. Update content -> writes immutable v2 file to R2
    const patchRes = await request(app, 'PATCH', `/api/v1/templates/${tplId}`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: { contentHtml: '<div><h1>Invoice V2 ${document.document_number}</h1></div>' },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.version).toBe(2);
    expect(patchRes.body.data.content_r2_url).toMatch(/\/v2_[a-f0-9]{8}\.json$/);
    expect(patchRes.body.data.content_html).toContain('Invoice V2');

    // 4. Duplicate -> writes clean v1 R2 file for copy
    const dupRes = await request(app, 'POST', `/api/v1/templates/${tplId}/duplicate`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
    });
    expect(dupRes.status).toBe(201);
    expect(dupRes.body.data.content_r2_url).not.toBe(patchRes.body.data.content_r2_url);
    expect(dupRes.body.data.content_html).toContain('Invoice V2');
  });
});
