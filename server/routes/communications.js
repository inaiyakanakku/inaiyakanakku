import express from 'express';
import { processPendingOutboxEvents } from '../services/outboxService.js';
import crypto from 'crypto';
import { requirePermission } from '../middleware/auth.js';
import {
  TRACKING_PIXEL_GIF,
  isSafeHttpUrl,
  resolveAppBaseUrl,
  resolveEmailConfig,
  getRawCompanyEmailSettings,
  sanitizeEmailConfigForClient,
  verifyEmailConnection,
  normalizeEmailWebhookPayload,
  recordTrackingEvent,
  dispatchTrackedEmail,
} from '../services/emailService.js';

const ALL_DISPATCH_STATUSES = [
  'QUEUED',
  'SENT',
  'DELIVERED',
  'OPENED',
  'CLICKED',
  'READ',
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
      const { channel, status, search, limit = 50, offset = 0 } = req.query;

      let query = `SELECT * FROM message_dispatches WHERE company_id = $1`;
      const params = [companyId];
      let pIdx = 2;

      if (channel && channel !== 'ALL') {
        query += ` AND channel = $${pIdx++}`;
        params.push(channel);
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
        query += ` AND (dispatch_number ILIKE $${pIdx} OR recipient ILIKE $${pIdx} OR recipient_name ILIKE $${pIdx} OR subject ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++};`;
      params.push(parseInt(limit), parseInt(offset));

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
      const emailBase = Math.max(0, (row.email_total || 0) - (row.queued_count || 0));
      const deliveredOrEngaged = (row.delivered_count || 0) + (row.sent_count || 0);
      const bouncedTotal = (row.soft_bounced_count || 0) + (row.hard_bounced_count || 0);

      return res.status(200).json({
        data: {
          totalDispatches: row.total_dispatches || 0,
          emailTotal: row.email_total || 0,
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
          openRate: (row.email_total || 0) > 0 ? Math.round(((row.unique_opens || 0) / row.email_total) * 100) : 0,
          clickRate: (row.email_total || 0) > 0 ? Math.round(((row.unique_clicks || 0) / row.email_total) * 100) : 0,
          bounceRate: (row.email_total || 0) > 0 ? Math.round((bouncedTotal / row.email_total) * 100) : 0,
        },
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Stats error:', err);
      return res.status(500).json({ error: { code: 'STATS_ERROR', message: 'Failed to compute communication stats.' } });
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

  // 3c. GET /api/v1/communications/email-settings - Read sanitized email transport configuration
  router.get('/email-settings', async (req, res) => {
    try {
      const cfg = await resolveEmailConfig(db, req.company.id);
      const baseUrl = resolveAppBaseUrl(req);
      return res.status(200).json({
        data: {
          ...sanitizeEmailConfigForClient(cfg),
          webhookUrl: `${baseUrl}/api/v1/communications/callback`,
          openTrackSampleUrl: `${baseUrl}/api/v1/communications/track/open/{token}`,
          clickTrackSampleUrl: `${baseUrl}/api/v1/communications/track/click/{token}?url=...`,
        },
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
              replyTo: body.replyTo !== undefined ? String(body.replyTo).trim() : String(rawExisting.replyTo || '').trim(),
              trackOpens: body.trackOpens !== undefined ? Boolean(body.trackOpens) : rawExisting.trackOpens !== false,
              trackClicks: body.trackClicks !== undefined ? Boolean(body.trackClicks) : rawExisting.trackClicks !== false,
            }
          : (() => {
              const provider = String(body.provider || rawExisting.provider || 'GMAIL_SMTP').trim().toUpperCase();
              return {
                mode: 'CUSTOM',
                provider,
                fromName: String(body.fromName ?? rawExisting.fromName ?? '').trim(),
                fromEmail: String(body.fromEmail ?? rawExisting.fromEmail ?? '').trim(),
                replyTo: String(body.replyTo ?? body.fromEmail ?? rawExisting.replyTo ?? '').trim(),
                smtpHost: String(
                  body.smtpHost !== undefined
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
                smtpUser: String(body.smtpUser ?? body.fromEmail ?? rawExisting.smtpUser ?? '').trim(),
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
        data: sanitizeEmailConfigForClient(resolved),
        message:
          mode === 'PLATFORM_DEFAULT'
            ? 'Using Kanakku Pro platform default email delivery.'
            : 'Custom organization email settings saved successfully.',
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
        data: sanitizeEmailConfigForClient(resolved),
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

  // 4. POST /api/v1/communications/send - Send Email or WhatsApp message
  router.post('/send', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;

      const {
        channel = 'EMAIL',
        recipient,
        recipientName = '',
        subject = '',
        bodyText = req.body.bodyText || req.body.body || req.body.message || '',
        templateKey = null,
        variables = {},
        sourceType = null,
        sourceId = null,
        idempotencyKey = null,
      } = req.body;

      if (!recipient || (!bodyText && !templateKey)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Recipient and message content/template are required.' } });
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
      let finalBody = bodyText;

      if (templateKey) {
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

      if (channel === 'EMAIL') {
        const result = await dispatchTrackedEmail(db, {
          companyId,
          dispatchNumber,
          recipient,
          recipientName,
          subject: finalSubject,
          bodyText: finalBody,
          templateKey,
          sourceType,
          sourceId,
          idempotencyKey,
          baseUrl,
          queueOnly: Boolean(req.body.queue || req.body.status === 'QUEUED'),
          simulateFailure: Boolean(req.body.simulateFailure),
          forcedStatus: req.body.status && req.body.status !== 'DELIVERED' ? req.body.status : null,
          forcedError: req.body.errorDetails || req.body.errorMessage || null,
        });
        dispatch = result.dispatch;
        emailSent = result.emailSent;
        emailError = result.emailError;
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

      return res.status(201).json({ data: dispatch, emailSent, emailError });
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

  return router;
}

export function createNotificationsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/notifications - List user's notifications and unread count
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id;

      const listRes = await db.query(
        `SELECT * FROM in_app_notifications
         WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL)
         ORDER BY created_at DESC
         LIMIT 30;`,
        [companyId, userId]
      );

      const unreadRes = await db.query(
        `SELECT COUNT(*) FROM in_app_notifications
         WHERE company_id = $1 AND (user_id = $2 OR user_id IS NULL) AND is_read = false;`,
        [companyId, userId]
      );

      return res.status(200).json({
        data: {
          notifications: listRes.rows,
          unreadCount: parseInt(unreadRes.rows[0].count),
        }
      });
    } catch (err) {
      console.error('[NotificationsRoute] Fetch error:', err);
      return res.status(500).json({ error: { code: 'NOTIFICATIONS_FETCH_ERROR', message: 'Failed to fetch notifications.' } });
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

  // 3. POST /api/v1/notifications/mark-all-read - Mark all as read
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
