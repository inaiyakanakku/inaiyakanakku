import { ensureMonthlyPartitions } from './partitionManager.js';
import { processPendingOutboxEvents } from './outboxService.js';
import { dispatchTrackedEmail } from './emailService.js';
import { hydrateOutboundAttachments } from './emailComposeService.js';
import {
  purgeExpiredNotifications,
  syncDueRecordReminders,
  syncUsageThresholdNotifications,
} from './notificationService.js';
import { executeWorkflowDefinition } from './workflowExecutor.js';

let workerTimer = null;
let isTickRunning = false;
let lastDailyMaintenanceDate = '';

const schedulerStats = {
  workerRunning: false,
  totalTicks: 0,
  lastTickAt: null,
  lastTickStatus: null,
  lastTickDurationMs: null,
  lastSummary: null,
  lastError: null,
};

function parseCronField(fieldStr, min, max, { mapSevenToZero = false } = {}) {
  const allowed = new Set();
  const parts = String(fieldStr || '*').trim().split(',');

  for (const part of parts) {
    const clean = part.trim();
    if (!clean) continue;

    const [rangePart, stepStr] = clean.split('/');
    const step = stepStr ? Math.max(1, parseInt(stepStr, 10) || 1) : 1;

    let start = min;
    let end = max;
    if (rangePart !== '*') {
      if (rangePart.includes('-')) {
        const [a, b] = rangePart.split('-');
        start = Math.max(min, parseInt(a, 10));
        end = Math.min(max, parseInt(b, 10));
      } else {
        const val = parseInt(rangePart, 10);
        if (Number.isNaN(val)) continue;
        start = val;
        end = stepStr ? max : val;
      }
    }

    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    for (let v = start; v <= end; v += step) {
      const normalized = mapSevenToZero && v === 7 ? 0 : v;
      if (normalized >= min && normalized <= max) {
        allowed.add(normalized);
      }
    }
  }

  return allowed;
}

export function parseCronExpression(cronExpr) {
  const fields = String(cronExpr || '').trim().split(/\s+/);
  if (fields.length !== 5) return null;
  const minutes = parseCronField(fields[0], 0, 59);
  const hours = parseCronField(fields[1], 0, 23);
  const daysOfMonth = parseCronField(fields[2], 1, 31);
  const months = parseCronField(fields[3], 1, 12);
  const daysOfWeek = parseCronField(fields[4], 0, 6, { mapSevenToZero: true });
  if (
    minutes.size === 0 ||
    hours.size === 0 ||
    daysOfMonth.size === 0 ||
    months.size === 0 ||
    daysOfWeek.size === 0
  ) {
    return null;
  }
  return { minutes, hours, daysOfMonth, months, daysOfWeek };
}

export function matchesCronAtUtcDate(parsedCron, date) {
  if (!parsedCron) return false;
  return (
    parsedCron.minutes.has(date.getUTCMinutes()) &&
    parsedCron.hours.has(date.getUTCHours()) &&
    parsedCron.daysOfMonth.has(date.getUTCDate()) &&
    parsedCron.months.has(date.getUTCMonth() + 1) &&
    parsedCron.daysOfWeek.has(date.getUTCDay())
  );
}

/**
 * Finds the most recent matching cron minute inside (lastRunAt, now] capped at `lookbackMinutes`.
 * Allows both minute-level Node timers and infrequent serverless cron ticks (e.g. daily Vercel Cron)
 * to execute due workflows without duplicating slots.
 */
export function findDueCronSlot(cronExpr, lastRunAt, now = new Date(), lookbackMinutes = 1440) {
  const parsed = parseCronExpression(cronExpr);
  if (!parsed) return null;

  const endMs = Math.floor(now.getTime() / 60000) * 60000;
  const minLookbackMs = endMs - lookbackMinutes * 60000;
  const lastRunMinuteMs = lastRunAt ? Math.floor(new Date(lastRunAt).getTime() / 60000) * 60000 : null;
  const floorMs = lastRunMinuteMs !== null ? Math.max(minLookbackMs, lastRunMinuteMs + 60000) : minLookbackMs;

  for (let ts = endMs; ts >= floorMs; ts -= 60000) {
    const candidate = new Date(ts);
    if (matchesCronAtUtcDate(parsed, candidate)) {
      return {
        slotDate: candidate,
        slotKey: candidate.toISOString().slice(0, 16), // e.g. '2026-12-11T09:00'
      };
    }
  }
  return null;
}

