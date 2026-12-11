import express from 'express';
import crypto from 'crypto';
import { requirePermission } from '../middleware/auth.js';
import { getSchedulerStats, runScheduledBackgroundTick } from '../services/schedulerService.js';

function constantTimeMatch(expected, candidate) {
  if (!expected || !candidate) return false;
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(candidate));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractCronSecret(req) {
  const auth = String(req.headers?.authorization || '');
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return String(req.headers?.['x-cron-secret'] || '').trim();
}

export function createCronInternalRouter(db, authenticate) {
  const router = express.Router();

  const handleCronTick = async (req, res) => {
    const isProd = process.env.NODE_ENV === 'production';
    const configuredSecret = String(process.env.CRON_SECRET || '').trim();
    const providedSecret = extractCronSecret(req);

    // 1. Validate CRON_SECRET if configured (Vercel Cron automatically sends Authorization: Bearer <CRON_SECRET>)
    if (configuredSecret) {
      if (!constantTimeMatch(configuredSecret, providedSecret)) {
        return res.status(401).json({
          error: { code: 'UNAUTHORIZED_CRON', message: 'Invalid or missing cron authorization secret.' },
        });
      }
    } else if (isProd) {
      // Fail closed in production unless authenticated company admin triggers manually
      return authenticate(req, res, () =>
        requirePermission('company:manage')(req, res, async () => {
          const result = await runScheduledBackgroundTick(db, {
            triggerSource: 'MANUAL_API',
            companyId: req.company?.id || null,
          });
          return res.status(200).json({ data: result });
        })
      );
    }

    try {
      const triggerSource =
        req.headers?.['x-vercel-cron'] || req.headers?.['user-agent']?.includes('vercel-cron')
          ? 'VERCEL_CRON'
          : String(req.query?.source || req.body?.source || 'CRON').toUpperCase();
      const companyId = req.query?.companyId || req.body?.companyId || null;

      const result = await runScheduledBackgroundTick(db, { triggerSource, companyId });
      return res.status(200).json({ data: result });
    } catch (err) {
      console.error('[CronRoute] Background tick error:', err);
      return res.status(500).json({
        error: { code: 'CRON_TICK_ERROR', message: err.message || 'Scheduled tick failed.' },
      });
    }
  };

  router.get('/tick', handleCronTick);
  router.post('/tick', handleCronTick);

  return router;
}

export function createSchedulerRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // GET /api/v1/scheduler/status - View background job queue counts & recent runs for this tenant
  router.get('/status', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const [
        wfRes,
        remPendingRes,
        remTriggeredRes,
        overdueRes,
        queuedEmailRes,
        outboxRes,
        runsRes,
      ] = await Promise.all([
        db
          .query(
            `SELECT COUNT(*)::int AS c FROM workflow_definitions
             WHERE company_id = $1 AND is_active = true AND trigger_type = 'SCHEDULED';`,
            [companyId]
          )
          .catch(() => ({ rows: [{ c: 0 }] })),
        db
          .query(
            `SELECT COUNT(*)::int AS c FROM record_reminders WHERE company_id = $1 AND status = 'PENDING';`,
            [companyId]
          )
          .catch(() => ({ rows: [{ c: 0 }] })),
        db
          .query(
            `SELECT COUNT(*)::int AS c FROM record_reminders WHERE company_id = $1 AND status = 'TRIGGERED';`,
            [companyId]
          )
          .catch(() => ({ rows: [{ c: 0 }] })),
        db
          .query(
            `SELECT COUNT(*)::int AS c FROM invoices
             WHERE company_id = $1 AND deleted_at IS NULL
               AND status IN ('ISSUED', 'PARTIALLY_PAID')
               AND due_date IS NOT NULL AND due_date < CURRENT_DATE
               AND COALESCE(balance_due, grand_total, 0) > 0;`,
            [companyId]
          )
          .catch(() => ({ rows: [{ c: 0 }] })),
        db
          .query(
            `SELECT COUNT(*)::int AS c FROM message_dispatches
             WHERE company_id = $1 AND channel = 'EMAIL' AND status = 'QUEUED';`,
            [companyId]
          )
          .catch(() => ({ rows: [{ c: 0 }] })),
        db
          .query(
            `SELECT COUNT(*)::int AS c FROM outbox_events
             WHERE (company_id = $1 OR company_id IS NULL) AND status IN ('PENDING', 'FAILED');`,
            [companyId]
          )
          .catch(() => ({ rows: [{ c: 0 }] })),
        db
          .query(
            `SELECT id, job_name, company_id, trigger_source, status, summary_json,
                    error_message, started_at, finished_at, duration_ms
             FROM scheduled_job_runs
             WHERE company_id = $1 OR company_id IS NULL
             ORDER BY started_at DESC
             LIMIT 15;`,
            [companyId]
          )
          .catch(() => ({ rows: [] })),
      ]);

      return res.status(200).json({
        data: {
          stats: getSchedulerStats(),
          counts: {
            activeScheduledWorkflows: Number(wfRes.rows[0]?.c || 0),
            pendingReminders: Number(remPendingRes.rows[0]?.c || 0),
            triggeredReminders: Number(remTriggeredRes.rows[0]?.c || 0),
            overdueInvoicesPendingMark: Number(overdueRes.rows[0]?.c || 0),
            queuedEmails: Number(queuedEmailRes.rows[0]?.c || 0),
            pendingOutboxEvents: Number(outboxRes.rows[0]?.c || 0),
          },
          recentRuns: runsRes.rows,
        },
      });
    } catch (err) {
      console.error('[SchedulerRoute] Status error:', err);
      return res.status(500).json({
        error: { code: 'SCHEDULER_STATUS_ERROR', message: 'Failed to inspect background scheduler.' },
      });
    }
  });

  // POST /api/v1/scheduler/run - Execute a scheduled background cycle immediately for this company
  router.post('/run', requirePermission('company:manage'), async (req, res) => {
    try {
      const result = await runScheduledBackgroundTick(db, {
        triggerSource: 'MANUAL_API',
        companyId: req.company.id,
      });
      return res.status(200).json({
        data: result,
        message: 'Scheduled background jobs executed successfully.',
      });
    } catch (err) {
      console.error('[SchedulerRoute] Manual run error:', err);
      return res.status(500).json({
        error: { code: 'SCHEDULER_RUN_ERROR', message: err.message || 'Scheduled run failed.' },
      });
    }
  });

  return router;
}
