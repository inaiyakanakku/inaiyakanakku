import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { withTransaction, queryRead, buildPoolConfig } from '../server/db/connection.js';
import {
  CircuitBreaker,
  CircuitOpenError,
  Semaphore,
  BulkheadFullError,
  fetchWithTimeout,
  retryWithJitter,
  CIRCUIT_STATES,
} from '../server/lib/resilience.js';
import { ConsistentHashRing, createCacheClient, getScopedCache } from '../server/lib/cache.js';
import {
  publishOutboxEvent,
  registerOutboxHandler,
  processPendingOutboxEvents,
  clearOutboxHandlers,
} from '../server/services/outboxService.js';
import { ensureMonthlyPartitions, getPartitionSummary } from '../server/services/partitionManager.js';
import { getPdfWorkerPoolStats } from '../server/services/pdfWorkerPool.js';

async function request(appInstance: any, method: string, url: string, { body, headers = {} }: any = {}) {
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
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  const responseHeaders: Record<string, any> = {};
  let responseData: any = null;

  return new Promise<{ status: number; headers: Record<string, any>; body: any }>((resolve, reject) => {
    const res: any = {
      setHeader(k: string, v: any) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(data: any) {
        responseData = data;
        resolve({ status: statusCode, headers: responseHeaders, body: responseData });
      },
      send(data: any) {
        responseData = data;
        resolve({ status: statusCode, headers: responseHeaders, body: responseData });
      },
      end(data: any) {
        responseData = data;
        resolve({ status: statusCode, headers: responseHeaders, body: responseData });
      },
    };

    appInstance.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('System Design & Scalability Architecture Suite', () => {
  let db: any;
  let app: any;
  let ownerToken: string;
  let companyId: string;

  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    await ensureMonthlyPartitions(db, 3);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  afterAll(async () => {
    clearOutboxHandlers();
    if (db) await db.close();
  });

  it('1. Resilience: CircuitBreaker OPEN/HALF_OPEN/CLOSED, Semaphore bulkhead, fetchWithTimeout & retryWithJitter', async () => {
    const breaker = new CircuitBreaker('test-dep', {
      failureThreshold: 2,
      cooldownMs: 40,
      halfOpenMaxProbes: 1,
    });
    expect(breaker.getState()).toBe(CIRCUIT_STATES.CLOSED);

    await expect(breaker.execute(async () => { throw new Error('boom1'); })).rejects.toThrow('boom1');
    expect(breaker.getState()).toBe(CIRCUIT_STATES.CLOSED);

    await expect(breaker.execute(async () => { throw new Error('boom2'); })).rejects.toThrow('boom2');
    expect(breaker.getState()).toBe(CIRCUIT_STATES.OPEN);

    await expect(breaker.execute(async () => 'should-fail-fast')).rejects.toThrow(CircuitOpenError);

    await new Promise((r) => setTimeout(r, 55));
    expect(breaker.getState()).toBe(CIRCUIT_STATES.HALF_OPEN);

    const recovered = await breaker.execute(async () => 'ok');
    expect(recovered).toBe('ok');
    expect(breaker.getState()).toBe(CIRCUIT_STATES.CLOSED);

    // Bulkhead concurrency + queue limit
    const sem = new Semaphore('test-sem', 1, 1);
    let releaseFirst: () => void;
    const p1 = sem.run(
      () => new Promise<string>((resolve) => {
        releaseFirst = () => resolve('first');
      })
    );
    const p2 = sem.run(async () => 'second');
    await expect(sem.run(async () => 'overflow')).rejects.toThrow(BulkheadFullError);
    releaseFirst!();
    expect(await p1).toBe('first');
    expect(await p2).toBe('second');

    // Retry with jitter
    let attempts = 0;
    const retriedResult = await retryWithJitter(
      async () => {
        attempts += 1;
        if (attempts < 3) {
          throw Object.assign(new Error('Service Unavailable'), { status: 503 });
        }
        return 'recovered';
      },
      { maxRetries: 3, baseDelayMs: 5, maxDelayMs: 15 }
    );
    expect(retriedResult).toBe('recovered');
    expect(attempts).toBe(3);

    // Non-retryable 400 should not retry
    let badCalls = 0;
    await expect(
      retryWithJitter(
        async () => {
          badCalls += 1;
          throw Object.assign(new Error('Bad Request'), { status: 400 });
        },
        { maxRetries: 3, baseDelayMs: 5 }
      )
    ).rejects.toThrow('Bad Request');
    expect(badCalls).toBe(1);

    // Timeout enforcement on stalled fetch
    const slowFetch = (_url: string, opts: any) =>
      new Promise((_, reject) => {
        opts?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })));
      });
    await expect(fetchWithTimeout('https://example.test', {}, 25, slowFetch as any)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('2. Cache & Consistent Hashing: Ring stability, Single-Flight stampede lock, negative null cache & scoped isolation', async () => {
    const ring3 = new ConsistentHashRing(['redis-a', 'redis-b', 'redis-c'], 64);
    const sampleKeys = Array.from({ length: 400 }, (_, i) => `tenant:cache:key:${i}`);
    const beforeMap = new Map(sampleKeys.map((k) => [k, ring3.getNode(k)]));

    const ring4 = new ConsistentHashRing(['redis-a', 'redis-b', 'redis-c', 'redis-d'], 64);
    let moved = 0;
    for (const k of sampleKeys) {
      if (beforeMap.get(k) !== ring4.getNode(k)) moved += 1;
    }
    // Adding 1 node to 3 should remap roughly ~25% of keys (far less than 50%)
    expect(moved).toBeGreaterThan(20);
    expect(moved).toBeLessThan(200);

    // Single-flight stampede protection
    const cache = createCacheClient({ redisUrls: [] });
    let loaderExecutions = 0;
    const coldResults = await Promise.all(
      Array.from({ length: 40 }, () =>
        cache.getOrSet('hot-tenant-config', 60, async () => {
          loaderExecutions += 1;
          await new Promise((r) => setTimeout(r, 15));
          return { plan: 'enterprise', taxEnabled: true };
        })
      )
    );
    expect(loaderExecutions).toBe(1);
    expect(coldResults.every((r: any) => r.plan === 'enterprise')).toBe(true);

    // Negative null caching
    let nullLoads = 0;
    expect(await cache.getOrSet('missing-key', 60, async () => { nullLoads += 1; return null; }, { cacheNull: true })).toBeNull();
    expect(await cache.getOrSet('missing-key', 60, async () => { nullLoads += 1; return 'should-not-run'; }, { cacheNull: true })).toBeNull();
    expect(nullLoads).toBe(1);

    // Prefix invalidation
    await cache.set('layouts:c1:a', 1, 60);
    await cache.set('layouts:c1:b', 2, 60);
    await cache.set('layouts:c2:a', 3, 60);
    await cache.delByPrefix('layouts:c1:');
    expect(await cache.get('layouts:c1:a')).toBeUndefined();
    expect(await cache.get('layouts:c1:b')).toBeUndefined();
    expect(await cache.get('layouts:c2:a')).toBe(3);

    // Per-DB scoping prevents cross-PGlite collisions
    const fakeDbA = { tag: 'A' };
    const fakeDbB = { tag: 'B' };
    await getScopedCache(fakeDbA).set('shared-id', 'from-A', 60);
    expect(await getScopedCache(fakeDbB).get('shared-id')).toBeUndefined();
  });

  it('3. DB Pool Tuning, Read-Replica Routing & Atomic Transaction Rollback', async () => {
    const poolCfg = buildPoolConfig('postgres://user:pass@localhost:5432/billing');
    expect(poolCfg.max).toBeGreaterThanOrEqual(5);
    expect(poolCfg.statement_timeout).toBeGreaterThanOrEqual(5000);

    // Verify atomic rollback removes both invoice & outbox event if mid-tx failure occurs
    const rollbackInvNum = `INV-RB-${Date.now()}`;
    await expect(
      withTransaction(db, async (tx: any) => {
        await tx.query(
          `INSERT INTO invoices (
            company_id, invoice_number, customer_name, subtotal, tax_total, grand_total, balance_due, status
          ) VALUES ($1, $2, 'Rollback Test Customer', 100, 18, 118, 118, 'ISSUED')`,
          [companyId, rollbackInvNum]
        );
        await publishOutboxEvent(tx, {
          companyId,
          aggregateType: 'invoice',
          aggregateId: rollbackInvNum,
          eventType: 'TEST_ROLLBACK_EVENT',
          payload: { invoiceNumber: rollbackInvNum },
        });
        throw new Error('Simulated mid-transaction crash');
      })
    ).rejects.toThrow('Simulated mid-transaction crash');

    const checkInv = await db.query(`SELECT id FROM invoices WHERE invoice_number = $1`, [rollbackInvNum]);
    expect(checkInv.rows.length).toBe(0);
    const checkOutbox = await db.query(`SELECT id FROM outbox_events WHERE aggregate_id = $1`, [rollbackInvNum]);
    expect(checkOutbox.rows.length).toBe(0);

    // queryRead works seamlessly
    const readRes = await queryRead(db, `SELECT COUNT(*)::int AS cnt FROM companies WHERE id = $1`, [companyId]);
    expect(readRes.rows[0].cnt).toBe(1);
  });

  it('4. Declarative Table Partitioning (V046) & Partition Lifecycle Manager', async () => {
    const summary = await getPartitionSummary(db);
    const partitionedNames = summary.map((r: any) => r.parent_table).sort();
    expect(partitionedNames).toEqual(['audit_events', 'stock_movements', 'workflow_executions']);

    // Verify future partitions get ensured idempotently
    const fut = await ensureMonthlyPartitions(db, 4, new Date(Date.UTC(2026, 11, 3)));
    expect(fut.skipped).toBe(false);
    expect(fut.created).toContain('audit_events_2027_03');
    expect(fut.created).toContain('stock_movements_2027_04');
    expect(fut.created).toContain('workflow_executions_2027_04');

    // Insert row explicitly targeting December 2026 partition and confirm physical partition placement
    await db.query(
      `INSERT INTO audit_events (company_id, action, target_type, occurred_at, details)
       VALUES ($1, 'PARTITION_ROUTE_CHECK', 'system', '2026-12-15T10:00:00Z', '{}'::jsonb)`,
      [companyId]
    );
    const partRow = await db.query(
      `SELECT tableoid::regclass::text AS part_name
       FROM audit_events
       WHERE company_id = $1 AND action = 'PARTITION_ROUTE_CHECK'`,
      [companyId]
    );
    expect(partRow.rows[0].part_name).toBe('audit_events_2026_12');
  });

  it('5. Transactional Outbox Retry/DLQ & Billing Routes Atomic Commit + Outbox Emission', async () => {
    // Test retry -> dead letter lifecycle
    let customAttempts = 0;
    registerOutboxHandler('CUSTOM_RETRY_TEST', async () => {
      customAttempts += 1;
      if (customAttempts < 2) {
        throw new Error('Transient downstream error');
      }
    });

    await publishOutboxEvent(db, {
      companyId,
      aggregateType: 'test',
      aggregateId: 'agg-retry-1',
      eventType: 'CUSTOM_RETRY_TEST',
      deduplicationKey: 'retry-dedup-1',
      maxAttempts: 3,
    });

    // Duplicate dedup key is silently skipped
    const dup = await publishOutboxEvent(db, {
      companyId,
      aggregateType: 'test',
      aggregateId: 'agg-retry-1',
      eventType: 'CUSTOM_RETRY_TEST',
      deduplicationKey: 'retry-dedup-1',
      maxAttempts: 3,
    });
    expect(dup).toBeNull();

    const firstPass = await processPendingOutboxEvents(db, { batchSize: 10 });
    expect(firstPass.failed).toBe(1);

    // Fast-forward next_attempt_at so we don't wait for backoff timer
    await db.query(`UPDATE outbox_events SET next_attempt_at = NOW() - INTERVAL '1 second' WHERE aggregate_id = 'agg-retry-1'`);
    const secondPass = await processPendingOutboxEvents(db, { batchSize: 10 });
    expect(secondPass.completed).toBeGreaterThanOrEqual(1);

    // Exhaustion leads to DEAD_LETTER
    registerOutboxHandler('ALWAYS_FAIL_DLQ', async () => {
      throw new Error('Permanent schema mismatch');
    });
    await publishOutboxEvent(db, {
      companyId,
      aggregateType: 'test',
      aggregateId: 'agg-dlq-1',
      eventType: 'ALWAYS_FAIL_DLQ',
      maxAttempts: 1,
    });
    const dlqPass = await processPendingOutboxEvents(db, { batchSize: 10 });
    expect(dlqPass.deadLettered).toBe(1);
    const dlqRow = await db.query(`SELECT status, last_error FROM outbox_events WHERE aggregate_id = 'agg-dlq-1'`);
    expect(dlqRow.rows[0].status).toBe('DEAD_LETTER');

    // Invoice + upfront payment creation emits atomic INVOICE_CREATED outbox event
    const invRes = await request(app, 'POST', '/api/v1/invoices', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        customerName: 'Outbox Atomic Buyer',
        placeOfSupply: '33-Tamil Nadu',
        items: [{ productName: 'Millet Cookies', quantity: 2, unitPrice: 100, taxRate: 5 }],
        amountPaid: 50,
        paymentMode: 'UPI',
      },
    });
    expect(invRes.status).toBe(201);
    const createdInvNum = invRes.body.data.invoice_number;
    const createdInvId = invRes.body.data.id;

    const outboxRes = await request(app, 'GET', '/api/v1/communications/outbox?limit=20', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(outboxRes.status).toBe(200);
    const invEvent = outboxRes.body.data.events.find(
      (e: any) =>
        e.event_type === 'INVOICE_CREATED' &&
        (e.payload?.invoiceNumber === createdInvNum || e.aggregate_id === createdInvId)
    );
    expect(invEvent).toBeTruthy();

    // Credit Note atomically emits CREDIT_NOTE_ISSUED outbox event
    const cnRes = await request(app, 'POST', '/api/v1/credit-notes', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceId: createdInvId,
        noteType: 'CREDIT',
        reason: 'SALES_RETURN',
        subtotal: 50,
        taxTotal: 2.5,
      },
    });
    expect(cnRes.status).toBe(201);

    // Explicit payment allocation emits PAYMENT_RECORDED outbox event atomically
    const payRes = await request(app, 'POST', '/api/v1/payments', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        invoiceId: createdInvId,
        customerName: 'Outbox Atomic Buyer',
        amount: 25,
        paymentMethod: 'UPI',
      },
    });
    expect(payRes.status).toBe(201);

    const outboxAfterRes = await request(app, 'GET', '/api/v1/communications/outbox?limit=30', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const eventTypes = outboxAfterRes.body.data.events.map((e: any) => e.event_type);
    expect(eventTypes).toContain('CREDIT_NOTE_ISSUED');
    expect(eventTypes).toContain('PAYMENT_RECORDED');
  });

  it('6. Async PDF Render Job Queue, Pooled Worker Stats, Edge Cache-Control & Readiness Probes', async () => {
    // 1. Check /api/v1/ready and /readyz return 200 when healthy + edge headers present
    const readyRes = await request(app, 'GET', '/api/v1/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.ready).toBe(true);
    expect(readyRes.body.draining).toBe(false);
    expect(readyRes.headers['x-request-id']).toBeTruthy();
    expect(readyRes.headers['cache-control']).toBe('private, no-store');
    expect(readyRes.headers['vary']).toContain('Authorization');
    expect(getPdfWorkerPoolStats().semaphore.maxConcurrent).toBeGreaterThanOrEqual(1);

    // 2. Enqueue async PDF render job -> 202 Accepted -> process via outbox -> download PDF
    const asyncRes = await request(app, 'POST', '/api/v1/documents/generate-async', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        moduleApiName: 'invoices',
        documentNumber: `INV-ASYNC-${Date.now()}`,
        data: {
          customer: { name: 'Async PDF Buyer' },
          invoice: { grand_total: '500.00' },
        },
      },
    });
    expect(asyncRes.status).toBe(202);
    expect(asyncRes.body.data.status).toBe('QUEUED');
    const jobId = asyncRes.body.data.jobId;

    const procRes = await request(app, 'POST', '/api/v1/communications/outbox/process', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { batchSize: 20 },
    });
    expect(procRes.status).toBe(200);

    const jobPollRes = await request(app, 'GET', `/api/v1/documents/jobs/${jobId}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(jobPollRes.status).toBe(200);
    expect(jobPollRes.body.data.status).toBe('COMPLETED');
    expect(jobPollRes.body.data.document_id).toBeTruthy();

    // Verify generated document downloads cleanly via distributed cache
    const dlRes = await request(app, 'GET', `/api/v1/documents/${jobPollRes.body.data.document_id}/download`, {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(dlRes.status).toBe(200);
    expect(Buffer.isBuffer(dlRes.body)).toBe(true);
    expect(dlRes.body.slice(0, 4).toString('utf8')).toBe('%PDF');

    // 3. Draining mode immediately turns readiness probes into 503
    app.setDraining(true);
    const drainingRes = await request(app, 'GET', '/readyz');
    expect(drainingRes.status).toBe(503);
    expect(drainingRes.body.status).toBe('draining');
    app.setDraining(false);

    // 4. Read-replica routed analytics endpoints remain responsive
    const metricsRes = await request(app, 'GET', '/api/v1/dashboard/metrics', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.body.data.activeMembers).toBeGreaterThanOrEqual(1);
  });
});
