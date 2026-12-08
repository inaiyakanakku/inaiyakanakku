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
    headers: extraHeaders = {},
  }: {
    method?: string;
    body?: any;
    token?: string;
    companyId?: string;
    headers?: Record<string, string>;
  } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extraHeaders,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (companyId) headers['X-Company-Id'] = companyId;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, json, data: json?.data ?? json };
}

describe('Mobile Offline Sync Idempotency & Chained Replay', () => {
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
        email: 'offline-sync-test@example.com',
        password: 'Password123!',
        displayName: 'Offline Test Owner',
        companyName: 'Offline Sync Enterprises',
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

  it('replays POST /customers idempotently without creating duplicate customers', async () => {
    const key = 'mob_q_cust_offline_001';
    const first = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': key },
      body: {
        displayName: 'Kaveri Wholesale Mart',
        phone: '9876501234',
        customerType: 'WHOLESALE',
      },
    });
    expect(first.status).toBe(201);
    expect(first.data.id).toBeTruthy();

    const retry = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': key },
      body: {
        displayName: 'Kaveri Wholesale Mart',
        phone: '9876501234',
        customerType: 'WHOLESALE',
      },
    });
    expect(retry.status).toBe(201);
    expect(retry.data.id).toBe(first.data.id);

    const list = await api('/customers?limit=50', { token, companyId });
    expect(list.status).toBe(200);
    const matches = (list.data.rows || list.data).filter(
      (c: any) => c.display_name === 'Kaveri Wholesale Mart'
    );
    expect(matches.length).toBe(1);
  });

  it('replays POST /products idempotently without creating duplicate products', async () => {
    const key = 'mob_q_prod_offline_001';
    const payload = {
      name: 'Organic Jaggery 1KG',
      sku: 'JAG-1KG',
      measurementType: 'WEIGHT',
      sellingPrice: 120,
      unitRate: 120,
      unitOfMeasure: 'KG',
      taxRate: 5,
      isTaxInclusive: true,
    };

    const first = await api('/products', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': key },
      body: payload,
    });
    expect(first.status).toBe(201);
    expect(first.data.id).toBeTruthy();

    const retry = await api('/products', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': key },
      body: payload,
    });
    expect(retry.status).toBe(201);
    expect(retry.data.id).toBe(first.data.id);

    const list = await api('/products?limit=50', { token, companyId });
    const matches = (list.data.rows || list.data).filter(
      (p: any) => p.name === 'Organic Jaggery 1KG'
    );
    expect(matches.length).toBe(1);
  });

  it('replays POST /invoices and POST /payments idempotently across network retries', async () => {
    const cust = await api('/customers', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': 'mob_chain_cust_1' },
      body: { displayName: 'Chained Offline Buyer', phone: '9123456780' },
    });
    const prod = await api('/products', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': 'mob_chain_prod_1' },
      body: {
        name: 'Chained Offline Item',
        measurementType: 'QUANTITY',
        sellingPrice: 250,
        unitRate: 250,
        unitOfMeasure: 'PCS',
        taxRate: 0,
        isTaxInclusive: false,
      },
    });
    expect(cust.status).toBe(201);
    expect(prod.status).toBe(201);

    const invKey = 'mob_q_inv_offline_001';
    const invPayload = {
      customerId: cust.data.id,
      customerName: 'Chained Offline Buyer',
      extraDiscount: 0,
      amountPaid: 0,
      paymentMode: 'CASH',
      items: [
        {
          productId: prod.data.id,
          productName: 'Chained Offline Item',
          unit: 'PCS',
          quantity: 2,
          unitPrice: 250,
          taxRate: 0,
          isTaxInclusive: false,
        },
      ],
    };

    const inv1 = await api('/invoices', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': invKey },
      body: invPayload,
    });
    const inv2 = await api('/invoices', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': invKey },
      body: invPayload,
    });

    expect(inv1.status).toBe(201);
    expect(inv2.status).toBe(201);
    expect(inv2.data.id).toBe(inv1.data.id);
    expect(inv2.data.invoice_number).toBe(inv1.data.invoice_number);

    const invList = await api('/invoices?limit=50', { token, companyId });
    const invRows = (invList.data.rows || invList.data).filter(
      (r: any) => r.customer_name === 'Chained Offline Buyer'
    );
    expect(invRows.length).toBe(1);
    expect(invRows[0].customer_public_id).toBe(cust.data.public_id);
    expect(invRows[0].customer_org_record_id).toBe(cust.data.org_record_id);

    const custViaOrgId = await api(`/customers/${invRows[0].customer_org_record_id}`, { token, companyId });
    expect(custViaOrgId.status).toBe(200);
    expect(custViaOrgId.data.display_name).toBe('Chained Offline Buyer');

    const payKey = 'mob_q_pay_offline_001';
    const payPayload = {
      customerId: cust.data.id,
      customerName: 'Chained Offline Buyer',
      amount: 200,
      paymentMethod: 'UPI',
      idempotencyKey: payKey,
      allocations: [
        {
          invoiceId: inv1.data.id,
          invoiceNumber: inv1.data.invoice_number,
          amount: 200,
        },
      ],
    };

    const pay1 = await api('/payments', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': payKey },
      body: payPayload,
    });
    const pay2 = await api('/payments', {
      method: 'POST',
      token,
      companyId,
      headers: { 'Idempotency-Key': payKey },
      body: payPayload,
    });

    expect(pay1.status).toBe(201);
    expect(pay2.status).toBe(200);
    expect(pay2.data.id).toBe(pay1.data.id);

    const invAfter = await api(`/invoices/${inv1.data.id}`, { token, companyId });
    expect(Number(invAfter.data.amount_paid)).toBe(200);
    expect(Number(invAfter.data.balance_due)).toBe(300);
    expect(invAfter.data.status).toBe('PARTIALLY_PAID');
  });

  it('allows Idempotency-Key in CORS Access-Control-Allow-Headers preflight', async () => {
    const res = await fetch(`${baseUrl}/invoices`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:8081',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, Authorization, X-Company-Id, Idempotency-Key',
      },
    });
    expect(res.status).toBe(204);
    const allowHeaders = res.headers.get('access-control-allow-headers') || '';
    expect(allowHeaders).toContain('Idempotency-Key');
  });
});
