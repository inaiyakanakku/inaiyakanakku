import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { runMigrations } from '../server/db/migrate.js';

let db: any;
let app: any;
let ownerToken: string;

async function request(app: any, method: string, url: string, { body, headers = {} }: { body?: any; headers?: Record<string, string> } = {}) {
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
    socket: { remoteAddress: '127.0.0.1' },
    connection: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  let responseHeaders: Record<string, string> = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: string) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Communications Queue Processing & Dispatch Retry Engine', () => {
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

  it('1. Queue Message Dispatch: Saves dispatch with status QUEUED', async () => {
    const queueRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'queue-test@example.com',
        recipientName: 'Queued Customer',
        subject: 'Queued Outbox Notification',
        bodyText: 'This message is held in the outbox queue.',
        queue: true,
      },
    });

    expect(queueRes.status).toBe(201);
    expect(queueRes.body.data.status).toBe('QUEUED');
    expect(queueRes.body.data.recipient).toBe('queue-test@example.com');
  });

  it('2. Simulated Failure Dispatch: Saves dispatch with status FAILED and error details', async () => {
    const failRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'WHATSAPP',
        recipient: '+919999988888',
        recipientName: 'Failed Customer',
        bodyText: 'This WhatsApp message failed delivery.',
        simulateFailure: true,
        errorMessage: 'WhatsApp Gateway timeout 504',
      },
    });

    expect(failRes.status).toBe(201);
    expect(failRes.body.data.status).toBe('FAILED');
    expect(failRes.body.data.error_details).toBe('WhatsApp Gateway timeout 504');
  });

  it('3. Process Single Queued Dispatch: POST /dispatches/:id/process sets status to DELIVERED', async () => {
    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'single-queue@example.com',
        bodyText: 'Item for single queue process test',
        status: 'QUEUED',
      },
    });
    const dispatchId = sendRes.body.data.id;
    expect(sendRes.body.data.status).toBe('QUEUED');

    const procRes = await request(app, 'POST', `/api/v1/communications/dispatches/${dispatchId}/process`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(procRes.status).toBe(200);
    expect(procRes.body.data.id).toBe(dispatchId);
    expect(procRes.body.data.status).toBe('DELIVERED');
  });

  it('4. Retry Single Failed Dispatch: POST /dispatches/:id/retry clears error and sets DELIVERED', async () => {
    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        channel: 'EMAIL',
        recipient: 'retry-target@example.com',
        bodyText: 'Failed message to retry',
        status: 'FAILED',
        errorDetails: 'Connection refused',
      },
    });
    const dispatchId = sendRes.body.data.id;
    expect(sendRes.body.data.status).toBe('FAILED');

    const retryRes = await request(app, 'POST', `/api/v1/communications/dispatches/${dispatchId}/retry`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.status).toBe('DELIVERED');
    expect(retryRes.body.data.error_details).toBeNull();
    expect(retryRes.body.data.provider_message_id).toMatch(/^retry_msg_/);
  });

  it('5. Batch Process Queue: POST /queue/process processes all pending QUEUED messages', async () => {
    await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'EMAIL', recipient: 'batch1@example.com', bodyText: 'Batch 1', status: 'QUEUED' },
    });
    await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'WHATSAPP', recipient: '+919111111111', bodyText: 'Batch 2', status: 'QUEUED' },
    });

    const batchRes = await request(app, 'POST', '/api/v1/communications/queue/process', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(batchRes.status).toBe(200);
    expect(batchRes.body.data.processedCount).toBeGreaterThanOrEqual(2);
    batchRes.body.data.dispatches.forEach((d: any) => {
      expect(d.status).toBe('DELIVERED');
    });
  });

  it('6. Batch Retry Failed: POST /queue/retry-failed retries all failed/queued messages', async () => {
    await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'EMAIL', recipient: 'fail1@example.com', bodyText: 'Fail 1', status: 'FAILED' },
    });
    await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'WHATSAPP', recipient: '+919222222222', bodyText: 'Fail 2', status: 'FAILED' },
    });

    const retryRes = await request(app, 'POST', '/api/v1/communications/queue/retry-failed', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.retriedCount).toBeGreaterThanOrEqual(2);
    retryRes.body.data.dispatches.forEach((d: any) => {
      expect(d.status).toBe('DELIVERED');
      expect(d.error_details).toBeNull();
    });
  });

  it('7. Status Update (PATCH /dispatches/:id/status): Updates lifecycle status for kanban card moves', async () => {
    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'EMAIL', recipient: 'kanban-test@example.com', bodyText: 'Kanban move test' },
    });
    const dispatchId = sendRes.body.data.id;

    const patchRes = await request(app, 'PATCH', `/api/v1/communications/dispatches/${dispatchId}/status`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { status: 'QUEUED' },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('QUEUED');
  });

  it('8. Delete Dispatch Log: DELETE /dispatches/:id successfully removes record from DB', async () => {
    const sendRes = await request(app, 'POST', '/api/v1/communications/send', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { channel: 'EMAIL', recipient: 'delete-me@example.com', bodyText: 'Delete test' },
    });
    const dispatchId = sendRes.body.data.id;

    const delRes = await request(app, 'DELETE', `/api/v1/communications/dispatches/${dispatchId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.message).toContain('deleted');
  });
});
