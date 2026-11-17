import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import path from 'path';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;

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

describe('Module Document Layout Settings API for All Modules', () => {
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

  const modules = [
    { entity: 'INVOICES', title: 'TAX INVOICE', prefix: 'INV-2026-' },
    { entity: 'QUOTATIONS', title: 'ESTIMATE / QUOTATION', prefix: 'EST-2026-' },
    { entity: 'ORDERS', title: 'SALES ORDER', prefix: 'ORD-2026-' },
    { entity: 'PAYMENTS', title: 'PAYMENT RECEIPT', prefix: 'PAY-2026-' },
    { entity: 'DELIVERY_CHALLANS', title: 'DELIVERY CHALLAN', prefix: 'DC-2026-' },
    { entity: 'CREDIT_NOTES', title: 'CREDIT NOTE', prefix: 'CN-2026-' },
    { entity: 'PURCHASE_ORDERS', title: 'PURCHASE ORDER', prefix: 'PO-2026-' },
    { entity: 'EXPENSES', title: 'EXPENSE VOUCHER', prefix: 'EXP-2026-' },
  ];

  it('fetches default DOCUMENT_SETTINGS for every supported module', async () => {
    for (const mod of modules) {
      const res = await request(app, 'GET', `/api/v1/layouts?entityType=${mod.entity}&layoutType=DOCUMENT_SETTINGS`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.entity_type).toBe(mod.entity);
      expect(res.body.data.layout_type).toBe('DOCUMENT_SETTINGS');
      expect(res.body.data.settings).toBeDefined();
      expect(res.body.data.settings.pdfFontSize).toBe('normal');
      expect(res.body.data.settings.margins.left).toBe(24);
      expect(res.body.data.settings.margins.right).toBe(24);
      expect(res.body.data.settings.branding.accentColor).toBe('#2196F3');
    }
  });

  it('customizes and persists document layout settings for each module independently', async () => {
    // 1. Customize Quotations Layout Settings
    const quoteSettings = {
      pdfFontSize: 'large',
      pdfOrientation: 'landscape',
      repeatHeader: true,
      enableItemHeaders: true,
      showStripedRows: false,
      showPercentagePerPage: true,
      margins: { top: 15, bottom: 20, left: 30, right: 30 },
      export: { showConversionRate: true, showInPrint: true },
      branding: {
        accentColor: '#4F46E5',
        watermarkText: 'CONFIDENTIAL QUOTE',
        showWatermark: true,
        pdfFooter: 'Validity: 30 days from proposal date.',
        thermalFooter: 'Fast Estimate POS',
        headerImageUrl: '',
        footerImageUrl: '',
        bannerTopUrl: '',
        bannerBottomUrl: '',
      },
      display: {
        filenameFormula: '{customer_name}_QUOTE_{invoice_number}',
        dateFormat: 'YYYY-MM-DD',
        documentPrefix: 'QT-2026-',
        documentSuffix: '/FINAL',
        nextNumber: '0100',
        resetCycle: 'calendar_year',
      },
      print: {
        pageSize: 'A4',
        copiesCount: 2,
        autoCut: false,
        openCashDrawer: false,
        printDuplicate: true,
      },
      labels: {
        documentTitle: 'FORMAL PROPOSAL',
        itemHeader: 'Product / Deliverable',
        hsnHeader: 'HSN',
        rateHeader: 'Unit Price',
        qtyHeader: 'Units',
        amountHeader: 'Line Total',
        dueDateLabel: 'Valid Until',
        termsConditions: 'Prices subject to material cost escalation.',
      },
      email: {
        subjectTemplate: 'Proposal {invoice_number} for {customer_name}',
        bodyTemplate: 'Please review our quote.',
        whatsappTemplate: 'Hi {customer_name}, here is your quote.',
        tallyVoucherType: 'Sales Order',
      },
    };

    const saveQuoteRes = await request(app, 'POST', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'QUOTATIONS',
        layoutType: 'DOCUMENT_SETTINGS',
        name: 'Estimates & Quotes Document Settings',
        settings: quoteSettings,
      },
    });

    expect(saveQuoteRes.status).toBe(200);
    expect(saveQuoteRes.body.success).toBe(true);

    // 2. Customize Orders Layout Settings
    const orderSettings = {
      pdfFontSize: 'small',
      pdfOrientation: 'portrait',
      repeatHeader: false,
      enableItemHeaders: false,
      showStripedRows: true,
      showPercentagePerPage: false,
      margins: { top: 10, bottom: 10, left: 20, right: 20 },
      export: { showConversionRate: false, showInPrint: false },
      branding: {
        accentColor: '#16A34A',
        watermarkText: 'DISPATCH COPY',
        showWatermark: false,
        pdfFooter: 'Warehouse gate pass required for release.',
        thermalFooter: 'Swipe Logistics',
        headerImageUrl: '',
        footerImageUrl: '',
        bannerTopUrl: '',
        bannerBottomUrl: '',
      },
      display: {
        filenameFormula: 'ORD_{invoice_number}_{date}',
        dateFormat: 'DD-MM-YYYY',
        documentPrefix: 'SO-2026-',
        documentSuffix: '',
        nextNumber: '0500',
        resetCycle: 'fiscal_year',
      },
      print: {
        pageSize: 'THERMAL_3INCH',
        copiesCount: 1,
        autoCut: true,
        openCashDrawer: true,
        printDuplicate: false,
      },
      labels: {
        documentTitle: 'ORDER CONFIRMATION',
        itemHeader: 'SKU Item',
        hsnHeader: 'HSN',
        rateHeader: 'Rate',
        qtyHeader: 'Qty',
        amountHeader: 'Amount',
        dueDateLabel: 'Ship Date',
        termsConditions: 'Inspect goods upon arrival.',
      },
      email: {
        subjectTemplate: 'Order Confirmed: {invoice_number}',
        bodyTemplate: 'Your order is being processed.',
        whatsappTemplate: 'Order {invoice_number} confirmed.',
        tallyVoucherType: 'Sales Order',
      },
    };

    const saveOrderRes = await request(app, 'POST', '/api/v1/layouts', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'ORDERS',
        layoutType: 'DOCUMENT_SETTINGS',
        name: 'Sales Orders Document Settings',
        settings: orderSettings,
      },
    });

    expect(saveOrderRes.status).toBe(200);
    expect(saveOrderRes.body.success).toBe(true);

    // 3. Verify Quotations layout settings are isolated and correctly persisted
    const fetchQuote = await request(app, 'GET', '/api/v1/layouts?entityType=QUOTATIONS&layoutType=DOCUMENT_SETTINGS', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(fetchQuote.status).toBe(200);
    expect(fetchQuote.body.data.settings.pdfFontSize).toBe('large');
    expect(fetchQuote.body.data.settings.branding.accentColor).toBe('#4F46E5');
    expect(fetchQuote.body.data.settings.branding.watermarkText).toBe('CONFIDENTIAL QUOTE');
    expect(fetchQuote.body.data.settings.labels.documentTitle).toBe('FORMAL PROPOSAL');
    expect(fetchQuote.body.data.settings.margins.left).toBe(30);

    // 4. Verify Orders layout settings are isolated and correctly persisted
    const fetchOrder = await request(app, 'GET', '/api/v1/layouts?entityType=ORDERS&layoutType=DOCUMENT_SETTINGS', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(fetchOrder.status).toBe(200);
    expect(fetchOrder.body.data.settings.pdfFontSize).toBe('small');
    expect(fetchOrder.body.data.settings.branding.accentColor).toBe('#16A34A');
    expect(fetchOrder.body.data.settings.branding.watermarkText).toBe('DISPATCH COPY');
    expect(fetchOrder.body.data.settings.labels.documentTitle).toBe('ORDER CONFIRMATION');
    expect(fetchOrder.body.data.settings.print.pageSize).toBe('THERMAL_3INCH');
    expect(fetchOrder.body.data.settings.print.autoCut).toBe(true);

    // 5. Verify Invoices remain with default settings (untouched)
    const fetchInv = await request(app, 'GET', '/api/v1/layouts?entityType=INVOICES&layoutType=DOCUMENT_SETTINGS', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(fetchInv.status).toBe(200);
    expect(fetchInv.body.data.settings.branding.accentColor).toBe('#2196F3');
    expect(fetchInv.body.data.settings.pdfFontSize).toBe('normal');
  });

  it('resets module document layout settings to factory defaults', async () => {
    const resetRes = await request(app, 'POST', '/api/v1/layouts/reset', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        entityType: 'QUOTATIONS',
        layoutType: 'DOCUMENT_SETTINGS',
      },
    });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);
    expect(resetRes.body.data.settings.pdfFontSize).toBe('normal');
    expect(resetRes.body.data.settings.branding.accentColor).toBe('#2196F3');
  });

  it('verifies Document Settings watermark UI configuration and preview integration', () => {
    const modalCode = fs.readFileSync(path.resolve(__dirname, '../src/components/common/DocumentSettingsModal.tsx'), 'utf-8');
    const previewCode = fs.readFileSync(path.resolve(__dirname, '../src/components/common/InvoicePreviewModal.tsx'), 'utf-8');
    const docsRouteCode = fs.readFileSync(path.resolve(__dirname, '../server/routes/documents.js'), 'utf-8');

    // 1. DocumentSettingsModal has watermark section, presets, and live preview
    expect(modalCode).toContain('id="section-watermark"');
    expect(modalCode).toContain('Document Watermark');
    expect(modalCode).toContain('id="toggle-watermark"');
    expect(modalCode).toContain('watermarkText');
    expect(modalCode).toContain('watermarkOpacity');
    expect(modalCode).toContain('watermarkColor');
    expect(modalCode).toContain('Live Document Sheet Preview');

    // 2. InvoicePreviewModal renders watermark overlay across document sheet
    expect(previewCode).toContain('data-document-watermark="true"');
    expect(previewCode).toContain('docSettings?.branding?.showWatermark && !!docSettings?.branding?.watermarkText');
    expect(previewCode).toContain('transform: \'rotate(-35deg)\'');

    // 3. Server-side documents route injects watermark overlay when generating documents
    expect(docsRouteCode).toContain('moduleDocSettings?.branding?.showWatermark && moduleDocSettings?.branding?.watermarkText');
    expect(docsRouteCode).toContain('class="watermark-overlay"');
  });
});