/**
 * Marks past-due ISSUED/PARTIALLY_PAID invoices as OVERDUE and creates idempotent notifications.
 */
export async function syncOverdueInvoices(db, { companyId = null } = {}) {
  try {
    const updRes = await db.query(
      `UPDATE invoices
       SET status = 'OVERDUE',
           updated_at = now()
       WHERE ($1::uuid IS NULL OR company_id = $1)
         AND deleted_at IS NULL
         AND status IN ('ISSUED', 'PARTIALLY_PAID')
         AND due_date IS NOT NULL
         AND due_date < CURRENT_DATE
         AND COALESCE(balance_due, grand_total, 0) > 0
       RETURNING id, company_id, invoice_number, customer_name, balance_due, grand_total, due_date;`,
      [companyId]
    );

    for (const inv of updRes.rows) {
      const amount = Number(inv.balance_due ?? inv.grand_total ?? 0).toLocaleString('en-IN');
      const actionUrl = `#invoices/${inv.id}`;
      const eventKey = `invoice-overdue:${inv.id}`;
      await db.query(
        `INSERT INTO in_app_notifications (
           company_id, user_id, title, message, category,
           link_url, action_url, source_type, source_id, event_key, is_read, notified_at
         ) VALUES (
           $1, NULL, $2, $3, 'INVOICE',
           $4, $4, 'INVOICE', $5, $6, false, now()
         )
         ON CONFLICT (company_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;`,
        [
          inv.company_id,
          `Invoice Overdue: ${inv.invoice_number}`,
          `${inv.customer_name || 'Customer'} owes ₹${amount} on invoice ${inv.invoice_number} (due ${String(inv.due_date).slice(0, 10)}).`,
          actionUrl,
          String(inv.id),
          eventKey,
        ]
      );
    }

    return updRes.rows.length;
  } catch (err) {
    console.warn('[Scheduler] Overdue invoice sync skipped:', err.message);
    return 0;
  }
}

/**
 * Sends proactive email alerts for due reminders that opted into `notify_email = true`.
 */
async function dispatchDueReminderEmails(db, { companyId = null } = {}) {
  let sentCount = 0;
  try {
    const res = await db.query(
      `SELECT rr.*,
              u.email_normalized AS user_email,
              cp.contact_email AS company_contact_email
       FROM record_reminders rr
       LEFT JOIN users u ON u.id = rr.user_id
       LEFT JOIN company_profiles cp ON cp.company_id = rr.company_id
       WHERE ($1::uuid IS NULL OR rr.company_id = $1)
         AND rr.status = 'TRIGGERED'
         AND rr.notify_email = true
         AND rr.email_dispatched_at IS NULL
       ORDER BY rr.remind_at ASC
       LIMIT 20;`,
      [companyId]
    );

    for (const rem of res.rows) {
      const recipient = String(
        rem.notify_email_to || rem.user_email || rem.company_contact_email || ''
      ).trim();
      if (!recipient) continue;

      try {
        const emailRes = await dispatchTrackedEmail(db, {
          companyId: rem.company_id,
          dispatchNumber: `REM-${Date.now().toString().slice(-6)}-${rem.id.slice(0, 4).toUpperCase()}`,
          recipient,
          subject: `Reminder: ${rem.title}${rem.record_label ? ` (${rem.record_label})` : ''}`,
          bodyText: `${rem.title}\n\n${rem.rendered_message}\n\nRecord: ${rem.record_label || rem.source_type}`,
          templateKey: 'RECORD_REMINDER',
          sourceType: rem.source_type,
          sourceId: rem.source_id,
        });
        if (emailRes.emailSent || emailRes.status === 'DELIVERED') {
          await db.query(
            `UPDATE record_reminders SET email_dispatched_at = now(), updated_at = now() WHERE id = $1;`,
            [rem.id]
          );
          sentCount += 1;
        }
      } catch (emailErr) {
        console.warn('[Scheduler] Reminder email send failed:', emailErr.message);
      }
    }
  } catch (err) {
    console.warn('[Scheduler] Reminder email dispatch query skipped:', err.message);
  }
  return sentCount;
}

/**
 * Runs active SCHEDULED workflows matching their cron expression within the current window.
 */
