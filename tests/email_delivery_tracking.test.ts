import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { runMigrations } from '../server/db/migrate.js';

let db: any;
let app: any;
let ownerToken: string;

async function request(
  app: any,
  method: string,
  url: string,
  { body, headers = {} }: { body?: any; headers?: Record<string, string> } = {}
) {
  const normalizedHeaders: Record<string, string> = { 'content-type': 'application/json' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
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
    protocol: 'http',
    get(name: string) {
      return normalizedHeaders[name.toLowerCase()];
    },
    socket: { remoteAddress: '127.0.0.1' },
    connection: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  const responseHeaders: Record<string, string> = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: string) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(data: any) {
        responseData = data;
        resolve({ status: statusCode, headers: responseHeaders, body: responseData });
      },
      send(data: any) {
        responseData = data;
        resolve({ status: statusCode, headers: responseHeaders, body: responseData });
      },
      redirect(codeOrUrl: number | string, maybeUrl?: string) {
        if (typeof codeOrUrl === 'number') {
          statusCode = codeOrUrl;
          responseHeaders.location = String(maybeUrl || '');
        } else {
          statusCode = 302;
          responseHeaders.location = String(codeOrUrl);
        }
        resolve({ status: statusCode, headers: responseHeaders, body: null });
      },
      end() {
        resolve({ status: statusCode, headers: responseHeaders, body: responseData });
      },
    };

    try {
      app(req, res, (err: any) => {
        if (err) reject(err);
        else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
      });
    } catch (e) {
      reject(e);
    }
  });
}

