import express from 'express';
import { processPendingOutboxEvents } from '../services/outboxService.js';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { withTransaction } from '../db/connection.js';
import { requirePermission } from '../middleware/auth.js';
import { buildUpiUri } from '../lib/upiHelper.js';
import { validateEmailInput } from '../lib/fieldValidation.js';
import {
  buildMergeContextForRecord,
  ensureDefaultEmailTemplates,
  getComposeContext,
  htmlToPlainText,
  hydrateOutboundAttachments,
  listContextualEmailTemplates,
  normalizeModuleAndSourceType,
  renderComposeTemplate,
  sanitizeComposeHtml,
  storeEmailAttachmentAsset,
  validateComposeLinks,
} from '../services/emailComposeService.js';
import {
  TRACKING_PIXEL_GIF,
  isSafeHttpUrl,
  parseSenderIdentity,
  sanitizeDisplayName,
  resolveAppBaseUrl,
  resolveEmailConfig,
  getRawCompanyEmailSettings,
  sanitizeEmailConfigForClient,
  verifyEmailConnection,
  normalizeEmailWebhookPayload,
  recordTrackingEvent,
  dispatchTrackedEmail,
  recordInboundEmail,
  resolveRecordCustomerId,
} from '../services/emailService.js';
import {
  getRawCompanyWhatsappSettings,
  resolveWhatsappConfig,
  sanitizeWhatsappConfigForClient,
  dispatchTrackedWhatsapp,
} from '../services/whatsappService.js';
import {
  COUPON_ADMIN_EMAIL,
  DEFAULT_SUBSCRIPTION_PAYEE_NAME,
  DEFAULT_SUBSCRIPTION_UPI_ID,
  EMAIL_ADDON_PACKS,
  calculateEmailAddonMonthlyInr,
  checkPlanQuota,
  getCompanySubscriptionAndUsage,
  isCouponAdminEmail,
} from '../services/subscriptionService.js';
import {
  computeNextRecurrenceDate,
  DEFAULT_NOTIFICATION_RETENTION_DAYS,
  getRecordFieldsAndValues,
  normalizeRecurrenceRule,
  purgeExpiredNotifications,
  renderReminderMessage,
  resolveRecordActionUrl,
  syncDueRecordReminders,
  syncUsageThresholdNotifications,
} from '../services/notificationService.js';

const ALL_DISPATCH_STATUSES = [
  'QUEUED',
  'SENT',
  'DELIVERED',
  'OPENED',
  'CLICKED',
  'READ',
  'RECEIVED',
  'SOFT_BOUNCED',
  'HARD_BOUNCED',
  'BOUNCED',
  'FAILED',
];

async function applyWebhookEvent(db, normalized, ipAddress = null, userAgent = null) {
  if (!normalized || (!normalized.providerMessageId && !normalized.trackingToken)) {
    return null;
  }

  let dispatchRes;
  if (normalized.trackingToken) {
    dispatchRes = await db.query(
      `SELECT * FROM message_dispatches WHERE tracking_token = $1 LIMIT 1;`,
      [normalized.trackingToken]
    );
  }
  if ((!dispatchRes || dispatchRes.rows.length === 0) && normalized.providerMessageId) {
    dispatchRes = await db.query(
      `SELECT * FROM message_dispatches WHERE provider_message_id = $1 LIMIT 1;`,
      [normalized.providerMessageId]
    );
  }

  if (!dispatchRes || dispatchRes.rows.length === 0) return null;
  const dispatch = dispatchRes.rows[0];

  const nextStatus = normalized.status || dispatch.status;
  const isBounce = nextStatus === 'SOFT_BOUNCED' || nextStatus === 'HARD_BOUNCED';
  const isFailed = nextStatus === 'FAILED' || isBounce;
  const isOpen = normalized.eventType === 'OPENED' || nextStatus === 'OPENED';
  const isClick = normalized.eventType === 'CLICKED' || nextStatus === 'CLICKED';
  const isDelivered = nextStatus === 'DELIVERED';

  const updated = await db.query(
    `UPDATE message_dispatches
     SET status = CASE
           WHEN status = 'CLICKED' AND $1 IN ('SENT', 'DELIVERED', 'OPENED') THEN status
           WHEN status = 'OPENED' AND $1 IN ('SENT', 'DELIVERED') THEN status
           ELSE $1
         END,
         delivered_at = CASE WHEN $2 THEN COALESCE(delivered_at, now()) ELSE delivered_at END,
         open_count = CASE WHEN $3 THEN COALESCE(open_count, 0) + 1 ELSE COALESCE(open_count, 0) END,
         first_opened_at = CASE WHEN $3 OR $4 THEN COALESCE(first_opened_at, now()) ELSE first_opened_at END,
         last_opened_at = CASE WHEN $3 THEN now() ELSE last_opened_at END,
         click_count = CASE WHEN $4 THEN COALESCE(click_count, 0) + 1 ELSE COALESCE(click_count, 0) END,
         first_clicked_at = CASE WHEN $4 THEN COALESCE(first_clicked_at, now()) ELSE first_clicked_at END,
         last_clicked_at = CASE WHEN $4 THEN now() ELSE last_clicked_at END,
         last_clicked_url = CASE WHEN $4 AND $5::text IS NOT NULL THEN $5 ELSE last_clicked_url END,
         bounce_type = CASE WHEN $6 THEN $7 ELSE bounce_type END,
         bounce_reason = CASE WHEN $6 THEN COALESCE($8, bounce_reason) ELSE bounce_reason END,
         bounced_at = CASE WHEN $6 THEN COALESCE(bounced_at, now()) ELSE bounced_at END,
         error_details = CASE WHEN $9 THEN COALESCE($8, error_details) ELSE error_details END
     WHERE id = $10
     RETURNING *;`,
    [
      nextStatus,
      isDelivered,
      isOpen,
      isClick,
      normalized.targetUrl || null,
      isBounce,
      normalized.bounceType || null,
      normalized.reason || null,
      isFailed,
      dispatch.id,
    ]
  );

  await recordTrackingEvent(db, {
    companyId: dispatch.company_id,
    dispatchId: dispatch.id,
    eventType: normalized.eventType,
    provider: dispatch.provider || 'WEBHOOK',
    targetUrl: normalized.targetUrl || null,
    bounceType: normalized.bounceType || null,
    reason: normalized.reason || null,
    ipAddress,
    userAgent,
    rawPayload: normalized.rawPayload || {},
  });

  return updated.rows[0] || null;
}

