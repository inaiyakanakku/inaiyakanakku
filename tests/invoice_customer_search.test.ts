import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { matchesCustomerQuery } from '../src/lib/customerSearch';

let db: any;
let app: any;
let token: string;
const companyId = '11111111-1111-1111-1111-111111111111';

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

describe('matchesCustomerQuery (Frontend Invoice & Selector Search)', () => {
  const customer = {
    display_name: 'Karthik traders',
    legal_name: 'Sri Venkateshwara Agro Foods Pvt Ltd',
    phone: '+91 98417-88855',
    gstin: '33ABCDE1234F1Z5',
  };

  it('matches by customer display name (case-insensitive)', () => {
    expect(matchesCustomerQuery(customer, 'karthik')).toBe(true);
  });

  it('matches by company name (legal_name / customer_legal_name / company_name)', () => {
    expect(matchesCustomerQuery(customer, 'venkateshwara agro')).toBe(true);
    expect(
      matchesCustomerQuery(
        { customer_name: 'Ramesh', customer_legal_name: 'NextSpeed Technologies Pvt Ltd', customer_phone: '9000012345' },
        'nextspeed'
      )
    ).toBe(true);
  });

  it('matches by mobile number with or without spaces/punctuation', () => {
    expect(matchesCustomerQuery(customer, '9841788855')).toBe(true);
    expect(matchesCustomerQuery(customer, '98417 88855')).toBe(true);
  });

  it('returns false when neither customer name, mobile, nor company name matches', () => {
    expect(matchesCustomerQuery(customer, 'unrelated entity')).toBe(false);
  });
});

