import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111';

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

describe('Module Navigation Ordering & Removal Settings', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('returns default module_navigation_config, persists custom order & hidden modules, and blocks hiding all modules', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    const initRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(initRes.status).toBe(200);
    expect(initRes.body.data.module_navigation_config).toBeDefined();
    expect(initRes.body.data.module_navigation_config.order).toHaveLength(13);
    expect(initRes.body.data.module_navigation_config.hidden).toEqual([]);

    const allHiddenRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        module_navigation_config: {
          order: initRes.body.data.module_navigation_config.order,
          hidden: initRes.body.data.module_navigation_config.order,
        },
      },
    });
    expect(allHiddenRes.status).toBe(400);

    const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        module_navigation_config: {
          order: ['invoices', 'customers', 'overview', 'products'],
          hidden: ['orders', 'expenses'],
        },
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.module_navigation_config.order.slice(0, 4)).toEqual([
      'invoices',
      'customers',
      'overview',
      'products',
    ]);
    expect(patchRes.body.data.module_navigation_config.order).toHaveLength(13);
    expect(patchRes.body.data.module_navigation_config.hidden).toEqual(['orders', 'expenses']);

    const reloadRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(reloadRes.status).toBe(200);
    expect(reloadRes.body.data.module_navigation_config.order.slice(0, 4)).toEqual([
      'invoices',
      'customers',
      'overview',
      'products',
    ]);
    expect(reloadRes.body.data.module_navigation_config.hidden).toEqual(['orders', 'expenses']);
  });
});
