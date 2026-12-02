import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db: any;
let app: any;
let ownerToken: string;
const companyId = '11111111-1111-1111-1111-111111111111';

async function request(appInstance: any, method: string, url: string, { body, headers = {} }: any = {}) {
  const normalizedHeaders: Record<string, string> = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = String(v);
  }

  const req: any = {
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
  let responseHeaders: Record<string, any> = {};
  let responseData: any = null;

  return new Promise<{ status: number; headers: Record<string, any>; body: any }>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: any) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    appInstance.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Document Sequences Application in Record Creation', () => {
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

  it('applies configured INVOICE sequence prefix, padding, and atomic counter increment on invoice creation', async () => {
    const updateSeq = await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        prefix: 'TAX-26-',
        paddingWidth: 5,
        nextNumber: 42,
      },
    });
    expect(updateSeq.status).toBe(200);
    expect(updateSeq.body.data.prefix).toBe('TAX-26-');
    expect(updateSeq.body.data.padding_width).toBe(5);
    expect(Number(updateSeq.body.data.next_number)).toBe(42);

    const inv1 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Sequence Test Buyer 1',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 2, unitPrice: 100, taxPercent: 5 }],
      },
    });
    expect(inv1.status).toBe(201);
    expect(inv1.body.data.invoice_number).toBe('TAX-26-00042');

    const inv2 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Sequence Test Buyer 2',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 5 }],
      },
    });
    expect(inv2.status).toBe(201);
    expect(inv2.body.data.invoice_number).toBe('TAX-26-00043');

    const seqAfter = await request(app, 'GET', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const invRule = seqAfter.body.data.find((s: any) => s.document_type === 'INVOICE');
    expect(Number(invRule.next_number)).toBe(44);
  });

  it('skips existing colliding document numbers safely if sequence counter was reset behind existing records', async () => {
    await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        prefix: 'TAX-26-',
        paddingWidth: 5,
        nextNumber: 42, // already used above
      },
    });

    const inv3 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Collision Safe Buyer',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 50, taxPercent: 0 }],
      },
    });
    expect(inv3.status).toBe(201);
    expect(inv3.body.data.invoice_number).toBe('TAX-26-00044');
  });

  it('honors manual invoiceNumber override and rejects duplicate manual overrides with 409', async () => {
    const manualRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Manual Override Buyer',
        invoiceNumber: 'CUSTOM-INV-900',
        items: [{ productName: 'Item', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(manualRes.status).toBe(201);
    expect(manualRes.body.data.invoice_number).toBe('CUSTOM-INV-900');

    const dupRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Dup Buyer',
        invoiceNumber: 'CUSTOM-INV-900',
        items: [{ productName: 'Item', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(dupRes.status).toBe(409);
  });

  it('applies QUOTATION sequence on creation and INVOICE sequence when converting quotation to invoice', async () => {
    await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { documentType: 'QUOTATION', prefix: 'QT-', paddingWidth: 3, nextNumber: 7 },
    });

    const quoRes = await request(app, 'POST', '/api/v1/quotations', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Quotation Seq Client',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Foxtail Millet', quantity: 3, unitPrice: 100, taxPercent: 5 }],
      },
    });
    expect(quoRes.status).toBe(201);
    expect(quoRes.body.data.quotation_number).toBe('QT-007');

    const convRes = await request(app, 'POST', `/api/v1/quotations/${quoRes.body.data.id}/convert`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(convRes.status).toBe(200);
    expect(convRes.body.data.invoice.invoice_number).toBe('TAX-26-00045');
  });

  it('applies ORDER, RECEIPT, and CREDIT_NOTE sequences across orders, payments, upfront invoice payments, and credit notes', async () => {
    await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { documentType: 'ORDER', prefix: 'SO-', paddingWidth: 4, nextNumber: 10 },
    });
    await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { documentType: 'RECEIPT', prefix: 'RCPT-', paddingWidth: 4, nextNumber: 25 },
    });
    await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { documentType: 'CREDIT_NOTE', prefix: 'CRN-', paddingWidth: 4, nextNumber: 3 },
    });

    const orderRes = await request(app, 'POST', '/api/v1/orders', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { customerName: 'Order Seq Buyer', subtotal: 500, taxTotal: 25, totalAmount: 525 },
    });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.order_number).toBe('SO-0010');

    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { customerName: 'Receipt Seq Payer', amount: 250, paymentMethod: 'UPI' },
    });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.payment_number).toBe('RCPT-0025');

    // Invoice with upfront payment uses both INVOICE and RECEIPT sequences
    const paidInvRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Upfront Paid Buyer',
        amountPaid: 100,
        items: [{ productName: 'Kambu', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(paidInvRes.status).toBe(201);
    expect(paidInvRes.body.data.invoice_number).toBe('TAX-26-00046');

    const allPays = await request(app, 'GET', '/api/v1/payments', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const autoPay = allPays.body.data.find((p: any) => p.invoice_number === 'TAX-26-00046');
    expect(autoPay?.payment_number).toBe('RCPT-0026');

    const cnRes = await request(app, 'POST', '/api/v1/credit-notes', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceId: paidInvRes.body.data.id,
        noteType: 'CREDIT',
        reason: 'CORRECTION',
        grandTotal: 50,
      },
    });
    expect(cnRes.status).toBe(201);
    expect(cnRes.body.data.note_number).toBe('CRN-0003');
  });

  it('auto-populates custom module AUTO_NUMBER fields and record_number on creation even when omitted', async () => {
    const modRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'warranty_claims',
        labelSingular: 'Warranty Claim',
        labelPlural: 'Warranty Claims',
        hasAutoNumber: true,
        autoNumberPrefix: 'WCL-',
      },
    });
    expect(modRes.status).toBe(201);

    const fieldRes = await request(app, 'POST', '/api/v1/custom-modules/warranty_claims/fields', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'claim_code',
        label: 'Claim Code',
        fieldType: 'AUTO_NUMBER',
        isRequired: true,
      },
    });
    expect(fieldRes.status).toBe(201);

    const recRes = await request(app, 'POST', '/api/v1/modules/warranty_claims/records', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { data: {} },
    });
    expect(recRes.status).toBe(201);
    expect(recRes.body.data.record_number).toBe('WCL-0001');
    expect(recRes.body.data.data.claim_code).toBe('WCL-0001');
  });

  it('wires SettingsView, CreateInvoiceView, DocumentSettingsModal, and CustomRecordsView cleanly to sequences', () => {
    const settingsSrc = fs.readFileSync(path.resolve('src/components/views/SettingsView.tsx'), 'utf8');
    expect(settingsSrc).toContain('Next Sequence #');
    expect(settingsSrc).toContain('Last Bill Number');
    expect(settingsSrc).toContain('<option value="CREDIT_NOTE">Credit Note</option>');

    const createInvSrc = fs.readFileSync(path.resolve('src/components/views/CreateInvoiceView.tsx'), 'utf8');
    expect(createInvSrc).toContain('/sequences');
    expect(createInvSrc).toContain('invoiceSequencePrefix');
    expect(createInvSrc).not.toContain('<span>Invoice-</span>');

    const docSettingsSrc = fs.readFileSync(path.resolve('src/components/common/DocumentSettingsModal.tsx'), 'utf8');
    expect(docSettingsSrc).toContain('/sequences');
    expect(docSettingsSrc).toContain('Last Bill Number');
    expect(docSettingsSrc).toContain('lastNumber');

    const customRecSrc = fs.readFileSync(path.resolve('src/components/views/CustomRecordsView.tsx'), 'utf8');
    expect(customRecSrc).toContain("field.field_type === 'AUTO_NUMBER'");
  });

  it('advances INVOICE sequence on manual number creation (last + 1) and allows editing invoice number without advancing sequence', async () => {
    await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        prefix: 'TAX-26-',
        paddingWidth: 5,
        nextNumber: 50,
      },
    });

    // 1. Create with manual higher invoice number -> sequence should advance to 60 + 1 = 61
    const manualCreate = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Manual Seq Buyer',
        invoiceNumber: 'TAX-26-00060',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(manualCreate.status).toBe(201);
    expect(manualCreate.body.data.invoice_number).toBe('TAX-26-00060');

    // Verify next auto-created invoice gets 61 (last number + 1)
    const nextAuto1 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Auto Next Buyer 1',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(nextAuto1.status).toBe(201);
    expect(nextAuto1.body.data.invoice_number).toBe('TAX-26-00061');

    // 2. Edit first invoice's number -> should succeed cleanly and NOT advance sequence
    const editRes = await request(app, 'PUT', `/api/v1/invoices/${manualCreate.body.data.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Manual Seq Buyer Edited',
        invoiceNumber: 'TAX-26-00099',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.invoice_number).toBe('TAX-26-00099');

    // Editing to an already existing invoice number should return 409 conflict
    const dupEditRes = await request(app, 'PUT', `/api/v1/invoices/${manualCreate.body.data.id}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Manual Seq Buyer Edited',
        invoiceNumber: 'TAX-26-00061',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(dupEditRes.status).toBe(409);

    // 3. Create again -> must allocate 62 (NOT 100 from the edit!)
    const nextAuto2 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Auto Next Buyer 2',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(nextAuto2.status).toBe(201);
    expect(nextAuto2.body.data.invoice_number).toBe('TAX-26-00062');
  });

  it('supports configuring INVOICE sequence via lastNumber (setting next bill = last + 1) and preserves intentional separator spacing', async () => {
    const invalidRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        prefix: 'AKMS - ',
        lastNumber: -1,
      },
    });
    expect(invalidRes.status).toBe(400);

    const setLastRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        prefix: 'AKMS - ',
        paddingWidth: 3,
        lastNumber: 201,
      },
    });
    expect(setLastRes.status).toBe(200);
    expect(setLastRes.body.data.prefix).toBe('AKMS - ');
    expect(Number(setLastRes.body.data.next_number)).toBe(202);
    expect(Number(setLastRes.body.data.last_number)).toBe(201);

    // Partial update supplying only lastNumber preserves existing prefix and paddingWidth
    const partialRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        documentType: 'INVOICE',
        lastNumber: 250,
      },
    });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.prefix).toBe('AKMS - ');
    expect(Number(partialRes.body.data.padding_width)).toBe(3);
    expect(Number(partialRes.body.data.next_number)).toBe(251);
    expect(Number(partialRes.body.data.last_number)).toBe(250);

    const seqListRes = await request(app, 'GET', `/api/v1/companies/${companyId}/sequences`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const invSeq = seqListRes.body.data.find((s: any) => s.document_type === 'INVOICE');
    expect(Number(invSeq.last_number)).toBe(250);
    expect(Number(invSeq.next_number)).toBe(251);

    const nextInv1 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Last Bill Number Buyer 1',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(nextInv1.status).toBe(201);
    expect(nextInv1.body.data.invoice_number).toBe('AKMS - 251');

    const nextInv2 = await request(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Last Bill Number Buyer 2',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Mix', quantity: 1, unitPrice: 100, taxPercent: 0 }],
      },
    });
    expect(nextInv2.status).toBe(201);
    expect(nextInv2.body.data.invoice_number).toBe('AKMS - 252');
  });
});
