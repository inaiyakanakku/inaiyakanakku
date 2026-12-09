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

  it('creates invoice accurately with fractional quantity (< 1) without triggering SERVER_CALCULATION_MISMATCH', async () => {
    const custRes = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Weight Buyer',
        phone: '9876500010',
        defaultDiscountPercent: 0,
      },
    });
    expect(custRes.status).toBe(201);

    const prodRes = await api('/products', {
      method: 'POST',
      token,
      companyId,
      body: {
        name: 'Pure Honey 1KG',
        measurementType: 'WEIGHT',
        sellingPrice: 1125,
        unitRate: 1125,
        unitOfMeasure: 'KG',
        taxRate: 0,
        isTaxInclusive: false,
      },
    });
    expect(prodRes.status).toBe(201);

    // 0.5 KG @ 1125 + 1 item @ 821.50 = 1384.00
    const invRes = await api('/invoices', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerId: custRes.data.id,
        customerName: 'Weight Buyer',
        grandTotal: 1384,
        roundOff: 0,
        extraDiscount: 0,
        items: [
          {
            productId: prodRes.data.id,
            productName: 'Pure Honey 1KG',
            unit: 'KG',
            quantity: 0.5,
            unitPrice: 1125,
            taxPercent: 0,
            isTaxInclusive: false,
            discountPercent: 0,
          },
          {
            productName: 'Millet Pack',
            unit: 'PCS',
            quantity: 1,
            unitPrice: 821.5,
            taxPercent: 0,
            isTaxInclusive: false,
            discountPercent: 0,
          },
        ],
      },
    });
    expect(invRes.status).toBe(201);
    expect(Number(invRes.data.grand_total)).toBe(1384);
  });

  it('preserves fractional quantities (< 1) in quotations and converts to invoice accurately', async () => {
    const quoRes = await api('/quotations', {
      method: 'POST',
      token,
      companyId,
      body: {
        customerName: 'Quotation Weight Buyer',
        placeOfSupply: '33-Tamil Nadu',
        extraDiscount: 0,
        roundOff: true,
        items: [
          {
            productName: 'Pure Honey 1KG',
            unit: 'KG',
            quantity: 0.5,
            unitPrice: 1125,
            taxPercent: 0,
            isTaxInclusive: false,
            discountPercent: 0,
          },
        ],
      },
    });
    expect(quoRes.status).toBe(201);
    expect(Number(quoRes.data.grand_total)).toBe(563);
    const items = Array.isArray(quoRes.data.items)
      ? quoRes.data.items
      : JSON.parse(quoRes.data.items || '[]');
    expect(Number(items[0].quantity)).toBe(0.5);

    const convRes = await api(`/quotations/${quoRes.data.id}/convert`, {
      method: 'POST',
      token,
      companyId,
    });
    expect(convRes.status).toBe(200);
    expect(Number(convRes.data.invoice.grand_total)).toBe(563);
  });

  it('auto-generates unique sequential CUST-XXX codes on customer create when omitted and backfills null codes on edit', async () => {
    const auto1 = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Auto Code Buyer 1',
        phone: '9876500101',
        customerCode: '',
      },
    });
    expect(auto1.status).toBe(201);
    expect(auto1.data.customer_code).toMatch(/^CUST-\d{3,}$/);

    const auto2 = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Auto Code Buyer 2',
        phone: '9876500102',
      },
    });
    expect(auto2.status).toBe(201);
    expect(auto2.data.customer_code).toMatch(/^CUST-\d{3,}$/);
    expect(auto2.data.customer_code).not.toBe(auto1.data.customer_code);

    // Manual customer code stays intact and jumps sequence cleanly without collisions
    const manualRes = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Manual High Code Buyer',
        phone: '9876500103',
        customerCode: 'CUST-090',
      },
    });
    expect(manualRes.status).toBe(201);
    expect(manualRes.data.customer_code).toBe('CUST-090');

    const auto3 = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Auto Code Buyer 3',
        phone: '9876500104',
      },
    });
    expect(auto3.status).toBe(201);
    expect(auto3.data.customer_code).toBe('CUST-091');

    // Duplicate manual code returns 409 DUPLICATE_CODE
    const dupManual = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      body: {
        displayName: 'Dup Code Buyer',
        phone: '9876500105',
        customerCode: 'CUST-090',
      },
    });
    expect(dupManual.status).toBe(409);

    // Simulate legacy null customer_code row and verify PATCH backfills a unique code automatically
    await db.query(`UPDATE customers SET customer_code = NULL WHERE id = $1;`, [auto1.data.id]);
    const patchRes = await api(`/customers/${auto1.data.id}`, {
      method: 'PATCH',
      token,
      companyId,
      body: { displayName: 'Auto Code Buyer 1 Updated' },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.data.customer_code).toMatch(/^CUST-\d{3,}$/);
  });
});
