import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let token;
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
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Payment Methods Configuration & Invoice Creation', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    // 1. Login
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });

    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  describe('Company Settings API - Payment Methods', () => {
    it('returns standard default payment methods (Bank, Cash pay, UPI) with configured bank details on initial GET', async () => {
      const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(getRes.status).toBe(200);
      expect(Array.isArray(getRes.body.data.payment_methods)).toBe(true);

      const methods = getRes.body.data.payment_methods;
      expect(methods.length).toBe(3);
      expect(methods.map((m) => m.name)).toEqual(['Bank', 'Cash pay', 'UPI']);
      expect(methods[0].type).toBe('BANK');
      expect(methods[0].is_default).toBe(true);
      expect(methods[0].bank_name).toBe('HDFC Bank');
      expect(methods[0].account_number).toBe('50200012345678');
      expect(methods[0].ifsc_code).toBe('HDFC0001234');
      expect(methods[0].branch).toBe('Anna Nagar');
      expect(methods[0].account_holder).toBe('Karunakaran Srinivasan');
      expect(methods[1].type).toBe('CASH');
      expect(methods[2].type).toBe('UPI');
    });

    it('saves custom payment methods with bank account details (HDFC bank, IFSC code, Branch, Person name) via PUT /api/v1/companies/:id/settings', async () => {
      const updatedMethods = [
        {
          id: 'bank-hdfc',
          name: 'HDFC Bank Transfer',
          type: 'BANK',
          enabled: true,
          is_default: true,
          details: 'Direct NEFT/RTGS to our current account',
          bank_name: 'HDFC Bank',
          account_number: '50200088991122',
          ifsc_code: 'HDFC0001234',
          branch: 'Anna Nagar West',
          account_holder: 'Sundar',
          upi_id: 'sundar@okhdfcbank',
        },
        { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: true, is_default: false, details: 'Cash on counter' },
        { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: 'akmillet@okhdfcbank', upi_id: 'akmillet@okhdfcbank' },
        { id: 'card-1', name: 'Credit Card', type: 'CARD', enabled: true, is_default: false, details: 'PineLabs POS' },
      ];

      const putRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: { payment_methods: updatedMethods },
      });

      expect(putRes.status).toBe(200);
      expect(putRes.body.data.payment_methods).toHaveLength(4);
      const hdfcMethod = putRes.body.data.payment_methods.find((m) => m.name === 'HDFC Bank Transfer');
      expect(hdfcMethod).toBeDefined();
      expect(hdfcMethod.bank_name).toBe('HDFC Bank');
      expect(hdfcMethod.ifsc_code).toBe('HDFC0001234');
      expect(hdfcMethod.branch).toBe('Anna Nagar West');
      expect(hdfcMethod.account_holder).toBe('Sundar');
      expect(hdfcMethod.account_number).toBe('50200088991122');
      expect(hdfcMethod.is_default).toBe(true);

      // Verify persistence via GET
      const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.payment_methods).toHaveLength(4);
      const persistedHdfc = getRes.body.data.payment_methods[0];
      expect(persistedHdfc.bank_name).toBe('HDFC Bank');
      expect(persistedHdfc.ifsc_code).toBe('HDFC0001234');
      expect(persistedHdfc.branch).toBe('Anna Nagar West');
      expect(persistedHdfc.account_holder).toBe('Sundar');
    });

    it('saves toggled and updated methods via PATCH /api/v1/companies/:id/settings', async () => {
      const patchMethods = [
        { id: 'bank', name: 'Bank', type: 'BANK', enabled: true, is_default: true, details: '' },
        { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: false, is_default: false, details: '' },
        { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: '' },
      ];

      const patchRes = await request(app, 'PATCH', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: { payment_methods: patchMethods },
      });

      expect(patchRes.status).toBe(200);
      const cashMethod = patchRes.body.data.payment_methods.find((m) => m.name === 'Cash pay');
      expect(cashMethod?.enabled).toBe(false);
    });
  });

  describe('Invoice Creation with Configured Payment Method', () => {
    it('creates an invoice with paymentMode: "Cash pay" and upfront settlement cleanly without DB constraint errors', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Swayam Retail',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Organic Millet Flakes 500g',
              quantity: 2,
              unitPrice: 100,
              discountPercent: 0,
              taxPercent: 5,
            },
          ],
          paymentMode: 'Cash pay',
          amountPaid: 210,
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data).toBeDefined();
      expect(createRes.body.data.payment_mode).toBe('Cash pay');
      expect(Number(createRes.body.data.amount_paid)).toBe(210);

      // Verify the payment record was created with normalized type 'CASH'
      const payListRes = await request(app, 'GET', '/api/v1/payments', {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(payListRes.status).toBe(200);
      const payments = Array.isArray(payListRes.body.data) ? payListRes.body.data : [];
      const matchingPay = payments.find(
        (p) => p.invoice_number === createRes.body.data.invoice_number
      );
      expect(matchingPay).toBeDefined();
      expect(matchingPay.payment_method).toBe('CASH');
    });

    it('creates an invoice with paymentMode: "Bank" and upfront settlement cleanly', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Anand Stores',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Ragi Murukku Crisps 200g',
              quantity: 5,
              unitPrice: 60,
              discountPercent: 5,
              taxPercent: 5,
            },
          ],
          paymentMode: 'Bank',
          amountPaid: 299.25,
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.payment_mode).toBe('Bank');

      // Verify payment was recorded with normalized method 'BANK_TRANSFER'
      const payListRes = await request(app, 'GET', '/api/v1/payments', {
        headers: { Authorization: `Bearer ${token}` },
      });

      const payments = Array.isArray(payListRes.body.data) ? payListRes.body.data : [];
      const matchingPay = payments.find(
        (p) => p.invoice_number === createRes.body.data.invoice_number
      );
      expect(matchingPay).toBeDefined();
      expect(matchingPay.payment_method).toBe('BANK_TRANSFER');
    });

    it('creates an invoice with paymentMode: "UPI" without upfront payment', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Kaveri Traders',
          placeOfSupply: '33-Tamil Nadu',
          items: [
            {
              productName: 'Millet Cookies',
              quantity: 1,
              unitPrice: 150,
              discountPercent: 0,
              taxPercent: 5,
            },
          ],
          paymentMode: 'UPI',
          amountPaid: 0,
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.payment_mode).toBe('UPI');
      expect(Number(createRes.body.data.amount_paid)).toBe(0);
      expect(Number(createRes.body.data.balance_due)).toBe(158);
    });

    it('snapshots bank account details in invoice issue_snapshot and compiles them into documents', async () => {
      const createRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Sundar Store',
          placeOfSupply: '33-Tamil Nadu',
          paymentMode: 'Bank',
          paymentMethodId: 'bank-hdfc',
          bankDetails: {
            bankName: 'HDFC Bank Ltd',
            accountNumber: '50200012345678',
            ifsc: 'HDFC0001234',
            branch: 'Anna Nagar West',
            accountHolder: 'Sundar',
            upiId: 'sundar@hdfc',
          },
          items: [
            {
              productName: 'Organic Millet Flakes 500g',
              quantity: 10,
              unitPrice: 80,
              discountPercent: 5,
              taxPercent: 5,
            },
          ],
        },
      });

      expect(createRes.status).toBe(201);
      expect(createRes.body.data.bank_name).toBe('HDFC Bank Ltd');

      // Verify the frozen issue_snapshot contains banking details
      const invId = createRes.body.data.id;
      const getRes = await request(app, 'GET', `/api/v1/invoices/${invId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(getRes.status).toBe(200);
      const banking = getRes.body.data.issue_snapshot?.banking;
      expect(banking).toBeDefined();
      expect(banking.bank_name).toBe('HDFC Bank Ltd');
      expect(banking.account_number).toBe('50200012345678');
      expect(banking.ifsc_code).toBe('HDFC0001234');
      expect(banking.branch).toBe('Anna Nagar West');
      expect(banking.account_holder).toBe('Sundar');

      // Verify document generation compiles these banking details
      const docRes = await request(app, 'POST', '/api/v1/documents/generate', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          documentNumber: createRes.body.data.invoice_number,
          recordId: invId,
          moduleApiName: 'invoices',
          outputFormat: 'HTML',
        },
      });

      expect(docRes.status).toBe(201);
      expect(docRes.body.data.id).toBeDefined();

      const previewRes = await request(app, 'GET', `/api/v1/documents/${docRes.body.data.id}/preview-html`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(previewRes.status).toBe(200);
      const renderedHtml = typeof previewRes.body === 'string' ? previewRes.body : JSON.stringify(previewRes.body);
      expect(renderedHtml).toContain('HDFC Bank Ltd');
      expect(renderedHtml).toContain('50200012345678');
      expect(renderedHtml).toContain('HDFC0001234');
    });

    it('stores QR code data and URL in payment method settings and snapshots QR code on invoice creation', async () => {
      // 1. Save payment method with generated QR code
      const dummyQrData = 'upi://pay?pa=store@upi&pn=Millet%20Store&cu=INR';
      const dummyQrUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAA=';

      const updateSettingsRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          payment_methods: [
            {
              id: 'upi-qr-method',
              name: 'UPI QR Pay',
              type: 'UPI',
              enabled: true,
              is_default: true,
              details: 'Scan QR using any UPI app',
              upi_id: 'store@upi',
              account_holder: 'Millet Store',
              qr_code_url: dummyQrUrl,
              qr_code_data: dummyQrData,
            },
          ],
        },
      });

      expect(updateSettingsRes.status).toBe(200);
      const savedMethod = updateSettingsRes.body.data.payment_methods.find((m) => m.id === 'upi-qr-method');
      expect(savedMethod).toBeDefined();
      expect(savedMethod.qr_code_url).toBe(dummyQrUrl);
      expect(savedMethod.qr_code_data).toBe(dummyQrData);

      // 2. Create invoice with this QR payment method
      const invRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Loyal Customer',
          placeOfSupply: '33-Tamil Nadu',
          paymentMode: 'UPI QR Pay',
          paymentMethodId: 'upi-qr-method',
          qrCodeUrl: dummyQrUrl,
          qrCodeData: dummyQrData,
          bankDetails: {
            accountHolder: 'Millet Store',
            upiId: 'store@upi',
            qrCodeUrl: dummyQrUrl,
            qrCodeData: dummyQrData,
          },
          items: [
            {
              productName: 'Organic Foxtail Millet 1kg',
              quantity: 2,
              unitPrice: 120,
              discountPercent: 0,
              taxPercent: 5,
            },
          ],
        },
      });

      expect(invRes.status).toBe(201);
      const invoiceData = invRes.body.data;
      expect(invoiceData.issue_snapshot?.banking).toBeDefined();
      expect(invoiceData.issue_snapshot.banking.qr_code_url).toBe(dummyQrUrl);
      expect(invoiceData.issue_snapshot.banking.qr_code_data).toBe(dummyQrData);

      // 3. Document generation compiles payment_qr_url into context
      const docRes = await request(app, 'POST', '/api/v1/documents/generate', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          documentNumber: invoiceData.invoice_number,
          recordId: invoiceData.id,
          moduleApiName: 'invoices',
          outputFormat: 'HTML',
        },
      });

      expect(docRes.status).toBe(201);
      const previewRes = await request(app, 'GET', `/api/v1/documents/${docRes.body.data.id}/preview-html`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(previewRes.status).toBe(200);
      const renderedHtml = typeof previewRes.body === 'string' ? previewRes.body : JSON.stringify(previewRes.body);
      expect(renderedHtml).toContain(dummyQrUrl);
    });

    it('dynamically generates scannable QR code if invoice has upiId but no pre-generated QR code image', async () => {
      const invRes = await request(app, 'POST', '/api/v1/invoices', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          customerName: 'Quick Pay Customer',
          placeOfSupply: '33-Tamil Nadu',
          paymentMode: 'UPI',
          bankDetails: {
            accountHolder: 'Dynamic Payee',
            upiId: 'dynamic@okhdfcbank',
          },
          items: [
            {
              productName: 'Barnyard Millet 500g',
              quantity: 1,
              unitPrice: 90,
              discountPercent: 0,
              taxPercent: 5,
            },
          ],
        },
      });

      expect(invRes.status).toBe(201);
      const banking = invRes.body.data.issue_snapshot?.banking;
      expect(banking).toBeDefined();
      expect(banking.upi_id).toBe('dynamic@okhdfcbank');
      expect(banking.qr_code_url).toBeDefined();
      expect(banking.qr_code_url.startsWith('data:image/png;base64,')).toBe(true);
      expect(banking.qr_code_data).toContain('upi://pay?pa=dynamic@okhdfcbank');
    });
  });
});
