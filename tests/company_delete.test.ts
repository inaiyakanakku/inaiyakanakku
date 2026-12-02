import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db: any;
let app: any;
let ownerToken: string;
let ownerUserId: string;
const primaryCompanyId = '11111111-1111-1111-1111-111111111111';

async function request(method: string, url: string, { body, headers = {} }: any = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req: any = {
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
  const responseHeaders: Record<string, any> = {};

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: any) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data: any) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
    };

    app.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

async function createSecondaryOrgWithOwner(displayName: string, roleName = 'Owner') {
  const compRes = await db.query(
    `INSERT INTO companies (legal_name, display_name, country_code, timezone, base_currency, status)
     VALUES ($1, $1, 'IN', 'Asia/Kolkata', 'INR', 'ACTIVE')
     RETURNING id;`,
    [displayName]
  );
  const newCompanyId = compRes.rows[0].id;

  await db.query(
    `INSERT INTO company_memberships (company_id, user_id, status)
     VALUES ($1, $2, 'ACTIVE');`,
    [newCompanyId, ownerUserId]
  );

  const roleRes = await db.query(
    `SELECT id FROM roles WHERE LOWER(role_name) = LOWER($1) AND company_id IS NULL LIMIT 1;`,
    [roleName]
  );
  if (roleRes.rows.length > 0) {
    await db.query(
      `INSERT INTO user_role_assignments (company_id, user_id, role_id)
       VALUES ($1, $2, $3);`,
      [newCompanyId, ownerUserId, roleRes.rows[0].id]
    );
  }

  return newCompanyId;
}

describe('Organization Switcher & Delete API (DELETE /api/v1/companies/:companyId)', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request('POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;
    ownerUserId = login.body.data.user.id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('rejects invalid UUID and non-member organization deletion', async () => {
    const invalidRes = await request('DELETE', '/api/v1/companies/not-a-uuid', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe('INVALID_PARAM');

    const foreignRes = await request('DELETE', '/api/v1/companies/99999999-9999-9999-9999-999999999999', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(foreignRes.status).toBe(403);
    expect(foreignRes.body.error.code).toBe('CROSS_TENANT_ACCESS_DENIED');
  });

  it('prevents deleting the user only remaining organization', async () => {
    const res = await request('DELETE', `/api/v1/companies/${primaryCompanyId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('LAST_ORGANIZATION_CANNOT_DELETE');
  });

  it('prevents deleting an inactive organization where user only has Viewer role', async () => {
    const viewerOrgId = await createSecondaryOrgWithOwner('Readonly Org', 'Viewer');
    const res = await request('DELETE', `/api/v1/companies/${viewerOrgId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    // Clean up test org directly so subsequent tests remain isolated
    await db.query(`DELETE FROM companies WHERE id = $1;`, [viewerOrgId]);
  });

  it('deletes an inactive duplicate organization (including products & categories) without disturbing active org', async () => {
    const dupOrgId = await createSecondaryOrgWithOwner('AK MILLET SNACKS', 'Owner');

    // Seed category & product with ON DELETE RESTRICT foreign key between them
    const catRes = await db.query(
      `INSERT INTO product_categories (company_id, name) VALUES ($1, 'Snacks') RETURNING id;`,
      [dupOrgId]
    );
    await db.query(
      `INSERT INTO products (company_id, category_id, sku, name, measurement_type) VALUES ($1, $2, 'SKU-DUP-1', 'Murukku', 'QUANTITY');`,
      [dupOrgId, catRes.rows[0].id]
    );

    const delRes = await request('DELETE', `/api/v1/companies/${dupOrgId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.success).toBe(true);
    expect(delRes.body.data.deletedCompanyId).toBe(dupOrgId);
    expect(delRes.body.data.switchedCompany).toBe(false);
    expect(delRes.body.data.activeCompany.id).toBe(primaryCompanyId);
    expect(delRes.body.data.companies.map((c: any) => c.id)).toEqual([primaryCompanyId]);

    const verifyRow = await db.query(`SELECT id FROM companies WHERE id = $1;`, [dupOrgId]);
    expect(verifyRow.rows.length).toBe(0);
  });

  it('switches active session automatically when deleting the currently active organization', async () => {
    const secondOrgId = await createSecondaryOrgWithOwner('AK MILLET SNACKS DUPLICATE', 'Owner');

    // Switch session to secondOrgId first
    const switchRes = await request('POST', '/api/v1/me/active-company', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { companyId: secondOrgId },
    });
    expect(switchRes.status).toBe(200);

    // Delete the active organization (secondOrgId)
    const delRes = await request('DELETE', `/api/v1/companies/${secondOrgId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedCompanyId).toBe(secondOrgId);
    expect(delRes.body.data.switchedCompany).toBe(true);
    expect(delRes.body.data.activeCompany.id).toBe(primaryCompanyId);
    expect(delRes.body.data.companies.length).toBe(1);

    // Confirm /api/v1/me now resolves to primaryCompanyId
    const meRes = await request('GET', '/api/v1/me', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.activeCompany.id).toBe(primaryCompanyId);
  });
});
