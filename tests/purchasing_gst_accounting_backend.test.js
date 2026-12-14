import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let companyId;
let vendorId;
let productId;
let invoiceId;
let cashAccountId;

async function request(appInstance, method, url, { body, headers = {} } = {}) {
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

    appInstance.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

const todayDate = new Date().toISOString().slice(0, 10);

describe('Purchasing, Double-Entry Accounting & GST Compliance Depth', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(loginRes.status).toBe(200);
    ownerToken = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;

    // Company GST profile is already seeded for 11111111-... in V003; update seller GSTIN cleanly on company_gst_profiles
    await db.query(
      `INSERT INTO company_gst_profiles (company_id, legal_name, gstin, state_code, state_name)
       VALUES ($1, 'AK Millet Snacks Private Limited', '33AABCA1234E1Z5', '33', 'Tamil Nadu')
       ON CONFLICT (company_id) DO UPDATE SET gstin = '33AABCA1234E1Z5', state_code = '33', state_name = 'Tamil Nadu';`,
      [companyId]
    );

    const vRes = await request(app, 'POST', '/api/v1/vendors', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Kaveri Packaging Supplies',
        gstin: '33AABCK9999M1Z2',
        phone: '+919876543211',
        email: 'billing@kaveripack.in',
      },
    });
    expect(vRes.status).toBe(201);
    vendorId = vRes.body.data.id;

    const pRes = await request(app, 'POST', '/api/v1/products', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Corrugated Carton Box 12x12',
        sku: 'BOX-12X12',
        hsnSac: '4819',
        taxRate: 18,
        pricingProfile: { sellingMode: 'UNIT_RATE', unitRate: 45 },
      },
    });
    expect(pRes.status).toBe(201);
    productId = pRes.body.data.id;

    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerCode: 'CUST-EINV-01',
        displayName: 'Southern Grocers Pvt Ltd',
        customerType: 'WHOLESALE',
        gstin: '33AABCS1111N1Z9',
        billingAddress: '45 Anna Salai, Chennai',
        phone: '+919840012345',
      },
    });
    expect(custRes.status).toBe(201);

    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId: custRes.body.data.id,
        customerName: 'Southern Grocers Pvt Ltd',
        customerGstin: '33AABCS1111N1Z9',
        invoiceType: 'Regular',
        issueDate: '2026-10-15',
        dueDate: '2026-10-30',
        status: 'ISSUED',
        items: [
          {
            productId,
            productName: 'Corrugated Carton Box 12x12',
            hsnSac: '4819',
            quantity: 100,
            unit: 'PCS',
            unitPrice: 50,
            taxPercent: 18,
            discountPercent: 0,
            total: 5000,
          },
        ],
        subtotal: 5000,
        taxTotal: 900,
        cgstAmount: 450,
        sgstAmount: 450,
        igstAmount: 0,
        extraDiscount: 0,
        roundOff: 0,
        grandTotal: 5900,
      },
    });
    expect(invRes.status).toBe(201);
    invoiceId = invRes.body.data.id;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('1. Auto-provisions default double-entry Chart of Accounts with system roles', async () => {
    const res = await request(app, 'GET', '/api/v1/accounts?ensureDefaults=true', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(res.status).toBe(200);
    const accts = res.body.data;
    expect(Array.isArray(accts)).toBe(true);
    const roles = new Set(accts.map((a) => a.system_role).filter(Boolean));
    expect(roles.has('CASH_BANK')).toBe(true);
    expect(roles.has('ACCOUNTS_PAYABLE')).toBe(true);
    expect(roles.has('PURCHASES_COGS')).toBe(true);
    expect(roles.has('INPUT_CGST')).toBe(true);
    expect(roles.has('INPUT_SGST')).toBe(true);
    cashAccountId = accts.find((a) => a.system_role === 'CASH_BANK').id;
  });

  let createdBillId;

  it('2. Creates multi-line Purchase Bill with CGST/SGST split, stock inward & balanced GL entry', async () => {
    const res = await request(app, 'POST', '/api/v1/purchase-bills', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        vendorId,
        vendorName: 'Kaveri Packaging Supplies',
        vendorGstin: '33AABCK9999M1Z2',
        vendorInvoiceNumber: 'KAV-2026-881',
        billDate: todayDate,
        dueDate: todayDate,
        status: 'OPEN',
        isItcEligible: true,
        reverseCharge: false,
        items: [
          {
            productId,
            productName: 'Corrugated Carton Box 12x12',
            hsnSac: '4819',
            quantity: 50,
            unit: 'PCS',
            unitPrice: 40,
            discountPercent: 0,
            taxRate: 18,
          },
        ],
      },
    });
    expect(res.status).toBe(201);
    const bill = res.body.data;
    createdBillId = bill.id;
    expect(bill.status).toBe('OPEN');
    expect(Number(bill.subtotal)).toBe(2000);
    expect(Number(bill.cgst_amount)).toBe(180);
    expect(Number(bill.sgst_amount)).toBe(180);
    expect(Number(bill.igst_amount)).toBe(0);
    expect(Number(bill.total_amount)).toBe(2360);
    expect(Number(bill.balance_due)).toBe(2360);

    // Stock inward movement created
    const stockRes = await db.query(
      `SELECT sm.*
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       WHERE sm.company_id = $1
         AND (p.id::text = $2 OR p.public_id::text = $2)
         AND sm.movement_type = 'PURCHASE_RECEIPT'
         AND sm.deleted_at IS NULL`,
      [companyId, String(productId)]
    );
    expect(stockRes.rows.length).toBe(1);
    expect(Number(stockRes.rows[0].quantity)).toBe(50);

    // Balanced GL entry created
    const jeRes = await db.query(
      `SELECT * FROM journal_entries WHERE company_id = $1 AND source_type = 'PURCHASE_BILL' AND source_id = $2`,
      [companyId, createdBillId]
    );
    expect(jeRes.rows.length).toBe(1);
    expect(Number(jeRes.rows[0].total_debit)).toBe(2360);
    expect(Number(jeRes.rows[0].total_credit)).toBe(2360);
  });

  it('3. Records partial then full Vendor Payment and settles balance_due & AP ledger', async () => {
    const partialRes = await request(app, 'POST', '/api/v1/purchase-bills/vendor-payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        vendorId,
        vendorName: 'Kaveri Packaging Supplies',
        amount: 1000,
        paymentMethod: 'BANK_TRANSFER',
        paymentAccountId: cashAccountId,
        paymentDate: '2026-10-18',
        allocations: [{ purchaseBillId: createdBillId, amount: 1000 }],
      },
    });
    expect(partialRes.status).toBe(201);

    const detailMid = await request(app, 'GET', `/api/v1/purchase-bills/${createdBillId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(detailMid.body.data.status).toBe('PARTIALLY_PAID');
    expect(Number(detailMid.body.data.balance_due)).toBe(1360);

    const finalRes = await request(app, 'POST', '/api/v1/purchase-bills/vendor-payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        vendorId,
        vendorName: 'Kaveri Packaging Supplies',
        amount: 1360,
        paymentMethod: 'UPI',
        paymentAccountId: cashAccountId,
        paymentDate: '2026-10-20',
        allocations: [{ purchaseBillId: createdBillId, amount: 1360 }],
      },
    });
    expect(finalRes.status).toBe(201);

    const detailDone = await request(app, 'GET', `/api/v1/purchase-bills/${createdBillId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(detailDone.body.data.status).toBe('PAID');
    expect(Number(detailDone.body.data.balance_due)).toBe(0);
  });

  it('4. Enforces debit === credit on Manual Journal Entries and returns balanced Trial Balance', async () => {
    const acctsRes = await request(app, 'GET', '/api/v1/accounts', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const cashAcct = acctsRes.body.data.find((a) => a.system_role === 'CASH_BANK');
    const equityAcct = acctsRes.body.data.find((a) => a.system_role === 'OWNERS_EQUITY');

    // Unbalanced rejected with 400
    const badRes = await request(app, 'POST', '/api/v1/accounts/ledger/journal-entries', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        entryDate: '2026-10-15',
        description: 'Invalid entry',
        lines: [
          { accountId: cashAcct.id, debit: 5000, credit: 0 },
          { accountId: equityAcct.id, debit: 0, credit: 4000 },
        ],
      },
    });
    expect(badRes.status).toBe(400);

    // Balanced succeeds
    const goodRes = await request(app, 'POST', '/api/v1/accounts/ledger/journal-entries', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        entryDate: '2026-10-15',
        description: 'Owner capital infusion',
        lines: [
          { accountId: cashAcct.id, debit: 25000, credit: 0, memo: 'Bank deposit' },
          { accountId: equityAcct.id, debit: 0, credit: 25000, memo: 'Owner equity' },
        ],
      },
    });
    expect(goodRes.status).toBe(201);

    const tbRes = await request(app, 'GET', '/api/v1/accounts/ledger/trial-balance', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(tbRes.status).toBe(200);
    expect(tbRes.body.data.isBalanced).toBe(true);
    expect(tbRes.body.data.totalPeriodDebit).toBe(tbRes.body.data.totalPeriodCredit);
  });

  it('5. Computes GSTR-3B Net Liability, Payables Ageing, P&L & scans Missing-GSTIN ITC Bills', async () => {
    // Also add an unverified ITC bill without vendor GSTIN to trigger exception scanner
    const riskBill = await request(app, 'POST', '/api/v1/purchase-bills', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        vendorName: 'Unregistered Paper Depot',
        vendorInvoiceNumber: 'UNREG-11',
        billDate: todayDate,
        dueDate: todayDate,
        status: 'OPEN',
        isItcEligible: true,
        items: [{ productName: 'Kraft Paper', quantity: 10, unitPrice: 100, taxRate: 18 }],
      },
    });
    expect(riskBill.status).toBe(201);

    const g3Res = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { reportKey: 'GST_GSTR3B_SUMMARY', startDate: todayDate, endDate: todayDate },
    });
    expect(g3Res.status).toBe(200);
    const g3Extra = g3Res.body.data.summary.extra;
    // Output tax from invoice: 900; Input ITC: 540 (2 purchase bills) + 4500 (V008 seeded deductible expense on today) = 5040
    expect(g3Extra.outward.totalTax).toBe(900);
    expect(g3Extra.inwardItc.itcEligibleBillsCount).toBe(2);
    expect(g3Extra.inwardItc.totalItc).toBe(5040);
    expect(g3Extra.netLiability.netTaxPayable).toBe(0);
    expect(g3Extra.netLiability.excessItcCarryForward).toBe(4140);

    const ageingRes = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { reportKey: 'VENDOR_PAYABLES_AGEING', startDate: todayDate, endDate: todayDate },
    });
    expect(ageingRes.status).toBe(200);
    expect(ageingRes.body.data.rows.length).toBeGreaterThanOrEqual(2);

    const pnlRes = await request(app, 'POST', '/api/v1/reports/run', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { reportKey: 'PROFIT_AND_LOSS', startDate: todayDate, endDate: todayDate },
    });
    expect(pnlRes.status).toBe(200);
    expect(pnlRes.body.data.summary.extra.revenue).toBe(5000);
    expect(pnlRes.body.data.summary.extra.purchases).toBe(3000);

    const excRes = await request(app, 'GET', '/api/v1/reports/gst/exceptions', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(excRes.status).toBe(200);
    const hasMissingGstinItc = (excRes.body.data?.exceptions || []).some(
      (ex) => ex.type === 'MISSING_VENDOR_GSTIN_ITC' && ex.entityNumber === riskBill.body.data.bill_number
    );
    expect(hasMissingGstinItc).toBe(true);
  });

  it('6. Generates GST E-Invoice IRN, IRP v1.1 JSON & saves E-Way Bill metadata', async () => {
    const einvRes = await request(app, 'POST', `/api/v1/invoices/${invoiceId}/einvoice/generate`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(einvRes.status).toBe(200);
    const invUpdated = einvRes.body.data.invoice;
    const irpJson = einvRes.body.data.irpJson;
    expect(invUpdated.irn).toMatch(/^[a-f0-9]{64}$/);
    expect(invUpdated.einvoice_status).toBe('GENERATED');
    expect(irpJson.Version).toBe('1.1');
    expect(irpJson.SellerDtls.Gstin).toBe('33AABCA1234E1Z5');
    expect(irpJson.BuyerDtls.Gstin).toBe('33AABCS1111N1Z9');
    expect(irpJson.Irn).toBe(invUpdated.irn);

    const irpGet = await request(app, 'GET', `/api/v1/invoices/${invoiceId}/einvoice/irp-json`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(irpGet.status).toBe(200);
    expect(irpGet.body.data.Version).toBe('1.1');

    const ewbRes = await request(app, 'POST', `/api/v1/invoices/${invoiceId}/eway-bill`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        ewayBillNo: '341008912345',
        ewayBillValidTill: '2026-10-18',
        transporterName: 'SafeExpress Logistics',
        vehicleNo: 'TN09XY4321',
      },
    });
    expect(ewbRes.status).toBe(200);
    expect(ewbRes.body.data.eway_bill_no).toBe('341008912345');
    expect(ewbRes.body.data.vehicle_no).toBe('TN09XY4321');
  });
});
