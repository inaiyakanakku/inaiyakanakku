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

describe('Form Modules Ordering, System Add-Back & Custom Module Permanent Delete', () => {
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

  it('lists only the 9 form modules (excluding overview, reports, workflows, communications) and allows system remove/add-back', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    const initRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(initRes.status).toBe(200);
    const initOrder = initRes.body.data.module_navigation_config.order;
    expect(initOrder).toEqual([
      'customers',
      'products',
      'invoices',
      'quotations',
      'payments',
      'expenses',
      'inventory',
      'accounts',
      'orders',
    ]);
    expect(initOrder).not.toContain('overview');
    expect(initOrder).not.toContain('reports');
    expect(initOrder).not.toContain('workflows');
    expect(initOrder).not.toContain('communications');
    expect(initRes.body.data.module_navigation_config.hidden).toEqual([]);

    // Fixed non-form tabs sent in order/hidden must be stripped cleanly
    const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        module_navigation_config: {
          order: ['overview', 'invoices', 'customers', 'workflows', 'products'],
          hidden: ['reports', 'communications', 'orders', 'expenses'],
        },
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.module_navigation_config.order.slice(0, 3)).toEqual([
      'invoices',
      'customers',
      'products',
    ]);
    expect(patchRes.body.data.module_navigation_config.order).toHaveLength(9);
    expect(patchRes.body.data.module_navigation_config.hidden).toEqual(['orders', 'expenses']);

    // System modules can be added back cleanly
    const restoreRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        module_navigation_config: {
          order: patchRes.body.data.module_navigation_config.order,
          hidden: ['orders'],
        },
      },
    });
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.module_navigation_config.hidden).toEqual(['orders']);
  });

  it('starts with no phantom custom modules, supports toggling status, reordering custom modules, and permanently deleting custom modules', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    // Fresh DB should contain no phantom hardcoded custom modules (no vendor_contracts / delivery_challans)
    const emptyRes = await request(app, 'GET', '/api/v1/custom-modules?status=ALL', {
      headers: authHeaders,
    });
    expect(emptyRes.status).toBe(200);
    expect((emptyRes.body.data || []).some((m) => m.api_name === 'vendor_contracts' || m.api_name === 'delivery_challans')).toBe(false);

    const createModRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: authHeaders,
      body: {
        apiName: 'site_visits',
        labelSingular: 'Site Visit',
        labelPlural: 'Site Visits',
        icon: 'FolderKanban',
      },
    });
    expect(createModRes.status).toBe(201);
    const modId = createModRes.body.data.id;

    // Toggling status to INACTIVE keeps it under ?status=ALL while omitting it from active sidebar list
    const inactiveRes = await request(app, 'PATCH', `/api/v1/custom-modules/${modId}`, {
      headers: authHeaders,
      body: { status: 'INACTIVE' },
    });
    expect(inactiveRes.status).toBe(200);
    expect(inactiveRes.body.data.status).toBe('INACTIVE');

    const activeOnly = await request(app, 'GET', '/api/v1/custom-modules', { headers: authHeaders });
    expect((activeOnly.body.data || []).some((m) => m.id === modId)).toBe(false);

    const allMods = await request(app, 'GET', '/api/v1/custom-modules?status=ALL', { headers: authHeaders });
    expect((allMods.body.data || []).some((m) => m.id === modId && m.status === 'INACTIVE')).toBe(true);

    // Re-activate custom module
    const activeRes = await request(app, 'PATCH', `/api/v1/custom-modules/${modId}`, {
      headers: authHeaders,
      body: { status: 'ACTIVE' },
    });
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.status).toBe('ACTIVE');

    // Save custom module inside ordered form modules list (trying to hide custom module is ignored)
    const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        module_navigation_config: {
          order: ['custom:site_visits', 'invoices', 'customers'],
          hidden: ['custom:site_visits', 'orders'],
        },
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.module_navigation_config.order[0]).toBe('custom:site_visits');
    expect(patchRes.body.data.module_navigation_config.hidden).toEqual(['orders']);

    // Permanently delete custom module with force=true
    const delRes = await request(app, 'DELETE', `/api/v1/custom-modules/${modId}?force=true`, {
      headers: authHeaders,
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.success).toBe(true);

    // Custom module no longer exists in DB and is cleaned up from module_navigation_config
    const listRes = await request(app, 'GET', '/api/v1/custom-modules', {
      headers: authHeaders,
    });
    expect(listRes.status).toBe(200);
    expect((listRes.body.data || []).some((m) => m.api_name === 'site_visits')).toBe(false);

    const settingsRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.module_navigation_config.order).not.toContain('custom:site_visits');
  });
});
