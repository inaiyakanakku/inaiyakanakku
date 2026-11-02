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

      // 4. Save dispatch record
      const insertRes = await db.query(
        `INSERT INTO message_dispatches (
          company_id, dispatch_number, channel, recipient, recipient_name,
          subject, body_text, template_key, source_type, source_id,
          status, provider_message_id, idempotency_key
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'DELIVERED', $11, $12)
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
          providerMsgId,
          idempotencyKey || null,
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
          JSON.stringify({ dispatchNumber, channel, recipient, templateKey }),
        ]
      );

      return res.status(201).json({ data: dispatch });
    } catch (err) {
      console.error('[CommunicationsRoute] Send error:', err);
      return res.status(500).json({ error: { code: 'SEND_ERROR', message: err.message || 'Failed to dispatch message.' } });
    }
  });

  // DELETE /api/v1/communications/dispatches/:id - Delete dispatch log
  router.delete('/dispatches/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `DELETE FROM communication_dispatches WHERE company_id = $1 AND id = $2 RETURNING id;`,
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
