import os from 'os';
import { CircuitBreaker, fetchWithTimeout, retryWithJitter } from '../lib/resilience.js';
import { getAppCache } from '../lib/cache.js';

const handlers = new Map();
const webhookBreakers = new Map();

let workerTimer = null;
let isPolling = false;
let defaultsRegistered = false;
let consecutivePollErrors = 0;
let nextPollAllowedAt = 0;
let lastLoggedPollErrorAt = 0;
let lastLoggedPollErrorMsg = '';

const outboxStats = {
  published: 0,
  processed: 0,
  succeeded: 0,
  retried: 0,
  deadLettered: 0,
  lastPollAt: null,
  workerRunning: false,
};

function getWebhookBreaker(targetUrl) {
  let hostKey = 'webhook-default';
  try {
    hostKey = `webhook:${new URL(targetUrl).host}`;
  } catch {
    hostKey = 'webhook-invalid';
  }
  if (!webhookBreakers.has(hostKey)) {
    webhookBreakers.set(
      hostKey,
      new CircuitBreaker(hostKey, {
        failureThreshold: 3,
        cooldownMs: 30000,
        halfOpenMaxProbes: 1,
      })
    );
  }
  return webhookBreakers.get(hostKey);
}

/**
 * Registers an async event handler for a named outbox eventType.
 */
export function registerOutboxHandler(eventType, handlerFn) {
  if (!eventType || typeof handlerFn !== 'function') return;
  const list = handlers.get(eventType) || [];
  list.push(handlerFn);
  handlers.set(eventType, list);
}

export function clearOutboxHandlers() {
  handlers.clear();
  defaultsRegistered = false;
}

/**
 * Writes an event into the transactional `outbox_events` table.
 * Callers running inside `withTransaction(db, async (tx) => ...)` pass `tx`
 * so the business state mutation and event publication commit atomically.
 */
export async function publishOutboxEvent(
  dbOrTx,
  {
    companyId = null,
    aggregateType,
    aggregateId = null,
    eventType,
    payload = {},
    deduplicationKey = null,
    maxAttempts = 5,
  }
) {
  if (!dbOrTx || !aggregateType || !eventType) {
    return null;
  }

  const res = await dbOrTx.query(
    `INSERT INTO outbox_events (
       company_id, aggregate_type, aggregate_id, event_type,
       deduplication_key, payload, status, max_attempts
     ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'PENDING', $7)
     ON CONFLICT (event_type, deduplication_key)
     WHERE deduplication_key IS NOT NULL DO NOTHING
     RETURNING *`,
    [
      companyId || null,
      String(aggregateType),
      aggregateId !== null && aggregateId !== undefined ? String(aggregateId) : null,
      String(eventType),
      deduplicationKey ? String(deduplicationKey) : null,
      JSON.stringify(payload || {}),
      Math.max(1, parseInt(maxAttempts || 5, 10)),
    ]
  );

  if (res.rows[0]) {
    outboxStats.published += 1;
  }
  return res.rows[0] || null;
}

/**
 * Registers built-in async handlers for PDF jobs & workflow webhooks.
 */
