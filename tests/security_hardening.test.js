import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import crypto from 'crypto';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { sanitizeDocumentHtml as sanitizeBackendHtml } from '../server/services/documentEngine.js';
import { sanitizeDocumentHtml as sanitizeFrontendHtml } from '../src/lib/clientPdfDownload.ts';

let db;
let app;
let ownerToken;
let staffToken;
let zenithToken;
const akmCompanyId = '11111111-1111-1111-1111-111111111111';
const zenithCompanyId = '22222222-2222-2222-2222-222222222222';

async function request(appInstance, method, url, { body, headers = {} } = {}) {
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
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      removeHeader(k) { delete responseHeaders[k.toLowerCase()]; },
      getHeader(k) { return responseHeaders[k.toLowerCase()]; },
      status(code) { statusCode = code; return this; },
      json(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      end(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
    };

    try {
      appInstance.handle(req, res, (err) => {
        if (err) reject(err);
        else resolve({ status: 404, headers: responseHeaders, body: null });
      });
    } catch (e) {
      reject(e);
    }
  });
}

describe('Platform Security Hardening Verification', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const ownerLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = ownerLogin.body.data.token;

    const staffLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'staff@akmillets.com', password: 'Password123!' },
    });
    staffToken = staffLogin.body.data.token;

    const zenithLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'zenith.admin@zenith.com', password: 'Password123!' },
    });
    zenithToken = zenithLogin.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('rejects demo fallback password on newly registered accounts and rejects query-string tokens', async () => {
    const reg = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'secure.owner@example.com',
        password: 'MyUltraStrongPassword!99',
        displayName: 'Secure Owner',
        companyName: 'Secure Co',
      },
    });
    expect(reg.status).toBe(201);

    // Must REJECT Password123! backdoor on custom account
    const backdoorTry = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'secure.owner@example.com', password: 'Password123!' },
    });
    expect(backdoorTry.status).toBe(401);

    // Rejects bearer token in query string (?token= or ?auth_token=)
    const qsTokenTry1 = await request(app, 'GET', `/api/v1/me?token=${ownerToken}`);
    expect(qsTokenTry1.status).toBe(401);
    const qsTokenTry2 = await request(app, 'GET', `/api/v1/me?auth_token=${ownerToken}`);
    expect(qsTokenTry2.status).toBe(401);
  });

  it('enforces RBAC on admin settings/data routes and prevents cross-tenant query override IDOR', async () => {
    // Low-privilege billing staff cannot modify company settings or run admin imports/backups/metrics
    const staffSettingsPatch = await request(app, 'PATCH', `/api/v1/companies/${akmCompanyId}/settings`, {
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { pos_billing_enabled: false },
    });
    expect(staffSettingsPatch.status).toBe(403);

    const staffImportTry = await request(app, 'POST', '/api/v1/data/import/execute', {
      headers: { Authorization: `Bearer ${staffToken}` },
      body: { targetEntity: 'CUSTOMERS', rows: [{ displayName: 'Unauthorized' }] },
    });
    expect(staffImportTry.status).toBe(403);

    const staffBackupTry = await request(app, 'POST', '/api/v1/operations/backup', {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(staffBackupTry.status).toBe(403);

    const staffHealthTry = await request(app, 'GET', '/api/v1/operations/health/metrics', {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    expect(staffHealthTry.status).toBe(403);

    // Cross-tenant customization transfer IDOR attempt:
    // Zenith owner creates transfer -> AKM owner tries listing with ?companyId=<zenithCompanyId>
    const createTransfer = await request(app, 'POST', '/api/v1/customization-transfers', {
      headers: { Authorization: `Bearer ${zenithToken}` },
      body: { recipientEmail: 'other@zenith.com', targetOrgName: 'Zenith Sub' },
    });
    expect(createTransfer.status).toBe(201);

    const idorTry = await request(app, 'GET', `/api/v1/customization-transfers?companyId=${zenithCompanyId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(idorTry.status).toBe(200);
    // Must only return AKM transfers (0 matching Zenith recipient)
    expect((idorTry.body.data || []).some((t) => t.source_company_id === zenithCompanyId)).toBe(false);
  });

  it('sets security HTTP headers, blocks sensitive paths, and enforces rate limits', async () => {
    const res = await request(app, 'GET', '/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();

    // Sensitive file/path blocking
    for (const p of ['/.env', '/.env.local', '/.git/config', '/GEMINI.md', '/server/app.js']) {
      const blocked = await request(app, 'GET', p);
      expect(blocked.status).toBe(404);
    }

    // Explicit rate limit enforcement on /api/v1/auth/login (limit = 25)
    let lastStatus = 200;
    for (let i = 0; i < 27; i++) {
      const attempt = await request(app, 'POST', '/api/v1/auth/login', {
        headers: { 'x-enforce-rate-limit': '1' },
        body: { email: 'admin@akmillets.com', password: 'WrongPassword!' },
      });
      lastStatus = attempt.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('requires valid HMAC-SHA256 webhook signatures and strips XSS payloads cleanly', async () => {
    // Missing signature rejected
    const missingSig = await request(app, 'POST', '/api/v1/payments/webhook', {
      body: { companyId: akmCompanyId, gatewayPaymentId: 'pay_unverified_1', amount: 100 },
    });
    expect(missingSig.status).toBe(401);

    // Invalid signature rejected
    const badSig = await request(app, 'POST', '/api/v1/payments/webhook', {
      headers: { 'x-gateway-signature': 'tampered_sig' },
      body: { companyId: akmCompanyId, gatewayPaymentId: 'pay_unverified_2', amount: 100 },
    });
    expect(badSig.status).toBe(401);

    // Valid HMAC-SHA256 signature accepted
    const payload = {
      companyId: akmCompanyId,
      gatewayPaymentId: `pay_hmac_${Date.now()}`,
      amount: 100,
    };
    const hmacSig = crypto
      .createHmac('sha256', process.env.GATEWAY_WEBHOOK_SECRET || 'test_webhook_secret')
      .update(JSON.stringify(payload))
      .digest('hex');
    const validHook = await request(app, 'POST', '/api/v1/payments/webhook', {
      headers: { 'x-gateway-signature': hmacSig },
      body: payload,
    });
    expect(validHook.status).toBe(200);

    // XSS sanitizer strips script, iframe, inline handlers, and javascript: URIs
    const dirtyHtml = `<div><script>alert(1)</script><iframe src="https://evil.example"></iframe><img src="x" onerror="alert(2)" /><a href="javascript:alert(3)">Click</a><p>Safe Invoice Text</p></div>`;
    for (const clean of [sanitizeBackendHtml(dirtyHtml), sanitizeFrontendHtml(dirtyHtml)]) {
      expect(clean).not.toMatch(/<script/i);
      expect(clean).not.toMatch(/<iframe/i);
      expect(clean).not.toMatch(/onerror\s*=/i);
      expect(clean).not.toMatch(/javascript:/i);
      expect(clean).toContain('Safe Invoice Text');
    }
  });

  it('allows same-origin and Vercel deployment origins while blocking untrusted cross-site origins', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const prodApp = createApp(db);

      const sameOriginRes = await request(prodApp, 'POST', '/api/v1/auth/login', {
        headers: {
          host: 'kanakkupro.vercel.app',
          origin: 'https://kanakkupro.vercel.app',
        },
        body: { email: 'admin@akmillets.com', password: 'WrongPassword!' },
      });
      // Reaches auth handler (401 invalid credentials) rather than 403 CORS block
      expect(sameOriginRes.status).toBe(401);
      expect(sameOriginRes.headers['access-control-allow-origin']).toBe('https://kanakkupro.vercel.app');

      const evilOriginRes = await request(prodApp, 'POST', '/api/v1/auth/login', {
        headers: {
          host: 'kanakkupro.vercel.app',
          origin: 'https://evil-attacker.example',
        },
        body: { email: 'admin@akmillets.com', password: 'WrongPassword!' },
      });
      expect(evilOriginRes.status).toBe(403);
      expect(evilOriginRes.body.error.code).toBe('CORS_NOT_ALLOWED');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });

  it('sanitizes HTML document downloads and sets X-Content-Type-Options nosniff', async () => {
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.token;

    const tmplRes = await db.query(
      `SELECT id FROM document_templates WHERE company_id = $1 LIMIT 1;`,
      [akmCompanyId]
    );
    const tmplId = tmplRes.rows[0]?.id || '11111111-1111-1111-1111-111111111119';
    if (!tmplRes.rows[0]) {
      await db.query(
        `INSERT INTO document_templates (id, company_id, name, module_api_name, content_html)
         VALUES ($1, $2, 'Sec Test Template', 'invoices', '<p>Test</p>');`,
        [tmplId, akmCompanyId]
      );
    }

    const docInsert = await db.query(
      `INSERT INTO generated_documents (
         company_id, template_id, module_api_name, document_number, document_purpose,
         status, page_size, output_format, file_size_bytes, checksum_sha256,
         content_snapshot_html, data_snapshot
       ) VALUES (
         $1, $2, 'invoices', 'INV-XSS-1', 'INVOICE', 'ISSUED', 'A4', 'HTML',
         64, 'abc',
         '<div><script>alert(9)</script><img src="x" onerror="alert(10)"><p>Clean Body</p></div>',
         '{}'::jsonb
       ) RETURNING id;`,
      [akmCompanyId, tmplId]
    );
    const docId = docInsert.rows[0].id;

    const dlRes = await request(app, 'GET', `/api/v1/documents/${docId}/download?filename=inv%0d%0a%22test%22`, {
      headers: {
        authorization: `Bearer ${token}`,
        'x-company-id': akmCompanyId,
      },
    });
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(dlRes.headers['content-disposition']).toBe('attachment; filename="invtest.html"');
    expect(String(dlRes.body)).not.toMatch(/<script/i);
    expect(String(dlRes.body)).not.toMatch(/onerror\s*=/i);
    expect(String(dlRes.body)).toContain('Clean Body');
  });
});
