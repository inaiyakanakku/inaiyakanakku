import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId;
let ownerUserId;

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

describe('User Image Upload and Profile Management', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;
    companyId = login.body.data.activeCompany.id;
    ownerUserId = login.body.data.user.id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. Updates current user profile image via PATCH /api/v1/auth/profile', async () => {
    const sampleAvatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const res = await request(app, 'PATCH', '/api/v1/auth/profile', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Sundharesan Admin',
        imageUrl: sampleAvatar,
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.displayName).toBe('Sundharesan Admin');
    expect(res.body.data.imageUrl).toBe(sampleAvatar);

    // Verify database record
    const userRow = await db.query(`SELECT display_name, image_url FROM users WHERE id = $1;`, [ownerUserId]);
    expect(userRow.rows[0].display_name).toBe('Sundharesan Admin');
    expect(userRow.rows[0].image_url).toBe(sampleAvatar);
  });

  it('2. Login response returns updated user imageUrl', async () => {
    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });

    expect(login.status).toBe(200);
    expect(login.body.data.user.imageUrl).toBeTruthy();
    expect(login.body.data.user.imageUrl).toContain('data:image/png;base64');
  });

  it('3. Invites new team member with profile image', async () => {
    // Ensure workspace is on Growth plan so team member quota accommodates the invite
    await request(app, 'POST', '/api/v1/billing/upgrade', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { planId: 'growth', billingCycle: 'MONTHLY', idempotencyKey: 'user-img-growth-upgrade' },
    });

    const memberPhoto = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

    const res = await request(app, 'POST', `/api/v1/companies/${companyId}/users`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        email: 'ramesh.manager@akmillets.com',
        displayName: 'Ramesh Manager',
        roleId: '00000000-0000-0000-0000-000000000002', // Manager
        imageUrl: memberPhoto,
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.displayName).toBe('Ramesh Manager');
    expect(res.body.data.imageUrl).toBe(memberPhoto);
  });

  it('4. Lists company users including their avatar/image_url', async () => {
    const res = await request(app, 'GET', `/api/v1/companies/${companyId}/users`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    const users = res.body.data;
    expect(users.length).toBeGreaterThanOrEqual(2);

    const ramesh = users.find((u) => u.email === 'ramesh.manager@akmillets.com');
    expect(ramesh).toBeDefined();
    expect(ramesh.imageUrl).toBeTruthy();
    expect(ramesh.imageUrl).toContain('data:image/webp');
  });

  it('5. Updates team member user image via company membership patch', async () => {
    const listRes = await request(app, 'GET', `/api/v1/companies/${companyId}/users`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const ramesh = listRes.body.data.find((u) => u.email === 'ramesh.manager@akmillets.com');

    const updatedPhoto = 'data:image/png;base64,updatedPhotoData';
    const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/users/${ramesh.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        imageUrl: updatedPhoto,
        displayName: 'Ramesh K.',
      },
    });

    expect(patchRes.status).toBe(200);

    const userRow = await db.query(`SELECT display_name, image_url FROM users WHERE id = $1;`, [ramesh.id]);
    expect(userRow.rows[0].display_name).toBe('Ramesh K.');
    expect(userRow.rows[0].image_url).toBe(updatedPhoto);
  });
});

