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

  it('defaults every company to Platform Default mailer without copying platform secrets, and supports custom overrides + reset', async () => {
    const prevSmtpPass = process.env.SMTP_PASS;
    const prevMailFrom = process.env.MAIL_FROM;
    const prevMailFromName = process.env.MAIL_FROM_NAME;
    process.env.MAIL_FROM = 'kanakkupro@gmail.com';
    process.env.MAIL_FROM_NAME = 'Kanakku Pro';
    process.env.SMTP_PASS = 'platform-app-password';

    try {
      // 1. Fresh company with zero email_settings row automatically inherits PLATFORM_DEFAULT
      const defaultRes = await request(app, 'GET', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      expect(defaultRes.status).toBe(200);
      expect(defaultRes.body.data.mode).toBe('PLATFORM_DEFAULT');
      expect(defaultRes.body.data.platformConfigured).toBe(true);
      expect(defaultRes.body.data.isConfigured).toBe(true);
      expect(defaultRes.body.data.fromEmail).toBe('kanakkupro@gmail.com');
      expect(defaultRes.body.data.fromName).toContain('Kanakku Pro');
      expect(defaultRes.body.data.hasSmtpPass).toBe(false);

      // 2. Saving PLATFORM_DEFAULT tracking prefs must NOT copy platform SMTP_PASS into company_settings
      const saveDefaultPrefs = await request(app, 'PUT', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: {
          mode: 'PLATFORM_DEFAULT',
          replyTo: 'support@akmillets.com',
          trackOpens: true,
          trackClicks: true,
        },
      });
      expect(saveDefaultPrefs.status).toBe(200);
      expect(saveDefaultPrefs.body.data.mode).toBe('PLATFORM_DEFAULT');
      expect(saveDefaultPrefs.body.data.replyTo).toBe('support@akmillets.com');

      const storedRow = await db.query(
        `SELECT setting_value FROM company_settings WHERE setting_key = 'email_settings';`
      );
      expect(JSON.stringify(storedRow.rows[0].setting_value)).not.toContain('platform-app-password');

      // 3. Optional CUSTOM org override saves without leaking secrets
      const putRes = await request(app, 'PUT', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: {
          mode: 'CUSTOM',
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
      expect(putRes.body.data.mode).toBe('CUSTOM');
      expect(putRes.body.data.fromEmail).toBe('kanakkupro@gmail.com');
      expect(putRes.body.data.hasSmtpPass).toBe(true);
      expect(putRes.body.data.smtpPass).toBeUndefined();

      const getRes = await request(app, 'GET', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.isConfigured).toBe(true);
      expect(getRes.body.data.webhookUrl).toContain('/api/v1/communications/callback');

      // 4. DELETE resets back to PLATFORM_DEFAULT cleanly
      const delRes = await request(app, 'DELETE', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      expect(delRes.status).toBe(200);
      expect(delRes.body.data.mode).toBe('PLATFORM_DEFAULT');
    } finally {
      if (prevSmtpPass === undefined) delete process.env.SMTP_PASS;
      else process.env.SMTP_PASS = prevSmtpPass;
      if (prevMailFrom === undefined) delete process.env.MAIL_FROM;
      else process.env.MAIL_FROM = prevMailFrom;
      if (prevMailFromName === undefined) delete process.env.MAIL_FROM_NAME;
      else process.env.MAIL_FROM_NAME = prevMailFromName;
    }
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

    // E. HTTP 401/403 API auth / Brevo authorised_ips errors classify as FAILED, not SOFT_BOUNCED
    const { classifyEmailError } = await import('../server/services/emailService.js');
    const ipErr = classifyEmailError({
      responseCode: 401,
      isHttp: true,
      message: 'We have detected you are using an unrecognised IP address 49.206.11.80 (authorised_ips)',
    });
    expect(ipErr.status).toBe('FAILED');
    expect(ipErr.bounceType).toBeNull();
  });

  it('4. Sanitizes malformed MAIL_FROM / fromName / custom settings into strict Resend `from` format', async () => {
    const {
      parseSenderIdentity,
      formatEmailAddress,
      resolvePlatformEmailConfig,
      sendEmail,
    } = await import('../server/services/emailService.js');

    // Quoted, newline-suffixed, and nested `Name <email>` inputs normalize cleanly
    expect(parseSenderIdentity('"Inaiya Kanakku <noreply@mail.inaiyakanakku.com>"\\n')).toEqual({
      email: 'noreply@mail.inaiyakanakku.com',
      name: 'Inaiya Kanakku',
    });
    expect(
      formatEmailAddress('Inaiya Kanakku <noreply@mail.inaiyakanakku.com>', 'TETS ACC via Inaiya Kanakku')
    ).toBe('TETS ACC via Inaiya Kanakku <noreply@mail.inaiyakanakku.com>');
    expect(formatEmailAddress('noreply@mail.inaiyakanakku.com', '')).toBe(
      'noreply@mail.inaiyakanakku.com'
    );
    expect(formatEmailAddress('noreply@mail.inaiyakanakku.com', 'Acme <Test>, "Co"')).toBe(
      'Acme Test Co <noreply@mail.inaiyakanakku.com>'
    );

    const prevEnv = {
      EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      MAIL_FROM: process.env.MAIL_FROM,
      MAIL_FROM_NAME: process.env.MAIL_FROM_NAME,
    };
    const prevTransport = db._emailTransport;
    const prevFetch = globalThis.fetch;

    try {
      const compRow = await db.query(`SELECT id FROM companies LIMIT 1;`);
      const targetCompanyId = compRow.rows[0].id;

      process.env.EMAIL_PROVIDER = 'RESEND';
      process.env.RESEND_API_KEY = 're_test_key_123';
      process.env.MAIL_FROM = '"Inaiya Kanakku <noreply@mail.inaiyakanakku.com>"\\n';
      process.env.MAIL_FROM_NAME = '"Inaiya Kanakku"\\n';

      const platCfg = resolvePlatformEmailConfig();
      expect(platCfg.fromEmail).toBe('noreply@mail.inaiyakanakku.com');
      expect(platCfg.fromName).toBe('Inaiya Kanakku');

      // Also verify PUT /email-settings normalizes custom Name <email> input cleanly
      const saveCustom = await request(app, 'PUT', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: {
          mode: 'CUSTOM',
          provider: 'RESEND',
          fromEmail: 'Sales Team <sales@mail.inaiyakanakku.com>',
          fromName: '',
          apiKey: 're_custom_123',
        },
      });
      expect(saveCustom.status).toBe(200);
      expect(saveCustom.body.data.fromEmail).toBe('sales@mail.inaiyakanakku.com');
      expect(saveCustom.body.data.fromName).toBe('Sales Team');

      // Reset to PLATFORM_DEFAULT for the mocked Resend send check
      await request(app, 'PUT', '/api/v1/communications/email-settings', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: { mode: 'PLATFORM_DEFAULT' },
      });

      // Ensure live Resend payload never sends nested angle brackets or unstripped quotes
      delete db._emailTransport;
      let capturedResendBody: any = null;
      globalThis.fetch = (async (_url: any, opts: any) => {
        capturedResendBody = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          async json() {
            return { id: 're_mock_001' };
          },
        } as any;
      }) as any;

      const sendRes = await sendEmail(db, {
        companyId: targetCompanyId,
        to: 'customer@example.com',
        toName: 'Buyer <VIP>',
        subject: 'Invoice Ready',
        text: 'Please check attached',
      });
      expect(sendRes.sent).toBe(true);
      expect(sendRes.provider).toBe('RESEND');
      expect(capturedResendBody.from).toMatch(
        /^([^<>"]+\s<[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+>|[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+)$/
      );
      expect(capturedResendBody.from).toContain('<noreply@mail.inaiyakanakku.com>');
      expect(capturedResendBody.to[0]).toBe('Buyer VIP <customer@example.com>');
    } finally {
      globalThis.fetch = prevFetch;
      db._emailTransport = prevTransport;
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