describe('Backend Customer & Invoice Search APIs (Name, Mobile, Company Name)', () => {
  let custId: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request('POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = login.body.data.token;

    const custRes = await db.query(
      `INSERT INTO customers (company_id, customer_code, display_name, legal_name, phone, email, customer_type, status)
       VALUES ($1, 'CUST-SRCH-1', 'Surya Stores', 'Deccan Organics Private Limited', '+91 9876543210', 'surya@deccan.test', 'CORPORATE', 'ACTIVE')
       RETURNING id, COALESCE(public_id, id) AS api_id;`,
      [companyId]
    );
    const internalCustId = custRes.rows[0].id;
    custId = custRes.rows[0].api_id;

    await db.query(
      `INSERT INTO invoices (company_id, customer_id, customer_name, invoice_number, issue_date, status, subtotal, tax_total, grand_total, amount_paid, balance_due)
       VALUES ($1, $2, 'Surya Stores', 'INV-SRCH-001', '2026-12-01', 'ISSUED', 1000, 50, 1050, 0, 1050);`,
      [companyId, internalCustId]
    );
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('GET /api/v1/customers searches by name, formatted/unformatted mobile, and company name (legal_name)', async () => {
    const byName = await request('GET', '/api/v1/customers?search=surya', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(byName.status).toBe(200);
    expect(byName.body.data.some((c: any) => c.id === custId)).toBe(true);

    const byCompany = await request('GET', '/api/v1/customers?search=deccan+organics', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(byCompany.status).toBe(200);
    expect(byCompany.body.data.some((c: any) => c.id === custId)).toBe(true);

    const byMobile = await request('GET', '/api/v1/customers?search=98765-43210', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(byMobile.status).toBe(200);
    expect(byMobile.body.data.some((c: any) => c.id === custId)).toBe(true);
  });

  it('GET /api/v1/invoices returns customer_legal_name and searches by customer name, mobile, and company name', async () => {
    const byName = await request('GET', '/api/v1/invoices?search=Surya', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(byName.status).toBe(200);
    expect(byName.body.data.some((i: any) => i.invoice_number === 'INV-SRCH-001' && i.customer_legal_name === 'Deccan Organics Private Limited')).toBe(true);

    const byCompany = await request('GET', '/api/v1/invoices?search=Deccan', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(byCompany.status).toBe(200);
    expect(byCompany.body.data.some((i: any) => i.invoice_number === 'INV-SRCH-001')).toBe(true);

    const byMobile = await request('GET', '/api/v1/invoices?search=98765%2043210', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(byMobile.status).toBe(200);
    expect(byMobile.body.data.some((i: any) => i.invoice_number === 'INV-SRCH-001')).toBe(true);
  });

  it('GET /api/v1/customers?search=...&status=ALL matches contacts beyond the initial 50-row page', async () => {
    // Insert an older target customer (with INACTIVE status + earlier created_at) and 55 newer fillers
    const targetRes = await db.query(
      `INSERT INTO customers (company_id, customer_code, display_name, legal_name, phone, email, gstin, customer_type, status, created_at)
       VALUES ($1, 'CUST-OLD-60', 'Deepa Retail', 'Deepa Agro Mills LLP', '+91 9123456789', 'deepa@agromills.in', '33AAACD1234E1Z2', 'CORPORATE', 'INACTIVE', now() - interval '10 days')
       RETURNING COALESCE(public_id, id) AS id;`,
      [companyId]
    );
    const oldCustId = targetRes.rows[0].id;

    for (let i = 0; i < 55; i++) {
      await db.query(
        `INSERT INTO customers (company_id, customer_code, display_name, phone, customer_type, status)
         VALUES ($1, $2, $3, $4, 'RETAIL', 'ACTIVE');`,
        [companyId, `FILLER-${i}`, `Filler Contact ${i}`, `9000000${String(i).padStart(3, '0')}`]
      );
    }

    // Default initial list (limit=50, no search) excludes oldCustId
    const initialList = await request('GET', '/api/v1/customers?limit=50', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(initialList.status).toBe(200);
    expect(initialList.body.data.some((c: any) => c.id === oldCustId)).toBe(false);

    // Dynamic server-side search finds oldCustId across all contacts (company name, mobile, email, GSTIN)
    const searchByCompany = await request('GET', '/api/v1/customers?search=agro+mills&status=ALL&limit=100', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(searchByCompany.status).toBe(200);
    expect(searchByCompany.body.data.some((c: any) => c.id === oldCustId)).toBe(true);

    const searchByMobile = await request('GET', '/api/v1/customers?search=9123456789&status=ALL&limit=100', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(searchByMobile.status).toBe(200);
    expect(searchByMobile.body.data.some((c: any) => c.id === oldCustId)).toBe(true);

    const searchByEmail = await request('GET', '/api/v1/customers?search=deepa%40agromills&status=ALL&limit=100', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(searchByEmail.status).toBe(200);
    expect(searchByEmail.body.data.some((c: any) => c.id === oldCustId)).toBe(true);
  });

  it('GET /api/v1/products finds Urad dal murukku via limit=1000 and server-side search even with >50 products', async () => {
    const targetRes = await db.query(
      `INSERT INTO products (company_id, name, sku, hsn_sac, measurement_type, sale_status, tax_rate, billing_frequency)
       VALUES ($1, 'Urad dal murukku', 'URAD-MRK-01', '1905', 'WEIGHT', 'AVAILABLE', 5, 0)
       RETURNING COALESCE(public_id, id) AS id;`,
      [companyId]
    );
    const uradId = targetRes.rows[0].id;

    for (let i = 0; i < 55; i++) {
      await db.query(
        `INSERT INTO products (company_id, name, sku, hsn_sac, measurement_type, sale_status, tax_rate, billing_frequency)
         VALUES ($1, $2, $3, '1905', 'QUANTITY', 'AVAILABLE', 5, 1);`,
        [companyId, `Alpha Snack ${String(i).padStart(2, '0')}`, `ALP-${i}`]
      );
    }

    // Default 50-row limit misses 'Urad dal murukku'
    const defaultCap = await request('GET', '/api/v1/products?frequent=true', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(defaultCap.status).toBe(200);
    expect(defaultCap.body.data.length).toBe(50);
    expect(defaultCap.body.data.some((p: any) => p.id === uradId)).toBe(false);

    // limit=1000 includes it
    const fullLoad = await request('GET', '/api/v1/products?frequent=true&limit=1000', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(fullLoad.status).toBe(200);
    expect(fullLoad.body.data.some((p: any) => p.id === uradId)).toBe(true);

    // Server-side search finds it directly regardless of catalog size
    const searched = await request('GET', '/api/v1/products?search=urad%20dal%20murukku&frequent=true&limit=100', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(searched.status).toBe(200);
    expect(searched.body.data.some((p: any) => p.id === uradId && p.name === 'Urad dal murukku')).toBe(true);
  });
});
