import express from 'express';
import crypto from 'crypto';

export function createCommunicationsRouter(db, authenticate) {
  const router = express.Router();

  // Public webhook / callback for delivery status updates if needed
  router.post('/callback', async (req, res) => {
    try {
      const { providerMessageId, status = 'DELIVERED' } = req.body;
      if (providerMessageId) {
        await db.query(
          `UPDATE message_dispatches SET status = $1 WHERE provider_message_id = $2;`,
          [status, providerMessageId]
        );
      }
      return res.status(200).json({ status: 'ok' });
    } catch (err) {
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
        query += ` AND status = $${pIdx++}`;
        params.push(status);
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
      const providerMsgId = `mock_msg_${crypto.randomBytes(8).toString('hex')}`;

      // Determine initial status & error details
      const rawStatus = req.body.status || (req.body.queue ? 'QUEUED' : req.body.simulateFailure ? 'FAILED' : 'DELIVERED');
      const validStatuses = ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'];
      const dispatchStatus = validStatuses.includes(rawStatus) ? rawStatus : 'DELIVERED';
      const errorDetails = req.body.errorDetails || req.body.errorMessage || (dispatchStatus === 'FAILED' ? 'Simulated gateway delivery failure' : null);

      // 4. Save dispatch record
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
      const dispatch = insertRes.rows[0];

      // 5. Emit audit event
      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'communication.sent', 'message', $3, $4);`,
        [
          companyId,
          userId,
          dispatch.id,
          JSON.stringify({ dispatchNumber, channel, recipient, templateKey, status: dispatchStatus }),
        ]
      );

      return res.status(201).json({ data: dispatch });
    } catch (err) {
      console.error('[CommunicationsRoute] Send error:', err);
      return res.status(500).json({ error: { code: 'SEND_ERROR', message: err.message || 'Failed to dispatch message.' } });
    }
  });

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
      const queuedItems = queuedRes.rows;

      if (queuedItems.length === 0) {
        return res.status(200).json({
          data: { processedCount: 0, dispatches: [] },
          message: 'No queued messages found to process.'
        });
      }

      const targetIds = queuedItems.map((item) => item.id);
      const updateRes = await db.query(
        `UPDATE message_dispatches
         SET status = 'DELIVERED',
             error_details = NULL,
             provider_message_id = COALESCE(provider_message_id, 'proc_msg_' || substr(md5(random()::text), 1, 16))
         WHERE company_id = $1 AND id = ANY($2::uuid[])
         RETURNING *;`,
        [companyId, targetIds]
      );

      for (const item of updateRes.rows) {
        await db.query(
          `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
           VALUES ($1, $2, 'communication.processed', 'message', $3, $4);`,
          [
            companyId,
            userId,
            item.id,
            JSON.stringify({ dispatchNumber: item.dispatch_number, channel: item.channel, recipient: item.recipient, fromStatus: 'QUEUED', toStatus: 'DELIVERED' }),
          ]
        );
      }

      return res.status(200).json({
        data: {
          processedCount: updateRes.rows.length,
          dispatches: updateRes.rows,
        },
        message: `Successfully processed ${updateRes.rows.length} queued message(s).`
      });
    } catch (err) {
      console.error('[CommunicationsRoute] Queue process error:', err);
      return res.status(500).json({ error: { code: 'QUEUE_PROCESS_ERROR', message: err.message || 'Failed to process queue.' } });
    }
  });

  // 6. POST /api/v1/communications/queue/retry-failed - Retry failed or pending dispatches
  router.post('/queue/retry-failed', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { dispatchIds, includeQueued = true, limit = 100 } = req.body || {};

      let query = `
        SELECT * FROM message_dispatches
        WHERE company_id = $1 AND status ${includeQueued ? "IN ('FAILED', 'QUEUED')" : "= 'FAILED'"}
      `;
      const params = [companyId];

      if (Array.isArray(dispatchIds) && dispatchIds.length > 0) {
        query += ` AND id = ANY($2::uuid[])`;
        params.push(dispatchIds);
      }

      query += ` ORDER BY created_at ASC LIMIT $${params.length + 1};`;
      params.push(parseInt(limit));

      const itemsRes = await db.query(query, params);
      const items = itemsRes.rows;

      if (items.length === 0) {
        return res.status(200).json({
          data: { retriedCount: 0, dispatches: [] },
          message: 'No failed or pending messages found to retry.'
        });
      }

      const targetIds = items.map((item) => item.id);
      const updateRes = await db.query(
        `UPDATE message_dispatches
         SET status = 'DELIVERED',
             error_details = NULL,
             provider_message_id = 'retry_msg_' || substr(md5(random()::text), 1, 16)
         WHERE company_id = $1 AND id = ANY($2::uuid[])
         RETURNING *;`,
        [companyId, targetIds]
      );

      for (const item of updateRes.rows) {
        await db.query(
          `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
           VALUES ($1, $2, 'communication.retried', 'message', $3, $4);`,
          [
            companyId,
            userId,
            item.id,
            JSON.stringify({ dispatchNumber: item.dispatch_number, channel: item.channel, recipient: item.recipient }),
          ]
        );
      }

      return res.status(200).json({
        data: {
          retriedCount: updateRes.rows.length,
          dispatches: updateRes.rows,
        },
        message: `Successfully retried ${updateRes.rows.length} message(s).`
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

      const original = checkRes.rows[0];
      const newProviderId = `retry_msg_${crypto.randomBytes(8).toString('hex')}`;

      const updateRes = await db.query(
        `UPDATE message_dispatches
         SET status = 'DELIVERED',
             error_details = NULL,
             provider_message_id = $1
         WHERE company_id = $2 AND id = $3
         RETURNING *;`,
        [newProviderId, companyId, id]
      );

      const updated = updateRes.rows[0];

      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'communication.retried', 'message', $3, $4);`,
        [
          companyId,
          userId,
          updated.id,
          JSON.stringify({ dispatchNumber: updated.dispatch_number, fromStatus: original.status, toStatus: 'DELIVERED' }),
        ]
      );

      return res.status(200).json({
        data: updated,
        message: `Dispatch #${updated.dispatch_number} retried successfully.`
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

      const original = checkRes.rows[0];
      const newProviderId = original.provider_message_id || `proc_msg_${crypto.randomBytes(8).toString('hex')}`;

      const updateRes = await db.query(
        `UPDATE message_dispatches
         SET status = 'DELIVERED',
             error_details = NULL,
             provider_message_id = $1
         WHERE company_id = $2 AND id = $3
         RETURNING *;`,
        [newProviderId, companyId, id]
      );

      const updated = updateRes.rows[0];

      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'communication.processed', 'message', $3, $4);`,
        [
          companyId,
          userId,
          updated.id,
          JSON.stringify({ dispatchNumber: updated.dispatch_number, fromStatus: original.status, toStatus: 'DELIVERED' }),
        ]
      );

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

      const validStatuses = ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'];
      if (!status || !validStatuses.includes(status)) {
        return res.status(400).json({ error: { code: 'INVALID_STATUS', message: `Status must be one of: ${validStatuses.join(', ')}` } });
      }

      const updateRes = await db.query(
        `UPDATE message_dispatches
         SET status = $1,
             error_details = CASE WHEN $1 = 'FAILED' THEN COALESCE($2, error_details, 'Marked as failed') ELSE NULL END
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