async function runScheduledWorkflows(db, { companyId = null, now = new Date() } = {}) {
  let executedCount = 0;
  try {
    const wfRes = await db.query(
      `SELECT * FROM workflow_definitions
       WHERE ($1::uuid IS NULL OR company_id = $1)
         AND is_active = true
         AND trigger_type = 'SCHEDULED'
         AND schedule_cron IS NOT NULL;`,
      [companyId]
    );

    for (const wf of wfRes.rows) {
      const dueSlot = findDueCronSlot(wf.schedule_cron, wf.last_scheduled_run_at, now);
      if (!dueSlot) continue;

      const dedupKey = `cron:${wf.id}:${dueSlot.slotKey}`;
      try {
        const res = await executeWorkflowDefinition(db, {
          workflow: wf,
          companyId: wf.company_id,
          userId: wf.created_by_user_id || null,
          triggerEvent: 'SCHEDULED_CRON',
          recordData: {
            workflow_name: wf.name,
            scheduled_slot: dueSlot.slotKey,
          },
          deduplicationKey: dedupKey,
        });
        await db.query(
          `UPDATE workflow_definitions
           SET last_scheduled_run_at = $1,
               updated_at = now()
           WHERE id = $2;`,
          [dueSlot.slotDate.toISOString(), wf.id]
        );
        if (!res.isDuplicate) {
          executedCount += 1;
        }
      } catch (err) {
        console.warn(`[Scheduler] Scheduled workflow ${wf.id} failed:`, err.message);
      }
    }
  } catch (err) {
    console.warn('[Scheduler] Scheduled workflows check skipped:', err.message);
  }
  return executedCount;
}

/**
 * Processes QUEUED outbound emails respecting per-plan daily email quotas.
 */
export async function flushQueuedEmails(db, { companyId = null } = {}) {
  let flushed = 0;
  try {
    const queuedRes = await db.query(
      `SELECT * FROM message_dispatches
       WHERE ($1::uuid IS NULL OR company_id = $1)
         AND channel = 'EMAIL'
         AND COALESCE(direction, 'OUTBOUND') = 'OUTBOUND'
         AND status = 'QUEUED'
         AND (scheduled_at IS NULL OR scheduled_at <= now())
       ORDER BY created_at ASC
       LIMIT 15;`,
      [companyId]
    );

    for (const item of queuedRes.rows) {
      const attachments = await hydrateOutboundAttachments(
        Array.isArray(item.attachments_json) ? item.attachments_json : []
      );
      const res = await dispatchTrackedEmail(db, {
        companyId: item.company_id,
        dispatchNumber: item.dispatch_number,
        recipient: item.recipient,
        toEmails: item.to_emails ? item.to_emails.split(',').map((s) => s.trim()).filter(Boolean) : [item.recipient],
        recipientName: item.recipient_name || '',
        fromEmail: item.from_email || item.sender_email || '',
        cc: item.cc_emails || '',
        bcc: item.bcc_emails || '',
        inReplyTo: item.in_reply_to || null,
        subject: item.subject || '',
        bodyText: item.body_text || '',
        bodyHtml: item.body_html || '',
        templateKey: item.template_key,
        sourceType: item.source_type,
        sourceId: item.source_id,
        attachments,
        existingDispatchId: item.id,
        providerIdPrefix: 'sched_msg',
      });
      if (res.emailSent || res.status === 'DELIVERED' || res.status === 'SENT') {
        flushed += 1;
        if (item.draft_id) {
          await db.query(
            `UPDATE email_drafts SET status = 'SENT', updated_at = now() WHERE id = $1 AND company_id = $2;`,
            [item.draft_id, item.company_id]
          ).catch(() => {});
        }
      }
    }
  } catch (err) {
    console.warn('[Scheduler] Queued email flush skipped:', err.message);
  }
  return flushed;
}

/**
 * Runs a single full scheduled background execution cycle (company-scoped or platform-wide).
 */
