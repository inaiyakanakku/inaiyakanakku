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

describe('One-Click GST Filing & Compliance Exports Configuration', () => {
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

  it('persists and validates gst_compliance_config via company settings API', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    const initRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
    });
    expect(initRes.status).toBe(200);
    expect(initRes.body.data.gst_compliance_config).toBeDefined();
    expect(initRes.body.data.gst_compliance_config.enabled).toBe(true);
    expect(initRes.body.data.gst_compliance_config.filingFrequency).toBe('MONTHLY');

    const badRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        gst_compliance_config: { enabled: true, filingFrequency: 'INVALID_FREQ' },
      },
    });
    expect(badRes.status).toBe(400);

    const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
      headers: authHeaders,
      body: {
        gst_compliance_config: {
          enabled: true,
          filingFrequency: 'QUARTERLY',
          defaultExportFormat: 'CSV',
          includeB2B: true,
          includeB2C: true,
          includeCreditNotes: true,
          includeHsnSummary: true,
          includeEInvoiceJson: true,
          includeEWaybillJson: false,
          caEmail: 'tax@akmillets.in',
        },
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.gst_compliance_config.filingFrequency).toBe('QUARTERLY');
    expect(patchRes.body.data.gst_compliance_config.includeEWaybillJson).toBe(false);
    expect(patchRes.body.data.gst_compliance_config.caEmail).toBe('tax@akmillets.in');
  });

  it('exports GSTR-1 GSTN JSON, GSTR-3B Summary, E-Invoice JSON, E-Waybill JSON, and One-Click Filing Pack', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    // Create a B2B customer with GSTIN & invoice with einvoice + ewayBill flags
    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: authHeaders,
      body: {
        displayName: 'B2B Distributors Chennai',
        customerType: 'WHOLESALE',
        gstin: '33AABCU9603R1ZM',
        billingAddress: 'Mount Road, Chennai',
        city: 'Chennai',
        postalCode: '600002',
      },
    });
    expect(custRes.status).toBe(201);

    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: authHeaders,
      body: {
        customerId: custRes.body.data.id,
        customerName: 'B2B Distributors Chennai',
        placeOfSupply: '33-Tamil Nadu',
        einvoice: true,
        ewayBill: true,
        roundOff: false,
        items: [
          {
            productName: 'Wholesale Millet Flour 25kg',
            hsnSac: '1102',
            quantity: 30,
            unit: 'BAG',
            unitPrice: 2000,
            taxPercent: 5,
          },
        ],
      },
    });
    expect(invRes.status).toBe(201);

    const gstr1Res = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'GSTR1_GSTN_JSON', format: 'JSON', returnPeriod: '112026' },
    });
    expect(gstr1Res.status).toBe(201);
    const gstr1 = JSON.parse(gstr1Res.body.data.payload);
    expect(gstr1.fp).toBe('112026');
    expect(gstr1.b2b.length).toBeGreaterThanOrEqual(1);
    expect(gstr1.b2b[0].ctin).toBe('33AABCU9603R1ZM');
    expect(gstr1.hsn.data.length).toBeGreaterThanOrEqual(1);

    const gstr3bRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'GSTR3B_SUMMARY', format: 'JSON', returnPeriod: '112026' },
    });
    expect(gstr3bRes.status).toBe(201);
    const gstr3b = JSON.parse(gstr3bRes.body.data.payload);
    expect(gstr3b.ret_period).toBe('112026');
    expect(gstr3b.sup_details.osup_det.txval).toBeGreaterThanOrEqual(60000);

    const einvRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'EINVOICE_JSON', format: 'JSON' },
    });
    expect(einvRes.status).toBe(201);
    const einv = JSON.parse(einvRes.body.data.payload);
    expect(einv.length).toBeGreaterThanOrEqual(1);
    expect(einv[0].Version).toBe('1.1');

    const ewayRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'EWAYBILL_JSON', format: 'JSON' },
    });
    expect(ewayRes.status).toBe(201);
    const eway = JSON.parse(ewayRes.body.data.payload);
    expect(eway.billLists.length).toBeGreaterThanOrEqual(1);

    // One-Click Pack respects company config (includeEWaybillJson: false from earlier test!)
    const packRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'ONE_CLICK_FILING_PACK', format: 'JSON', returnPeriod: '112026' },
    });
    expect(packRes.status).toBe(201);
    const pack = JSON.parse(packRes.body.data.payload);
    expect(pack.manifest.config.caEmail).toBe('tax@akmillets.in');
    expect(pack.gstr1).toBeDefined();
    expect(pack.gstr3b).toBeDefined();
    expect(pack.einvoices).toBeDefined();
    expect(pack.ewaybills).toBeUndefined();
  });
});
