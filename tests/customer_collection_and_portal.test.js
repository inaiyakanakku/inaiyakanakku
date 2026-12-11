import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { runMigrations } from '../server/db/migrate.js';

let db;
let app;
let ownerToken;
let invoiceId;
let customerId;

async function request(targetApp, method, url, { body, headers = {} } = {}) {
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
    socket: { remoteAddress: '127.0.0.1' },
    connection: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) {
        responseHeaders[k.toLowerCase()] = v;
      },
      set(k, v) {
        responseHeaders[String(k).toLowerCase()] = v;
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

    targetApp.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Customer Collection & Communication Channels (WhatsApp + Public Invoice Portal)', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(login.status).toBe(200);
    ownerToken = login.body.data.token;

    const custRes = await request(app, 'POST', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        displayName: 'Portal Collection Customer',
        email: 'portal-buyer@example.com',
        phone: '+91 9876501234',
        billingAddressLine1: '12 Anna Salai',
        billingCity: 'Chennai',
        billingState: 'Tamil Nadu',
        billingPincode: '600002',
      },
    });
    expect([200, 201]).toContain(custRes.status);
    customerId = custRes.body.data.id;

    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerId,
        customerName: 'Portal Collection Customer',
        issueDate: '2026-04-01',
        dueDate: '2026-04-15',
        placeOfSupply: '33-Tamil Nadu',
        items: [
          {
            productName: 'Foxtail Millet 5kg Pack',
            hsnCode: '1008',
            quantity: 2,
            uom: 'BAG',
            unitPrice: 600,
            taxRate: 5,
          },
        ],
      },
    });
    expect([200, 201]).toContain(invRes.status);
    invoiceId = invRes.body.data.id;
  });

  it('1. Saves and sanitizes WhatsApp Cloud API settings and dispatches via injected transport', async () => {
    const putRes = await request(app, 'PUT', '/api/v1/communications/whatsapp-settings', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        mode: 'META_CLOUD',
        phoneNumberId: '109283746501',
        businessAccountId: '998877665544',
        accessToken: 'EAAG-SECRET-TOKEN-12345',
        defaultCountryCode: '91',
      },
    });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.mode).toBe('META_CLOUD');
    expect(putRes.body.data.isCloudConfigured).toBe(true);
    expect(putRes.body.data.hasAccessToken).toBe(true);
    expect(putRes.body.data.accessToken).toBeUndefined();

    const getRes = await request(app, 'GET', '/api/v1/communications/whatsapp-settings', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.phoneNumberId).toBe('109283746501');
    expect(getRes.body.data.hasAccessToken).toBe(true);

    const sentPayloads = [];
    db._whatsappTransport = {
      providerName: 'META_CLOUD_MOCK',
      async sendMessage(msg) {
        sentPayloads.push(msg);
        return { messageId: 'wamid.mock.991' };
      },
    };

    const testRes = await request(app, 'POST', '/api/v1/communications/whatsapp-settings/test', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { recipientPhone: '9876543210' },
    });
    expect(testRes.status).toBe(200);
    expect(sentPayloads.length).toBe(1);
    expect(sentPayloads[0].to).toBe('919876543210');
    expect(testRes.body.data.provider_message_id).toBe('wamid.mock.991');

    delete db._whatsappTransport;
  });

  it('2. Generates an unguessable Customer Invoice Portal link, serves public view & PDF, and records customer UTR payment claim', async () => {
    const linkRes = await request(app, 'POST', `/api/v1/invoices/${invoiceId}/portal-link`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(linkRes.status).toBe(200);
    const { portalUrl, token, whatsappUrl } = linkRes.body.data;
    expect(token).toBeTruthy();
    expect(portalUrl).toContain(`/portal/invoice/${token}`);
    expect(whatsappUrl).toContain('https://wa.me/919876501234');

    // Public unauthenticated view (no Authorization header)
    const portalRes = await request(app, 'GET', `/api/v1/public/portal/invoice/${token}`);
    expect(portalRes.status).toBe(200);
    expect(portalRes.body.invoice.id).toBe(invoiceId);
    expect(portalRes.body.customer.name).toBe('Portal Collection Customer');
    expect(portalRes.body.items.length).toBe(1);
    expect(portalRes.body.portal.viewCount).toBe(1);

    // Public PDF download
    const pdfRes = await request(app, 'GET', `/api/v1/public/portal/invoice/${token}/pdf`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.isBuffer(pdfRes.body)).toBe(true);
    expect(pdfRes.body.length).toBeGreaterThan(200);

    // Invalid UTR rejected cleanly
    const badClaim = await request(app, 'POST', `/api/v1/public/portal/invoice/${token}/claim-payment`, {
      body: { utrReference: '12', amountPaid: 100 },
    });
    expect(badClaim.status).toBe(400);

    // Valid payment claim persists & notifies owner
    const claimRes = await request(app, 'POST', `/api/v1/public/portal/invoice/${token}/claim-payment`, {
      body: {
        utrReference: 'UTR412345678901',
        amountPaid: portalRes.body.invoice.balanceDue,
        paymentMethod: 'UPI',
        note: 'Paid via GPay',
      },
    });
    expect(claimRes.status).toBe(200);
    expect(claimRes.body.claimedUtr).toBe('UTR412345678901');

    const notifRes = await db.query(
      `SELECT title, message, category FROM in_app_notifications
       WHERE source_type = 'INVOICE' AND source_id = $1 AND category = 'PAYMENT';`,
      [String(portalRes.body.invoice.internalId || invoiceId)]
    );
    expect(notifRes.rows.length).toBe(1);
    expect(notifRes.rows[0].message).toContain('UTR412345678901');
  });

  it('3. Sends 1-click invoice collection messages via WhatsApp (wa.me fallback & Cloud API) and Email', async () => {
    // Reset to click-to-chat mode first
    await request(app, 'DELETE', '/api/v1/communications/whatsapp-settings', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    const waFallbackRes = await request(app, 'POST', `/api/v1/invoices/${invoiceId}/send-collection`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'WHATSAPP' },
    });
    expect(waFallbackRes.status).toBe(200);
    expect(waFallbackRes.body.data.whatsappMode).toBe('WA_ME_LINK');
    expect(waFallbackRes.body.data.whatsappUrl).toContain('https://wa.me/919876501234');
    expect(waFallbackRes.body.data.portalUrl).toContain('/portal/invoice/');

    // Now test BOTH channels with injected transports
    const waOut = [];
    const emailOut = [];
    db._whatsappTransport = {
      providerName: 'META_CLOUD_MOCK',
      async sendMessage(msg) {
        waOut.push(msg);
        return { messageId: 'wamid.collect.001' };
      },
    };
    db._emailTransport = {
      async sendMail(mail) {
        emailOut.push(mail);
        return { messageId: '<collect.email.001@test>' };
      },
    };

    const bothRes = await request(app, 'POST', `/api/v1/invoices/${invoiceId}/send-collection`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'BOTH' },
    });
    expect(bothRes.status).toBe(200);
    expect(bothRes.body.data.whatsappSent).toBe(true);
    expect(bothRes.body.data.emailSent).toBe(true);
    expect(waOut.length).toBe(1);
    expect(emailOut.length).toBe(1);
    expect(waOut[0].body).toContain('/portal/invoice/');

    delete db._whatsappTransport;
    delete db._emailTransport;
  });
});
