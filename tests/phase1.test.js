import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;

// Helper to simulate express request without opening a real socket
async function request(app, method, url, { body, headers = {} } = {}) {
  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...headers },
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

describe('Phase 1 — Platform Skeleton, PostgreSQL & REST API Baseline', () => {
  beforeAll(async () => {
    // In-memory clean PostgreSQL instance for automated testing
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. GET /api/v1/health returns healthy and confirms PostgreSQL connection', async () => {
    const res = await request(app, 'GET', '/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(res.body.database.status).toBe('connected');
  });

  it('2. GET /api/v1/version returns deployment and phase metadata', async () => {
    const res = await request(app, 'GET', '/api/v1/version');
    expect(res.status).toBe(200);
    expect(res.body.version).toBe('1.0.0-phase1');
    expect(res.body.supportedApiVersions).toContain('v1');
  });

  it('3. POST /api/v1/auth/login rejects invalid credentials', async () => {
    const res = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'WrongPassword!' }
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('4. POST /api/v1/auth/login succeeds with valid credentials and returns session token', async () => {
    const res = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe('admin@akmillets.com');
    expect(res.body.data.activeCompany.displayName).toBe('AK Millet Snacks');
  });

  it('5. Tenant Isolation: User cannot access another company to which they have no membership', async () => {
    // 5a. Login as Zenith admin
    const zenithLogin = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'zenith.admin@zenith.com', password: 'Password123!' }
    });
    const zenithToken = zenithLogin.body.data.token;

    // 5b. Attempt to switch or view AK Millet Snacks (Company ID 11111111-1111-1111-1111-111111111111)
    const crossAccess = await request(app, 'POST', '/api/v1/me/active-company', {
      headers: { authorization: `Bearer ${zenithToken}` },
      body: { companyId: '11111111-1111-1111-1111-111111111111' }
    });

    expect(crossAccess.status).toBe(403);
    expect(crossAccess.body.error.code).toBe('TENANT_ACCESS_DENIED');
  });

  it('6. Multi-tenant company context and permissions verification', async () => {
    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    const token = login.body.data.token;

    const meRes = await request(app, 'GET', '/api/v1/me', {
      headers: { authorization: `Bearer ${token}` }
    });

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('admin@akmillets.com');
    expect(meRes.body.data.isOwner).toBe(true);
    expect(meRes.body.data.permissions).toContain('company:manage');
    expect(meRes.body.data.permissions).toContain('invoices:issue');
  });

  it('7. Audit event is properly recorded on login in PostgreSQL', async () => {
    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    const token = login.body.data.token;

    const auditRes = await request(app, 'GET', '/api/v1/audit-events', {
      headers: { authorization: `Bearer ${token}` }
    });

    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThan(0);
    expect(auditRes.body.data.some(e => e.action === 'AUTH_LOGIN')).toBe(true);
  });

  it('8. POST /api/v1/auth/logout revokes session in PostgreSQL', async () => {
    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    const token = login.body.data.token;

    // Logout
    const logoutRes = await request(app, 'POST', '/api/v1/auth/logout', {
      headers: { authorization: `Bearer ${token}` }
    });
    expect(logoutRes.status).toBe(200);

    // Subsequent authenticated request using revoked token must fail with 401
    const meRes = await request(app, 'GET', '/api/v1/me', {
      headers: { authorization: `Bearer ${token}` }
    });
    expect(meRes.status).toBe(401);
    expect(meRes.body.error.code).toBe('SESSION_EXPIRED');
  });
});
