import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

async function invokeApp(
  app: any,
  method: string,
  url: string,
  { body = {}, headers = {} }: { body?: any; headers?: Record<string, string> } = {}
) {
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
    body,
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
    get(name: string) {
      return normalizedHeaders[name.toLowerCase()];
    },
  };
  let statusCode = 200;
  const responseHeaders: Record<string, any> = {};
  return new Promise<{ status: number; body: any }>((resolve) => {
    const res: any = {
      setHeader(k: string, v: any) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(data: any) {
        resolve({ status: statusCode, body: data });
      },
      send(data: any) {
        resolve({ status: statusCode, body: data });
      },
      end() {
        resolve({ status: statusCode, body: null });
      },
    };
    app(req, res, () => resolve({ status: 404, body: null }));
  });
}

describe('Email Sending, Status Tracking, Reports & Record Related Emails List', () => {
  let db: any;
  let app: any;
  let token: string;
  let companyId: string;
  let customerId: string;
  let invoiceId: string;
  let invoiceNumber: string;
  const sentTransportCalls: any[] = [];

  beforeAll(async () => {
    const pglite = new PGlite();
    db = {
      query: (sql: string, params?: any[]) => pglite.query(sql, params),
      exec: (sql: string) => pglite.exec(sql),
      _emailTransport: {
        providerName: 'RESEND',
        async sendMail(mail: any) {
          sentTransportCalls.push(mail);
          return { messageId: `re_msg_${sentTransportCalls.length}` };
        },
      },
    };
    await runMigrations(db);
    app = createApp(db);

    const regRes = await invokeApp(app, 'POST', '/api/v1/auth/register', {
      body: {
        companyName: 'Inaiya Test Mill',
        displayName: 'Sundar',
        email: 'owner@inaiyatest.com',
        password: 'Password123!',
      },
    });
    expect(regRes.status).toBe(201);
    token = regRes.body.data.token;
    companyId = regRes.body.data.activeCompany.id;

    const custRes = await invokeApp(app, 'POST', '/api/v1/customers', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        displayName: 'Sri Lakshmi Stores',
        email: 'accounts@srilakshmi.in',
        phone: '9876543210',
      },
    });
    expect(custRes.status).toBe(201);
    customerId = custRes.body.data.id;

    const invRes = await invokeApp(app, 'POST', '/api/v1/invoices', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        customerId,
        customerName: 'Sri Lakshmi Stores',
        items: [
          {
            productName: 'Little Millet Flakes',
            quantity: 2,
            unitPrice: 120,
            taxRate: 5,
            isTaxInclusive: true,
          },
        ],
      },
    });
    expect(invRes.status).toBe(201);
    invoiceId = invRes.body.data.id;
    invoiceNumber = invRes.body.data.invoice_number;
  });

  it('tracks outbound invoice emails, Resend status/received webhooks, record emails list, and email reports', async () => {
    // 1. Send outbound invoice email
    const sendRes = await invokeApp(app, 'POST', '/api/v1/communications/send', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        channel: 'EMAIL',
        recipient: 'accounts@srilakshmi.in',
        recipientName: 'Sri Lakshmi Stores',
        cc: ['audit@srilakshmi.in'],
        subject: `Invoice ${invoiceNumber} from Inaiya Test Mill`,
        bodyText: `Please find attached tax invoice ${invoiceNumber}.`,
        sourceType: 'INVOICE',
        sourceId: invoiceId,
        customerId,
      },
    });
    expect(sendRes.status).toBe(201);
    expect(sendRes.body.emailSent).toBe(true);
    expect(sendRes.body.data.status).toBe('SENT');
    expect(sendRes.body.data.direction).toBe('OUTBOUND');
    expect(sendRes.body.data.provider_message_id).toBe('re_msg_1');
    expect(sentTransportCalls).toHaveLength(1);
    expect(sentTransportCalls[0].cc).toBe('audit@srilakshmi.in');

    // 2. Apply Resend webhook status progression (delivered -> opened -> clicked)
    const deliveredCb = await invokeApp(app, 'POST', '/api/v1/communications/callback', {
      body: { type: 'email.delivered', data: { email_id: 're_msg_1' } },
    });
    expect(deliveredCb.status).toBe(200);
    expect(deliveredCb.body.updatedCount).toBe(1);

    const openedCb = await invokeApp(app, 'POST', '/api/v1/communications/callback', {
      body: { type: 'email.opened', data: { email_id: 're_msg_1' } },
    });
    expect(openedCb.status).toBe(200);

    const clickedCb = await invokeApp(app, 'POST', '/api/v1/communications/callback', {
      body: {
        type: 'email.clicked',
        data: { email_id: 're_msg_1', click: { link: 'https://www.inaiyakanakku.com/pay' } },
      },
    });
    expect(clickedCb.status).toBe(200);

    // 3. Simulate Resend inbound reply webhook (email.received) linked via in_reply_to
    const receivedCb = await invokeApp(app, 'POST', '/api/v1/communications/callback', {
      body: {
        type: 'email.received',
        data: {
          email_id: 're_inbound_1',
          from: 'Sri Lakshmi Accounts <accounts@srilakshmi.in>',
          to: ['noreply@mail.inaiyakanakku.com'],
          subject: `Re: Invoice ${invoiceNumber}`,
          text: 'Payment transferred via NEFT today.',
          in_reply_to: 're_msg_1',
        },
      },
    });
    expect(receivedCb.status).toBe(200);
    expect(receivedCb.body.updatedCount).toBe(1);

    // 4. Query Invoice record emails (both SENT + RECEIVED appear)
    const invEmailsRes = await invokeApp(
      app,
      'GET',
      `/api/v1/communications/records/INVOICE/${invoiceId}/emails`,
      { headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId } }
    );
    expect(invEmailsRes.status).toBe(200);
    expect(invEmailsRes.body.summary.total).toBe(2);
    expect(invEmailsRes.body.summary.sent).toBe(1);
    expect(invEmailsRes.body.summary.received).toBe(1);
    expect(invEmailsRes.body.summary.clicked).toBe(1);

    const statuses = invEmailsRes.body.data.map((r: any) => r.status);
    expect(statuses).toContain('CLICKED');
    expect(statuses).toContain('RECEIVED');

    // 5. Log another direct customer email (manual inbound log) and verify Customer email thread includes all
    const manualInbound = await invokeApp(app, 'POST', '/api/v1/communications/inbound', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
      body: {
        fromEmail: 'accounts@srilakshmi.in',
        senderName: 'Ramesh',
        subject: 'Updated GST certificate attached',
        bodyText: 'Please update our billing GSTIN.',
        sourceType: 'CUSTOMER',
        sourceId: customerId,
      },
    });
    expect(manualInbound.status).toBe(201);
    expect(manualInbound.body.data.status).toBe('RECEIVED');

    const custEmailsRes = await invokeApp(
      app,
      'GET',
      `/api/v1/communications/records/CUSTOMER/${customerId}/emails`,
      { headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId } }
    );
    expect(custEmailsRes.status).toBe(200);
    expect(custEmailsRes.body.summary.total).toBeGreaterThanOrEqual(3);
    expect(custEmailsRes.body.summary.received).toBeGreaterThanOrEqual(2);

    // 6. Query aggregated Email Reports endpoint
    const reportsRes = await invokeApp(app, 'GET', '/api/v1/communications/reports', {
      headers: { Authorization: `Bearer ${token}`, 'X-Company-Id': companyId },
    });
    expect(reportsRes.status).toBe(200);
    expect(reportsRes.body.data.summary.totalEmails).toBe(3);
    expect(reportsRes.body.data.summary.outboundSent).toBe(1);
    expect(reportsRes.body.data.summary.inboundReceived).toBe(2);
    expect(reportsRes.body.data.summary.uniqueOpens).toBe(1);
    expect(reportsRes.body.data.summary.uniqueClicks).toBe(1);
    expect(reportsRes.body.data.moduleBreakdown.length).toBeGreaterThanOrEqual(2);
  });
});