describe('Email Delivery, Open/Click Tracking, and Hard/Soft Bounce Analytics', () => {
  const sentEmails: any[] = [];

  beforeAll(async () => {
    db = new PGlite();
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(login.status).toBe(200);
    ownerToken = login.body.data.token;
  });

  it('saves company email settings cleanly without exposing secrets', async () => {
    const putRes = await request(app, 'PUT', '/api/v1/communications/email-settings', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        provider: 'GMAIL_SMTP',
        fromName: 'Kanakku Pro',
        fromEmail: 'kanakkupro@gmail.com',
        smtpUser: 'kanakkupro@gmail.com',
        smtpPass: 'abcd-efgh-ijkl-mnop',
        trackOpens: true,
        trackClicks: true,
      },
    });

    expect(putRes.status).toBe(200);
    expect(putRes.body.data.fromEmail).toBe('kanakkupro@gmail.com');
    expect(putRes.body.data.hasSmtpPass).toBe(true);
    expect(putRes.body.data.smtpPass).toBeUndefined();

    const getRes = await request(app, 'GET', '/api/v1/communications/email-settings', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.isConfigured).toBe(true);
    expect(getRes.body.data.webhookUrl).toContain('/api/v1/communications/callback');
  });

  it('sends customization invite with open pixel & click tracking, then records OPENED and CLICKED stats', async () => {
    db._emailTransport = {
      providerName: 'GMAIL_SMTP',
      async sendMail(mail: any) {
        sentEmails.push(mail);
        return { messageId: `<test-${sentEmails.length}@gmail.com>` };
      },
    };

    const res = await request(app, 'POST', '/api/v1/customization-transfers', {
      headers: {
        authorization: `Bearer ${ownerToken}`,
        origin: 'http://localhost:5174',
      },
      body: {
        recipientEmail: 'branch@example.com',
        targetOrgName: 'Branch Office',
      },
    });

    expect(res.status).toBe(201);
    expect(res.body.emailSent).toBe(true);
    expect(res.body.inviteUrl).toContain('http://localhost:5174/#/settings/copy_customizations?token=');
    expect(res.body.dispatch.status).toBe('SENT');
    expect(res.body.dispatch.tracking_token).toBeTruthy();

    const trackingToken = res.body.dispatch.tracking_token;
    const sent = sentEmails[sentEmails.length - 1];
    expect(sent.html).toContain(`/api/v1/communications/track/open/${trackingToken}`);
    expect(sent.html).toContain(`/api/v1/communications/track/click/${trackingToken}?url=`);

    // 1. Trigger Open pixel
    const openRes = await request(app, 'GET', `/api/v1/communications/track/open/${trackingToken}`);
    expect(openRes.status).toBe(200);
    expect(openRes.headers['content-type']).toBe('image/gif');

    // 2. Reject unsafe redirect URLs on click tracker
    const unsafeClick = await request(
      app,
      'GET',
      `/api/v1/communications/track/click/${trackingToken}?url=${encodeURIComponent('javascript:alert(1)')}`
    );
    expect(unsafeClick.status).toBe(400);

    // 3. Trigger valid click redirect
    const clickRes = await request(
      app,
      'GET',
      `/api/v1/communications/track/click/${trackingToken}?url=${encodeURIComponent(res.body.inviteUrl)}`
    );
    expect(clickRes.status).toBe(302);
    expect(clickRes.headers.location).toBe(res.body.inviteUrl);

    // 4. Verify dispatch timeline events
    const eventsRes = await request(app, 'GET', `/api/v1/communications/dispatches/${res.body.dispatch.id}/events`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(eventsRes.status).toBe(200);
    const eventTypes = eventsRes.body.data.map((e: any) => e.event_type);
    expect(eventTypes).toContain('SENT');
    expect(eventTypes).toContain('OPENED');
    expect(eventTypes).toContain('CLICKED');
  });

  it('classifies SMTP Hard Bounces, Soft Bounces, and processes Brevo/Resend webhook callbacks into stats', async () => {
    // A. SMTP Hard Bounce (550 5.1.1)
    db._emailTransport = {
      providerName: 'GMAIL_SMTP',
      async sendMail() {
        const err: any = new Error('550 5.1.1 The email account that you tried to reach does not exist.');
        err.responseCode = 550;
        throw err;
      },
    };
    const hardRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'nonexistent@example.com',
        subject: 'Invoice #101',
        bodyText: 'Hello customer',
      },
    });
    expect(hardRes.status).toBe(201);
    expect(hardRes.body.emailSent).toBe(false);
    expect(hardRes.body.data.status).toBe('HARD_BOUNCED');
    expect(hardRes.body.data.bounce_type).toBe('HARD');

    // B. SMTP Soft Bounce (451 4.2.2)
    db._emailTransport = {
      providerName: 'GMAIL_SMTP',
      async sendMail() {
        const err: any = new Error('451 4.2.2 Mailbox full, try again later');
        err.responseCode = 451;
        throw err;
      },
    };
    const softRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'fullbox@example.com',
        subject: 'Invoice #102',
        bodyText: 'Hello customer',
      },
    });
    expect(softRes.status).toBe(201);
    expect(softRes.body.data.status).toBe('SOFT_BOUNCED');
    expect(softRes.body.data.bounce_type).toBe('SOFT');

    // C. Brevo & Resend webhook updates on a SENT message
    db._emailTransport = {
      providerName: 'BREVO',
      async sendMail() {
        return { messageId: '<brevo-msg-777@smtp-relay.brevo.com>' };
      },
    };
    const okRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'buyer@example.com',
        subject: 'Invoice #103',
        bodyText: 'Please review https://kanakkupro.example/inv/103',
      },
    });
    expect(okRes.body.data.status).toBe('SENT');

    const cbRes = await request(app, 'POST', '/api/v1/communications/callback', {
      body: [
        { event: 'delivered', 'message-id': '<brevo-msg-777@smtp-relay.brevo.com>' },
        { event: 'soft_bounce', 'message-id': '<brevo-msg-777@smtp-relay.brevo.com>', reason: 'Temporary defer' },
      ],
    });
    expect(cbRes.status).toBe(200);
    expect(cbRes.body.updatedCount).toBe(2);

    // D. Stats summary endpoint
    const statsRes = await request(app, 'GET', '/api/v1/communications/stats', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.uniqueOpens).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.uniqueClicks).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.hardBounced).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.softBounced).toBeGreaterThanOrEqual(2);
    expect(statsRes.body.data.notDelivered).toBeGreaterThanOrEqual(3);
  });
});
