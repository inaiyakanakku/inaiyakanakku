import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { flushQueuedEmails } from '../server/services/schedulerService.js';

let db;
let app;
let ownerToken;
let ownerCompanyId;
let customerId;
let invoiceId;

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
    protocol: 'https',
    get(h) {
      return normalizedHeaders[h.toLowerCase()] || 'app.inaiyakanakku.com';
    },
  };

  let statusCode = 200;
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      send(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      end(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
    };
    appInstance.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Universal Email Compose Backend (Context, Merge Resolution, R2 Attachments, Drafts & Scheduled Send)', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const signupRes = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'compose-owner@example.com',
        password: 'Password123!',
        displayName: 'Compose Owner',
        companyName: 'Kanakku Forge Pvt Ltd',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });
    expect(signupRes.status).toBe(201);
    ownerToken = signupRes.body.data.token;
    ownerCompanyId = signupRes.body.data.activeCompany.id;

    const authHeaders = {
      Authorization: `Bearer ${ownerToken}`,
      'X-Company-Id': ownerCompanyId,
    };

    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: authHeaders,
      body: {
        displayName: 'Acme Textiles Pvt Ltd',
        email: 'billing@acmetextiles.in',
        phone: '+919876543210',
      },
    });
    expect(custRes.status).toBe(201);
    customerId = custRes.body.data.id;

    const prodRes = await request(app, 'POST', '/api/v1/products', {
      headers: authHeaders,
      body: {
        name: 'Cotton Yarn Bale',
        sku: 'YRN-101',
        unitPrice: 1200,
        taxRatePercent: 18,
      },
    });
    expect(prodRes.status).toBe(201);
    const productId = prodRes.body.data.id;

    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: authHeaders,
      body: {
        customerId,
        customerName: 'Acme Textiles Pvt Ltd',
        dueDate: '2026-12-25',
        items: [
          {
            productId,
            productName: 'Cotton Yarn Bale',
            quantity: 2,
            unitPrice: 1200,
            taxRate: 18,
          },
        ],
      },
    });
    expect(invRes.status).toBe(201);
    invoiceId = invRes.body.data.id;
  });

  afterAll(async () => {
    await db?.close();
  });

  it('1. Loads context-aware sender accounts, Invoice Follow-up template & resolved invoice/customer merge values', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    const res = await request(
      app,
      'GET',
      `/api/v1/communications/compose/context?moduleApiName=invoices&sourceType=INVOICE&sourceId=${encodeURIComponent(invoiceId)}`,
      { headers }
    );
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.moduleApiName).toBe('invoices');
    expect(data.recipientEmail).toBe('billing@acmetextiles.in');
    expect(data.senderAccounts.length).toBeGreaterThanOrEqual(1);

    const followUp = data.templates.find((t) => t.templateKey === 'INVOICE_FOLLOW_UP');
    expect(followUp).toBeTruthy();
    expect(followUp.name).toBe('Invoice Follow-up');
    expect(data.resolvedValues['customer.customer_name']).toBe('Acme Textiles Pvt Ltd');
    expect(data.resolvedValues['invoice.payment_url']).toContain('/portal/invoice/');
    expect(data.resolvedValues['company.company_name']).toBe('Kanakku Forge Pvt Ltd');
  });

  it('2. Resolves template into an editable snapshot, injects View Invoice & Pay URL, warns on unresolved tokens, and leaves original template untouched', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    const resolveRes = await request(app, 'POST', '/api/v1/communications/compose/resolve-template', {
      headers,
      body: {
        templateKey: 'INVOICE_FOLLOW_UP',
        moduleApiName: 'invoices',
        sourceType: 'INVOICE',
        sourceId: invoiceId,
      },
    });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.subject).toContain('Payment Due');
    expect(resolveRes.body.data.bodyHtml).toContain('Dear Acme Textiles Pvt Ltd');
    expect(resolveRes.body.data.bodyHtml).toContain('/portal/invoice/');
    expect(resolveRes.body.data.bodyHtml).toContain('View Invoice &amp; Pay');
    expect(resolveRes.body.data.unresolvedTokens).toEqual([]);

    // Unresolved token detection & XSS sanitization
    const warnRes = await request(app, 'POST', '/api/v1/communications/compose/resolve-template', {
      headers,
      body: {
        subject: 'Hello ${Customer.customer_name}',
        bodyHtml:
          '<p>Missing ${Customer.custom_vip_tier}</p><script>alert(1)</script><a href="javascript:alert(2)">Bad</a>',
        moduleApiName: 'invoices',
        sourceType: 'INVOICE',
        sourceId: invoiceId,
      },
    });
    expect(warnRes.status).toBe(200);
    expect(warnRes.body.data.subject).toBe('Hello Acme Textiles Pvt Ltd');
    expect(warnRes.body.data.unresolvedTokens).toContain('${Customer.custom_vip_tier}');
    expect(warnRes.body.data.bodyHtml).not.toContain('<script>');
    expect(warnRes.body.data.bodyHtml).not.toContain('javascript:');

    // Original saved template remains untouched with placeholders intact
    const tplRow = await db.query(
      `SELECT body_content FROM communication_templates WHERE company_id = $1 AND template_key = 'INVOICE_FOLLOW_UP';`,
      [ownerCompanyId]
    );
    expect(tplRow.rows[0].body_content).toContain('${Customer.customer_name}');
  });

  it('3. Validates attachment MIME/size and persists attachments + drafts CRUD cleanly', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    const badAtt = await request(app, 'POST', '/api/v1/communications/attachments', {
      headers,
      body: {
        fileName: 'payload.exe',
        mimeType: 'application/x-msdownload',
        size: 100,
        dataUrl: 'data:application/x-msdownload;base64,TVqQAAMAAAA=',
      },
    });
    expect(badAtt.status).toBe(400);

    const goodAtt = await request(app, 'POST', '/api/v1/communications/attachments', {
      headers,
      body: {
        fileName: 'statement.pdf',
        mimeType: 'application/pdf',
        size: 256,
        dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
      },
    });
    expect(goodAtt.status).toBe(201);
    expect(goodAtt.body.data.name).toBe('statement.pdf');

    // Save -> Update -> List Draft
    const createDraft = await request(app, 'POST', '/api/v1/communications/drafts', {
      headers,
      body: {
        moduleApiName: 'invoices',
        sourceType: 'INVOICE',
        sourceId: invoiceId,
        toEmails: ['billing@acmetextiles.in', 'cfo@acmetextiles.in'],
        ccEmails: ['accounts@kanakkuforge.com'],
        subject: 'Invoice Reminder Draft',
        bodyHtml: '<p>Draft body content</p>',
        attachments: [goodAtt.body.data],
      },
    });
    expect(createDraft.status).toBe(201);
    const draftId = createDraft.body.data.id;

    const patchDraft = await request(app, 'PATCH', `/api/v1/communications/drafts/${draftId}`, {
      headers,
      body: { subject: 'Updated Draft Subject' },
    });
    expect(patchDraft.status).toBe(200);
    expect(patchDraft.body.data.subject).toBe('Updated Draft Subject');

    const listDrafts = await request(app, 'GET', '/api/v1/communications/drafts?status=DRAFT', { headers });
    expect(listDrafts.status).toBe(200);
    expect(listDrafts.body.data.some((d) => d.id === draftId)).toBe(true);
  });

  it('4. Sends multi-recipient rich HTML email with attachments, marks draft SENT, and handles scheduled send flush', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    // Reject invalid email cleanly
    const invalidSend = await request(app, 'POST', '/api/v1/communications/send', {
      headers,
      body: {
        channel: 'EMAIL',
        to: ['not-an-email'],
        subject: 'Invalid test',
        bodyHtml: '<p>Hello</p>',
      },
    });
    expect(invalidSend.status).toBe(400);

    // Fetch existing draft to consume
    const listDrafts = await request(app, 'GET', '/api/v1/communications/drafts?status=DRAFT', { headers });
    const draftId = listDrafts.body.data[0].id;

    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers,
      body: {
        channel: 'EMAIL',
        to: ['billing@acmetextiles.in', 'finance@acmetextiles.in'],
        cc: ['audit@kanakkuforge.com'],
        bcc: ['archive@kanakkuforge.com'],
        subject: 'Invoice Follow-up Final',
        bodyHtml: '<p>Dear Acme,</p><p>Please review invoice.</p>',
        templateKey: 'INVOICE_FOLLOW_UP',
        draftId,
        sourceType: 'INVOICE',
        sourceId: invoiceId,
        attachments: [
          {
            id: 'att-1',
            name: 'statement.pdf',
            mimeType: 'application/pdf',
            size: 100,
            url: 'data:application/pdf;base64,JVBERi0xLjQK',
          },
        ],
      },
    });
    expect(sendRes.status).toBe(201);
    expect(sendRes.body.data.to_emails).toContain('finance@acmetextiles.in');
    expect(sendRes.body.data.cc_emails).toContain('audit@kanakkuforge.com');
    expect(sendRes.body.data.bcc_emails).toContain('archive@kanakkuforge.com');
    expect(sendRes.body.data.resolved_snapshot).toBeTruthy();

    const draftAfterSend = await db.query(`SELECT status FROM email_drafts WHERE id = $1;`, [draftId]);
    expect(draftAfterSend.rows[0].status).toBe('SENT');

    // Scheduled Send in future -> queued, NOT sent prematurely by flushQueuedEmails
    const futureIso = new Date(Date.now() + 3600 * 1000).toISOString();
    const schedRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers,
      body: {
        channel: 'EMAIL',
        to: ['billing@acmetextiles.in'],
        subject: 'Scheduled Reminder',
        bodyHtml: '<p>Will go out later</p>',
        scheduledAt: futureIso,
        sourceType: 'INVOICE',
        sourceId: invoiceId,
      },
    });
    expect(schedRes.status).toBe(201);
    expect(schedRes.body.data.status).toBe('QUEUED');
    const schedId = schedRes.body.data.id;

    const earlyFlush = await flushQueuedEmails(db, { companyId: ownerCompanyId });
    expect(earlyFlush).toBe(0);

    // Move schedule timestamp to past & verify flushQueuedEmails sends it
    await db.query(
      `UPDATE message_dispatches SET scheduled_at = now() - interval '2 minutes' WHERE id = $1;`,
      [schedId]
    );
    const dueFlush = await flushQueuedEmails(db, { companyId: ownerCompanyId });
    expect(dueFlush).toBe(1);

    const postFlush = await db.query(`SELECT status FROM message_dispatches WHERE id = $1;`, [schedId]);
    expect(['SENT', 'DELIVERED']).toContain(postFlush.rows[0].status);
  });

  it('5. Serverless entrypoint (api/index.js) and objectStorage.fetchR2ObjectByUrl load cleanly in ESM', async () => {
    const apiMod = await import('../api/index.js');
    expect(typeof apiMod.default).toBe('function');

    const storageMod = await import('../server/services/objectStorage.js');
    expect(typeof storageMod.fetchR2ObjectByUrl).toBe('function');
    await expect(storageMod.fetchR2ObjectByUrl('https://evil.example.com/secret.pdf')).rejects.toThrow(
      /disallowed/i
    );
  });
});
