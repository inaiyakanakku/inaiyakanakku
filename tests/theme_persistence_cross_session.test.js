import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;

async function request(app, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }
  normalizedHeaders['content-type'] = normalizedHeaders['content-type'] || 'application/json';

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
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Cross-Session & Multi-Browser Theme and Preferences Persistence', () => {
  let adminToken;
  let companyId;

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // Login as admin
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: {
        email: 'admin@akmillets.com',
        password: 'Password123!',
      },
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeDefined();
    adminToken = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
    expect(companyId).toBe('11111111-1111-1111-1111-111111111111');
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('allows saving theme and appearance preferences to the backend database', async () => {
    const payload = {
      themePreset: 'emerald',
      displayMode: 'dark',
      customPrimary: '#059669',
      radiusPreset: 'xl',
      fontPreset: 'ibm-plex-sans',
      saveButtonTheme: 'success',
      saveButtonCustom: '#10b981',
      cancelButtonTheme: 'subtle_gray',
      cancelButtonCustom: '#334155',
      freezeScreenPreset: 'midnight',
      freezeScreenCustom: '#0f172a',
      freezeScreenOpacity: 0.65,
      freezeScreenBlur: 'large',
      sidebarStyle: 'lyte-brand',
      sidebarActiveStyle: 'gradient-curved-bar',
      sidebarHoverStyle: 'glow',
      sidebarHoverColor: '#059669',
      sidebarIconStyle: 'themed',
      sidebarWidthPreset: 'spacious',
      sidebarShowGroupLabels: true,
      sidebarHeaderStyle: 'badge',
    };

    const saveRes = await request(app, 'POST', '/api/v1/layouts/theme', {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: payload,
    });

    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);
    expect(saveRes.body.data.themePreset).toBe('emerald');
    expect(saveRes.body.data.displayMode).toBe('dark');
    expect(saveRes.body.data.radiusPreset).toBe('xl');
    expect(saveRes.body.data.fontPreset).toBe('ibm-plex-sans');
    expect(saveRes.body.data.freezeScreenPreset).toBe('midnight');
    expect(saveRes.body.data.freezeScreenOpacity).toBe(0.65);
    expect(saveRes.body.data.sidebarActiveStyle).toBe('gradient-curved-bar');
    expect(saveRes.body.data.sidebarHeaderStyle).toBe('badge');
  });

  it('restores all saved appearance preferences when logging in from a second browser', async () => {
    // Simulate Browser B login
    const browserBLoginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: {
        email: 'admin@akmillets.com',
        password: 'Password123!',
      },
    });

    expect(browserBLoginRes.status).toBe(200);
    const browserBToken = browserBLoginRes.body.data.token;

    // Browser B fetches theme on initialization/login
    const themeRes = await request(app, 'GET', '/api/v1/layouts/theme', {
      headers: { Authorization: `Bearer ${browserBToken}` },
    });

    expect(themeRes.status).toBe(200);
    expect(themeRes.body.success).toBe(true);
    const data = themeRes.body.data;

    expect(data.themePreset).toBe('emerald');
    expect(data.displayMode).toBe('dark');
    expect(data.customPrimary).toBe('#059669');
    expect(data.radiusPreset).toBe('xl');
    expect(data.fontPreset).toBe('ibm-plex-sans');
    expect(data.saveButtonTheme).toBe('success');
    expect(data.freezeScreenPreset).toBe('midnight');
    expect(data.freezeScreenOpacity).toBe(0.65);
    expect(data.freezeScreenBlur).toBe('large');
    expect(data.sidebarStyle).toBe('lyte-brand');
    expect(data.sidebarActiveStyle).toBe('gradient-curved-bar');
    expect(data.sidebarHoverStyle).toBe('glow');
    expect(data.sidebarWidthPreset).toBe('spacious');
    expect(data.sidebarHeaderStyle).toBe('badge');
  });

  it('persists and restores billing preferences (default customer mode) across sessions', async () => {
    // 1. Update preference in Browser A
    const putRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { default_customer_mode: 'COUNTER_LOGIN' },
    });

    expect(putRes.status).toBe(200);

    // 2. Fetch in Browser B
    const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.default_customer_mode).toBe('COUNTER_LOGIN');
  });
});
