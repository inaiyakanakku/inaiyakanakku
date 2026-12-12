import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { computeNextRecurrenceDate } from '../server/services/notificationService.js';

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

describe('Recurring Reminders, Snooze/Dismiss, Read/Unread & 7-Day Notification Retention', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const signupRes = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'recurring-owner@example.com',
        password: 'Password123!',
        displayName: 'Recurring Owner',
        companyName: 'Recurring Alerts Co',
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

  it('1. Computes Daily, Weekly, Monthly, and Yearly next occurrences cleanly', () => {
    const base = '2026-01-31T09:00:00.000Z';
    const refNow = new Date('2026-01-31T09:01:00.000Z');

    expect(computeNextRecurrenceDate(base, 'DAILY', refNow)).toBe('2026-02-01T09:00:00.000Z');
    expect(computeNextRecurrenceDate(base, 'WEEKLY', refNow)).toBe('2026-02-07T09:00:00.000Z');
    // Clamps Jan 31 + 1 month cleanly to Feb 28 (non-leap 2026) instead of overflowing to Mar 3
    expect(computeNextRecurrenceDate(base, 'MONTHLY', refNow)).toBe('2026-02-28T09:00:00.000Z');
    expect(computeNextRecurrenceDate(base, 'YEARLY', refNow)).toBe('2027-01-31T09:00:00.000Z');
  });

  it('2. Creates general recurring reminders, multi-target list batch reminders, and validates recurrenceRule', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    const badRes = await request(app, 'POST', '/api/v1/notifications/reminders', {
      headers,
      body: {
        sourceType: 'GENERAL',
        title: 'Bad repeat',
        messageTemplate: 'Test',
        recurrenceRule: 'HOURLY',
      },
    });
    expect(badRes.status).toBe(400);

    const genRes = await request(app, 'POST', '/api/v1/notifications/reminders', {
      headers,
      body: {
        sourceType: 'GENERAL',
        title: 'Daily Bank Check',
        messageTemplate: 'Reconcile daily bank entries.',
        recurrenceRule: 'DAILY',
        remindAt: new Date(Date.now() - 1000).toISOString(),
      },
    });
    expect(genRes.status).toBe(201);
    expect(genRes.body.data.recurrence_rule).toBe('DAILY');
    expect(genRes.body.data.status).toBe('TRIGGERED');

    // Batch multi-record creation (list selection)
    const batchRes = await request(app, 'POST', '/api/v1/notifications/reminders', {
      headers,
      body: {
        title: 'Batch Follow-up',
        messageTemplate: 'Follow up with selected record.',
        recurrenceRule: 'WEEKLY',
        remindAt: new Date(Date.now() + 3600000).toISOString(),
        targets: [
          { sourceType: 'CUSTOMER', sourceId: 'cust-1', recordLabel: 'Acme Traders' },
          { sourceType: 'CUSTOMER', sourceId: 'cust-2', recordLabel: 'Beta Foods' },
        ],
      },
    });
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.createdCount).toBe(2);
    expect(batchRes.body.items).toHaveLength(2);
    expect(batchRes.body.items[0].recurrence_rule).toBe('WEEKLY');
  });

  it('3. Supports snooze, dismiss (auto-advancing recurring reminder), unread/read toggles & status filters', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    // Fetch notification generated for 'Daily Bank Check'
    const notifList1 = await request(app, 'GET', '/api/v1/notifications?status=UNREAD', { headers });
    expect(notifList1.status).toBe(200);
    const remNotif = notifList1.body.data.notifications.find((n) => n.category === 'REMINDER');
    expect(remNotif).toBeTruthy();

    // Mark Read -> Check READ filter -> Mark Unread -> Check UNREAD filter
    const readRes = await request(app, 'PATCH', `/api/v1/notifications/${remNotif.id}/read`, { headers });
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.is_read).toBe(true);

    const onlyRead = await request(app, 'GET', '/api/v1/notifications?status=READ', { headers });
    expect(onlyRead.body.data.notifications.some((n) => n.id === remNotif.id)).toBe(true);

    const unreadRes = await request(app, 'PATCH', `/api/v1/notifications/${remNotif.id}/unread`, { headers });
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.data.is_read).toBe(false);

    // Snooze +30 minutes -> active alert cleared, reminder returns to PENDING with future remind_at
    const snoozeRes = await request(app, 'POST', `/api/v1/notifications/${remNotif.id}/snooze`, {
      headers,
      body: { minutes: 30 },
    });
    expect(snoozeRes.status).toBe(200);
    expect(snoozeRes.body.snoozed).toBe(true);
    expect(snoozeRes.body.reminder.status).toBe('PENDING');
    expect(new Date(snoozeRes.body.reminder.remind_at).getTime()).toBeGreaterThan(Date.now() + 20 * 60000);

    // Trigger it immediately via DB timestamp + GET /notifications to verify second alert fires
    await db.query(
      `UPDATE record_reminders SET remind_at = now() - interval '1 minute' WHERE id = $1;`,
      [snoozeRes.body.reminder.id]
    );
    const notifList2 = await request(app, 'GET', '/api/v1/notifications', { headers });
    const reTriggered = notifList2.body.data.notifications.find(
      (n) => n.reminder_id === snoozeRes.body.reminder.id
    );
    expect(reTriggered).toBeTruthy();

    // Dismissing a triggered DAILY recurring reminder clears notification AND advances reminder to next day PENDING
    const dismissRes = await request(app, 'POST', `/api/v1/notifications/${reTriggered.id}/dismiss`, {
      headers,
    });
    expect(dismissRes.status).toBe(200);
    expect(dismissRes.body.dismissed).toBe(true);
    expect(dismissRes.body.reminder.status).toBe('PENDING');
    expect(new Date(dismissRes.body.reminder.remind_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('4. Automatically purges notifications older than 7 days from DB based on notified_at', async () => {
    const headers = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    await db.query(
      `INSERT INTO in_app_notifications (company_id, title, message, category, is_read, notified_at, created_at)
       VALUES
         ($1, 'Stale 8d Notice', 'Should be auto-cleared after 7 days', 'SYSTEM', true, now() - interval '8 days', now() - interval '8 days'),
         ($1, 'Recent 2d Notice', 'Should remain retained inside 7-day window', 'SYSTEM', false, now() - interval '2 days', now() - interval '2 days');`,
      [ownerCompanyId]
    );

    const listRes = await request(app, 'GET', '/api/v1/notifications', { headers });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.retentionDays).toBe(7);

    const titles = listRes.body.data.notifications.map((n) => n.title);
    expect(titles).not.toContain('Stale 8d Notice');
    expect(titles).toContain('Recent 2d Notice');

    const dbCheck = await db.query(
      `SELECT title FROM in_app_notifications WHERE company_id = $1 AND title = 'Stale 8d Notice';`,
      [ownerCompanyId]
    );
    expect(dbCheck.rows).toHaveLength(0);
  });
});