export async function runScheduledBackgroundTick(
  db,
  { triggerSource = 'CRON', companyId = null, now = new Date() } = {}
) {
  const startedAt = Date.now();
  let runLogId = null;

  try {
    const logIns = await db
      .query(
        `INSERT INTO scheduled_job_runs (job_name, company_id, trigger_source, status)
         VALUES ('ALL_TICK', $1, $2, 'RUNNING')
         RETURNING id;`,
        [companyId || null, triggerSource]
      )
      .catch(() => ({ rows: [] }));
    runLogId = logIns.rows[0]?.id || null;

    // Resolve target companies cleanly
    let companyIds = [];
    if (companyId) {
      companyIds = [companyId];
    } else {
      const compRes = await db.query(`SELECT id FROM companies;`);
      companyIds = compRes.rows.map((r) => r.id);
    }

    let dueRemindersTriggered = 0;
    let usageAlertsCreated = 0;
    for (const cid of companyIds) {
      const due = await syncDueRecordReminders(db, { companyId: cid });
      dueRemindersTriggered += due.length;

      const alerts = await syncUsageThresholdNotifications(db, { companyId: cid });
      usageAlertsCreated += alerts.insertedAlerts?.length || 0;
    }

    const [
      reminderEmailsSent,
      overdueInvoicesMarked,
      scheduledWorkflowsRun,
      queuedEmailsFlushed,
      outboxResult,
      expiredNotificationsCleared,
    ] = await Promise.all([
      dispatchDueReminderEmails(db, { companyId }),
      syncOverdueInvoices(db, { companyId }),
      runScheduledWorkflows(db, { companyId, now }),
      flushQueuedEmails(db, { companyId }),
      processPendingOutboxEvents(db, { batchSize: 25 }).catch(() => ({
        claimed: 0,
        completed: 0,
        failed: 0,
        deadLettered: 0,
      })),
      purgeExpiredNotifications(db, { retentionDays: 7 }),
    ]);

    // Once per UTC day, pre-provision monthly table partitions
    const todayKey = now.toISOString().slice(0, 10);
    if (!companyId && lastDailyMaintenanceDate !== todayKey) {
      lastDailyMaintenanceDate = todayKey;
      await ensureMonthlyPartitions(db, 3).catch(() => {});
    }

    const durationMs = Date.now() - startedAt;
    const summary = {
      companiesScanned: companyIds.length,
      dueRemindersTriggered,
      reminderEmailsSent,
      usageAlertsCreated,
      overdueInvoicesMarked,
      scheduledWorkflowsRun,
      queuedEmailsFlushed,
      outboxProcessed: outboxResult?.completed || 0,
      expiredNotificationsCleared,
    };

    if (runLogId) {
      await db
        .query(
          `UPDATE scheduled_job_runs
           SET status = 'COMPLETED',
               summary_json = $1::jsonb,
               finished_at = now(),
               duration_ms = $2
           WHERE id = $3;`,
          [JSON.stringify(summary), durationMs, runLogId]
        )
        .catch(() => {});
    }

    schedulerStats.totalTicks += 1;
    schedulerStats.lastTickAt = new Date().toISOString();
    schedulerStats.lastTickStatus = 'COMPLETED';
    schedulerStats.lastTickDurationMs = durationMs;
    schedulerStats.lastSummary = summary;
    schedulerStats.lastError = null;

    return { status: 'COMPLETED', durationMs, summary };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    schedulerStats.totalTicks += 1;
    schedulerStats.lastTickAt = new Date().toISOString();
    schedulerStats.lastTickStatus = 'FAILED';
    schedulerStats.lastTickDurationMs = durationMs;
    schedulerStats.lastError = err.message || String(err);

    if (runLogId) {
      await db
        .query(
          `UPDATE scheduled_job_runs
           SET status = 'FAILED',
               error_message = $1,
               finished_at = now(),
               duration_ms = $2
           WHERE id = $3;`,
          [schedulerStats.lastError, durationMs, runLogId]
        )
        .catch(() => {});
    }
    throw err;
  }
}

/**
 * Starts the periodic background execution loop in standalone Node processes (server/index.js).
 */
export function startScheduledBackgroundWorker(db, options = {}) {
  if (workerTimer) return;
  const intervalMs = Math.max(
    10000,
    parseInt(options.intervalMs || process.env.SCHEDULED_WORKER_INTERVAL_MS || '60000', 10)
  );
  schedulerStats.workerRunning = true;

  workerTimer = setInterval(async () => {
    if (isTickRunning) return;
    isTickRunning = true;
    try {
      await runScheduledBackgroundTick(db, { triggerSource: 'IN_PROCESS_TIMER' });
    } catch (err) {
      console.warn('[SchedulerWorker] Tick error:', err.message);
    } finally {
      isTickRunning = false;
    }
  }, intervalMs);

  if (typeof workerTimer.unref === 'function') {
    workerTimer.unref();
  }
}

export async function stopScheduledBackgroundWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
  schedulerStats.workerRunning = false;
  const deadline = Date.now() + 2000;
  while (isTickRunning && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 25));
  }
}

export function getSchedulerStats() {
  return { ...schedulerStats };
}
