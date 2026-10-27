import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const akmCompanyId = '11111111-1111-1111-1111-111111111111';

async function request(app, method, url, { body, headers = {} } = {}) {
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
  let responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Phase 9 — Communications, Advanced Tasks, Event & Scheduled Workflows', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    ownerToken = login.body.data.token;
  });

  it('1. Email Dispatch: Merges variables into template and logs delivery', async () => {
    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'procurement@chennaimarkets.com',
        recipientName: 'Chennai Organic Supermarket',
        templateKey: 'INVOICE_DISPATCH_EMAIL',
        variables: {
          customer_name: 'Chennai Organic Supermarket',
          invoice_number: 'INV-202610-099',
          grand_total: '14,500.00'
        },
        sourceType: 'INVOICE',
        sourceId: 'inv-mock-99'
      }
    });

    expect(sendRes.status).toBe(201);
    expect(sendRes.body.data.dispatch_number).toMatch(/^MSG-\d{8}-\d{4}$/);
    expect(sendRes.body.data.channel).toBe('EMAIL');
    expect(sendRes.body.data.status).toBe('DELIVERED');
    expect(sendRes.body.data.body_text).toContain('Chennai Organic Supermarket');
    expect(sendRes.body.data.body_text).toContain('INV-202610-099');
    expect(sendRes.body.data.body_text).toContain('14,500.00');
  });

  it('2. WhatsApp Dispatch: Sends template notification with customer mobile', async () => {
    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'WHATSAPP',
        recipient: '+919840123456',
        recipientName: 'Sundar Store',
        templateKey: 'PAYMENT_RECEIPT_WHATSAPP',
        variables: {
          customer_name: 'Sundar Store',
          amount: '5,000.00',
          payment_number: 'PAY-202610-0012'
        }
      }
    });

    expect(sendRes.status).toBe(201);
    expect(sendRes.body.data.channel).toBe('WHATSAPP');
    expect(sendRes.body.data.body_text).toContain('Namaste Sundar Store');
    expect(sendRes.body.data.body_text).toContain('₹5,000.00');
  });

  it('3. Message Idempotency: Duplicate send calls do not duplicate dispatch logs', async () => {
    const key = `msg-idempotent-${Date.now()}`;

    // First call
    const res1 = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'accounts@akmillets.com',
        bodyText: 'Monthly digest email content',
        idempotencyKey: key
      }
    });
    expect(res1.status).toBe(201);
    const originalDispatchId = res1.body.data.id;

    // Second call with same idempotency key
    const res2 = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'accounts@akmillets.com',
        bodyText: 'Monthly digest email content',
        idempotencyKey: key
      }
    });
    expect(res2.status).toBe(200);
    expect(res2.body.isDuplicate).toBe(true);
    expect(res2.body.data.id).toBe(originalDispatchId);
  });

  it('4. In-App Notifications: Fetches unread count and marks notification read', async () => {
    // 1. Create a notification
    await db.query(
      `INSERT INTO in_app_notifications (company_id, title, message, category, is_read)
       VALUES ($1, 'Batch 902 Roasted', 'Roasting completed for 500kg Foxtail millets', 'SYSTEM', false);`,
      [akmCompanyId]
    );

    // 2. Fetch list
    const getRes = await request(app, 'GET', '/api/v1/notifications', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.unreadCount).toBeGreaterThanOrEqual(1);

    const notif = getRes.body.data.notifications[0];

    // 3. Mark read
    const readRes = await request(app, 'PATCH', `/api/v1/notifications/${notif.id}/read`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.is_read).toBe(true);
  });

  it('5. Event-Driven Workflow: High-Value invoice triggers automated task and notification', async () => {
    // Fetch the seeded "High-Value Invoice Follow-up" workflow
    const listRes = await request(app, 'GET', '/api/v1/workflows', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listRes.status).toBe(200);
    const wf = listRes.body.data.find((w) => w.name === 'High-Value Invoice Follow-up');
    expect(wf).toBeDefined();

    // Execute workflow with invoice > 5000 (e.g. ₹12,500)
    const execRes = await request(app, 'POST', `/api/v1/workflows/${wf.id}/execute`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        triggerEvent: 'RECORD_CREATED',
        recordData: {
          id: 'inv-high-val-01',
          invoice_number: 'INV-202610-8888',
          grand_total: 12500,
          customer_name: 'Coimbatore Wholesale Spices'
        }
      }
    });

    expect(execRes.status).toBe(200);
    expect(execRes.body.data.status).toBe('SUCCESS');
    expect(execRes.body.data.actions_executed.length).toBe(2);

    // Verify task was created in tasks table
    const taskRes = await request(app, 'GET', '/api/v1/tasks', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const createdTask = taskRes.body.data.find((t) => t.title.includes('INV-202610-8888'));
    expect(createdTask).toBeDefined();
    expect(createdTask.priority).toBe('HIGH');
  });

  it('6. Workflow Condition Guard: Skips actions when condition is not satisfied', async () => {
    const listRes = await request(app, 'GET', '/api/v1/workflows', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const wf = listRes.body.data.find((w) => w.name === 'High-Value Invoice Follow-up');

    // Execute with invoice grand_total = 2500 (< 5000 threshold)
    const execRes = await request(app, 'POST', `/api/v1/workflows/${wf.id}/execute`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        triggerEvent: 'RECORD_CREATED',
        recordData: {
          id: 'inv-low-val-02',
          invoice_number: 'INV-202610-1111',
          grand_total: 2500,
          customer_name: 'Corner Retail Kiosk'
        }
      }
    });

    expect(execRes.status).toBe(200);
    expect(execRes.body.status).toBe('SKIPPED');
  });

  it('7. Workflow Deduplication: Prevents duplicate execution on identical deduplication key', async () => {
    const listRes = await request(app, 'GET', '/api/v1/workflows', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const wf = listRes.body.data.find((w) => w.name === 'High-Value Invoice Follow-up');
    const dedupKey = `wf-event-invoice-inv-dedup-${Date.now()}`;

    // First execution
    const exec1 = await request(app, 'POST', `/api/v1/workflows/${wf.id}/execute`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        triggerEvent: 'RECORD_CREATED',
        deduplicationKey: dedupKey,
        recordData: {
          id: 'inv-dedup-99',
          invoice_number: 'INV-202610-9999',
          grand_total: 9000
        }
      }
    });
    expect(exec1.status).toBe(200);
    expect(exec1.body.data.status).toBe('SUCCESS');

    // Repeated execution with same deduplicationKey
    const exec2 = await request(app, 'POST', `/api/v1/workflows/${wf.id}/execute`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        triggerEvent: 'RECORD_CREATED',
        deduplicationKey: dedupKey,
        recordData: {
          id: 'inv-dedup-99',
          invoice_number: 'INV-202610-9999',
          grand_total: 9000
        }
      }
    });
    expect(exec2.status).toBe(200);
    expect(exec2.body.isDuplicate).toBe(true);
  });

  it('8. Scheduled Workflow: Creates and executes cron-based workflow recording run history', async () => {
    // 1. Create a scheduled workflow
    const createWf = await request(app, 'POST', '/api/v1/workflows', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Daily Warehouse Stock Audit Reminder',
        description: 'Runs daily at 09:00 AM to notify manager of pending physical audits',
        triggerType: 'SCHEDULED',
        scheduleCron: '0 9 * * *',
        actions: [
          { actionType: 'SEND_NOTIFICATION', config: { title: 'Daily Stock Audit Due', category: 'TASK' } }
        ]
      }
    });

    expect(createWf.status).toBe(201);
    const wfId = createWf.body.data.id;

    // 2. Trigger scheduled run
    const runRes = await request(app, 'POST', `/api/v1/workflows/${wfId}/execute`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { triggerEvent: 'CRON_TRIGGER', recordData: { runDate: '2026-10-25' } }
    });

    expect(runRes.status).toBe(200);
    expect(runRes.body.data.status).toBe('SUCCESS');

    // 3. Verify execution history
    const historyRes = await request(app, 'GET', `/api/v1/workflows/${wfId}/executions`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('9. Public Form Engine: Public submission creates customer lead and increments count', async () => {
    // 1. Public retrieval of form schema (unauthenticated)
    const getForm = await request(app, 'GET', '/api/v1/forms/public/b2b-distributor-inquiry');
    expect(getForm.status).toBe(200);
    expect(getForm.body.data.title).toContain('B2B Wholesale');

    // 2. Public submission (unauthenticated)
    const submitRes = await request(app, 'POST', '/api/v1/forms/public/b2b-distributor-inquiry/submit', {
      body: {
        displayName: 'Trichy Regional Super Distributors',
        phone: '+91 94431 88990',
        email: 'procurement@trichysuper.com',
        notes: 'Seeking 500kg monthly contract for millet cookies and laddu'
      }
    });

    expect(submitRes.status).toBe(201);
    expect(submitRes.body.status).toBe('success');
    expect(submitRes.body.data.customerCode).toMatch(/^LEAD-\d{4}-\d{4}$/);

    // 3. Verify customer lead exists in database
    const custList = await request(app, 'GET', '/api/v1/customers', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const createdLead = custList.body.data.find((c) => c.display_name === 'Trichy Regional Super Distributors');
    expect(createdLead).toBeDefined();
    expect(createdLead.customer_type).toBe('WHOLESALE');
  });

  it('10. Workflow Pause / Resume: Inactive workflow rejects execution', async () => {
    const listRes = await request(app, 'GET', '/api/v1/workflows', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const wf = listRes.body.data[0];

    // Pause workflow
    const pauseRes = await request(app, 'PATCH', `/api/v1/workflows/${wf.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { is_active: false }
    });
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.data.is_active).toBe(false);

    // Attempt execution
    const execRes = await request(app, 'POST', `/api/v1/workflows/${wf.id}/execute`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { triggerEvent: 'TEST' }
    });
    expect(execRes.status).toBe(400);
    expect(execRes.body.error.code).toBe('WORKFLOW_INACTIVE');

    // Resume workflow
    await request(app, 'PATCH', `/api/v1/workflows/${wf.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { is_active: true }
    });
  });
});
