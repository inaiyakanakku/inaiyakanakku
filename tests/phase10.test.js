import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId;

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

describe('Phase 10 — Reporting, GST Outputs, Data Imports/Exports, and Operations', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;

    // Seed test data: Customers (B2B and B2C)
    const custB2B = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerCode: 'CUST-B2B-01',
        displayName: 'Reliance Retail Ltd',
        customerType: 'WHOLESALE',
        gstin: '33AABCR1234A1Z5',
        phone: '+919876543210',
      },
    });

    const custB2C = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerCode: 'CUST-B2C-01',
        displayName: 'Kavitha Ramesh',
        customerType: 'RETAIL',
        phone: '+919842100000',
      },
    });

    // Seed test product
    const prodRes = await request(app, 'POST', '/api/v1/products', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Foxtail Millet Cookies 200g',
        sku: 'SKU-FOX-COOK-200',
        hsnSac: '1905',
        taxRate: 5.0,
        pricingProfile: {
          sellingMode: 'UNIT_RATE',
          unitRate: 150.0,
        },
      },
    });

    // Seed valid invoice 1: B2B
    await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Reliance Retail Ltd',
        invoiceType: 'Regular',
        issueDate: '2026-10-20',
        dueDate: '2026-11-05',
        items: [
          {
            productName: 'Foxtail Millet Cookies 200g',
            hsnSac: '1905',
            quantity: 10,
            unit: 'BOX',
            unitPrice: 150,
            taxPercent: 5,
            discountPercent: 0,
            total: 1500,
          },
        ],
        subtotal: 1500,
        taxTotal: 75,
        extraDiscount: 0,
        roundOff: 0,
        grandTotal: 1575,
        amountPaid: 1000,
      },
    });

    // Seed valid invoice 2: B2C
    await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Kavitha Ramesh',
        invoiceType: 'Regular',
        issueDate: '2026-10-22',
        dueDate: '2026-11-07',
        items: [
          {
            productName: 'Foxtail Millet Cookies 200g',
            hsnSac: '1905',
            quantity: 2,
            unit: 'BOX',
            unitPrice: 150,
            taxPercent: 5,
            discountPercent: 0,
            total: 300,
          },
        ],
        subtotal: 300,
        taxTotal: 15,
        extraDiscount: 0,
        roundOff: 0,
        grandTotal: 315,
        amountPaid: 315,
      },
    });

    // Seed cancelled invoice 3 (should be excluded from sales totals)
    const cancelledInv = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Kavitha Ramesh',
        invoiceType: 'Regular',
        issueDate: '2026-10-23',
        dueDate: '2026-11-08',
        items: [
          {
            productName: 'Foxtail Millet Cookies 200g',
            hsnSac: '1905',
            quantity: 4,
            unit: 'BOX',
            unitPrice: 150,
            taxPercent: 5,
            discountPercent: 0,
            total: 600,
          },
        ],
        subtotal: 600,
        taxTotal: 30,
        extraDiscount: 0,
        roundOff: 0,
        grandTotal: 630,
        amountPaid: 0,
      },
    });

    // Mark invoice 3 as CANCELLED directly
    await db.query(
      `UPDATE invoices SET status = 'CANCELLED' WHERE company_id = '11111111-1111-1111-1111-111111111111' AND (public_id = $1::uuid OR id = $1::uuid);`,
      [cancelledInv.body.data.id]
    );

    // Seed Payment (Separate collection cash)
    await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Reliance Retail Ltd',
        amount: 1000,
        paymentDate: '2026-10-21',
        paymentMode: 'UPI',
        notes: 'Invoice advance payment via GPay',
      },
    });
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. GET /api/v1/reports/definitions lists seeded system report definitions', async () => {
    const res = await request(app, 'GET', '/api/v1/reports/definitions', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(4);

    const keys = res.body.data.map((r) => r.report_key);
    expect(keys).toContain('SALES_REGISTER_DETAILED');
    expect(keys).toContain('GST_GSTR1_SUMMARY');
    expect(keys).toContain('GST_HSN_SUMMARY');
    expect(keys).toContain('COLLECTIONS_RECONCILIATION');
  });

  it('2. POST /api/v1/reports/definitions creates custom report definition', async () => {
    const res = await request(app, 'POST', '/api/v1/reports/definitions', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        reportKey: 'HIGH_VALUE_CUSTOMERS_Q4',
        name: 'High Value Customers Q4',
        description: 'Customers with over ₹50,000 billing',
        category: 'CUSTOM',
        config: { minBilled: 50000 },
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.report_key).toBe('HIGH_VALUE_CUSTOMERS_Q4');
    expect(res.body.data.is_system).toBe(false);
  });

  it('3. POST /api/v1/reports/run reconciles Sales vs Collections and excludes cancelled invoices', async () => {
    const res = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        reportKey: 'SALES_REGISTER_DETAILED',
      },
    });

    expect(res.status).toBe(200);
    const summary = res.body.data.summary.reconciliation;

    // Total taxable sales: 26,100 (seeded) + 1800 (inv 1 & 2) = 27900 (cancelled 630 excluded from sales!)
    expect(summary.totalTaxableSales).toBe(27900);
    expect(summary.totalTax).toBe(1395);
    expect(summary.totalInvoicedValue).toBe(29295);

    // Cancelled invoice reported separately
    expect(summary.cancelledInvoicesCount).toBe(1);
    expect(summary.cancelledInvoicesValue).toBe(630);

    // Billed sales vs Collection cash separation
    expect(summary.totalCollectionsReceived).toBe(7955); // Real collected cash
    expect(summary.totalCollectionsReceived).not.toBe(summary.totalInvoicedValue);

    // List of rows
    expect(Array.isArray(res.body.data.rows)).toBe(true);
    expect(res.body.data.rows.length).toBeGreaterThanOrEqual(4);
  });

  it('4. POST /api/v1/reports/run produces GSTR-1 summary categorizing B2B vs B2C', async () => {
    const res = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        reportKey: 'GST_GSTR1_SUMMARY',
      },
    });

    expect(res.status).toBe(200);
    const extra = res.body.data.summary.extra;

    // Reliance Retail has GSTIN -> B2B
    expect(extra.b2bCount).toBeGreaterThanOrEqual(1);
    expect(extra.b2bTaxable).toBeGreaterThanOrEqual(1500);

    // Kavitha Ramesh and retail customers -> B2C
    expect(extra.b2cCount).toBeGreaterThanOrEqual(1);
    expect(extra.b2cTaxable).toBeGreaterThanOrEqual(300);

    // Rate buckets
    expect(Array.isArray(extra.rateBuckets)).toBe(true);
    const rate5 = extra.rateBuckets.find((b) => parseFloat(b.tax_percent) === 5);
    expect(rate5).toBeDefined();
    expect(parseFloat(rate5.taxable_value)).toBeGreaterThanOrEqual(1800);
  });

  it('5. POST /api/v1/reports/run aggregates HSN/SAC summary', async () => {
    const res = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        reportKey: 'GST_HSN_SUMMARY',
      },
    });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.rows)).toBe(true);
    const hsn1905 = res.body.data.rows.find((r) => r.hsn_code === '1905');
    expect(hsn1905).toBeDefined();
    expect(parseFloat(hsn1905.total_quantity)).toBe(12); // 10 + 2
    expect(parseFloat(hsn1905.total_taxable_value)).toBe(1800);
  });

  it('6. POST /api/v1/reports/run reconciles payment collections by mode', async () => {
    const res = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        reportKey: 'COLLECTIONS_RECONCILIATION',
      },
    });

    expect(res.status).toBe(200);
    const rec = res.body.data.summary.reconciliation;
    expect(rec.totalCollectionsReceived).toBe(7955);
    expect(rec.paymentsByMode.upi).toBe(3575); // 1260 (V008) + 1315 (V011) + 1000 (test)
  });

  it('7. GET /api/v1/reports/gst/exceptions scans compliance gaps', async () => {
    // Add customer with malformed GSTIN to test exception scanner
    await db.query(
      `INSERT INTO customers (company_id, customer_code, display_name, gstin, customer_type)
       VALUES ($1, 'CUST-BAD-GSTIN', 'Malformed GSTIN Store', 'INVALID-GSTIN-123', 'WHOLESALE')
       ON CONFLICT DO NOTHING;`,
      [companyId]
    );

    const res = await request(app, 'GET', '/api/v1/reports/gst/exceptions', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.totalExceptions).toBeGreaterThanOrEqual(1);
    expect(res.body.data.hasCriticalErrors).toBe(true);
    const invalidFormat = res.body.data.exceptions.find((e) => e.type === 'INVALID_GSTIN_FORMAT');
    expect(invalidFormat).toBeDefined();
    expect(invalidFormat.entityNumber).toBe('Malformed GSTIN Store');
  });

  it('8. POST /api/v1/data/import/dry-run validates import data with row-level error reporting', async () => {
    const rows = [
      { displayName: 'Valid Supermarket', gstin: '33AABCS1429B1Z1', customerType: 'WHOLESALE' },
      { displayName: '', gstin: '33AABCS1429B1Z1', customerType: 'WHOLESALE' }, // Missing name
      { displayName: 'Bad GSTIN Mart', gstin: 'NOT-A-GSTIN', customerType: 'WHOLESALE' }, // Bad GSTIN
    ];

    const res = await request(app, 'POST', '/api/v1/data/import/dry-run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        targetEntity: 'CUSTOMERS',
        fileName: 'customer_migration.json',
        rows,
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.totalRows).toBe(3);
    expect(res.body.data.validRowsCount).toBe(1);
    expect(res.body.data.errorRowsCount).toBe(2);
    expect(res.body.data.isValid).toBe(false);
    expect(res.body.data.errors.length).toBe(2);
    expect(res.body.data.errors[0].row).toBe(2);
    expect(res.body.data.errors[1].row).toBe(3);
  });

  it('9. POST /api/v1/data/import/execute imports records and logs import job', async () => {
    const rows = [
      { displayName: 'Coimbatore Organic Depot', customerCode: 'CUST-IMP-01', customerType: 'WHOLESALE' },
      { displayName: 'Erode Millet Hub', customerCode: 'CUST-IMP-02', customerType: 'WHOLESALE' },
    ];

    const res = await request(app, 'POST', '/api/v1/data/import/execute', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        targetEntity: 'CUSTOMERS',
        fileName: 'organic_stores.json',
        rows,
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.successCount).toBe(2);
    expect(res.body.data.job.status).toBe('COMPLETED');
    expect(res.body.data.job.job_number).toMatch(/^IMP-/);
  });

  it('10. POST /api/v1/data/export generates downloadable GSTR-1 and Sales Register files', async () => {
    const res = await request(app, 'POST', '/api/v1/data/export', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        exportType: 'GSTR1_SALES_REGISTER',
        format: 'CSV',
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.job.status).toBe('COMPLETED');
    expect(res.body.data.format).toBe('CSV');
    expect(res.body.data.payload).toContain('Invoice Number,Date,Customer Name');
    expect(res.body.data.payload).toContain('Reliance Retail Ltd');
  });

  it('11. POST /api/v1/operations/backup creates integrity snapshot with hash and table metrics', async () => {
    const res = await request(app, 'POST', '/api/v1/operations/backup', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(201);
    expect(res.body.data.backup.status).toBe('SUCCESS');
    expect(res.body.data.backup.backup_number).toMatch(/^BKP-/);
    expect(typeof res.body.data.backup.integrity_hash).toBe('string');
    expect(res.body.data.backup.integrity_hash.length).toBe(64); // SHA-256
    expect(res.body.data.backup.table_stats.invoices).toBeGreaterThanOrEqual(2);
  });

  it('12. GET /api/v1/operations/health/metrics returns production engine diagnostics', async () => {
    const res = await request(app, 'GET', '/api/v1/operations/health/metrics', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.database.status).toBe('HEALTHY');
    expect(res.body.data.database.activeMigrations).toBeGreaterThanOrEqual(42);
    expect(res.body.data.backups.totalBackups).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.data.uptimeSeconds).toBe('number');
  });
});
