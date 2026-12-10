import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
let ownerCompanyId;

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

describe('Usage Threshold Notifications (80/90/95/100%) & Custom Record Reminders', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const signupRes = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'alerts-owner@example.com',
        password: 'Password123!',
        displayName: 'Alerts Owner',
        companyName: 'Alert Co Private Limited',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });
    expect(signupRes.status).toBe(201);
    ownerToken = signupRes.body.data.token;
    ownerCompanyId = signupRes.body.data.activeCompany.id;
  });

  afterAll(async () => {
    await db?.close();
  });

  it('1. Fires idempotent notifications cleanly at 80%, 90%, 95%, and 100% usage milestones', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    async function seedEmails(fromIdx, toIdx) {
      for (let i = fromIdx; i <= toIdx; i += 1) {
        await db.query(
          `INSERT INTO message_dispatches (
            company_id, dispatch_number, channel, direction, recipient, body_text, status
          ) VALUES ($1, $2, 'EMAIL', 'OUTBOUND', 'c@example.com', 'msg', 'DELIVERED');`,
          [ownerCompanyId, `ALERT-EMAIL-${i}`]
        );
      }
    }

    // Step A: 40/50 emails = 80%
    await seedEmails(1, 40);
    const r80 = await request(app, 'POST', '/api/v1/notifications/check-usage', { headers });
    expect(r80.status).toBe(200);
    expect(r80.body.data.insertedAlerts.some((a) => a.title.includes('80% Daily Emails'))).toBe(true);

    // Repeat check must NOT duplicate 80% alert
    const r80Repeat = await request(app, 'POST', '/api/v1/notifications/check-usage', { headers });
    expect(r80Repeat.body.data.insertedAlerts.length).toBe(0);

    // Step B: 45/50 emails = 90%
    await seedEmails(41, 45);
    const r90 = await request(app, 'POST', '/api/v1/notifications/check-usage', { headers });
    expect(r90.body.data.insertedAlerts.some((a) => a.title.includes('90% Daily Emails'))).toBe(true);

    // Step C: 48/50 emails = 96% (>= 95% milestone)
    await seedEmails(46, 48);
    const r95 = await request(app, 'POST', '/api/v1/notifications/check-usage', { headers });
    expect(r95.body.data.insertedAlerts.some((a) => a.title.includes('95% Daily Emails'))).toBe(true);

    // Step D: 50/50 emails = 100%
    await seedEmails(49, 50);
    const r100 = await request(app, 'POST', '/api/v1/notifications/check-usage', { headers });
    expect(r100.body.data.insertedAlerts.some((a) => a.title.includes('100% Daily Emails'))).toBe(true);

    // Also test module threshold: 4/5 custom modules = 80%, 5/5 = 100%
    for (let m = 1; m <= 4; m += 1) {
      const mRes = await request(app, 'POST', '/api/v1/custom-modules', {
        headers,
        body: { apiName: `notif_mod_${m}`, labelSingular: `M${m}`, labelPlural: `M${m}s` },
      });
      expect(mRes.status).toBe(201);
    }

    const listRes = await request(app, 'GET', '/api/v1/notifications', { headers });
    expect(listRes.status).toBe(200);
    const titles = listRes.body.data.notifications.map((n) => n.title);
    expect(titles.some((t) => t.includes('80% Daily Emails'))).toBe(true);
    expect(titles.some((t) => t.includes('90% Daily Emails'))).toBe(true);
    expect(titles.some((t) => t.includes('95% Daily Emails'))).toBe(true);
    expect(titles.some((t) => t.includes('100% Daily Emails'))).toBe(true);
    expect(titles.some((t) => t.includes('80% Custom Modules'))).toBe(true);
  });

  it('2. Creates custom record reminder interpolating live record fields into notification & supports completion', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    // Create a customer + invoice in DB
    const custRes = await db.query(
      `INSERT INTO customers (company_id, display_name, phone, email, status)
       VALUES ($1, 'Madurai Organics', '9876543210', 'buyer@madurai.in', 'ACTIVE')
       RETURNING id;`,
      [ownerCompanyId]
    );
    const customerId = custRes.rows[0].id;

    const invRes = await db.query(
      `INSERT INTO invoices (
         company_id, invoice_number, customer_id, customer_name, status, grand_total, balance_due
       ) VALUES ($1, 'INV-2026-0099', $2, 'Madurai Organics', 'ISSUED', 1500.00, 1500.00)
       RETURNING id;`,
      [ownerCompanyId, customerId]
    );
    const invoiceId = invRes.rows[0].id;

    // 1. Inspect available record fields + sample values for this invoice
    const fieldsRes = await request(
      app,
      'GET',
      `/api/v1/notifications/record-fields?sourceType=INVOICE&sourceId=${invoiceId}`,
      { headers }
    );
    expect(fieldsRes.status).toBe(200);
    expect(fieldsRes.body.data.values.invoice_number).toBe('INV-2026-0099');
    expect(fieldsRes.body.data.values.customer_name).toBe('Madurai Organics');

    // 2. Search records endpoint returns the invoice
    const searchRes = await request(
      app,
      'GET',
      `/api/v1/notifications/records-search?sourceType=INVOICE&q=0099`,
      { headers }
    );
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.some((r) => r.id === invoiceId)).toBe(true);

    // 3. Create immediate reminder with customized message containing record field tags
    const remRes = await request(app, 'POST', '/api/v1/notifications/reminders', {
      headers,
      body: {
        sourceType: 'INVOICE',
        sourceId: invoiceId,
        title: 'Call Customer for Payment',
        messageTemplate:
          'Call {{customer_name}} ({{customer_phone}}) to collect {{balance_due}} for {{invoice_number}}.',
        remindAt: new Date(Date.now() - 1000).toISOString(),
      },
    });
    expect(remRes.status).toBe(201);
    expect(remRes.body.data.status).toBe('TRIGGERED');
    expect(remRes.body.data.rendered_message).toContain('Madurai Organics');
    expect(remRes.body.data.rendered_message).toContain('9876543210');
    expect(remRes.body.data.rendered_message).toContain('INV-2026-0099');
    expect(remRes.body.data.rendered_message).toContain('1,500');

    // Verify notification feed includes the custom rendered message
    const notifRes = await request(app, 'GET', '/api/v1/notifications?category=REMINDER', { headers });
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.length).toBeGreaterThanOrEqual(1);
    const remNotif = notifRes.body.data.notifications[0];
    expect(remNotif.message).toContain('Madurai Organics');
    expect(remNotif.action_url).toBe(`#invoices/${invoiceId}`);

    // Mark reminder COMPLETED
    const doneRes = await request(app, 'PATCH', `/api/v1/notifications/reminders/${remRes.body.data.id}`, {
      headers,
      body: { status: 'COMPLETED' },
    });
    expect(doneRes.status).toBe(200);
    expect(doneRes.body.data.status).toBe('COMPLETED');
  });

  it('3. Exposes dynamic custom module fields in record-fields and interpolates them in custom record reminders', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    const modRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers,
      body: { apiName: 'vehicle_svc', labelSingular: 'Service Ticket', labelPlural: 'Service Tickets' },
    });
    expect(modRes.status).toBe(201);
    const modulePublicId = modRes.body.data.id;
    const modRow = await db.query(`SELECT id FROM custom_modules WHERE company_id = $1 AND api_name = 'vehicle_svc';`, [
      ownerCompanyId,
    ]);
    const moduleUuid = modRow.rows[0].id;

    await db.query(
      `INSERT INTO custom_fields (company_id, module_id, api_name, label, field_type)
       VALUES ($1, $2, 'vehicle_no', 'Vehicle Number', 'TEXT');`,
      [ownerCompanyId, moduleUuid]
    );

    const recIns = await db.query(
      `INSERT INTO custom_records (company_id, module_id, record_number, data, status)
       VALUES ($1, $2, 'SVC-101', '{"vehicle_no": "TN-59-AB-1234"}'::jsonb, 'ACTIVE')
       RETURNING id;`,
      [ownerCompanyId, moduleUuid]
    );
    const recordId = recIns.rows[0].id;

    const fieldsRes = await request(
      app,
      'GET',
      `/api/v1/notifications/record-fields?sourceType=CUSTOM_RECORD&sourceId=${recordId}&moduleId=${modulePublicId}`,
      { headers }
    );
    expect(fieldsRes.status).toBe(200);
    expect(fieldsRes.body.data.fields.some((f) => f.key === 'vehicle_no' && f.sampleValue === 'TN-59-AB-1234')).toBe(
      true
    );

    const remRes = await request(app, 'POST', '/api/v1/notifications/reminders', {
      headers,
      body: {
        sourceType: 'CUSTOM_RECORD',
        sourceId: recordId,
        moduleId: modulePublicId,
        title: 'Service Inspection Due',
        messageTemplate: 'Inspect vehicle {{vehicle_no}} on ticket {{record_number}}.',
        remindAt: new Date(Date.now() - 1000).toISOString(),
      },
    });
    expect(remRes.status).toBe(201);
    expect(remRes.body.data.rendered_message).toBe('Inspect vehicle TN-59-AB-1234 on ticket SVC-101.');
  });
});
