import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db: any;
let server: any;
let baseUrl = '';

async function api(
  path: string,
  {
    method = 'GET',
    body,
    token,
    companyId,
  }: {
    method?: string;
    body?: any;
    token?: string;
    companyId?: string;
  } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, data: json?.data ?? json };
}

describe('Customer Default Discount Percentage (V052)', () => {
  let token = '';
  let companyId = '';

  beforeAll(async () => {
    db = new PGlite();
    await runMigrations(db);
    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
        resolve();
      });
    });

    const reg = await api('/auth/register', {
      method: 'POST',
      body: {
        email: 'discount-test@example.com',
        password: 'Password123!',
        displayName: 'Discount Owner',
        companyName: 'Discount Test Co',
        baseCurrency: 'INR',
      },
    });
    expect(reg.status).toBe(201);
    token = reg.data.token;
    companyId = reg.data.activeCompany.id;
  }, 60000);

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    if (db) {
      await db.close();
    }
  });

  it('defaults customer default_discount_percent to 0 and supports create + update (0-100%)', async () => {
    const createdDefault = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Standard Retail Buyer',
        phone: '9876500001',
      },
    });
    expect(createdDefault.status).toBe(201);
    expect(createdDefault.data.default_discount_percent).toBe(0);

    const createdVip = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'VIP Wholesale Partner',
        phone: '9876500002',
        customerType: 'WHOLESALE',
        defaultDiscountPercent: 12.5,
      },
    });
    expect(createdVip.status).toBe(201);
    expect(createdVip.data.default_discount_percent).toBe(12.5);

    const fetched = await api(`/customers/${createdVip.data.org_record_id}`, {
      token,
      companyId,
    });
    expect(fetched.status).toBe(200);
    expect(fetched.data.default_discount_percent).toBe(12.5);

    const updated = await api(`/customers/${createdDefault.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { defaultDiscountPercent: 7.5 },
    });
    expect(updated.status).toBe(200);
    expect(updated.data.default_discount_percent).toBe(7.5);

    const resetToZero = await api(`/customers/${createdDefault.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { defaultDiscountPercent: 0 },
    });
    expect(resetToZero.status).toBe(200);
    expect(resetToZero.data.default_discount_percent).toBe(0);

    const listRes = await api('/customers?limit=20', { token, companyId });
    expect(listRes.status).toBe(200);
    const vipRow = listRes.data.find((c: any) => c.id === createdVip.data.id);
    expect(vipRow.default_discount_percent).toBe(12.5);
  });

  it('rejects out-of-range or invalid defaultDiscountPercent values cleanly', async () => {
    const tooHigh = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Invalid High Discount',
        phone: '9876500003',
        defaultDiscountPercent: 120,
      },
    });
    expect(tooHigh.status).toBe(400);

    const negative = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Invalid Negative Discount',
        phone: '9876500004',
        defaultDiscountPercent: -5,
      },
    });
    expect(negative.status).toBe(400);

    const nonNumeric = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Invalid String Discount',
        phone: '9876500005',
        defaultDiscountPercent: 'abc',
      },
    });
    expect(nonNumeric.status).toBe(400);
  });
});