export function initDefaultOutboxHandlers() {
  if (defaultsRegistered) return;
  defaultsRegistered = true;

  registerOutboxHandler('DOCUMENT_PDF_JOB_REQUESTED', async (event, db) => {
    const jobId = event.payload?.jobId || event.aggregate_id;
    if (!jobId) return;

    const jobRes = await db.query(
      `UPDATE pdf_render_jobs
       SET status = 'PROCESSING', started_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [jobId]
    );
    const job = jobRes.rows[0];
    if (!job) return;

    const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload || {};
    const {
      compiledHtml,
      pageSize = 'A4',
      orientation = 'PORTRAIT',
      outputFormat = 'PDF',
      documentNumber,
      companyName = 'AK Millet Snacks Private Limited',
      templateId,
      templateVersionId,
      moduleApiName,
      recordId,
      documentPurpose = 'ORIGINAL_FOR_RECIPIENT',
      checksum,
      dataSnapshot = {},
      userId = null,
    } = payload;

    try {
      const { generatePdfResult } = await import('./documentEngine.js');
      const pdfResult = await generatePdfResult(compiledHtml, {
        pageSize,
        orientation,
        documentNumber,
        companyName,
        db,
      });

      const insRes = await db.query(
        `INSERT INTO generated_documents (
           company_id, template_id, template_version_id, module_api_name,
           record_id, document_number, document_purpose, status,
           page_size, output_format, file_size_bytes, checksum_sha256,
           content_snapshot_html, data_snapshot, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ISSUED', $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          job.company_id,
          templateId || job.template_id,
          templateVersionId || null,
          moduleApiName || job.module_api_name,
          recordId || job.record_id || null,
          documentNumber || job.document_number,
          documentPurpose,
          pageSize,
          outputFormat,
          pdfResult.buffer.length,
          checksum,
          compiledHtml,
          JSON.stringify(dataSnapshot),
          userId || job.created_by || null,
        ]
      );

      const generatedDoc = insRes.rows[0];
      const appCache = getAppCache();
      await appCache.set(
        `doc:pdf:${generatedDoc.id}`,
        {
          bufferBase64: pdfResult.buffer.toString('base64'),
          renderer: pdfResult.renderer,
        },
        300
      );

      await db.query(
        `UPDATE pdf_render_jobs
         SET status = 'COMPLETED', document_id = $2, completed_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [job.id, generatedDoc.id]
      );
    } catch (err) {
      await db.query(
        `UPDATE pdf_render_jobs
         SET status = 'FAILED', error_message = $2, updated_at = NOW()
         WHERE id = $1`,
        [job.id, err?.message || 'PDF generation failed']
      );
      throw err;
    }
  });

  const handleDomainAutomationEvent = async (event, db) => {
    if (!event.company_id) return;
    const wfRes = await db.query(
      `SELECT id, name, action_config
       FROM workflow_definitions
       WHERE company_id = $1 AND is_active = TRUE
         AND UPPER(trigger_event) = UPPER($2)`,
      [event.company_id, event.event_type]
    );

    for (const wf of wfRes.rows) {
      const cfg = typeof wf.action_config === 'string' ? JSON.parse(wf.action_config) : wf.action_config || {};
      const webhookUrl = cfg?.webhookUrl || cfg?.url;
      if (webhookUrl && /^https?:\/\//i.test(String(webhookUrl))) {
        const breaker = getWebhookBreaker(String(webhookUrl));
        await breaker.exec(() =>
          retryWithJitter(
            async () => {
              const resp = await fetchWithTimeout(
                String(webhookUrl),
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Outbox-Event-Id': String(event.id),
                    'X-Event-Type': String(event.event_type),
                  },
                  body: JSON.stringify({
                    eventId: event.id,
                    eventType: event.event_type,
                    aggregateType: event.aggregate_type,
                    aggregateId: event.aggregate_id,
                    payload: event.payload,
                  }),
                },
                5000
              );
              if (!resp.ok && resp.status >= 500) {
                const err = new Error(`Webhook HTTP ${resp.status}`);
                err.status = resp.status;
                throw err;
              }
              return resp;
            },
            { maxRetries: 2, baseDelayMs: 150, maxDelayMs: 1000 }
          )
        );
      }

      // Record workflow execution idempotently using outbox event id
      await db.query(
        `INSERT INTO workflow_executions (
           company_id, workflow_id, execution_number, trigger_event,
           deduplication_key, status, input_payload, output_payload
         ) VALUES ($1, $2, $3, $4, $5, 'COMPLETED', $6::jsonb, $7::jsonb)
         ON CONFLICT DO NOTHING`,
        [
          event.company_id,
          wf.id,
          `OUT-${String(event.id).slice(0, 8)}-${String(wf.id).slice(0, 6)}`,
          event.event_type,
          `outbox:${event.id}:${wf.id}`,
          JSON.stringify(event.payload || {}),
          JSON.stringify({ processedByOutbox: true, workflowName: wf.name }),
        ]
      );
    }
  };

  registerOutboxHandler('INVOICE_CREATED', handleDomainAutomationEvent);
  registerOutboxHandler('INVOICE_CANCELLED', handleDomainAutomationEvent);
  registerOutboxHandler('PAYMENT_RECORDED', handleDomainAutomationEvent);
  registerOutboxHandler('CREDIT_NOTE_ISSUED', handleDomainAutomationEvent);
}

/**
 * Claims due PENDING/FAILED events atomically using SKIP LOCKED and runs handlers.
 */
export async function processPendingOutboxEvents(db, options = {}) {
  if (!db) return { claimed: 0, completed: 0, failed: 0, deadLettered: 0 };

  initDefaultOutboxHandlers();

  const batchSize = Math.max(1, parseInt(options.batchSize || '20', 10));
  const workerId = options.workerId || `${os.hostname()}-${process.pid}`;
  outboxStats.lastPollAt = new Date().toISOString();

  const claimRes = await db.query(
    `WITH claimed AS (
       SELECT id
       FROM outbox_events
       WHERE status IN ('PENDING', 'FAILED')
         AND next_attempt_at <= NOW()
       ORDER BY next_attempt_at ASC, created_at ASC
       LIMIT $1
       FOR UPDATE SKIP LOCKED
     )
     UPDATE outbox_events o
     SET status = 'PROCESSING',
         locked_by = $2,
         locked_at = NOW(),
         updated_at = NOW()
     FROM claimed
     WHERE o.id = claimed.id
     RETURNING o.*`,
    [batchSize, workerId]
  );

  let completed = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const rawEvent of claimRes.rows) {
    outboxStats.processed += 1;
    const event = {
      ...rawEvent,
      payload: typeof rawEvent.payload === 'string' ? JSON.parse(rawEvent.payload) : rawEvent.payload || {},
    };

    const eventHandlers = handlers.get(event.event_type) || [];
    try {
      for (const handlerFn of eventHandlers) {
        await handlerFn(event, db);
      }

      await db.query(
        `UPDATE outbox_events
         SET status = 'COMPLETED',
             attempts = attempts + 1,
             processed_at = NOW(),
             last_error = NULL,
             locked_by = NULL,
             locked_at = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [event.id]
      );
      completed += 1;
      outboxStats.succeeded += 1;
    } catch (err) {
      const nextAttempts = (event.attempts || 0) + 1;
      const exhausted = nextAttempts >= (event.max_attempts || 5);
      const nextStatus = exhausted ? 'DEAD_LETTER' : 'FAILED';
      const backoffSec = Math.min(300, Math.pow(2, nextAttempts) + Math.floor(Math.random() * 5));

      await db.query(
        `UPDATE outbox_events
         SET status = $2,
             attempts = $3,
             last_error = $4,
             next_attempt_at = NOW() + ($5 || ' seconds')::interval,
             locked_by = NULL,
             locked_at = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [event.id, nextStatus, nextAttempts, err?.message || 'Outbox handler error', String(backoffSec)]
      );

      if (exhausted) {
        deadLettered += 1;
        outboxStats.deadLettered += 1;
      } else {
        failed += 1;
        outboxStats.retried += 1;
      }
    }
  }

  return {
    claimed: claimRes.rows.length,
    completed,
    failed,
    deadLettered,
  };
}

/**
 * Starts the background outbox worker loop in-process with overlapping-poll protection.
 */
export function startOutboxWorker(db, options = {}) {
  if (workerTimer) return;
  const intervalMs = Math.max(500, parseInt(options.intervalMs || process.env.OUTBOX_POLL_INTERVAL_MS || '2500', 10));
  const maxBackoffMs = Math.max(intervalMs, parseInt(options.maxBackoffMs || process.env.OUTBOX_POLL_MAX_BACKOFF_MS || '60000', 10));
  initDefaultOutboxHandlers();
  outboxStats.workerRunning = true;
  consecutivePollErrors = 0;
  nextPollAllowedAt = 0;

  workerTimer = setInterval(async () => {
    if (isPolling || Date.now() < nextPollAllowedAt) return;
    isPolling = true;
    try {
      await processPendingOutboxEvents(db, options);
      if (consecutivePollErrors > 0) {
        console.info(`[OutboxWorker] Recovered DB polling after ${consecutivePollErrors} consecutive error(s).`);
        consecutivePollErrors = 0;
        nextPollAllowedAt = 0;
        lastLoggedPollErrorMsg = '';
      }
    } catch (err) {
      consecutivePollErrors += 1;
      const errMsg = String(err?.message || err);
      const backoffMs = Math.min(maxBackoffMs, intervalMs * Math.pow(2, Math.min(consecutivePollErrors, 6)));
      nextPollAllowedAt = Date.now() + backoffMs;
      const now = Date.now();
      if (errMsg !== lastLoggedPollErrorMsg || now - lastLoggedPollErrorAt >= 60000) {
        console.warn(`[OutboxWorker] Poll error (retry in ${Math.round(backoffMs / 1000)}s):`, errMsg);
        lastLoggedPollErrorMsg = errMsg;
        lastLoggedPollErrorAt = now;
      }
    } finally {
      isPolling = false;
    }
  }, intervalMs);

  if (typeof workerTimer.unref === 'function') {
    workerTimer.unref();
  }
}

export async function stopOutboxWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
  outboxStats.workerRunning = false;
  // Wait briefly if a poll cycle is in-flight
  const deadline = Date.now() + 2000;
  while (isPolling && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 25));
  }
}

export function getOutboxWorkerStats() {
  return { ...outboxStats };
}
