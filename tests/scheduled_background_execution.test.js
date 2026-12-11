import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { findDueCronSlot, parseCronExpression } from '../server/services/schedulerService.js';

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

describe('Scheduled Background Execution (Cron Tick, Workflows, Overdue Invoices & Email Reminders)', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    db._emailTransport = {
      providerName: 'MOCK_SMTP',
      sendMail: async () => ({ messageId: 'mock-sched-msg-1' }),
    };
    app = createApp(db);

    const regRes = await request(app, 'POST', '/api/v1/auth/register', {
      body: {
        email: 'cron-owner@example.com',
        password: 'Password123!',
        displayName: 'Cron Owner',
        companyName: 'Cron Biz Pvt Ltd',
        countryCode: 'IN',
        baseCurrency: 'INR',
      },
    });
    expect(regRes.status).toBe(201);
    ownerToken = regRes.body.data.token;
    ownerCompanyId = regRes.body.data.activeCompany.id;
  });

  afterAll(async () => {
    delete process.env.CRON_SECRET;
    await db?.close();
  });

  it('1. Parses 5-field cron expressions accurately and avoids duplicate execution in same slot', () => {
    const parsed = parseCronExpression('*/15 * * * *');
    expect(parsed).not.toBeNull();
    expect(parsed.minutes.has(0)).toBe(true);
    expect(parsed.minutes.has(15)).toBe(true);
    expect(parsed.minutes.has(30)).toBe(true);
    expect(parsed.minutes.has(45)).toBe(true);
    expect(parsed.minutes.has(10)).toBe(false);

    const now = new Date('2026-12-11T09:20:00.000Z');
    const dueFirst = findDueCronSlot('*/15 * * * *', null, now);
    expect(dueFirst?.slotKey).toBe('2026-12-11T09:15');

    // Once executed at 09:15, asking again at 09:20 yields null until 09:30
    const dueRepeat = findDueCronSlot('*/15 * * * *', dueFirst.slotDate, now);
    expect(dueRepeat).toBeNull();
  });

  it('2. Enforces CRON_SECRET on /api/v1/internal/cron/tick and runs overdue invoices, due email reminders, and scheduled workflows', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}`, 'X-Company-Id': ownerCompanyId };

    // A. Seed an invoice past due date
    const custRes = await db.query(
      `INSERT INTO customers (company_id, display_name, email, status)
       VALUES ($1, 'Late Payer Co', 'late@payer.in', 'ACTIVE') RETURNING id;`,
      [ownerCompanyId]
    );
    const invRes = await db.query(
      `INSERT INTO invoices (
         company_id, invoice_number, customer_id, customer_name, issue_date, due_date,
         status, grand_total, balance_due
       ) VALUES (
         $1, 'INV-OVERDUE-01', $2, 'Late Payer Co',
         CURRENT_DATE - 10, CURRENT_DATE - 2, 'ISSUED', 2500.00, 2500.00
       ) RETURNING id;`,
      [ownerCompanyId, custRes.rows[0].id]
    );
    const overdueInvId = invRes.rows[0].id;

    // B. Create a due reminder with notifyEmail: true
    const remCreate = await request(app, 'POST', '/api/v1/notifications/reminders', {
      headers: authHeaders,
      body: {
        sourceType: 'INVOICE',
        sourceId: overdueInvId,
        title: 'Call Late Payer',
        messageTemplate: 'Remind {{customer_name}} about {{invoice_number}}.',
        remindAt: new Date(Date.now() - 5000).toISOString(),
        notifyEmail: true,
        notifyEmailTo: 'accounts@cronbiz.in',
      },
    });
    expect(remCreate.status).toBe(201);
    const remId = remCreate.body.data.id;

    // C. Create an active SCHEDULED workflow (* * * * *)
    const wfCreate = await request(app, 'POST', '/api/v1/workflows', {
      headers: authHeaders,
      body: {
        name: 'Daily Scheduled Check',
        triggerType: 'SCHEDULED',
        scheduleCron: '* * * * *',
        actions: [
          {
            actionType: 'SEND_NOTIFICATION',
            config: {
              title: 'Cron Workflow Ran',
              message: 'Scheduled run at {{scheduled_slot}}',
              category: 'WORKFLOW',
            },
          },
        ],
      },
    });
    expect(wfCreate.status).toBe(201);

    // D. Require CRON_SECRET when configured
    process.env.CRON_SECRET = 'super-secret-cron-token';
    const unauthorizedRes = await request(app, 'GET', '/api/v1/internal/cron/tick');
    expect(unauthorizedRes.status).toBe(401);
    expect(unauthorizedRes.body.error.code).toBe('UNAUTHORIZED_CRON');

    // E. Valid CRON_SECRET runs tick cleanly
    const tickRes = await request(app, 'GET', '/api/v1/internal/cron/tick', {
      headers: {
        Authorization: 'Bearer super-secret-cron-token',
        'x-vercel-cron': '1',
      },
    });
    expect(tickRes.status).toBe(200);
    expect(tickRes.body.data.status).toBe('COMPLETED');
    expect(tickRes.body.data.summary.overdueInvoicesMarked).toBe(1);
    expect(tickRes.body.data.summary.reminderEmailsSent).toBe(1);
    expect(tickRes.body.data.summary.scheduledWorkflowsRun).toBe(1);

    // Verify invoice became OVERDUE in DB
    const invCheck = await db.query(`SELECT status FROM invoices WHERE id = $1;`, [overdueInvId]);
    expect(invCheck.rows[0].status).toBe('OVERDUE');

    // Verify reminder email_dispatched_at stamped
    const remCheck = await db.query(`SELECT email_dispatched_at FROM record_reminders WHERE id = $1;`, [remId]);
    expect(remCheck.rows[0].email_dispatched_at).not.toBeNull();

    // F. Immediate repeat tick in the same minute slot does NOT double-execute workflow or resend reminder email
    const repeatTick = await request(app, 'POST', '/api/v1/internal/cron/tick', {
      headers: { 'x-cron-secret': 'super-secret-cron-token' },
    });
    expect(repeatTick.status).toBe(200);
    expect(repeatTick.body.data.summary.reminderEmailsSent).toBe(0);
    expect(repeatTick.body.data.summary.scheduledWorkflowsRun).toBe(0);

    // G. Tenant scheduler status & manual trigger work cleanly
    const statusRes = await request(app, 'GET', '/api/v1/scheduler/status', { headers: authHeaders });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.counts.activeScheduledWorkflows).toBe(1);
    expect(statusRes.body.data.recentRuns.length).toBeGreaterThanOrEqual(2);

    const manualRes = await request(app, 'POST', '/api/v1/scheduler/run', { headers: authHeaders });
    expect(manualRes.status).toBe(200);
    expect(manualRes.body.data.status).toBe('COMPLETED');
  });
});
