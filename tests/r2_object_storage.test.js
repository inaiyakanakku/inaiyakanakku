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
});