export function createCommunicationsRouter(db, authenticate) {
  const router = express.Router();

  // Public 1x1 open-tracking pixel endpoint
  router.get('/track/open/:token', async (req, res) => {
    try {
      const { token } = req.params;
      if (token) {
        const resRow = await db.query(
          `SELECT * FROM message_dispatches WHERE tracking_token = $1 LIMIT 1;`,
          [token]
        );
        if (resRow.rows.length > 0) {
          const d = resRow.rows[0];
          await db.query(
            `UPDATE message_dispatches
             SET open_count = COALESCE(open_count, 0) + 1,
                 first_opened_at = COALESCE(first_opened_at, now()),
                 last_opened_at = now(),
                 status = CASE
                   WHEN status IN ('SENT', 'DELIVERED') THEN 'OPENED'
                   ELSE status
                 END
             WHERE id = $1;`,
            [d.id]
          );
          await recordTrackingEvent(db, {
            companyId: d.company_id,
            dispatchId: d.id,
            eventType: 'OPENED',
            provider: d.provider || 'TRACKING_PIXEL',
            ipAddress: req.ip || null,
            userAgent: req.get('user-agent') || null,
          });
        }
      }
    } catch (err) {
      console.warn('[CommunicationsRoute] Open pixel error:', err.message);
    }

    res.setHeader('Content-Type', 'image/gif');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    return res.status(200).send(TRACKING_PIXEL_GIF);
  });

  // Public click-tracking redirect endpoint (validates http/https target to block open-redirect abuse)
  router.get('/track/click/:token', async (req, res) => {
    const rawTarget = String(req.query?.url || '').trim();
    if (!isSafeHttpUrl(rawTarget)) {
      return res.status(400).json({ error: { code: 'INVALID_URL', message: 'Invalid tracking redirect URL.' } });
    }

    try {
      const { token } = req.params;
      if (token) {
        const resRow = await db.query(
          `SELECT * FROM message_dispatches WHERE tracking_token = $1 LIMIT 1;`,
          [token]
        );
        if (resRow.rows.length > 0) {
          const d = resRow.rows[0];
          await db.query(
            `UPDATE message_dispatches
             SET click_count = COALESCE(click_count, 0) + 1,
                 open_count = GREATEST(COALESCE(open_count, 0), 1),
                 first_opened_at = COALESCE(first_opened_at, now()),
                 last_opened_at = now(),
                 first_clicked_at = COALESCE(first_clicked_at, now()),
                 last_clicked_at = now(),
                 last_clicked_url = $1,
                 status = CASE
                   WHEN status IN ('QUEUED', 'SENT', 'DELIVERED', 'OPENED', 'READ') THEN 'CLICKED'
                   ELSE status
                 END
             WHERE id = $2;`,
            [rawTarget, d.id]
          );
          await recordTrackingEvent(db, {
            companyId: d.company_id,
            dispatchId: d.id,
            eventType: 'CLICKED',
            provider: d.provider || 'CLICK_TRACKER',
            targetUrl: rawTarget,
            ipAddress: req.ip || null,
            userAgent: req.get('user-agent') || null,
          });
        }
      }
    } catch (err) {
      console.warn('[CommunicationsRoute] Click tracker error:', err.message);
    }

    if (typeof res.redirect === 'function') {
      return res.redirect(302, rawTarget);
    }
    res.setHeader('Location', rawTarget);
    return res.status(302).end();
  });

  // Public webhook / callback for Brevo, Resend, or custom SMTP delivery & bounce updates
  router.post('/callback', async (req, res) => {
    try {
      const configuredSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
      if (configuredSecret) {
        const providedSecret = String(req.query?.secret || req.headers?.['x-webhook-secret'] || '').trim();
        if (providedSecret !== configuredSecret) {
          return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid webhook secret.' } });
        }
      }

      const items = Array.isArray(req.body) ? req.body : [req.body];
      let updatedCount = 0;

      for (const item of items) {
        const normalized = normalizeEmailWebhookPayload(item);
        if (!normalized) continue;

        if (normalized.direction === 'INBOUND') {
          const inboundRow = await recordInboundEmail(db, normalized);
          if (inboundRow) updatedCount += 1;
          continue;
        }

        const updated = await applyWebhookEvent(
          db,
          normalized,
          req.ip || null,
          req.get('user-agent') || null
        );
        if (updated) updatedCount += 1;
      }

      return res.status(200).json({ status: 'ok', updatedCount });
    } catch (err) {
      console.error('[CommunicationsRoute] Callback error:', err);
      return res.status(500).json({ error: { message: err.message } });
    }
  });

  // Apply authentication
  router.use(authenticate);

  // 1. GET /api/v1/communications/templates - List templates
  router.get('/templates', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { channel } = req.query;

      let query = `SELECT * FROM communication_templates WHERE company_id = $1`;
      const params = [companyId];
      if (channel && channel !== 'ALL') {
        query += ` AND channel = $2`;
        params.push(channel);
      }
      query += ` ORDER BY name ASC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[CommunicationsRoute] Templates fetch error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch templates.' } });
    }
  });

  // 2. POST /api/v1/communications/templates - Create custom template
  router.post('/templates', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { templateKey, channel = 'EMAIL', name, subject, bodyContent, variables = [] } = req.body;

      if (!templateKey || !name || !bodyContent) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Template key, name, and body content are required.' } });
      }

      const insertRes = await db.query(
        `INSERT INTO communication_templates (
          company_id, template_key, channel, name, subject, body_content, variables, is_system
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, false)
        ON CONFLICT (company_id, template_key) DO UPDATE
        SET name = EXCLUDED.name, subject = EXCLUDED.subject, body_content = EXCLUDED.body_content, variables = EXCLUDED.variables
        RETURNING *;`,
        [
          companyId,
          templateKey.trim().toUpperCase(),
          channel,
          name.trim(),
          subject ? subject.trim() : null,
          bodyContent.trim(),
          JSON.stringify(variables),
        ]
      );

      return res.status(201).json({ data: insertRes.rows[0] });
    } catch (err) {
      console.error('[CommunicationsRoute] Template create error:', err);
      return res.status(500).json({ error: { code: 'TEMPLATE_CREATE_ERROR', message: err.message } });
    }
  });

  // 3. GET /api/v1/communications/history - Message dispatch logs
  router.get('/history', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { channel, status, direction, sourceType, sourceId, search, limit = 50, offset = 0 } = req.query;

      let query = `SELECT * FROM message_dispatches WHERE company_id = $1`;
      const params = [companyId];
      let pIdx = 2;

      if (channel && channel !== 'ALL') {
        query += ` AND channel = $${pIdx++}`;
        params.push(channel);
      }

      if (direction && direction !== 'ALL') {
        query += ` AND direction = $${pIdx++}`;
        params.push(String(direction).toUpperCase());
      }

      if (sourceType && sourceType !== 'ALL') {
        query += ` AND UPPER(COALESCE(source_type, '')) = $${pIdx++}`;
        params.push(String(sourceType).toUpperCase());
      }

      if (sourceId) {
        query += ` AND source_id = $${pIdx++}`;
        params.push(String(sourceId));
      }

      if (status && status !== 'ALL') {
        if (status === 'BOUNCED') {
          query += ` AND status IN ('BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED')`;
        } else if (status === 'NOT_DELIVERED') {
          query += ` AND status IN ('FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED')`;
        } else if (status === 'OPENED') {
          query += ` AND (status IN ('OPENED', 'CLICKED') OR COALESCE(open_count, 0) > 0)`;
        } else if (status === 'CLICKED') {
          query += ` AND (status = 'CLICKED' OR COALESCE(click_count, 0) > 0)`;
        } else {
          query += ` AND status = $${pIdx++}`;
          params.push(status);
        }
      }

      if (search && search.trim()) {
        query += ` AND (dispatch_number ILIKE $${pIdx} OR recipient ILIKE $${pIdx} OR recipient_name ILIKE $${pIdx} OR COALESCE(sender_email, '') ILIKE $${pIdx} OR COALESCE(sender_name, '') ILIKE $${pIdx} OR COALESCE(subject, '') ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++};`;
      params.push(parseInt(limit) || 50, parseInt(offset) || 0);

      const result = await db.query(query, params);
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[CommunicationsRoute] History error:', err);
      return res.status(500).json({ error: { code: 'HISTORY_FETCH_ERROR', message: 'Failed to fetch message history.' } });
    }
  });

  // 3a. GET /api/v1/communications/stats - Aggregate email delivery & engagement metrics
  router.get('/stats', async (req, res) => {
    try {
      const companyId = req.company.id;
      const resStats = await db.query(
        `SELECT
          COUNT(*)::int AS total_dispatches,
          COUNT(*) FILTER (WHERE channel = 'EMAIL')::int AS email_total,
          COUNT(*) FILTER (WHERE channel = 'EMAIL' AND COALESCE(direction, 'OUTBOUND') = 'OUTBOUND')::int AS email_outbound,
          COUNT(*) FILTER (WHERE channel = 'EMAIL' AND (direction = 'INBOUND' OR status = 'RECEIVED'))::int AS received_count,
          COUNT(*) FILTER (WHERE channel = 'WHATSAPP')::int AS whatsapp_total,
          COUNT(*) FILTER (WHERE status = 'QUEUED')::int AS queued_count,
          COUNT(*) FILTER (WHERE status = 'SENT')::int AS sent_count,
          COUNT(*) FILTER (WHERE status IN ('DELIVERED', 'OPENED', 'CLICKED', 'READ'))::int AS delivered_count,
          COUNT(*) FILTER (WHERE status IN ('OPENED', 'CLICKED') OR COALESCE(open_count, 0) > 0)::int AS unique_opens,
          COALESCE(SUM(COALESCE(open_count, 0)), 0)::int AS total_opens,
          COUNT(*) FILTER (WHERE status = 'CLICKED' OR COALESCE(click_count, 0) > 0)::int AS unique_clicks,
          COALESCE(SUM(COALESCE(click_count, 0)), 0)::int AS total_clicks,
          COUNT(*) FILTER (WHERE status = 'SOFT_BOUNCED' OR bounce_type = 'SOFT')::int AS soft_bounced_count,
          COUNT(*) FILTER (WHERE status = 'HARD_BOUNCED' OR bounce_type = 'HARD')::int AS hard_bounced_count,
          COUNT(*) FILTER (WHERE status IN ('FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED'))::int AS not_delivered_count,
          COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_count
        FROM message_dispatches
        WHERE company_id = $1;`,
        [companyId]
      );
      const row = resStats.rows[0] || {};
      const outboundEmailTotal = row.email_outbound || 0;
      const emailBase = Math.max(0, outboundEmailTotal - (row.queued_count || 0));
      const deliveredOrEngaged = (row.delivered_count || 0) + (row.sent_count || 0);
      const bouncedTotal = (row.soft_bounced_count || 0) + (row.hard_bounced_count || 0);

      return res.status(200).json({
        data: {
          totalDispatches: row.total_dispatches || 0,
          emailTotal: row.email_total || 0,
          emailOutbound: outboundEmailTotal,
          received: row.received_count || 0,
          whatsappTotal: row.whatsapp_total || 0,
          queued: row.queued_count || 0,
          sent: row.sent_count || 0,
          delivered: row.delivered_count || 0,
          uniqueOpens: row.unique_opens || 0,
          totalOpens: row.total_opens || 0,
          uniqueClicks: row.unique_clicks || 0,
          totalClicks: row.total_clicks || 0,
          softBounced: row.soft_bounced_count || 0,
          hardBounced: row.hard_bounced_count || 0,
          bounced: bouncedTotal,
          failed: row.failed_count || 0,
          notDelivered: row.not_delivered_count || 0,
          deliveryRate: emailBase > 0 ? Math.round((deliveredOrEngaged / emailBase) * 100) : 100,
          openRate: outboundEmailTotal > 0 ? Math.round(((row.unique_opens || 0) / outboundEmailTotal) * 100) : 0,
          clickRate: outboundEmailTotal > 0 ? Math.round(((row.unique_clicks || 0) / outboundEmailTotal) * 100) : 0,
          bounceRate: outboundEmailTotal > 0 ? Math.round((bouncedTotal / outboundEmailTotal) * 100) : 0,
        },
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Stats error:', err);
      return res.status(500).json({ error: { code: 'STATS_ERROR', message: 'Failed to compute communication stats.' } });
    }
  });

  // 3a-2. GET /api/v1/communications/reports - Email status, engagement & module delivery analytics report
  router.get('/reports', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        startDate,
        endDate,
        sourceType,
        status,
        direction,
        search,
        limit = 100,
        offset = 0,
      } = req.query;

      const conditions = [`company_id = $1`, `channel = 'EMAIL'`];
      const params = [companyId];
      let pIdx = 2;

      if (startDate && String(startDate).trim()) {
        conditions.push(`created_at >= $${pIdx++}::timestamptz`);
        params.push(`${String(startDate).trim()}T00:00:00.000Z`);
      }
      if (endDate && String(endDate).trim()) {
        conditions.push(`created_at <= $${pIdx++}::timestamptz`);
        params.push(`${String(endDate).trim()}T23:59:59.999Z`);
      }
      if (sourceType && sourceType !== 'ALL') {
        conditions.push(`UPPER(COALESCE(source_type, 'GENERAL')) = $${pIdx++}`);
        params.push(String(sourceType).toUpperCase());
      }
      if (direction && direction !== 'ALL') {
        conditions.push(`COALESCE(direction, 'OUTBOUND') = $${pIdx++}`);
        params.push(String(direction).toUpperCase());
      }
      if (status && status !== 'ALL') {
        if (status === 'BOUNCED') {
          conditions.push(`status IN ('BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED')`);
        } else if (status === 'NOT_DELIVERED') {
          conditions.push(`status IN ('FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED')`);
        } else if (status === 'OPENED') {
          conditions.push(`(status IN ('OPENED', 'CLICKED') OR COALESCE(open_count, 0) > 0)`);
        } else if (status === 'CLICKED') {
          conditions.push(`(status = 'CLICKED' OR COALESCE(click_count, 0) > 0)`);
        } else {
          conditions.push(`status = $${pIdx++}`);
          params.push(String(status).toUpperCase());
        }
      }
      if (search && String(search).trim()) {
        conditions.push(
          `(dispatch_number ILIKE $${pIdx} OR recipient ILIKE $${pIdx} OR COALESCE(recipient_name, '') ILIKE $${pIdx} OR COALESCE(sender_email, '') ILIKE $${pIdx} OR COALESCE(subject, '') ILIKE $${pIdx})`
        );
        params.push(`%${String(search).trim()}%`);
        pIdx++;
      }

      const whereSql = conditions.join(' AND ');

      const summaryRes = await db.query(
        `SELECT
          COUNT(*)::int AS total_emails,
          COUNT(*) FILTER (WHERE COALESCE(direction, 'OUTBOUND') = 'OUTBOUND')::int AS outbound_sent,
          COUNT(*) FILTER (WHERE direction = 'INBOUND' OR status = 'RECEIVED')::int AS inbound_received,
          COUNT(*) FILTER (WHERE status = 'QUEUED')::int AS queued_count,
          COUNT(*) FILTER (WHERE status = 'SENT')::int AS sent_count,
          COUNT(*) FILTER (WHERE status IN ('DELIVERED', 'OPENED', 'CLICKED', 'READ'))::int AS delivered_count,
          COUNT(*) FILTER (WHERE status IN ('OPENED', 'CLICKED') OR COALESCE(open_count, 0) > 0)::int AS unique_opens,
          COALESCE(SUM(COALESCE(open_count, 0)), 0)::int AS total_opens,
          COUNT(*) FILTER (WHERE status = 'CLICKED' OR COALESCE(click_count, 0) > 0)::int AS unique_clicks,
          COALESCE(SUM(COALESCE(click_count, 0)), 0)::int AS total_clicks,
          COUNT(*) FILTER (WHERE status = 'SOFT_BOUNCED' OR bounce_type = 'SOFT')::int AS soft_bounced_count,
          COUNT(*) FILTER (WHERE status = 'HARD_BOUNCED' OR bounce_type = 'HARD')::int AS hard_bounced_count,
          COUNT(*) FILTER (WHERE status = 'FAILED')::int AS failed_count,
          COUNT(*) FILTER (WHERE status IN ('FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED'))::int AS not_delivered_count
        FROM message_dispatches
        WHERE ${whereSql};`,
        params
      );

      const statusRes = await db.query(
        `SELECT status, COUNT(*)::int AS count
         FROM message_dispatches
         WHERE ${whereSql}
         GROUP BY status
         ORDER BY count DESC;`,
        params
      );

      const moduleRes = await db.query(
        `SELECT
          UPPER(COALESCE(source_type, 'GENERAL')) AS source_type,
          COUNT(*)::int AS count,
          COUNT(*) FILTER (WHERE COALESCE(direction, 'OUTBOUND') = 'OUTBOUND')::int AS sent_count,
          COUNT(*) FILTER (WHERE direction = 'INBOUND' OR status = 'RECEIVED')::int AS received_count,
          COUNT(*) FILTER (WHERE status IN ('DELIVERED', 'OPENED', 'CLICKED', 'READ'))::int AS delivered_count,
          COUNT(*) FILTER (WHERE status IN ('OPENED', 'CLICKED') OR COALESCE(open_count, 0) > 0)::int AS opened_count,
          COUNT(*) FILTER (WHERE status IN ('FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED'))::int AS failed_count
         FROM message_dispatches
         WHERE ${whereSql}
         GROUP BY UPPER(COALESCE(source_type, 'GENERAL'))
         ORDER BY count DESC;`,
        params
      );

      const dailyRes = await db.query(
        `SELECT
          TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
          COUNT(*) FILTER (WHERE COALESCE(direction, 'OUTBOUND') = 'OUTBOUND')::int AS sent,
          COUNT(*) FILTER (WHERE status IN ('DELIVERED', 'OPENED', 'CLICKED', 'READ'))::int AS delivered,
          COUNT(*) FILTER (WHERE status IN ('OPENED', 'CLICKED') OR COALESCE(open_count, 0) > 0)::int AS opened,
          COUNT(*) FILTER (WHERE status = 'CLICKED' OR COALESCE(click_count, 0) > 0)::int AS clicked,
          COUNT(*) FILTER (WHERE direction = 'INBOUND' OR status = 'RECEIVED')::int AS received,
          COUNT(*) FILTER (WHERE status IN ('FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED'))::int AS bounced_or_failed
         FROM message_dispatches
         WHERE ${whereSql}
         GROUP BY TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD')
         ORDER BY day ASC
         LIMIT 60;`,
        params
      );

      const rowsParams = [...params, parseInt(limit) || 100, parseInt(offset) || 0];
      const rowsRes = await db.query(
        `SELECT id, dispatch_number, direction, recipient, recipient_name, sender_email, sender_name,
                from_email, cc_emails, bcc_emails, subject, body_text, template_key,
                source_type, source_id, customer_id, status, provider, provider_message_id,
                open_count, click_count, bounce_type, bounce_reason, error_details,
                sent_at, delivered_at, first_opened_at, last_opened_at, first_clicked_at,
                bounced_at, received_at, created_at
         FROM message_dispatches
         WHERE ${whereSql}
         ORDER BY created_at DESC
         LIMIT $${pIdx++} OFFSET $${pIdx++};`,
        rowsParams
      );

      const s = summaryRes.rows[0] || {};
      const outbound = s.outbound_sent || 0;
      const emailBase = Math.max(0, outbound - (s.queued_count || 0));
      const deliveredOrSent = (s.delivered_count || 0) + (s.sent_count || 0);
      const bouncedTotal = (s.soft_bounced_count || 0) + (s.hard_bounced_count || 0);

      return res.status(200).json({
        data: {
          summary: {
            totalEmails: s.total_emails || 0,
            outboundSent: outbound,
            inboundReceived: s.inbound_received || 0,
            queued: s.queued_count || 0,
            sent: s.sent_count || 0,
            delivered: s.delivered_count || 0,
            uniqueOpens: s.unique_opens || 0,
            totalOpens: s.total_opens || 0,
            uniqueClicks: s.unique_clicks || 0,
            totalClicks: s.total_clicks || 0,
            softBounced: s.soft_bounced_count || 0,
            hardBounced: s.hard_bounced_count || 0,
            failed: s.failed_count || 0,
            notDelivered: s.not_delivered_count || 0,
            deliveryRate: emailBase > 0 ? Math.round((deliveredOrSent / emailBase) * 100) : 100,
            openRate: outbound > 0 ? Math.round(((s.unique_opens || 0) / outbound) * 100) : 0,
            clickRate: outbound > 0 ? Math.round(((s.unique_clicks || 0) / outbound) * 100) : 0,
            bounceRate: outbound > 0 ? Math.round((bouncedTotal / outbound) * 100) : 0,
          },
          statusBreakdown: statusRes.rows,
          moduleBreakdown: moduleRes.rows,
          dailySeries: dailyRes.rows,
          dispatches: rowsRes.rows,
        },
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Reports error:', err);
      return res.status(500).json({ error: { code: 'REPORTS_ERROR', message: 'Failed to generate email reports.' } });
    }
  });

  // 3a-3. GET /api/v1/communications/records/:sourceType/:sourceId/emails - Related sent & received emails for a record
  router.get('/records/:sourceType/:sourceId/emails', async (req, res) => {
    try {
      const companyId = req.company.id;
      const sourceTypeNorm = String(req.params.sourceType || '').trim().toUpperCase();
      const rawSourceId = String(req.params.sourceId || '').trim();
      const { direction = 'ALL', customerId: qCustomerId, email: qEmail, limit = 100 } = req.query;

      if (!sourceTypeNorm || !rawSourceId) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'sourceType and sourceId are required.' } });
      }

      const candidateSourceIds = new Set([rawSourceId]);
      let linkedCustomerUuid = null;
      if (qCustomerId) {
        const qCust = await db.query(
          `SELECT id FROM customers WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2) LIMIT 1;`,
          [companyId, String(qCustomerId).trim()]
        );
        if (qCust.rows[0]?.id) linkedCustomerUuid = qCust.rows[0].id;
      }
      let matchEmail = qEmail ? String(qEmail).trim().toLowerCase() : '';

      if (sourceTypeNorm === 'CUSTOMER') {
        const custRes = await db.query(
          `SELECT id, public_id, org_record_id, email
           FROM customers
           WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
           LIMIT 1;`,
          [companyId, rawSourceId]
        );
        if (custRes.rows[0]) {
          const c = custRes.rows[0];
          linkedCustomerUuid = c.id;
          if (c.id) candidateSourceIds.add(String(c.id));
          if (c.public_id) candidateSourceIds.add(String(c.public_id));
          if (c.org_record_id) candidateSourceIds.add(String(c.org_record_id));
          if (!matchEmail && c.email) matchEmail = String(c.email).trim().toLowerCase();
        }
      } else if (sourceTypeNorm === 'INVOICE') {
        const r = await db.query(
          `SELECT id, public_id, org_record_id, invoice_number
           FROM invoices
           WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR invoice_number = $2)
           LIMIT 1;`,
          [companyId, rawSourceId]
        );
        if (r.rows[0]) {
          const row = r.rows[0];
          candidateSourceIds.add(String(row.id));
          if (row.public_id) candidateSourceIds.add(String(row.public_id));
          if (row.org_record_id) candidateSourceIds.add(String(row.org_record_id));
          if (row.invoice_number) candidateSourceIds.add(String(row.invoice_number));
        }
      } else if (sourceTypeNorm === 'QUOTATION') {
        const r = await db.query(
          `SELECT id, public_id, org_record_id, quotation_number
           FROM quotations
           WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR quotation_number = $2)
           LIMIT 1;`,
          [companyId, rawSourceId]
        );
        if (r.rows[0]) {
          const row = r.rows[0];
          candidateSourceIds.add(String(row.id));
          if (row.public_id) candidateSourceIds.add(String(row.public_id));
          if (row.org_record_id) candidateSourceIds.add(String(row.org_record_id));
          if (row.quotation_number) candidateSourceIds.add(String(row.quotation_number));
        }
      } else if (sourceTypeNorm === 'ORDER') {
        const r = await db.query(
          `SELECT id, public_id, org_record_id, order_number
           FROM orders
           WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR order_number = $2)
           LIMIT 1;`,
          [companyId, rawSourceId]
        );
        if (r.rows[0]) {
          const row = r.rows[0];
          candidateSourceIds.add(String(row.id));
          if (row.public_id) candidateSourceIds.add(String(row.public_id));
          if (row.org_record_id) candidateSourceIds.add(String(row.org_record_id));
          if (row.order_number) candidateSourceIds.add(String(row.order_number));
        }
      } else if (sourceTypeNorm === 'PAYMENT') {
        const r = await db.query(
          `SELECT id, public_id, org_record_id, payment_number
           FROM payments
           WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR payment_number = $2)
           LIMIT 1;`,
          [companyId, rawSourceId]
        );
        if (r.rows[0]) {
          const row = r.rows[0];
          candidateSourceIds.add(String(row.id));
          if (row.public_id) candidateSourceIds.add(String(row.public_id));
          if (row.org_record_id) candidateSourceIds.add(String(row.org_record_id));
          if (row.payment_number) candidateSourceIds.add(String(row.payment_number));
        }
      } else if (sourceTypeNorm === 'VENDOR') {
        const r = await db.query(
          `SELECT id, public_id, org_record_id, email
           FROM vendors
           WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2)
           LIMIT 1;`,
          [companyId, rawSourceId]
        );
        if (r.rows[0]) {
          const row = r.rows[0];
          candidateSourceIds.add(String(row.id));
          if (row.public_id) candidateSourceIds.add(String(row.public_id));
          if (row.org_record_id) candidateSourceIds.add(String(row.org_record_id));
          if (!matchEmail && row.email) matchEmail = String(row.email).trim().toLowerCase();
        }
      }

      const params = [companyId];
      let pIdx = 2;
      const matchClauses = [];

      const idList = Array.from(candidateSourceIds);
      const sourceTypeParamIdx = pIdx++;
      params.push(sourceTypeNorm);
      const idListParamIdx = pIdx++;
      params.push(idList);
      matchClauses.push(`(UPPER(COALESCE(source_type, '')) = $${sourceTypeParamIdx} AND source_id = ANY($${idListParamIdx}::text[]))`);

      if (sourceTypeNorm === 'CUSTOMER') {
        if (linkedCustomerUuid) {
          matchClauses.push(`customer_id = $${pIdx++}::uuid`);
          params.push(linkedCustomerUuid);
        }
        if (matchEmail) {
          const emailIdx = pIdx++;
          params.push(matchEmail);
          matchClauses.push(`LOWER(recipient) = $${emailIdx} OR LOWER(COALESCE(sender_email, '')) = $${emailIdx}`);
        }
      } else if (sourceTypeNorm === 'VENDOR' && matchEmail) {
        const emailIdx = pIdx++;
        params.push(matchEmail);
        matchClauses.push(`LOWER(recipient) = $${emailIdx} OR LOWER(COALESCE(sender_email, '')) = $${emailIdx}`);
      }

      let dirFilter = '';
      if (direction && String(direction).toUpperCase() !== 'ALL') {
        dirFilter = ` AND COALESCE(direction, 'OUTBOUND') = $${pIdx++}`;
        params.push(String(direction).toUpperCase());
      }

      const limitIdx = pIdx++;
      params.push(parseInt(String(limit), 10) || 100);

      const rowsRes = await db.query(
        `SELECT *
         FROM message_dispatches
         WHERE company_id = $1
           AND channel = 'EMAIL'
           AND (${matchClauses.join(' OR ')})
           ${dirFilter}
         ORDER BY COALESCE(received_at, sent_at, created_at) DESC, created_at DESC
         LIMIT $${limitIdx};`,
        params
      );

      const rows = rowsRes.rows;
      const summary = {
        total: rows.length,
        sent: rows.filter((r) => (r.direction || 'OUTBOUND') === 'OUTBOUND').length,
        received: rows.filter((r) => r.direction === 'INBOUND' || r.status === 'RECEIVED').length,
        delivered: rows.filter((r) => ['DELIVERED', 'OPENED', 'CLICKED', 'READ'].includes(r.status)).length,
        opened: rows.filter((r) => ['OPENED', 'CLICKED'].includes(r.status) || Number(r.open_count || 0) > 0).length,
        clicked: rows.filter((r) => r.status === 'CLICKED' || Number(r.click_count || 0) > 0).length,
        failedOrBounced: rows.filter((r) => ['FAILED', 'BOUNCED', 'SOFT_BOUNCED', 'HARD_BOUNCED'].includes(r.status)).length,
      };

      return res.status(200).json({ data: rows, summary });
    } catch (err) {
      console.error('[CommunicationsRoute] Record emails fetch error:', err);
      return res.status(500).json({ error: { code: 'RECORD_EMAILS_ERROR', message: 'Failed to load record email history.' } });
    }
  });

  // 3a-4. POST /api/v1/communications/inbound - Log received customer/vendor email reply against a record
  router.post('/inbound', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const {
        fromEmail,
        senderName = '',
        recipientEmail = '',
        subject = '(No Subject)',
        bodyText = '',
        bodyHtml = '',
        sourceType = null,
        sourceId = null,
        customerId = null,
        inReplyTo = null,
        receivedAt = null,
      } = req.body || {};

      if (!fromEmail || !String(fromEmail).includes('@')) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Valid sender email address (fromEmail) is required.' } });
      }
      if (!String(bodyText || bodyHtml).trim()) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email body content is required.' } });
      }

      const resolvedCustomerId = await resolveRecordCustomerId(db, {
        companyId,
        sourceType,
        sourceId,
        customerId,
        email: fromEmail,
      });

      const recorded = await recordInboundEmail(db, {
        companyId,
        senderEmail: fromEmail,
        senderName,
        recipientEmail,
        subject,
        bodyText,
        bodyHtml,
        sourceType,
        sourceId,
        customerId: resolvedCustomerId,
        provider: 'MANUAL_LOG',
        inReplyTo,
        receivedAt,
        rawPayload: { loggedByUserId: userId },
      });

      return res.status(201).json({ data: recorded });
    } catch (err) {
      console.error('[CommunicationsRoute] Inbound email log error:', err);
      return res.status(500).json({ error: { code: 'INBOUND_LOG_ERROR', message: 'Failed to log received email.' } });
    }
  });

  // 3b. GET /api/v1/communications/dispatches/:id/events - Event timeline for a dispatch
  router.get('/dispatches/:id/events', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const eventsRes = await db.query(
        `SELECT id, event_type, provider, target_url, bounce_type, reason, ip_address, user_agent, occurred_at
         FROM email_tracking_events
         WHERE company_id = $1 AND dispatch_id = $2
         ORDER BY occurred_at DESC;`,
        [companyId, id]
      );
      return res.status(200).json({ data: eventsRes.rows });
    } catch (err) {
      console.error('[CommunicationsRoute] Events fetch error:', err);
      return res.status(500).json({ error: { code: 'EVENTS_ERROR', message: 'Failed to fetch tracking events.' } });
    }
  });

  function formatLimitRequestRow(r) {
    return {
      id: r.id,
      companyId: r.company_id,
      companyName: r.company_name || null,
      requesterEmail: r.requester_email,
      currentPlanId: r.current_plan_id,
      currentDailyLimit: Number(r.current_daily_limit || 0),
      requestedAdditionalPerDay: Number(r.requested_additional_per_day || 0),
      estimatedMonthlyAddonInr: Number(r.estimated_monthly_addon_inr || 0),
      paymentPreference: r.payment_preference,
      paymentReference: r.payment_reference || null,
      businessReason: r.business_reason || null,
      status: r.status,
      adminNote: r.admin_note || null,
      reviewedBy: r.reviewed_by || null,
      reviewedAt: r.reviewed_at || null,
      createdAt: r.created_at,
    };
  }

  async function buildEmailSettingsResponse(req, cfg) {
    const baseUrl = resolveAppBaseUrl(req);
    const isQuotaAdmin = isCouponAdminEmail(req.user?.email);
    let dailyEmailUsage = {
      used: 0,
      limit: 50,
      baseLimit: 50,
      extraLimit: 0,
      remaining: 50,
      planId: 'starter',
      planName: 'Free',
    };
    let limitRequests = [];
    try {
      const [subSnapshot, reqRows] = await Promise.all([
        getCompanySubscriptionAndUsage(
          db,
          req.company.id,
          req.user?.id || null,
          req.user?.email || null
        ),
        db
          .query(
            isQuotaAdmin
              ? `SELECT elr.*, c.display_name AS company_name
                 FROM email_limit_requests elr
                 LEFT JOIN companies c ON c.id = elr.company_id
                 WHERE elr.company_id = $1 OR elr.status = 'PENDING'
                 ORDER BY CASE WHEN elr.status = 'PENDING' THEN 0 ELSE 1 END, elr.created_at DESC
                 LIMIT 20;`
              : `SELECT * FROM email_limit_requests
                 WHERE company_id = $1
                 ORDER BY created_at DESC
                 LIMIT 10;`,
            [req.company.id]
          )
          .catch(() => ({ rows: [] })),
      ]);
      const used = Number(subSnapshot?.usage?.emailsToday || 0);
      const limit = subSnapshot?.plan?.limits?.emailsPerDay ?? 50;
      const baseLimit = subSnapshot?.plan?.limits?.baseEmailsPerDay ?? limit;
      const extraLimit = subSnapshot?.plan?.limits?.extraEmailsPerDay ?? 0;
      dailyEmailUsage = {
        used,
        limit,
        baseLimit,
        extraLimit,
        remaining: limit == null ? null : Math.max(0, limit - used),
        planId: subSnapshot?.plan?.id || 'starter',
        planName: subSnapshot?.plan?.name || 'Free',
      };
      limitRequests = (reqRows?.rows || []).map(formatLimitRequestRow);
    } catch {
      // Optional enrichment if subscription tables aren't migrated
    }

    return {
      ...sanitizeEmailConfigForClient(cfg),
      dailyEmailUsage,
      limitRequests,
      addonPacks: EMAIL_ADDON_PACKS,
      isQuotaAdmin,
      addonPayee: {
        upiId: DEFAULT_SUBSCRIPTION_UPI_ID,
        payeeName: DEFAULT_SUBSCRIPTION_PAYEE_NAME,
      },
      webhookUrl: `${baseUrl}/api/v1/communications/callback`,
      openTrackSampleUrl: `${baseUrl}/api/v1/communications/track/open/{token}`,
      clickTrackSampleUrl: `${baseUrl}/api/v1/communications/track/click/{token}?url=...`,
    };
  }

  // 3c-1. GET /api/v1/communications/email-settings/limit-requests/quote - Compute UPI QR + monthly add-on pricing
  router.get('/email-settings/limit-requests/quote', async (req, res) => {
    try {
      const additional = Math.max(100, Math.min(100000, Math.round(Number(req.query.additional || 500))));
      const estimatedMonthlyAddonInr = calculateEmailAddonMonthlyInr(additional);
      const upiUri = buildUpiUri({
        upiId: DEFAULT_SUBSCRIPTION_UPI_ID,
        payeeName: DEFAULT_SUBSCRIPTION_PAYEE_NAME,
        amount: estimatedMonthlyAddonInr,
        note: `Email Quota +${additional}/day`,
      });
      const qrDataUrl = upiUri
        ? await QRCode.toDataURL(upiUri, { width: 220, margin: 1 }).catch(() => null)
        : null;
      return res.status(200).json({
        data: {
          requestedAdditionalPerDay: additional,
          estimatedMonthlyAddonInr,
          upiId: DEFAULT_SUBSCRIPTION_UPI_ID,
          payeeName: DEFAULT_SUBSCRIPTION_PAYEE_NAME,
          upiUri,
          qrDataUrl,
        },
      });
    } catch (err) {
      return res.status(400).json({ error: { code: 'QUOTE_ERROR', message: err.message || 'Failed to compute quote.' } });
    }
  });

  // 3c-2. GET /api/v1/communications/email-settings/limit-requests - List company requests (or all for platform admin)
  router.get('/email-settings/limit-requests', async (req, res) => {
    try {
      const isQuotaAdmin = isCouponAdminEmail(req.user?.email);
      const rowsRes = await db.query(
        isQuotaAdmin && String(req.query.scope || '').toLowerCase() === 'all'
          ? `SELECT elr.*, c.display_name AS company_name
             FROM email_limit_requests elr
             LEFT JOIN companies c ON c.id = elr.company_id
             ORDER BY CASE WHEN elr.status = 'PENDING' THEN 0 ELSE 1 END, elr.created_at DESC
             LIMIT 50;`
          : `SELECT * FROM email_limit_requests WHERE company_id = $1 ORDER BY created_at DESC LIMIT 20;`,
        isQuotaAdmin && String(req.query.scope || '').toLowerCase() === 'all' ? [] : [req.company.id]
      );
      return res.status(200).json({ data: rowsRes.rows.map(formatLimitRequestRow) });
    } catch (err) {
      console.error('[CommunicationsRoute] List email limit requests error:', err);
      return res.status(500).json({ error: { code: 'LIMIT_REQUESTS_FETCH_ERROR', message: 'Failed to load email limit requests.' } });
    }
  });

  // 3c-3. POST /api/v1/communications/email-settings/limit-requests - Submit request for extra daily email limit on paid add-on
  router.post('/email-settings/limit-requests', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const requesterEmail = String(req.user?.email || req.body?.requesterEmail || '').trim();
      const rawAdditional = Number(req.body?.requestedAdditionalPerDay);
      if (!Number.isFinite(rawAdditional) || rawAdditional < 100 || rawAdditional > 100000) {
        return res.status(400).json({
          error: {
            code: 'INVALID_ADDITIONAL_LIMIT',
            message: 'Request between 100 and 100,000 additional emails per day.',
          },
        });
      }
      const requestedAdditionalPerDay = Math.round(rawAdditional);
      const rawPref = String(req.body?.paymentPreference || 'UPI').trim().toUpperCase();
      const paymentPreference = ['UPI', 'INVOICE_LINK', 'MANUAL_REVIEW'].includes(rawPref)
        ? rawPref
        : 'UPI';
      const paymentReference = req.body?.paymentReference
        ? String(req.body.paymentReference).trim().slice(0, 140)
        : null;
      const businessReason = req.body?.businessReason
        ? String(req.body.businessReason).trim().slice(0, 500)
        : null;

      const subSnapshot = await getCompanySubscriptionAndUsage(db, companyId, userId, requesterEmail);
      const currentPlanId = subSnapshot?.plan?.id || 'starter';
      const currentDailyLimit = Number(subSnapshot?.plan?.limits?.emailsPerDay || 50);
      const estimatedMonthlyAddonInr = calculateEmailAddonMonthlyInr(requestedAdditionalPerDay);

      const insRes = await db.query(
        `INSERT INTO email_limit_requests (
           company_id, user_id, requester_email, current_plan_id, current_daily_limit,
           requested_additional_per_day, estimated_monthly_addon_inr,
           payment_preference, payment_reference, business_reason, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING')
         RETURNING *;`,
        [
          companyId,
          userId,
          requesterEmail || 'owner@company.local',
          currentPlanId,
          currentDailyLimit,
          requestedAdditionalPerDay,
          estimatedMonthlyAddonInr,
          paymentPreference,
          paymentReference,
          businessReason,
        ]
      );

      // Best-effort notification email to platform admin if configured (never block request creation)
      try {
        await dispatchTrackedEmail(db, {
          companyId,
          dispatchNumber: `ELR-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          recipient: COUPON_ADMIN_EMAIL,
          recipientName: 'Inaiya Kanakku Billing',
          subject: `Email Limit Increase Request: +${requestedAdditionalPerDay}/day (${subSnapshot?.plan?.name || currentPlanId})`,
          bodyText: `Company ID: ${companyId}\nRequester: ${requesterEmail}\nPlan: ${currentPlanId} (current limit ${currentDailyLimit}/day)\nRequested Additional: +${requestedAdditionalPerDay}/day\nEstimated Add-on: ₹${estimatedMonthlyAddonInr}/month\nPayment Mode: ${paymentPreference}\nUTR / Reference: ${paymentReference || 'N/A'}\nReason: ${businessReason || 'N/A'}`,
          templateKey: 'EMAIL_LIMIT_REQUEST',
          sourceType: 'EMAIL_LIMIT_REQUEST',
          baseUrl: resolveAppBaseUrl(req),
          allowSimulatedInTest: false,
        });
      } catch {
        // Non-blocking notification
      }

      return res.status(201).json({
        data: formatLimitRequestRow(insRes.rows[0]),
        message: `Request for +${requestedAdditionalPerDay.toLocaleString('en-IN')} emails/day submitted for billing confirmation.`,
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Create email limit request error:', err);
      return res.status(500).json({ error: { code: 'LIMIT_REQUEST_CREATE_ERROR', message: err.message || 'Failed to submit request.' } });
    }
  });

  // 3c-4. POST /api/v1/communications/email-settings/limit-requests/:requestId/review - Platform admin approves/rejects & grants quota
  router.post('/email-settings/limit-requests/:requestId/review', async (req, res) => {
    if (!isCouponAdminEmail(req.user?.email)) {
      return res.status(403).json({
        error: {
          code: 'EMAIL_LIMIT_ADMIN_ONLY',
          message: `Only ${COUPON_ADMIN_EMAIL} can approve or reject email limit requests.`,
        },
      });
    }

    const decision = String(req.body?.decision || '').trim().toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return res.status(400).json({ error: { code: 'INVALID_DECISION', message: 'Decision must be APPROVED or REJECTED.' } });
    }
    const adminNote = req.body?.adminNote ? String(req.body.adminNote).trim().slice(0, 400) : null;

    try {
      const result = await withTransaction(db, async (tx) => {
        const reqRes = await tx.query(
          `SELECT * FROM email_limit_requests WHERE id = $1 FOR UPDATE;`,
          [req.params.requestId]
        );
        if (reqRes.rows.length === 0) {
          const err = new Error('Email limit request not found.');
          err.statusCode = 404;
          err.code = 'NOT_FOUND';
          throw err;
        }
        const row = reqRes.rows[0];
        if (row.status !== 'PENDING') {
          const err = new Error(`Request is already ${row.status}.`);
          err.statusCode = 409;
          err.code = 'REQUEST_ALREADY_REVIEWED';
          throw err;
        }

        const updReq = await tx.query(
          `UPDATE email_limit_requests
           SET status = $1,
               admin_note = COALESCE($2, admin_note),
               reviewed_by = $3,
               reviewed_at = now()
           WHERE id = $4
           RETURNING *;`,
          [decision, adminNote, req.user.email, row.id]
        );

        if (decision === 'APPROVED') {
          await tx.query(
            `INSERT INTO company_subscriptions (
               company_id, plan_id, status, billing_cycle, extra_emails_per_day, payment_provider, updated_at
             ) VALUES ($1, $2, 'ACTIVE', 'MONTHLY', $3, 'ADDON_TOPUP', now())
             ON CONFLICT (company_id) DO UPDATE SET
               extra_emails_per_day = company_subscriptions.extra_emails_per_day + EXCLUDED.extra_emails_per_day,
               updated_at = now();`,
            [row.company_id, row.current_plan_id || 'starter', row.requested_additional_per_day]
          );
        }

        return formatLimitRequestRow(updReq.rows[0]);
      });

      return res.status(200).json({
        data: result,
        message:
          decision === 'APPROVED'
            ? `Approved +${result.requestedAdditionalPerDay.toLocaleString('en-IN')} emails/day add-on.`
            : 'Email limit request rejected.',
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        error: { code: err.code || 'LIMIT_REQUEST_REVIEW_ERROR', message: err.message || 'Review failed.' },
      });
    }
  });

  // 3c. GET /api/v1/communications/email-settings - Read sanitized email transport configuration
  router.get('/email-settings', async (req, res) => {
    try {
      const cfg = await resolveEmailConfig(db, req.company.id);
      return res.status(200).json({
        data: await buildEmailSettingsResponse(req, cfg),
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Email settings fetch error:', err);
      return res.status(500).json({ error: { code: 'SETTINGS_FETCH_ERROR', message: 'Failed to load email settings.' } });
    }
  });

  // 3d. PUT /api/v1/communications/email-settings - Save platform-default preferences or custom SMTP/API override
  router.put('/email-settings', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const rawExisting = await getRawCompanyEmailSettings(db, companyId);
      const body = req.body || {};

      const mode =
        String(body.mode || (body.smtpPass || body.apiKey ? 'CUSTOM' : rawExisting.mode || 'PLATFORM_DEFAULT'))
          .trim()
          .toUpperCase() === 'CUSTOM'
          ? 'CUSTOM'
          : 'PLATFORM_DEFAULT';

      const nextSettings =
        mode === 'PLATFORM_DEFAULT'
          ? {
              mode: 'PLATFORM_DEFAULT',
              fromName:
                body.fromName !== undefined
                  ? sanitizeDisplayName(body.fromName)
                  : sanitizeDisplayName(rawExisting.fromName || ''),
              replyTo:
                body.replyTo !== undefined
                  ? parseSenderIdentity(body.replyTo).email || String(body.replyTo).trim()
                  : String(rawExisting.replyTo || '').trim(),
              trackOpens: body.trackOpens !== undefined ? Boolean(body.trackOpens) : rawExisting.trackOpens !== false,
              trackClicks: body.trackClicks !== undefined ? Boolean(body.trackClicks) : rawExisting.trackClicks !== false,
            }
          : (() => {
              const parsedFrom = parseSenderIdentity(
                body.fromEmail ?? rawExisting.fromEmail ?? '',
                body.fromName ?? rawExisting.fromName ?? ''
              );
              const cleanedFromEmail = parsedFrom.email || String(body.fromEmail ?? rawExisting.fromEmail ?? '').trim();
              const inferredProvider =
                cleanedFromEmail.toLowerCase().endsWith('@gmail.com') ||
                cleanedFromEmail.toLowerCase().endsWith('@googlemail.com')
                  ? 'GMAIL_SMTP'
                  : 'CUSTOM_SMTP';
              const provider = String(body.provider || rawExisting.provider || inferredProvider)
                .trim()
                .toUpperCase();
              const cleanedFromName = parsedFrom.name || sanitizeDisplayName(body.fromName ?? rawExisting.fromName ?? '');
              const rawReplyTo = body.replyTo !== undefined ? body.replyTo : (cleanedFromEmail || rawExisting.replyTo || '');
              const cleanedReplyTo = parseSenderIdentity(rawReplyTo).email || String(rawReplyTo || '').trim() || cleanedFromEmail;
              const rawSmtpUser =
                body.smtpUser !== undefined && String(body.smtpUser).trim()
                  ? body.smtpUser
                  : cleanedFromEmail || rawExisting.smtpUser || '';
              return {
                mode: 'CUSTOM',
                provider,
                fromName: cleanedFromName,
                fromEmail: cleanedFromEmail,
                replyTo: cleanedReplyTo,
                smtpHost: String(
                  body.smtpHost !== undefined && String(body.smtpHost).trim()
                    ? body.smtpHost
                    : provider === 'GMAIL_SMTP'
                    ? 'smtp.gmail.com'
                    : provider === 'BREVO'
                    ? 'smtp-relay.brevo.com'
                    : rawExisting.smtpHost || ''
                ).trim(),
                smtpPort: Number(body.smtpPort ?? (provider === 'GMAIL_SMTP' ? 465 : rawExisting.smtpPort || 587)) || 587,
                smtpSecure:
                  body.smtpSecure !== undefined
                    ? Boolean(body.smtpSecure)
                    : provider === 'GMAIL_SMTP'
                    ? true
                    : Boolean(rawExisting.smtpSecure),
                smtpUser: String(rawSmtpUser).trim(),
                // Preserve ONLY this tenant's stored credential — never copy platform env secrets
                smtpPass:
                  body.smtpPass !== undefined && String(body.smtpPass).trim() !== ''
                    ? String(body.smtpPass).trim()
                    : body.clearSmtpPass
                    ? ''
                    : String(rawExisting.smtpPass || ''),
                apiKey:
                  body.apiKey !== undefined && String(body.apiKey).trim() !== ''
                    ? String(body.apiKey).trim()
                    : body.clearApiKey
                    ? ''
                    : String(rawExisting.apiKey || ''),
                trackOpens: body.trackOpens !== undefined ? Boolean(body.trackOpens) : rawExisting.trackOpens !== false,
                trackClicks: body.trackClicks !== undefined ? Boolean(body.trackClicks) : rawExisting.trackClicks !== false,
                webhookSecret:
                  body.webhookSecret !== undefined
                    ? String(body.webhookSecret).trim()
                    : String(rawExisting.webhookSecret || ''),
              };
            })();

      await db.query(
        `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
         VALUES ($1, 'email_settings', $2, 'JSON', now())
         ON CONFLICT (company_id, setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value,
           value_type = 'JSON',
           updated_at = now();`,
        [companyId, JSON.stringify(nextSettings)]
      );

      const resolved = await resolveEmailConfig(db, companyId);
      return res.status(200).json({
        data: await buildEmailSettingsResponse(req, resolved),
        message:
          mode === 'PLATFORM_DEFAULT'
            ? 'Email sender preferences saved.'
            : 'Inbox connected for From & Reply-To delivery.',
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Email settings update error:', err);
      return res.status(500).json({ error: { code: 'SETTINGS_SAVE_ERROR', message: err.message || 'Failed to save email settings.' } });
    }
  });

  // 3d-2. DELETE /api/v1/communications/email-settings - Revert company to platform default mailer
  router.delete('/email-settings', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      await db.query(
        `DELETE FROM company_settings WHERE company_id = $1 AND setting_key = 'email_settings';`,
        [companyId]
      );
      const resolved = await resolveEmailConfig(db, companyId);
      return res.status(200).json({
        data: await buildEmailSettingsResponse(req, resolved),
        message: 'Reverted to Kanakku Pro platform default email delivery.',
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Email settings reset error:', err);
      return res.status(500).json({ error: { code: 'SETTINGS_RESET_ERROR', message: 'Failed to reset email settings.' } });
    }
  });

  // 3e. POST /api/v1/communications/email-settings/test - Verify connection & optionally send a live test email
  router.post('/email-settings/test', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const { recipientEmail } = req.body || {};

      if (recipientEmail && String(recipientEmail).trim()) {
        const cleanEmail = String(recipientEmail).trim();
        const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const dispatchNumber = `TEST-${todayStr}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const baseUrl = resolveAppBaseUrl(req);

        const result = await dispatchTrackedEmail(db, {
          companyId,
          dispatchNumber,
          recipient: cleanEmail,
          recipientName: cleanEmail.split('@')[0],
          subject: 'Kanakku Pro Email Configuration Test',
          bodyText: `Hello,\n\nThis is a test email from Kanakku Pro confirming your email transport and Open/Click tracking are working.\n\nOpen app: ${baseUrl}`,
          templateKey: 'EMAIL_CONFIG_TEST',
          sourceType: 'EMAIL_TEST',
          baseUrl,
          allowSimulatedInTest: false,
        });

        if (result.quotaExceeded) {
          return res.status(402).json({
            error: {
              code: result.quota?.code || 'PLAN_QUOTA_EXCEEDED',
              message: result.emailError,
              limit: result.quota?.limit,
              current: result.quota?.current,
              planId: result.quota?.planId,
              planName: result.quota?.planName,
            },
          });
        }

        if (!result.emailSent) {
          return res.status(400).json({
            error: {
              code: result.status || 'TEST_SEND_FAILED',
              message: result.emailError || 'Failed to send test email.',
            },
            data: result.dispatch,
          });
        }

        return res.status(200).json({
          data: result.dispatch,
          message: `Test email sent to ${cleanEmail}! Status: ${result.status}.`,
        });
      }

      const verifyRes = await verifyEmailConnection(db, companyId);
      if (!verifyRes.ok) {
        return res.status(400).json({ error: { code: 'VERIFY_FAILED', message: verifyRes.message } });
      }
      return res.status(200).json({ data: verifyRes, message: verifyRes.message });
    } catch (err) {
      console.error('[CommunicationsRoute] Email test error:', err);
      return res.status(400).json({ error: { code: 'TEST_ERROR', message: err.message || 'Verification failed.' } });
    }
  });

  // 3f. GET /api/v1/communications/whatsapp-settings - Read sanitized WhatsApp Cloud API settings
  router.get('/whatsapp-settings', async (req, res) => {
    try {
      const cfg = await resolveWhatsappConfig(db, req.company.id);
      return res.status(200).json({ data: sanitizeWhatsappConfigForClient(cfg) });
    } catch (err) {
      console.error('[CommunicationsRoute] WhatsApp settings fetch error:', err);
      return res.status(500).json({ error: { code: 'SETTINGS_FETCH_ERROR', message: 'Failed to load WhatsApp settings.' } });
    }
  });

  // 3g. PUT /api/v1/communications/whatsapp-settings - Save per-company Meta WhatsApp Cloud API credentials
  router.put('/whatsapp-settings', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const rawExisting = await getRawCompanyWhatsappSettings(db, companyId);
      const body = req.body || {};

      const requestedMode = String(
        body.mode ||
          (body.phoneNumberId || body.accessToken || rawExisting.phoneNumberId
            ? 'META_CLOUD'
            : 'WA_ME_LINK')
      )
        .trim()
        .toUpperCase();
      const mode = requestedMode === 'META_CLOUD' ? 'META_CLOUD' : 'WA_ME_LINK';

      const nextSettings = {
        mode,
        phoneNumberId:
          body.phoneNumberId !== undefined
            ? String(body.phoneNumberId || '').trim()
            : String(rawExisting.phoneNumberId || '').trim(),
        businessAccountId:
          body.businessAccountId !== undefined
            ? String(body.businessAccountId || '').trim()
            : String(rawExisting.businessAccountId || '').trim(),
        apiVersion: String(body.apiVersion || rawExisting.apiVersion || 'v21.0').trim(),
        defaultCountryCode:
          String(body.defaultCountryCode || rawExisting.defaultCountryCode || '91')
            .replace(/[^\d]/g, '')
            .slice(0, 4) || '91',
        accessToken:
          body.accessToken !== undefined && String(body.accessToken).trim() !== ''
            ? String(body.accessToken).trim()
            : body.clearAccessToken
            ? ''
            : String(rawExisting.accessToken || '').trim(),
      };

      await db.query(
        `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
         VALUES ($1, 'whatsapp_settings', $2, 'JSON', now())
         ON CONFLICT (company_id, setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value,
           value_type = 'JSON',
           updated_at = now();`,
        [companyId, JSON.stringify(nextSettings)]
      );

      const resolved = await resolveWhatsappConfig(db, companyId);
      return res.status(200).json({
        data: sanitizeWhatsappConfigForClient(resolved),
        message:
          resolved.isCloudConfigured && resolved.mode === 'META_CLOUD'
            ? 'WhatsApp Cloud API credentials saved.'
            : 'WhatsApp click-to-chat preferences saved.',
      });
    } catch (err) {
      console.error('[CommunicationsRoute] WhatsApp settings update error:', err);
      return res.status(500).json({ error: { code: 'SETTINGS_SAVE_ERROR', message: 'Failed to save WhatsApp settings.' } });
    }
  });

  // 3h. DELETE /api/v1/communications/whatsapp-settings - Reset company WhatsApp settings
  router.delete('/whatsapp-settings', requirePermission('company:manage'), async (req, res) => {
    try {
      await db.query(
        `DELETE FROM company_settings WHERE company_id = $1 AND setting_key = 'whatsapp_settings';`,
        [req.company.id]
      );
      const resolved = await resolveWhatsappConfig(db, req.company.id);
      return res.status(200).json({
        data: sanitizeWhatsappConfigForClient(resolved),
        message: 'WhatsApp settings reset to defaults.',
      });
    } catch (err) {
      console.error('[CommunicationsRoute] WhatsApp settings reset error:', err);
      return res.status(500).json({ error: { code: 'SETTINGS_RESET_ERROR', message: 'Failed to reset WhatsApp settings.' } });
    }
  });

  // 3i. POST /api/v1/communications/whatsapp-settings/test - Send test WhatsApp Cloud API message
  router.post('/whatsapp-settings/test', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const { recipientPhone } = req.body || {};
      if (!recipientPhone || !String(recipientPhone).trim()) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'recipientPhone is required.' } });
      }
      const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const dispatchNumber = `WATEST-${todayStr}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const result = await dispatchTrackedWhatsapp(db, {
        companyId,
        dispatchNumber,
        recipientPhone: String(recipientPhone).trim(),
        recipientName: 'WhatsApp Test',
        bodyText: 'Hello from Inaiya Kanakku! Your WhatsApp Cloud API integration is active.',
        templateKey: 'WHATSAPP_CONFIG_TEST',
        sourceType: 'WHATSAPP_TEST',
        allowSimulatedInTest: false,
      });

      if (!result.whatsappSent) {
        return res.status(400).json({
          error: {
            code: result.status || 'WHATSAPP_TEST_FAILED',
            message: result.whatsappError || 'Failed to send test WhatsApp message.',
          },
          data: result.dispatch,
          whatsappUrl: result.whatsappUrl,
        });
      }

      return res.status(200).json({
        data: result.dispatch,
        whatsappUrl: result.whatsappUrl,
        message: `Test WhatsApp message sent (${result.provider}).`,
      });
    } catch (err) {
      console.error('[CommunicationsRoute] WhatsApp test error:', err);
      return res.status(400).json({ error: { code: 'TEST_ERROR', message: err.message || 'WhatsApp verification failed.' } });
    }
  });

  // 4. POST /api/v1/communications/send - Send Email or WhatsApp message
  router.post('/send', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;

      const {
        channel = 'EMAIL',
        recipient,
        to = null,
        recipientName = '',
        fromEmail = null,
        fromName = '',
        cc = [],
        bcc = [],
        inReplyTo = null,
        subject = '',
        bodyText = req.body.bodyText || req.body.body || req.body.message || '',
        bodyHtml = '',
        templateKey = null,
        templateId = null,
        templateSource = null,
        resolvedSnapshot = null,
        draftId = null,
        scheduledAt = null,
        attachments = [],
        variables = {},
        moduleApiName = null,
        sourceType: rawSourceType = null,
        sourceId: rawSourceId = null,
        customerId: rawCustomerId = null,
        idempotencyKey = null,
      } = req.body;

      const normalizedContext = normalizeModuleAndSourceType(
        moduleApiName,
        rawSourceType || (req.body?.metadata?.invoiceId ? 'INVOICE' : null)
      );
      const sourceType = rawSourceType || (req.body?.metadata?.invoiceId ? 'INVOICE' : normalizedContext.sourceType !== 'GENERAL' ? normalizedContext.sourceType : null);
      const sourceId = rawSourceId || req.body?.metadata?.invoiceId || null;
      const customerId = rawCustomerId || req.body?.metadata?.customerId || null;

      // Normalize To recipients (multi-chip array or comma string)
      const rawToList = Array.isArray(to)
        ? to
        : to
          ? String(to).split(',').map((s) => s.trim()).filter(Boolean)
          : recipient
            ? String(recipient).split(',').map((s) => s.trim()).filter(Boolean)
            : [];
      const toEmails = Array.from(new Set(rawToList.map((s) => String(s || '').trim()).filter(Boolean)));
      const primaryRecipient = toEmails[0] || String(recipient || '').trim();

      const normalizeList = (v) =>
        Array.isArray(v)
          ? v.map((s) => String(s || '').trim()).filter(Boolean)
          : String(v || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
      const ccList = normalizeList(cc);
      const bccList = normalizeList(bcc);

      if (!primaryRecipient || (!bodyText && !bodyHtml && !templateKey)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Recipient and message content/template are required.' } });
      }

      if (channel === 'EMAIL') {
        for (const emailCandidate of [...toEmails, ...ccList, ...bccList]) {
          const check = validateEmailInput(emailCandidate, { required: true });
          if (!check.valid) {
            return res.status(400).json({
              error: { code: 'INVALID_EMAIL', message: `Invalid email address "${emailCandidate}": ${check.error}` },
            });
          }
        }
      }

      let parsedScheduledIso = null;
      let isFutureSchedule = false;
      if (scheduledAt) {
        const d = new Date(scheduledAt);
        if (Number.isNaN(d.getTime())) {
          return res.status(400).json({ error: { code: 'INVALID_SCHEDULE_DATE', message: 'Invalid scheduled send date/time.' } });
        }
        parsedScheduledIso = d.toISOString();
        isFutureSchedule = d.getTime() > Date.now() + 5000;
      }

      // 1. Idempotency check: Don't resend if already dispatched
      if (idempotencyKey) {
        const existingRes = await db.query(
          `SELECT * FROM message_dispatches WHERE company_id = $1 AND idempotency_key = $2;`,
          [companyId, idempotencyKey]
        );
        if (existingRes.rows.length > 0) {
          return res.status(200).json({
            data: existingRes.rows[0],
            isDuplicate: true,
            message: 'Message already dispatched idempotently.'
          });
        }
      }

      // 2. Resolve content from template if specified
      let finalSubject = subject;
      let sanitizedBodyHtml = bodyHtml ? sanitizeComposeHtml(bodyHtml) : '';
      let finalBody = bodyText || (sanitizedBodyHtml ? htmlToPlainText(sanitizedBodyHtml) : '');

      if (templateKey && !sanitizedBodyHtml && !bodyText) {
        const tmplRes = await db.query(
          `SELECT * FROM communication_templates WHERE company_id = $1 AND template_key = $2;`,
          [companyId, templateKey]
        );
        if (tmplRes.rows.length > 0) {
          const tmpl = tmplRes.rows[0];
          finalSubject = finalSubject || tmpl.subject || '';
          finalBody = finalBody || tmpl.body_content;
        }
      }

      // Merge variables {{variable_name}}
      if (variables && typeof variables === 'object') {
        for (const [k, v] of Object.entries(variables)) {
          const regex = new RegExp(`{{${k}}}`, 'g');
          if (finalSubject) finalSubject = finalSubject.replace(regex, String(v));
          if (finalBody) finalBody = finalBody.replace(regex, String(v));
          if (sanitizedBodyHtml) sanitizedBodyHtml = sanitizedBodyHtml.replace(regex, String(v));
        }
      }

      if (channel === 'EMAIL' && sanitizedBodyHtml) {
        const invalidLinks = validateComposeLinks(sanitizedBodyHtml);
        if (invalidLinks.length > 0) {
          return res.status(400).json({
            error: {
              code: 'UNSAFE_EMAIL_LINKS',
              message: `Invalid or unsafe link URL detected: ${invalidLinks[0]}`,
              invalidLinks,
            },
          });
        }
      }

      // 3. Generate dispatch sequence number
      const countRes = await db.query(`SELECT COUNT(*) FROM message_dispatches WHERE company_id = $1;`, [companyId]);
      const nextNum = parseInt(countRes.rows[0].count) + 1;
      const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const dispatchNumber = `MSG-${todayStr}-${String(nextNum).padStart(4, '0')}`;
      const baseUrl = resolveAppBaseUrl(req);

      let dispatch;
      let emailSent = false;
      let emailError = null;
      let whatsappSent = false;
      let whatsappUrl = null;
      let whatsappError = null;

      if (channel === 'EMAIL') {
        const queueOnlyFlag = Boolean(req.body.queue || req.body.status === 'QUEUED' || isFutureSchedule);
        const simFailureFlag = Boolean(req.body.simulateFailure || req.body.status === 'FAILED');
        if (!queueOnlyFlag && !simFailureFlag) {
          const emailQuota = await checkPlanQuota(db, companyId, userId, 'emails');
          if (!emailQuota.allowed) {
            return res.status(402).json({
              error: {
                code: emailQuota.code,
                message: emailQuota.message,
                limit: emailQuota.limit,
                current: emailQuota.current,
                planId: emailQuota.planId,
                planName: emailQuota.planName,
              },
            });
          }
        }

        const safeAttachments = Array.isArray(attachments) ? attachments : [];
        const attachmentsMeta = safeAttachments.map((att) => ({
          id: att.id || crypto.randomUUID(),
          name: String(att.name || att.filename || 'attachment').slice(0, 160),
          mimeType: String(att.mimeType || att.contentType || 'application/octet-stream'),
          size: Number(att.size || 0),
          url: String(att.url || ''),
          inline: Boolean(att.inline),
          isExternalLink: Boolean(att.isExternalLink),
        }));
        const outboundAttachments = queueOnlyFlag ? [] : await hydrateOutboundAttachments(safeAttachments);

        const result = await dispatchTrackedEmail(db, {
          companyId,
          dispatchNumber,
          recipient: primaryRecipient,
          toEmails,
          recipientName,
          fromEmail: fromEmail || null,
          fromName: fromName || '',
          cc: ccList,
          bcc: bccList,
          inReplyTo,
          subject: finalSubject,
          bodyText: finalBody,
          bodyHtml: sanitizedBodyHtml,
          templateKey,
          templateId,
          templateSource,
          resolvedSnapshot:
            resolvedSnapshot ||
            (templateId || templateKey
              ? {
                  templateId: templateId || null,
                  templateKey: templateKey || null,
                  templateSource: templateSource || null,
                  moduleApiName: moduleApiName || normalizedContext.moduleApiName,
                  subject: finalSubject,
                  resolvedAt: new Date().toISOString(),
                }
              : null),
          draftId: draftId || null,
          scheduledAt: parsedScheduledIso,
          attachments: outboundAttachments,
          attachmentsMeta,
          sourceType,
          sourceId,
          customerId,
          idempotencyKey,
          baseUrl,
          queueOnly: queueOnlyFlag,
          simulateFailure: simFailureFlag,
          forcedStatus: req.body.status && req.body.status !== 'DELIVERED' ? req.body.status : null,
          forcedError: req.body.errorDetails || req.body.errorMessage || null,
        });

        if (result.quotaExceeded) {
          return res.status(402).json({
            error: {
              code: result.quota?.code || 'PLAN_QUOTA_EXCEEDED',
              message: result.emailError,
              limit: result.quota?.limit,
              current: result.quota?.current,
              planId: result.quota?.planId,
              planName: result.quota?.planName,
            },
          });
        }

        dispatch = result.dispatch;
        emailSent = result.emailSent;
        emailError = result.emailError;

        if (draftId && dispatch && result.status !== 'FAILED') {
          await db
            .query(
              `UPDATE email_drafts SET status = $1, scheduled_at = $2, updated_at = now() WHERE id = $3 AND company_id = $4;`,
              [isFutureSchedule ? 'SCHEDULED' : 'SENT', parsedScheduledIso, draftId, companyId]
            )
            .catch(() => {});
        }
      } else if (channel === 'WHATSAPP') {
        const queueOnlyFlag = Boolean(req.body.queue || req.body.status === 'QUEUED');
        const simFailureFlag = Boolean(req.body.simulateFailure || req.body.status === 'FAILED');
        const result = await dispatchTrackedWhatsapp(db, {
          companyId,
          dispatchNumber,
          recipientPhone: recipient,
          recipientName,
          bodyText: finalBody,
          templateKey,
          templateName: req.body.templateName || null,
          templateParams: Array.isArray(req.body.templateParams) ? req.body.templateParams : [],
          sourceType,
          sourceId,
          customerId,
          idempotencyKey,
          queueOnly: queueOnlyFlag,
          simulateFailure: simFailureFlag,
          forcedStatus: req.body.status && req.body.status !== 'DELIVERED' ? req.body.status : null,
          forcedError: req.body.errorDetails || req.body.errorMessage || null,
        });
        dispatch = result.dispatch;
        whatsappSent = result.whatsappSent;
        whatsappUrl = result.whatsappUrl;
        whatsappError = result.whatsappError;
      } else {
        const providerMsgId = `mock_msg_${crypto.randomBytes(8).toString('hex')}`;
        const rawStatus = req.body.status || (req.body.queue ? 'QUEUED' : req.body.simulateFailure ? 'FAILED' : 'DELIVERED');
        const dispatchStatus = ALL_DISPATCH_STATUSES.includes(rawStatus) ? rawStatus : 'DELIVERED';
        const errorDetails = req.body.errorDetails || req.body.errorMessage || (dispatchStatus === 'FAILED' ? 'Simulated gateway delivery failure' : null);

        const insertRes = await db.query(
          `INSERT INTO message_dispatches (
            company_id, dispatch_number, channel, recipient, recipient_name,
            subject, body_text, template_key, source_type, source_id,
            status, provider_message_id, idempotency_key, error_details
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          RETURNING *;`,
          [
            companyId,
            dispatchNumber,
            channel,
            recipient.trim(),
            recipientName.trim(),
            finalSubject || null,
            finalBody,
            templateKey || null,
            sourceType || null,
            sourceId || null,
            dispatchStatus,
            providerMsgId,
            idempotencyKey || null,
            errorDetails,
          ]
        );
        dispatch = insertRes.rows[0];
      }

      // 5. Emit audit event
      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'communication.sent', 'message', $3, $4);`,
        [
          companyId,
          userId,
          dispatch.id,
          JSON.stringify({ dispatchNumber, channel, recipient, templateKey, status: dispatch.status }),
        ]
      );

      return res.status(201).json({
        data: dispatch,
        emailSent,
        emailError,
        whatsappSent,
        whatsappUrl,
        whatsappError,
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Send error:', err);
      return res.status(500).json({ error: { code: 'SEND_ERROR', message: err.message || 'Failed to dispatch message.' } });
    }
  });

  // Helper: Re-dispatch or process queued/failed items uniformly
  async function reprocessDispatchItems({ companyId, userId, items, auditAction, idPrefix, baseUrl }) {
    const processed = [];
    for (const item of items) {
      let updated;
      if (item.channel === 'EMAIL') {
        const resDispatch = await dispatchTrackedEmail(db, {
          companyId,
          dispatchNumber: item.dispatch_number,
          recipient: item.recipient,
          recipientName: item.recipient_name || '',
          subject: item.subject || '',
          bodyText: item.body_text || '',
          bodyHtml: item.body_html || '',
          templateKey: item.template_key,
          sourceType: item.source_type,
          sourceId: item.source_id,
          baseUrl,
          existingDispatchId: item.id,
          providerIdPrefix: idPrefix || 'sim_msg',
        });
        updated = resDispatch.dispatch;
      } else if (item.channel === 'WHATSAPP') {
        const resDispatch = await dispatchTrackedWhatsapp(db, {
          companyId,
          dispatchNumber: item.dispatch_number,
          recipientPhone: item.recipient,
          recipientName: item.recipient_name || '',
          bodyText: item.body_text || '',
          templateKey: item.template_key,
          sourceType: item.source_type,
          sourceId: item.source_id,
          existingDispatchId: item.id,
          providerIdPrefix: idPrefix || 'sim_wa',
        });
        updated = resDispatch.dispatch;
      } else {
        const nextProvId = item.provider_message_id || `${idPrefix}_${crypto.randomBytes(8).toString('hex')}`;
        const updRes = await db.query(
          `UPDATE message_dispatches
           SET status = 'DELIVERED',
               error_details = NULL,
               bounce_type = NULL,
               bounce_reason = NULL,
               delivered_at = COALESCE(delivered_at, now()),
               provider_message_id = $1
           WHERE company_id = $2 AND id = $3
           RETURNING *;`,
          [nextProvId, companyId, item.id]
        );
        updated = updRes.rows[0];
      }
      if (updated) {
        processed.push(updated);
        await db.query(
          `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
           VALUES ($1, $2, $3, 'message', $4, $5);`,
          [
            companyId,
            userId,
            auditAction,
            updated.id,
            JSON.stringify({
              dispatchNumber: updated.dispatch_number,
              channel: updated.channel,
              recipient: updated.recipient,
              fromStatus: item.status,
              toStatus: updated.status,
            }),
          ]
        );
      }
    }
    return processed;
  }

  // 5. POST /api/v1/communications/queue/process - Process queued messages
  router.post('/queue/process', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { dispatchIds, limit = 100 } = req.body || {};

      let query = `
        SELECT * FROM message_dispatches
        WHERE company_id = $1 AND status = 'QUEUED'
      `;
      const params = [companyId];

      if (Array.isArray(dispatchIds) && dispatchIds.length > 0) {
        query += ` AND id = ANY($2::uuid[])`;
        params.push(dispatchIds);
      }

      query += ` ORDER BY created_at ASC LIMIT $${params.length + 1};`;
      params.push(parseInt(limit));

      const queuedRes = await db.query(query, params);
      if (queuedRes.rows.length === 0) {
        return res.status(200).json({
          data: { processedCount: 0, dispatches: [] },
          message: 'No queued messages found to process.'
        });
      }

      const processed = await reprocessDispatchItems({
        companyId,
        userId,
        items: queuedRes.rows,
        auditAction: 'communication.processed',
        idPrefix: 'proc_msg',
        baseUrl: resolveAppBaseUrl(req),
      });

      return res.status(200).json({
        data: {
          processedCount: processed.length,
          dispatches: processed,
        },
        message: `Successfully processed ${processed.length} queued message(s).`
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Queue process error:', err);
      return res.status(500).json({ error: { code: 'QUEUE_PROCESS_ERROR', message: err.message || 'Failed to process queue.' } });
    }
  });

  // 6. POST /api/v1/communications/queue/retry-failed - Retry failed or bounced/queued dispatches
  router.post('/queue/retry-failed', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { dispatchIds, includeQueued = true, limit = 100 } = req.body || {};

      const retryStatuses = includeQueued
        ? "('FAILED', 'SOFT_BOUNCED', 'HARD_BOUNCED', 'BOUNCED', 'QUEUED')"
        : "('FAILED', 'SOFT_BOUNCED', 'HARD_BOUNCED', 'BOUNCED')";
      let query = `SELECT * FROM message_dispatches WHERE company_id = $1 AND status IN ${retryStatuses}`;
      const params = [companyId];

      if (Array.isArray(dispatchIds) && dispatchIds.length > 0) {
        query += ` AND id = ANY($2::uuid[])`;
        params.push(dispatchIds);
      }

      query += ` ORDER BY created_at ASC LIMIT $${params.length + 1};`;
      params.push(parseInt(limit));

      const itemsRes = await db.query(query, params);
      if (itemsRes.rows.length === 0) {
        return res.status(200).json({
          data: { retriedCount: 0, dispatches: [] },
          message: 'No failed or pending messages found to retry.'
        });
      }

      const retried = await reprocessDispatchItems({
        companyId,
        userId,
        items: itemsRes.rows,
        auditAction: 'communication.retried',
        idPrefix: 'retry_msg',
        baseUrl: resolveAppBaseUrl(req),
      });

      return res.status(200).json({
        data: {
          retriedCount: retried.length,
          dispatches: retried,
        },
        message: `Successfully retried ${retried.length} message(s).`
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Queue retry error:', err);
      return res.status(500).json({ error: { code: 'QUEUE_RETRY_ERROR', message: err.message || 'Failed to retry messages.' } });
    }
  });

  // 7. POST /api/v1/communications/dispatches/:id/retry - Retry single dispatch
  router.post('/dispatches/:id/retry', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { id } = req.params;

      const checkRes = await db.query(
        `SELECT * FROM message_dispatches WHERE company_id = $1 AND id = $2;`,
        [companyId, id]
      );

      if (checkRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Message dispatch not found.' } });
      }

      const [updated] = await reprocessDispatchItems({
        companyId,
        userId,
        items: checkRes.rows,
        auditAction: 'communication.retried',
        idPrefix: 'retry_msg',
        baseUrl: resolveAppBaseUrl(req),
      });

      return res.status(200).json({
        data: updated,
        message: `Dispatch #${updated.dispatch_number} retried (status: ${updated.status}).`
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Dispatch retry error:', err);
      return res.status(500).json({ error: { code: 'RETRY_ERROR', message: err.message || 'Failed to retry dispatch.' } });
    }
  });

  // 8. POST /api/v1/communications/dispatches/:id/process - Process single queued dispatch
  router.post('/dispatches/:id/process', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { id } = req.params;

      const checkRes = await db.query(
        `SELECT * FROM message_dispatches WHERE company_id = $1 AND id = $2;`,
        [companyId, id]
      );

      if (checkRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Message dispatch not found.' } });
      }

      const [updated] = await reprocessDispatchItems({
        companyId,
        userId,
        items: checkRes.rows,
        auditAction: 'communication.processed',
        idPrefix: 'proc_msg',
        baseUrl: resolveAppBaseUrl(req),
      });

      return res.status(200).json({
        data: updated,
        message: `Dispatch #${updated.dispatch_number} processed from queue.`
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Dispatch process error:', err);
      return res.status(500).json({ error: { code: 'PROCESS_ERROR', message: err.message || 'Failed to process dispatch from queue.' } });
    }
  });

  // 9. PATCH /api/v1/communications/dispatches/:id/status - Update dispatch status
  router.patch('/dispatches/:id/status', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { id } = req.params;
      const { status, errorDetails } = req.body;

      if (!status || !ALL_DISPATCH_STATUSES.includes(status)) {
        return res.status(400).json({ error: { code: 'INVALID_STATUS', message: `Status must be one of: ${ALL_DISPATCH_STATUSES.join(', ')}` } });
      }

      const updateRes = await db.query(
        `UPDATE message_dispatches
         SET status = $1,
             error_details = CASE WHEN $1 IN ('FAILED', 'SOFT_BOUNCED', 'HARD_BOUNCED', 'BOUNCED') THEN COALESCE($2, error_details, 'Marked as failed') ELSE NULL END
         WHERE company_id = $3 AND id = $4
         RETURNING *;`,
        [status, errorDetails || null, companyId, id]
      );

      if (updateRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Message dispatch not found.' } });
      }

      const updated = updateRes.rows[0];

      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'communication.status_updated', 'message', $3, $4);`,
        [
          companyId,
          userId,
          updated.id,
          JSON.stringify({ dispatchNumber: updated.dispatch_number, status }),
        ]
      );

      return res.status(200).json({ data: updated });
    } catch (err) {
      console.error('[CommunicationsRoute] Status update error:', err);
      return res.status(500).json({ error: { code: 'STATUS_UPDATE_ERROR', message: err.message || 'Failed to update status.' } });
    }
  });

  // 10. DELETE /api/v1/communications/dispatches/:id - Delete dispatch log
  router.delete('/dispatches/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `DELETE FROM message_dispatches WHERE company_id = $1 AND id = $2 RETURNING id;`,
        [companyId, id]
      );

      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Message dispatch not found.' } });
      }

      return res.status(200).json({
        data: { message: 'Message log deleted successfully.' }
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Delete error:', err);
      return res.status(500).json({ error: { code: 'DELETE_ERROR', message: 'Failed to delete message dispatch.' } });
    }
  });

  // DELETE /api/v1/communications/templates/:id - Delete message template
  router.delete('/templates/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `DELETE FROM communication_templates WHERE company_id = $1 AND id = $2 RETURNING id, template_name;`,
        [companyId, id]
      );

      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Template not found.' } });
      }

      return res.status(200).json({
        data: { message: `Template '${delRes.rows[0].template_name}' deleted successfully.` }
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Template delete error:', err);
      return res.status(500).json({ error: { code: 'TEMPLATE_DELETE_ERROR', message: 'Failed to delete template.' } });
    }
  });

  // 12. GET /api/v1/communications/outbox - View tenant outbox event backlog & dead letters
  router.get('/outbox', async (req, res) => {
    try {
      const companyId = req.company.id;
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '30', 10)));
      const status = req.query.status ? String(req.query.status).toUpperCase() : null;

      const listRes = await db.query(
        `SELECT id, aggregate_type, aggregate_id, event_type, payload, status, attempts, max_attempts,
                next_attempt_at, last_error, processed_at, created_at
         FROM outbox_events
         WHERE company_id = $1
           ${status ? 'AND status = $3' : ''}
         ORDER BY created_at DESC
         LIMIT $2;`,
        status ? [companyId, limit, status] : [companyId, limit]
      );

      const summaryRes = await db.query(
        `SELECT status, COUNT(*)::int AS count
         FROM outbox_events
         WHERE company_id = $1
         GROUP BY status;`,
        [companyId]
      );

      return res.status(200).json({
        data: {
          events: listRes.rows,
          summary: summaryRes.rows,
        },
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Outbox list error:', err);
      return res.status(500).json({ error: { code: 'OUTBOX_LIST_ERROR', message: 'Failed to inspect outbox events.' } });
    }
  });

  // 13. POST /api/v1/communications/outbox/process - Trigger an immediate outbox relay batch
  router.post('/outbox/process', async (req, res) => {
    try {
      const batchSize = Math.min(50, Math.max(1, parseInt(req.body?.batchSize || '20', 10)));
      const result = await processPendingOutboxEvents(db, { batchSize });
      return res.status(200).json({ data: result });
    } catch (err) {
      console.error('[CommunicationsRoute] Outbox process error:', err);
      return res.status(500).json({ error: { code: 'OUTBOX_PROCESS_ERROR', message: 'Failed to process outbox events.' } });
    }
  });

  // 14. GET /api/v1/communications/compose/context - Load sender accounts, templates, merge fields, recipients & drafts
  router.get('/compose/context', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const moduleApiName = req.query.moduleApiName ? String(req.query.moduleApiName).trim() : 'general';
      const sourceType = req.query.sourceType ? String(req.query.sourceType).trim().toUpperCase() : 'GENERAL';
      const sourceId = req.query.sourceId ? String(req.query.sourceId).trim() : null;
      const baseUrl = resolveAppBaseUrl(req);

      await ensureDefaultEmailTemplates(db, companyId);
      const data = await getComposeContext(db, {
        companyId,
        userId,
        moduleApiName,
        sourceType,
        sourceId,
        baseUrl,
      });
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[CommunicationsRoute] Compose context error:', err);
      return res.status(500).json({ error: { code: 'COMPOSE_CONTEXT_ERROR', message: 'Failed to load email compose context.' } });
    }
  });

  // 15. POST /api/v1/communications/compose/resolve-template - Resolve merge placeholders for selected template & record
  router.post('/compose/resolve-template', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const {
        templateId = null,
        templateSource = null,
        templateKey = null,
        subject: rawSubject = '',
        bodyHtml: rawBodyHtml = '',
        moduleApiName = 'general',
        sourceType = 'GENERAL',
        sourceId = null,
      } = req.body || {};

      await ensureDefaultEmailTemplates(db, companyId);

      let tplSubject = String(rawSubject || '');
      let tplHtml = String(rawBodyHtml || '');
      let resolvedTemplateMeta = null;

      if (templateId || templateKey) {
        const templates = await listContextualEmailTemplates(db, companyId, moduleApiName || 'general');
        const matched = templates.find(
          (t) =>
            (templateId && t.id === templateId) ||
            (templateKey && t.templateKey && t.templateKey === templateKey)
        );
        if (!matched) {
          return res.status(404).json({ error: { code: 'TEMPLATE_NOT_FOUND', message: 'Email template not found.' } });
        }
        tplSubject = matched.subject || '';
        tplHtml = matched.bodyHtml || '';
        resolvedTemplateMeta = {
          id: matched.id,
          name: matched.name,
          templateKey: matched.templateKey || null,
          source: templateSource || matched.source || 'communication_templates',
          moduleApiName: matched.moduleApiName || moduleApiName || 'general',
        };
      }

      const baseUrl = resolveAppBaseUrl(req);
      const ctx = await buildMergeContextForRecord(db, {
        companyId,
        userId,
        moduleApiName,
        sourceType,
        sourceId,
        baseUrl,
      });

      const rendered = renderComposeTemplate({
        subject: tplSubject,
        bodyHtml: tplHtml,
        mergeMap: ctx.mergeMap,
      });

      return res.status(200).json({
        data: {
          ...rendered,
          recipientEmail: ctx.recipientEmail,
          recipientName: ctx.recipientName,
          recordLabel: ctx.recordLabel,
          templateMeta: resolvedTemplateMeta,
        },
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Resolve template error:', err);
      return res.status(500).json({ error: { code: 'TEMPLATE_RESOLVE_ERROR', message: 'Failed to resolve template merge fields.' } });
    }
  });

  // 16. POST /api/v1/communications/attachments - Persist attachment / inline image to Cloudflare R2
  router.post('/attachments', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { fileName, mimeType, size, dataUrl, inline = false } = req.body || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Attachment file payload is required.' } });
      }
      const saved = await storeEmailAttachmentAsset({
        companyId,
        fileName,
        mimeType,
        size,
        dataUrl,
        inline: Boolean(inline),
      });
      return res.status(201).json({ data: saved });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        error: { code: err.code || 'ATTACHMENT_UPLOAD_ERROR', message: err.message || 'Failed to upload attachment.' },
      });
    }
  });

  // 17. Email Drafts CRUD (GET / POST / PATCH / DELETE /api/v1/communications/drafts)
  router.get('/drafts', async (req, res) => {
    try {
      const companyId = req.company.id;
      const status = req.query.status ? String(req.query.status).trim().toUpperCase() : 'DRAFT';
      const sourceType = req.query.sourceType ? String(req.query.sourceType).trim().toUpperCase() : null;
      const sourceId = req.query.sourceId ? String(req.query.sourceId).trim() : null;

      const params = [companyId];
      const conds = ['company_id = $1'];
      if (status !== 'ALL') {
        params.push(status);
        conds.push(`status = $${params.length}`);
      }
      if (sourceType) {
        params.push(sourceType);
        conds.push(`source_type = $${params.length}`);
      }
      if (sourceId) {
        params.push(sourceId);
        conds.push(`source_id = $${params.length}`);
      }

      const r = await db.query(
        `SELECT * FROM email_drafts WHERE ${conds.join(' AND ')} ORDER BY updated_at DESC LIMIT 30;`,
        params
      );
      return res.status(200).json({ data: r.rows });
    } catch (err) {
      console.error('[CommunicationsRoute] List drafts error:', err);
      return res.status(500).json({ error: { code: 'DRAFTS_LIST_ERROR', message: 'Failed to list email drafts.' } });
    }
  });

  router.post('/drafts', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const b = req.body || {};
      const toList = Array.isArray(b.toEmails) ? b.toEmails : [];
      const ccList = Array.isArray(b.ccEmails) ? b.ccEmails : [];
      const bccList = Array.isArray(b.bccEmails) ? b.bccEmails : [];
      const sanitizedHtml = b.bodyHtml ? sanitizeComposeHtml(b.bodyHtml) : '';
      const attachmentsJson = Array.isArray(b.attachments) ? b.attachments : [];

      const ins = await db.query(
        `INSERT INTO email_drafts (
          company_id, user_id, module_api_name, source_type, source_id,
          from_email, to_emails, cc_emails, bcc_emails, subject, body_html, body_text,
          template_id, template_source, attachments, status, scheduled_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12,$13,$14,$15::jsonb,'DRAFT',$16)
        RETURNING *;`,
        [
          companyId,
          userId,
          b.moduleApiName || 'general',
          b.sourceType ? String(b.sourceType).toUpperCase() : null,
          b.sourceId ? String(b.sourceId) : null,
          b.fromEmail || null,
          JSON.stringify(toList),
          JSON.stringify(ccList),
          JSON.stringify(bccList),
          String(b.subject || ''),
          sanitizedHtml,
          String(b.bodyText || htmlToPlainText(sanitizedHtml)),
          b.templateId || null,
          b.templateSource || null,
          JSON.stringify(attachmentsJson),
          b.scheduledAt || null,
        ]
      );
      return res.status(201).json({ data: ins.rows[0] });
    } catch (err) {
      console.error('[CommunicationsRoute] Create draft error:', err);
      return res.status(500).json({ error: { code: 'DRAFT_SAVE_ERROR', message: 'Failed to save draft.' } });
    }
  });

  router.patch('/drafts/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const b = req.body || {};
      const sanitizedHtml = b.bodyHtml !== undefined ? sanitizeComposeHtml(b.bodyHtml) : undefined;
      const upd = await db.query(
        `UPDATE email_drafts
         SET module_api_name = COALESCE($1, module_api_name),
             source_type = COALESCE($2, source_type),
             source_id = COALESCE($3, source_id),
             from_email = COALESCE($4, from_email),
             to_emails = COALESCE($5::jsonb, to_emails),
             cc_emails = COALESCE($6::jsonb, cc_emails),
             bcc_emails = COALESCE($7::jsonb, bcc_emails),
             subject = COALESCE($8, subject),
             body_html = COALESCE($9, body_html),
             body_text = COALESCE($10, body_text),
             template_id = COALESCE($11, template_id),
             template_source = COALESCE($12, template_source),
             attachments = COALESCE($13::jsonb, attachments),
             scheduled_at = $14,
             updated_at = now()
         WHERE id = $15 AND company_id = $16
         RETURNING *;`,
        [
          b.moduleApiName ?? null,
          b.sourceType ? String(b.sourceType).toUpperCase() : null,
          b.sourceId !== undefined ? (b.sourceId ? String(b.sourceId) : null) : null,
          b.fromEmail ?? null,
          Array.isArray(b.toEmails) ? JSON.stringify(b.toEmails) : null,
          Array.isArray(b.ccEmails) ? JSON.stringify(b.ccEmails) : null,
          Array.isArray(b.bccEmails) ? JSON.stringify(b.bccEmails) : null,
          b.subject !== undefined ? String(b.subject) : null,
          sanitizedHtml !== undefined ? sanitizedHtml : null,
          b.bodyText !== undefined ? String(b.bodyText) : sanitizedHtml !== undefined ? htmlToPlainText(sanitizedHtml) : null,
          b.templateId ?? null,
          b.templateSource ?? null,
          Array.isArray(b.attachments) ? JSON.stringify(b.attachments) : null,
          b.scheduledAt || null,
          id,
          companyId,
        ]
      );
      if (upd.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Draft not found.' } });
      }
      return res.status(200).json({ data: upd.rows[0] });
    } catch (err) {
      console.error('[CommunicationsRoute] Update draft error:', err);
      return res.status(500).json({ error: { code: 'DRAFT_UPDATE_ERROR', message: 'Failed to update draft.' } });
    }
  });

  router.delete('/drafts/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const del = await db.query(
        `DELETE FROM email_drafts WHERE id = $1 AND company_id = $2 RETURNING id;`,
        [id, companyId]
      );
      if (del.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Draft not found.' } });
      }
      return res.status(200).json({ deleted: true, id: del.rows[0].id });
    } catch (err) {
      console.error('[CommunicationsRoute] Delete draft error:', err);
      return res.status(500).json({ error: { code: 'DRAFT_DELETE_ERROR', message: 'Failed to delete draft.' } });
    }
  });

  return router;
}

export function createNotificationsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // Helper: sync usage thresholds (80/90/95/100%) and due reminders
  async function syncCompanyAlerts(companyId, userId) {
    await purgeExpiredNotifications(db, { retentionDays: DEFAULT_NOTIFICATION_RETENTION_DAYS });
    const [usageResult] = await Promise.all([
      syncUsageThresholdNotifications(db, { companyId, userId }),
      syncDueRecordReminders(db, { companyId }),
    ]);
    return usageResult;
  }

  // 1. GET /api/v1/notifications - List user's notifications, unread/read counts, and usage threshold summary
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const categoryFilter = req.query.category ? String(req.query.category).trim().toUpperCase() : null;
      const readStatusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : 'ALL';

      const usageResult = await syncCompanyAlerts(companyId, userId);

      const listParams = [companyId, userId];
      const conds = ['n.company_id = $1', '(n.user_id = $2 OR n.user_id IS NULL)'];
      if (categoryFilter && categoryFilter !== 'ALL') {
        listParams.push(categoryFilter);
        conds.push(`n.category = $${listParams.length}`);
      }
      if (readStatusFilter === 'UNREAD') {
        conds.push('n.is_read = false');
      } else if (readStatusFilter === 'READ') {
        conds.push('n.is_read = true');
      }

      const [listRes, countsRes, dueRemRes] = await Promise.all([
        db.query(
          `SELECT n.*,
                  COALESCE(n.action_url, n.link_url) AS action_url,
                  n.category AS type,
                  COALESCE(n.notified_at, n.created_at) AS notified_at,
                  rr.recurrence_rule AS reminder_recurrence_rule,
                  rr.remind_at AS reminder_remind_at,
                  rr.status AS reminder_status
           FROM in_app_notifications n
           LEFT JOIN record_reminders rr ON rr.id = n.reminder_id AND rr.company_id = n.company_id
           WHERE ${conds.join(' AND ')}
           ORDER BY COALESCE(n.notified_at, n.created_at) DESC
           LIMIT 60;`,
          listParams
        ),
        db.query(
          `SELECT
             COUNT(*) FILTER (WHERE is_read = false) AS unread_count,
             COUNT(*) FILTER (WHERE is_read = true) AS read_count
           FROM in_app_notifications
           WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL);`,
          [companyId, userId]
        ),
        db
          .query(
            `SELECT COUNT(*) FROM record_reminders
             WHERE company_id = $1 AND status = 'TRIGGERED';`,
            [companyId]
          )
          .catch(() => ({ rows: [{ count: '0' }] })),
      ]);

      return res.status(200).json({
        data: {
          notifications: listRes.rows,
          unreadCount: parseInt(countsRes.rows[0]?.unread_count || '0', 10),
          readCount: parseInt(countsRes.rows[0]?.read_count || '0', 10),
          dueRemindersCount: parseInt(dueRemRes.rows[0].count || '0', 10),
          retentionDays: DEFAULT_NOTIFICATION_RETENTION_DAYS,
          usageSummary: usageResult?.usageSummary || [],
        },
      });
    } catch (err) {
      console.error('[NotificationsRoute] Fetch error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_FETCH_ERROR', message: 'Failed to fetch notifications.' } });
    }
  });

  // 1b. POST /api/v1/notifications/check-usage - Explicitly evaluate 80/90/95/100% thresholds & due reminders
  router.post('/check-usage', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const usageResult = await syncUsageThresholdNotifications(db, { companyId, userId });
      const triggeredReminders = await syncDueRecordReminders(db, { companyId });
      return res.status(200).json({
        data: {
          usageSummary: usageResult.usageSummary,
          insertedAlerts: usageResult.insertedAlerts,
          triggeredReminders,
        },
      });
    } catch (err) {
      console.error('[NotificationsRoute] Check usage error:', err);
      return res.status(500).json({ error: { code: 'USAGE_CHECK_ERROR', message: 'Failed to evaluate usage alerts.' } });
    }
  });

  // 1c. GET /api/v1/notifications/record-fields - Available merge fields & live sample values for a record
  router.get('/record-fields', async (req, res) => {
    try {
      const companyId = req.company.id;
      const sourceType = String(req.query.sourceType || 'GENERAL').trim().toUpperCase();
      const sourceId = req.query.sourceId ? String(req.query.sourceId).trim() : null;
      const moduleId = req.query.moduleId ? String(req.query.moduleId).trim() : null;

      const data = await getRecordFieldsAndValues(db, { companyId, sourceType, sourceId, moduleId });
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[NotificationsRoute] Record fields error:', err);
      return res.status(500).json({ error: { code: 'RECORD_FIELDS_ERROR', message: 'Failed to load record fields.' } });
    }
  });

  // 1d. GET /api/v1/notifications/records-search - Search records by sourceType for picking a reminder target
  router.get('/records-search', async (req, res) => {
    try {
      const companyId = req.company.id;
      const sourceType = String(req.query.sourceType || 'INVOICE').trim().toUpperCase();
      const q = String(req.query.q || '').trim().toLowerCase();
      const moduleId = req.query.moduleId ? String(req.query.moduleId).trim() : null;
      const likeQ = `%${q}%`;

      if (sourceType === 'INVOICE') {
        const r = await db.query(
          `SELECT id, invoice_number AS primary_label, customer_name AS secondary_label, grand_total, status
           FROM invoices
           WHERE company_id = $1 AND deleted_at IS NULL
             AND ($2 = '%%' OR LOWER(invoice_number) LIKE $2 OR LOWER(customer_name) LIKE $2)
           ORDER BY created_at DESC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: `${x.primary_label} · ${x.secondary_label} (₹${Number(x.grand_total || 0).toLocaleString('en-IN')})`,
            status: x.status,
          })),
        });
      }
      if (sourceType === 'CUSTOMER') {
        const r = await db.query(
          `SELECT id, display_name AS primary_label, COALESCE(phone, email, customer_code, '') AS secondary_label
           FROM customers
           WHERE company_id = $1 AND ($2 = '%%' OR LOWER(display_name) LIKE $2 OR LOWER(COALESCE(phone, '')) LIKE $2)
           ORDER BY display_name ASC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: x.secondary_label ? `${x.primary_label} (${x.secondary_label})` : x.primary_label,
          })),
        });
      }
      if (sourceType === 'VENDOR') {
        const r = await db.query(
          `SELECT id, display_name AS primary_label, COALESCE(phone, email, vendor_code, '') AS secondary_label
           FROM vendors
           WHERE company_id = $1 AND ($2 = '%%' OR LOWER(display_name) LIKE $2)
           ORDER BY display_name ASC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: x.secondary_label ? `${x.primary_label} (${x.secondary_label})` : x.primary_label,
          })),
        });
      }
      if (sourceType === 'QUOTATION') {
        const r = await db.query(
          `SELECT id, quotation_number AS primary_label, customer_name AS secondary_label, grand_total
           FROM quotations
           WHERE company_id = $1 AND ($2 = '%%' OR LOWER(quotation_number) LIKE $2 OR LOWER(customer_name) LIKE $2)
           ORDER BY created_at DESC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: `${x.primary_label} · ${x.secondary_label}`,
          })),
        });
      }
      if (sourceType === 'ORDER') {
        const r = await db.query(
          `SELECT id, order_number AS primary_label, customer_name AS secondary_label
           FROM orders
           WHERE company_id = $1 AND ($2 = '%%' OR LOWER(order_number) LIKE $2 OR LOWER(customer_name) LIKE $2)
           ORDER BY created_at DESC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: `${x.primary_label} · ${x.secondary_label}`,
          })),
        });
      }
      if (sourceType === 'PAYMENT') {
        const r = await db.query(
          `SELECT id, payment_number AS primary_label, customer_name AS secondary_label, amount
           FROM payments
           WHERE company_id = $1 AND ($2 = '%%' OR LOWER(payment_number) LIKE $2 OR LOWER(customer_name) LIKE $2)
           ORDER BY created_at DESC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: `${x.primary_label} · ${x.secondary_label} (₹${Number(x.amount || 0).toLocaleString('en-IN')})`,
          })),
        });
      }
      if (sourceType === 'PRODUCT') {
        const r = await db.query(
          `SELECT id, name AS primary_label, COALESCE(sku, '') AS secondary_label
           FROM products
           WHERE company_id = $1 AND ($2 = '%%' OR LOWER(name) LIKE $2 OR LOWER(COALESCE(sku, '')) LIKE $2)
           ORDER BY name ASC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: x.secondary_label ? `${x.primary_label} (${x.secondary_label})` : x.primary_label,
          })),
        });
      }
      if (sourceType === 'EXPENSE') {
        const r = await db.query(
          `SELECT id, expense_number AS primary_label, COALESCE(category_name, vendor_name, '') AS secondary_label, total_amount
           FROM expenses
           WHERE company_id = $1 AND deleted_at IS NULL
             AND ($2 = '%%' OR LOWER(expense_number) LIKE $2 OR LOWER(COALESCE(category_name, '')) LIKE $2 OR LOWER(COALESCE(vendor_name, '')) LIKE $2)
           ORDER BY created_at DESC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: `${x.primary_label} · ${x.secondary_label} (₹${Number(x.total_amount || 0).toLocaleString('en-IN')})`,
          })),
        });
      }
      if (sourceType === 'TASK') {
        const r = await db.query(
          `SELECT id, title AS primary_label, COALESCE(priority, status, '') AS secondary_label
           FROM tasks
           WHERE company_id = $1 AND deleted_at IS NULL
             AND ($2 = '%%' OR LOWER(title) LIKE $2)
           ORDER BY created_at DESC LIMIT 20;`,
          [companyId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            label: x.secondary_label ? `${x.primary_label} (${x.secondary_label})` : x.primary_label,
          })),
        });
      }
      if (sourceType === 'CUSTOM_RECORD') {
        const r = await db.query(
          `SELECT cr.id, cr.module_id, cr.record_number, cm.label_singular, cr.data
           FROM custom_records cr
           LEFT JOIN custom_modules cm ON cm.id = cr.module_id
           WHERE cr.company_id = $1 AND cr.deleted_at IS NULL
             AND ($2::text IS NULL OR cr.module_id::text = $2)
             AND ($3 = '%%' OR LOWER(COALESCE(cr.record_number, '')) LIKE $3 OR LOWER(COALESCE(cr.data::text, '')) LIKE $3)
           ORDER BY cr.created_at DESC LIMIT 20;`,
          [companyId, moduleId, likeQ]
        );
        return res.status(200).json({
          data: r.rows.map((x) => ({
            id: x.id,
            moduleId: x.module_id,
            label: `${x.label_singular || 'Record'} ${x.record_number || x.id.slice(0, 6)}`,
          })),
        });
      }

      return res.status(200).json({ data: [] });
    } catch (err) {
      console.error('[NotificationsRoute] Records search error:', err);
      return res.status(500).json({ error: { code: 'RECORDS_SEARCH_ERROR', message: 'Failed to search records.' } });
    }
  });

  // 1e. GET /api/v1/notifications/reminders - List custom record reminders (syncing due alerts first)
  router.get('/reminders', async (req, res) => {
    try {
      const companyId = req.company.id;
      await syncDueRecordReminders(db, { companyId });

      const sourceType = req.query.sourceType ? String(req.query.sourceType).trim().toUpperCase() : null;
      const sourceId = req.query.sourceId ? String(req.query.sourceId).trim() : null;
      const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : null;

      const params = [companyId];
      const conds = ['company_id = $1'];
      if (sourceType) {
        params.push(sourceType);
        conds.push(`source_type = $${params.length}`);
      }
      if (sourceId) {
        params.push(sourceId);
        conds.push(`source_id = $${params.length}`);
      }
      if (statusFilter && statusFilter !== 'ALL') {
        params.push(statusFilter);
        conds.push(`status = $${params.length}`);
      }

      const r = await db.query(
        `SELECT *,
                CASE status WHEN 'TRIGGERED' THEN 0 WHEN 'PENDING' THEN 1 WHEN 'COMPLETED' THEN 2 ELSE 3 END AS sort_rank
         FROM record_reminders
         WHERE ${conds.join(' AND ')}
         ORDER BY sort_rank ASC, remind_at ASC, created_at DESC
         LIMIT 100;`,
        params
      );
      return res.status(200).json({ data: r.rows });
    } catch (err) {
      console.error('[NotificationsRoute] List reminders error:', err);
      return res.status(500).json({ error: { code: 'REMINDERS_FETCH_ERROR', message: 'Failed to fetch reminders.' } });
    }
  });

  // 1f. POST /api/v1/notifications/reminders - Create single or batch custom/general/recurring reminders
  router.post('/reminders', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const body = req.body || {};

      const title = String(body.title || '').trim() || 'Follow-up Reminder';
      const messageTemplate = String(body.messageTemplate || body.message || '').trim();
      if (!messageTemplate) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Reminder message text is required.' },
        });
      }

      const recurrenceRule = normalizeRecurrenceRule(body.recurrenceRule || body.recurrence_rule || 'NONE');
      if (!recurrenceRule) {
        return res.status(400).json({
          error: {
            code: 'INVALID_RECURRENCE_RULE',
            message: 'Recurrence must be one of NONE, DAILY, WEEKLY, MONTHLY, or YEARLY.',
          },
        });
      }

      const remindAtDate = body.remindAt ? new Date(body.remindAt) : new Date();
      if (Number.isNaN(remindAtDate.getTime())) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Invalid reminder date/time.' },
        });
      }

      const notifyEmail = Boolean(body.notifyEmail);
      const notifyEmailTo = body.notifyEmailTo ? String(body.notifyEmailTo).trim() : null;

      const rawTargets =
        Array.isArray(body.targets) && body.targets.length > 0
          ? body.targets
          : [
              {
                sourceType: body.sourceType || 'GENERAL',
                sourceId: body.sourceId || null,
                moduleId: body.moduleId || null,
                recordLabel: body.recordLabel || null,
                recordFields: body.recordFields || null,
              },
            ];

      const createdReminders = [];
      let triggeredNow = false;

      for (const target of rawTargets.slice(0, 50)) {
        const sourceType = String(target.sourceType || body.sourceType || 'GENERAL').trim().toUpperCase();
        const sourceId = target.sourceId ? String(target.sourceId).trim() : null;
        const moduleId = target.moduleId ? String(target.moduleId).trim() : null;

        const fieldInfo = await getRecordFieldsAndValues(db, {
          companyId,
          sourceType,
          sourceId,
          moduleId,
        });
        const mergedValues = {
          ...(body.recordFields && typeof body.recordFields === 'object' ? body.recordFields : {}),
          ...(target.recordFields && typeof target.recordFields === 'object' ? target.recordFields : {}),
          ...fieldInfo.values,
        };
        const recordLabel =
          String(target.recordLabel || fieldInfo.recordLabel || '').trim() || null;
        const renderedMessage = renderReminderMessage(messageTemplate, mergedValues);

        const insRes = await db.query(
          `INSERT INTO record_reminders (
             company_id, user_id, source_type, source_id, module_id, record_label,
             title, message_template, rendered_message, remind_at, status,
             recurrence_rule, notify_email, notify_email_to
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', $11, $12, $13)
           RETURNING *;`,
          [
            companyId,
            userId,
            sourceType,
            sourceId,
            moduleId,
            recordLabel,
            title,
            messageTemplate,
            renderedMessage,
            remindAtDate.toISOString(),
            recurrenceRule,
            notifyEmail,
            notifyEmailTo,
          ]
        );
        createdReminders.push(insRes.rows[0]);
      }

      if (remindAtDate.getTime() <= Date.now()) {
        triggeredNow = true;
        await syncDueRecordReminders(db, { companyId });
        const ids = createdReminders.map((r) => r.id);
        const refreshed = await db.query(
          `SELECT * FROM record_reminders WHERE id = ANY($1::uuid[]) AND company_id = $2;`,
          [ids, companyId]
        );
        const refreshedMap = new Map(refreshed.rows.map((r) => [r.id, r]));
        for (let i = 0; i < createdReminders.length; i += 1) {
          const fresh = refreshedMap.get(createdReminders[i].id);
          if (fresh) createdReminders[i] = fresh;
        }
      }

      const primary = createdReminders[0];
      return res.status(201).json({
        data: primary,
        createdCount: createdReminders.length,
        items: createdReminders,
        triggeredNow,
        actionUrl: resolveRecordActionUrl(primary.source_type, primary.source_id, primary.module_id),
      });
    } catch (err) {
      console.error('[NotificationsRoute] Create reminder error:', err);
      return res.status(500).json({ error: { code: 'REMINDER_CREATE_ERROR', message: 'Failed to create reminder.' } });
    }
  });

  // 1g. PATCH /api/v1/notifications/reminders/:id - Update, complete, dismiss, or snooze a reminder
  router.patch('/reminders/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const body = req.body || {};

      const curRes = await db.query(
        `SELECT * FROM record_reminders WHERE id = $1 AND company_id = $2;`,
        [id, companyId]
      );
      if (curRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reminder not found.' } });
      }
      const cur = curRes.rows[0];

      const requestedRecurrence =
        body.recurrenceRule !== undefined || body.recurrence_rule !== undefined
          ? normalizeRecurrenceRule(body.recurrenceRule ?? body.recurrence_rule)
          : cur.recurrence_rule || 'NONE';
      if (!requestedRecurrence) {
        return res.status(400).json({
          error: {
            code: 'INVALID_RECURRENCE_RULE',
            message: 'Recurrence must be NONE, DAILY, WEEKLY, MONTHLY, or YEARLY.',
          },
        });
      }

      let nextStatus = body.status
        ? String(body.status).trim().toUpperCase()
        : body.remindAt
        ? 'PENDING'
        : cur.status;
      if (!['PENDING', 'TRIGGERED', 'COMPLETED', 'DISMISSED'].includes(nextStatus)) {
        return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Invalid reminder status.' } });
      }

      const nextTitle = body.title !== undefined ? String(body.title).trim() || cur.title : cur.title;
      const nextTemplate =
        body.messageTemplate !== undefined
          ? String(body.messageTemplate).trim() || cur.message_template
          : cur.message_template;
      let nextRendered = cur.rendered_message;
      if (body.messageTemplate !== undefined) {
        const fieldInfo = await getRecordFieldsAndValues(db, {
          companyId,
          sourceType: cur.source_type,
          sourceId: cur.source_id,
          moduleId: cur.module_id,
        });
        nextRendered = renderReminderMessage(nextTemplate, fieldInfo.values);
      }

      let nextRemindAt = body.remindAt ? new Date(body.remindAt).toISOString() : cur.remind_at;
      let nextNotifiedAt = body.remindAt ? null : cur.notified_at;
      let nextEmailDispatchedAt = body.remindAt ? null : cur.email_dispatched_at;
      let completedAt = nextStatus === 'COMPLETED' ? new Date().toISOString() : cur.completed_at;
      let nextOccurrenceScheduled = false;

      // Auto-advance recurring reminders when finishing/dismissing an occurrence (unless stopping series)
      if (
        (nextStatus === 'COMPLETED' || nextStatus === 'DISMISSED') &&
        requestedRecurrence !== 'NONE' &&
        !body.stopRecurrence
      ) {
        const computedNext = computeNextRecurrenceDate(cur.remind_at, requestedRecurrence);
        if (computedNext) {
          nextStatus = 'PENDING';
          nextRemindAt = computedNext;
          nextNotifiedAt = null;
          nextEmailDispatchedAt = null;
          nextOccurrenceScheduled = true;
        }
      }

      const updRes = await db.query(
        `UPDATE record_reminders
         SET status = $1,
             title = $2,
             message_template = $3,
             rendered_message = $4,
             remind_at = $5,
             completed_at = $6,
             recurrence_rule = $7,
             notified_at = $8,
             email_dispatched_at = $9,
             updated_at = now()
         WHERE id = $10 AND company_id = $11
         RETURNING *;`,
        [
          nextStatus,
          nextTitle,
          nextTemplate,
          nextRendered,
          nextRemindAt,
          completedAt,
          requestedRecurrence,
          nextNotifiedAt,
          nextEmailDispatchedAt,
          id,
          companyId,
        ]
      );

      // Clear/read linked active notifications when resolved or rescheduled
      if (body.status === 'COMPLETED' || body.status === 'DISMISSED' || body.remindAt) {
        await db.query(
          `DELETE FROM in_app_notifications WHERE company_id = $1 AND reminder_id = $2;`,
          [companyId, id]
        ).catch(() => {});
      }

      return res.status(200).json({
        data: updRes.rows[0],
        nextOccurrenceScheduled,
      });
    } catch (err) {
      console.error('[NotificationsRoute] Update reminder error:', err);
      return res.status(500).json({ error: { code: 'REMINDER_UPDATE_ERROR', message: 'Failed to update reminder.' } });
    }
  });

  // 1h. DELETE /api/v1/notifications/reminders/:id - Delete a reminder
  router.delete('/reminders/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const delRes = await db.query(
        `DELETE FROM record_reminders WHERE id = $1 AND company_id = $2 RETURNING id;`,
        [req.params.id, companyId]
      );
      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Reminder not found.' } });
      }
      await db.query(
        `DELETE FROM in_app_notifications WHERE company_id = $1 AND reminder_id = $2;`,
        [companyId, req.params.id]
      ).catch(() => {});
      return res.status(200).json({ deleted: true, id: req.params.id });
    } catch (err) {
      console.error('[NotificationsRoute] Delete reminder error:', err);
      return res.status(500).json({ error: { code: 'REMINDER_DELETE_ERROR', message: 'Failed to delete reminder.' } });
    }
  });

  // 2. PATCH /api/v1/notifications/:id/read - Mark single as read
  router.patch('/:id/read', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const updateRes = await db.query(
        `UPDATE in_app_notifications SET is_read = true WHERE id = $1 AND company_id = $2 RETURNING *;`,
        [id, companyId]
      );
      return res.status(200).json({ data: updateRes.rows[0] });
    } catch (err) {
      console.error('[NotificationsRoute] Mark read error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_UPDATE_ERROR', message: 'Failed to mark notification read.' } });
    }
  });

  // 2b. PATCH /api/v1/notifications/:id/unread - Mark single as unread
  router.patch('/:id/unread', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const updateRes = await db.query(
        `UPDATE in_app_notifications SET is_read = false WHERE id = $1 AND company_id = $2 RETURNING *;`,
        [id, companyId]
      );
      return res.status(200).json({ data: updateRes.rows[0] });
    } catch (err) {
      console.error('[NotificationsRoute] Mark unread error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_UPDATE_ERROR', message: 'Failed to mark notification unread.' } });
    }
  });

  // 2c. POST /api/v1/notifications/:id/snooze - Snooze a reminder notification and clear the active alert until due again
  router.post('/:id/snooze', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const body = req.body || {};

      const notifRes = await db.query(
        `SELECT * FROM in_app_notifications WHERE id = $1 AND company_id = $2;`,
        [id, companyId]
      );
      if (notifRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found.' } });
      }
      const notif = notifRes.rows[0];
      if (!notif.reminder_id) {
        return res.status(400).json({
          error: { code: 'NOT_A_REMINDER', message: 'Only reminder notifications can be snoozed.' },
        });
      }

      let snoozeDate;
      if (body.remindAt) {
        snoozeDate = new Date(body.remindAt);
      } else {
        const mins = Math.max(1, parseInt(String(body.minutes ?? '15'), 10) || 15);
        snoozeDate = new Date(Date.now() + mins * 60 * 1000);
      }
      if (Number.isNaN(snoozeDate.getTime())) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid snooze timestamp.' } });
      }

      const remUpd = await db.query(
        `UPDATE record_reminders
         SET status = 'PENDING',
             remind_at = $1,
             notified_at = NULL,
             email_dispatched_at = NULL,
             updated_at = now()
         WHERE id = $2 AND company_id = $3
         RETURNING *;`,
        [snoozeDate.toISOString(), notif.reminder_id, companyId]
      );

      await db.query(
        `DELETE FROM in_app_notifications WHERE id = $1 AND company_id = $2;`,
        [id, companyId]
      );

      return res.status(200).json({
        snoozed: true,
        remindAt: snoozeDate.toISOString(),
        reminder: remUpd.rows[0] || null,
      });
    } catch (err) {
      console.error('[NotificationsRoute] Snooze error:', err);
      return res.status(500).json({ error: { code: 'SNOOZE_ERROR', message: 'Failed to snooze reminder notification.' } });
    }
  });

  // 2d. Dismiss a notification (and resolve/advance linked reminder occurrence if applicable)
  async function handleDismissNotification(req, res) {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `DELETE FROM in_app_notifications WHERE id = $1 AND company_id = $2 RETURNING id, reminder_id;`,
        [id, companyId]
      );
      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found.' } });
      }

      const deleted = delRes.rows[0];
      let nextReminder = null;
      if (deleted.reminder_id) {
        const remRes = await db.query(
          `SELECT * FROM record_reminders WHERE id = $1 AND company_id = $2;`,
          [deleted.reminder_id, companyId]
        );
        const rem = remRes.rows[0];
        if (rem && rem.status === 'TRIGGERED') {
          const rule = normalizeRecurrenceRule(rem.recurrence_rule || 'NONE');
          if (rule && rule !== 'NONE') {
            const nextIso = computeNextRecurrenceDate(rem.remind_at, rule);
            const upd = await db.query(
              `UPDATE record_reminders
               SET status = 'PENDING',
                   remind_at = $1,
                   notified_at = NULL,
                   email_dispatched_at = NULL,
                   updated_at = now()
               WHERE id = $2 AND company_id = $3
               RETURNING *;`,
              [nextIso, rem.id, companyId]
            );
            nextReminder = upd.rows[0] || null;
          } else {
            const upd = await db.query(
              `UPDATE record_reminders
               SET status = 'DISMISSED', updated_at = now()
               WHERE id = $1 AND company_id = $2
               RETURNING *;`,
              [rem.id, companyId]
            );
            nextReminder = upd.rows[0] || null;
          }
        }
      }

      return res.status(200).json({ dismissed: true, id: deleted.id, reminder: nextReminder });
    } catch (err) {
      console.error('[NotificationsRoute] Dismiss notification error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_DISMISS_ERROR', message: 'Failed to dismiss notification.' } });
    }
  }

  router.post('/:id/dismiss', handleDismissNotification);
  router.delete('/:id', handleDismissNotification);

  // 3. POST /api/v1/notifications/clear-read - Clear all read notifications
  router.post('/clear-read', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id;
      const delRes = await db.query(
        `DELETE FROM in_app_notifications
         WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = true
         RETURNING id;`,
        [companyId, userId]
      );
      return res.status(200).json({ cleared: delRes.rows.length });
    } catch (err) {
      console.error('[NotificationsRoute] Clear read error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_CLEAR_ERROR', message: 'Failed to clear read notifications.' } });
    }
  });

  // 4. POST /api/v1/notifications/mark-all-read - Mark all as read
  router.post('/mark-all-read', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id;

      await db.query(
        `UPDATE in_app_notifications SET is_read = true WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL);`,
        [companyId, userId]
      );
      return res.status(200).json({ status: 'ok' });
    } catch (err) {
      console.error('[NotificationsRoute] Mark all read error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_UPDATE_ERROR', message: 'Failed to mark all notifications read.' } });
    }
  });

  return router;
}
