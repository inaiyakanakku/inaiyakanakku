import express from 'express';
import crypto from 'crypto';
import { dispatchTrackedEmail } from '../services/emailService.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';

export function createWorkflowsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/workflows - List workflows
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { triggerType, isActive } = req.query;

      let query = `
        SELECT 
          w.*,
          COUNT(e.id) AS total_runs,
          COALESCE(MAX(e.executed_at), w.updated_at) AS last_run_at
        FROM workflow_definitions w
        LEFT JOIN workflow_executions e ON w.id = e.workflow_id
        WHERE w.company_id = $1
      `;
      const params = [companyId];
      let pIdx = 2;

      if (triggerType && triggerType !== 'ALL') {
        query += ` AND w.trigger_type = $${pIdx++}`;
        params.push(triggerType);
      }

      if (isActive !== undefined) {
        query += ` AND w.is_active = $${pIdx++}`;
        params.push(isActive === 'true');
      }

      query += ` GROUP BY w.id ORDER BY w.created_at DESC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[WorkflowsRoute] List error:', err);
      return res.status(500).json({ error: { code: 'WORKFLOWS_FETCH_ERROR', message: 'Failed to fetch workflows.' } });
    }
  });

  // 2. POST /api/v1/workflows - Create workflow
  const handleCreateWorkflow = async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;

      const {
        name,
        description = '',
        triggerType = 'RECORD_CREATED',
        triggerModule = 'invoices',
        scheduleCron = null,
        conditions = [],
        actions = [],
        isActive = true,
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({ error: { code: 'NAME_REQUIRED', message: 'Workflow name is required.' } });
      }

      if (!Array.isArray(actions) || actions.length === 0) {
        return res.status(400).json({ error: { code: 'ACTIONS_REQUIRED', message: 'At least one action is required.' } });
      }

      const orgRecordId = await allocateOrgRecordId(companyId, 'workflow_definitions', db);
      const publicId = generatePublicId();

      const insertRes = await db.query(
        `INSERT INTO workflow_definitions (
          company_id, name, description, trigger_type, trigger_module,
          schedule_cron, conditions, actions, is_active, version, created_by_user_id,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 1, $10, $11, $12)
        RETURNING *;`,
        [
          companyId,
          name.trim(),
          description.trim(),
          triggerType,
          triggerModule,
          scheduleCron,
          JSON.stringify(conditions),
          JSON.stringify(actions),
          Boolean(isActive),
          userId,
          publicId,
          orgRecordId,
        ]
      );
      const createdWorkflow = insertRes.rows[0];

      // Audit event
      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'workflow.created', 'workflow', $3, $4);`,
        [companyId, userId, createdWorkflow.id, JSON.stringify({ name, triggerType, actionCount: actions.length })]
      );

      return res.status(201).json({ data: serializeRecord(createdWorkflow) });
    } catch (err) {
      console.error('[WorkflowsRoute] Create error:', err);
      return res.status(500).json({ error: { code: 'WORKFLOW_CREATE_ERROR', message: err.message || 'Failed to create workflow.' } });
    }
  };

  router.post('/', handleCreateWorkflow);
  router.post('/create', handleCreateWorkflow);

  // 3. GET /api/v1/workflows/:id - Details
  const handleGetWorkflow = async (req, res) => {
    try {
      const companyId = req.company.id;
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT * FROM workflow_definitions WHERE ${lookup.clause} AND company_id = $2;`,
        [lookup.param, companyId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[WorkflowsRoute] Fetch error:', err);
      return res.status(500).json({ error: { code: 'WORKFLOW_FETCH_ERROR', message: 'Failed to fetch workflow.' } });
    }
  };

  router.get('/:id', handleGetWorkflow);
  router.get('/:id/edit', handleGetWorkflow);

  // 4. PATCH /api/v1/workflows/:id - Update definition or status
  const handleUpdateWorkflow = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { name, description, is_active, conditions, actions, triggerType, triggerModule, scheduleCron } = req.body;

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const wfRes = await db.query(`SELECT * FROM workflow_definitions WHERE ${lookup.clause} AND company_id = $2;`, [lookup.param, companyId]);
      if (wfRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' } });
      }
      const existing = wfRes.rows[0];

      const newVersion = (actions || conditions) ? existing.version + 1 : existing.version;

      const updateRes = await db.query(
        `UPDATE workflow_definitions
         SET name = COALESCE($1, name),
             description = COALESCE($2, description),
             is_active = COALESCE($3, is_active),
             conditions = COALESCE($4, conditions),
             actions = COALESCE($5, actions),
             trigger_type = COALESCE($6, trigger_type),
             trigger_module = COALESCE($7, trigger_module),
             schedule_cron = COALESCE($8, schedule_cron),
             version = $9,
             updated_at = now()
         WHERE id = $10 AND company_id = $11
         RETURNING *;`,
        [
          name !== undefined ? name.trim() : null,
          description !== undefined ? description.trim() : null,
          is_active !== undefined ? Boolean(is_active) : null,
          conditions ? JSON.stringify(conditions) : null,
          actions ? JSON.stringify(actions) : null,
          triggerType || null,
          triggerModule || null,
          scheduleCron || null,
          newVersion,
          existing.id,
          companyId,
        ]
      );

      return res.status(200).json({ data: serializeRecord(updateRes.rows[0]) });
    } catch (err) {
      console.error('[WorkflowsRoute] Update error:', err);
      return res.status(500).json({ error: { code: 'WORKFLOW_UPDATE_ERROR', message: err.message || 'Failed to update workflow.' } });
    }
  };

  router.patch('/:id', handleUpdateWorkflow);
  router.put('/:id', handleUpdateWorkflow);
  router.post('/:id/edit', handleUpdateWorkflow);
  router.patch('/:id/edit', handleUpdateWorkflow);
  router.put('/:id/edit', handleUpdateWorkflow);

  // 5. POST /api/v1/workflows/:id/execute - Run/Trigger workflow engine
  router.post('/:id/execute', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { triggerEvent = 'MANUAL_RUN', recordData = {}, deduplicationKey = null } = req.body;

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const wfRes = await db.query(`SELECT * FROM workflow_definitions WHERE ${lookup.clause} AND company_id = $2;`, [lookup.param, companyId]);
      if (wfRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' } });
      }
      const workflow = wfRes.rows[0];

      if (!workflow.is_active) {
        return res.status(400).json({ error: { code: 'WORKFLOW_INACTIVE', message: 'Workflow is paused or inactive.' } });
      }

      // 1. Deduplication check: Prevent duplicate workflow execution
      if (deduplicationKey) {
        const existingExec = await db.query(
          `SELECT * FROM workflow_executions WHERE company_id = $1 AND deduplication_key = $2;`,
          [companyId, deduplicationKey]
        );
        if (existingExec.rows.length > 0) {
          return res.status(200).json({
            data: existingExec.rows[0],
            isDuplicate: true,
            message: 'Workflow already executed for this event and deduplication key.'
          });
        }
      }

      // 2. Evaluate conditions
      const conditions = Array.isArray(workflow.conditions) ? workflow.conditions : [];
      let conditionsPassed = true;

      for (const cond of conditions) {
        const { field, operator, value } = cond;
        const recordValue = recordData[field];

        if (operator === 'equals' && String(recordValue) !== String(value)) {
          conditionsPassed = false;
          break;
        } else if (operator === 'not_equals' && String(recordValue) === String(value)) {
          conditionsPassed = false;
          break;
        } else if (operator === 'greater_than' && !(parseFloat(recordValue) > parseFloat(value))) {
          conditionsPassed = false;
          break;
        } else if (operator === 'less_than' && !(parseFloat(recordValue) < parseFloat(value))) {
          conditionsPassed = false;
          break;
        } else if (operator === 'contains' && !String(recordValue || '').toLowerCase().includes(String(value || '').toLowerCase())) {
          conditionsPassed = false;
          break;
        }
      }

      // Generate execution sequence number
      const countRes = await db.query(`SELECT COUNT(*) FROM workflow_executions WHERE company_id = $1;`, [companyId]);
      const nextNum = parseInt(countRes.rows[0].count) + 1;
      const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const executionNumber = `EXEC-${todayStr}-${String(nextNum).padStart(4, '0')}`;

      // If condition failed, log skipped execution
      if (!conditionsPassed) {
        const skippedRes = await db.query(
          `INSERT INTO workflow_executions (
            company_id, workflow_id, execution_number, trigger_event,
            source_record_id, source_record_summary, status, deduplication_key, actions_executed
          ) VALUES ($1, $2, $3, $4, $5, $6, 'SKIPPED', $7, '[]'::jsonb)
          RETURNING *;`,
          [
            companyId,
            workflow.id,
            executionNumber,
            triggerEvent,
            recordData.id || null,
            recordData.displayName || recordData.name || recordData.invoice_number || 'Record',
            deduplicationKey,
          ]
        );
        return res.status(200).json({
          data: skippedRes.rows[0],
          status: 'SKIPPED',
          message: 'Workflow criteria did not match.'
        });
      }

      // 3. Execute Actions
      const actions = Array.isArray(workflow.actions) ? workflow.actions : [];
      const executedActionsSummary = [];

      for (const action of actions) {
        const { actionType, config = {} } = action;

        // Substitute merge variables {{field}}
        const renderText = (str) => {
          if (!str) return '';
          let resText = String(str);
          for (const [k, v] of Object.entries(recordData)) {
            resText = resText.replace(new RegExp(`{{${k}}}`, 'g'), String(v));
          }
          return resText;
        };

        if (actionType === 'CREATE_TASK') {
          const taskTitle = renderText(config.title || `Workflow Task: ${workflow.name}`);
          const priority = config.priority || 'MEDIUM';
          const dueInDays = parseInt(config.dueInDays || 2);
          const dueDate = new Date();
          dueDate.setDate(dueDate.getDate() + dueInDays);

          const taskRes = await db.query(
            `INSERT INTO tasks (
              company_id, title, priority, due_date, status, created_by, description
            ) VALUES ($1, $2, $3, $4, 'OPEN', $5, $6)
            RETURNING *;`,
            [
              companyId,
              taskTitle,
              priority,
              dueDate.toISOString().split('T')[0],
              req.user?.id || null,
              `Automatically generated by workflow ${workflow.name}`
            ]
          );
          executedActionsSummary.push({ actionType, taskId: taskRes.rows[0].id, title: taskTitle });
        } else if (actionType === 'SEND_NOTIFICATION') {
          const notifTitle = renderText(config.title || `Notification from ${workflow.name}`);
          const notifMessage = renderText(config.message || `Automated workflow notification for ${recordData.name || recordData.invoice_number || 'record'}.`);
          const category = config.category || 'WORKFLOW';

          await db.query(
            `INSERT INTO in_app_notifications (company_id, user_id, title, message, category, is_read)
             VALUES ($1, $2, $3, $4, $5, false);`,
            [companyId, req.user?.id || null, notifTitle, notifMessage, category]
          );
          executedActionsSummary.push({ actionType, title: notifTitle });
        } else if (actionType === 'SEND_COMMUNICATION') {
          const recipient = renderText(config.recipient || recordData.email || recordData.phone || 'customer@example.com');
          const channel = config.channel || 'EMAIL';
          const subject = renderText(config.subject || 'Automated Update');
          const body = renderText(config.body || 'This is an automated notification.');
          const wfDispatchNumber = `MSG-${todayStr}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

          if (channel === 'EMAIL') {
            const wfEmailRes = await dispatchTrackedEmail(db, {
              companyId,
              dispatchNumber: wfDispatchNumber,
              recipient,
              recipientName: recordData.customer_name || recordData.display_name || '',
              subject,
              bodyText: body,
              sourceType: 'WORKFLOW',
              sourceId: recordData.id || null,
            });
            executedActionsSummary.push({
              actionType,
              dispatchId: wfEmailRes.dispatch?.id,
              channel,
              recipient,
              status: wfEmailRes.status,
            });
          } else {
            const dispRes = await db.query(
              `INSERT INTO message_dispatches (
                company_id, dispatch_number, channel, recipient, subject, body_text,
                source_type, source_id, status, provider_message_id
              ) VALUES ($1, $2, $3, $4, $5, $6, 'WORKFLOW', $7, 'DELIVERED', $8)
              RETURNING *;`,
              [
                companyId,
                wfDispatchNumber,
                channel,
                recipient,
                subject,
                body,
                recordData.id || null,
                `wf_msg_${crypto.randomBytes(6).toString('hex')}`
              ]
            );
            executedActionsSummary.push({ actionType, dispatchId: dispRes.rows[0].id, channel, recipient });
          }
        }
      }

      // 4. Save Execution Record
      const execRes = await db.query(
        `INSERT INTO workflow_executions (
          company_id, workflow_id, execution_number, trigger_event,
          source_record_id, source_record_summary, status, deduplication_key, actions_executed
        ) VALUES ($1, $2, $3, $4, $5, $6, 'SUCCESS', $7, $8)
        RETURNING *;`,
        [
          companyId,
          workflow.id,
          executionNumber,
          triggerEvent,
          recordData.id || null,
          recordData.displayName || recordData.name || recordData.invoice_number || 'Record',
          deduplicationKey,
          JSON.stringify(executedActionsSummary)
        ]
      );
      const execution = execRes.rows[0];

      // Audit event
      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'workflow.executed', 'workflow', $3, $4);`,
        [
          companyId,
          req.user?.id || null,
          workflow.id,
          JSON.stringify({ executionNumber, triggerEvent, actionsCount: executedActionsSummary.length })
        ]
      );

      return res.status(200).json({ data: execution });
    } catch (err) {
      console.error('[WorkflowsRoute] Execute error:', err);
      return res.status(500).json({ error: { code: 'EXECUTION_ERROR', message: err.message } });
    }
  });

  // 6. GET /api/v1/workflows/:id/executions - Execution history
  router.get('/:id/executions', async (req, res) => {
    try {
      const companyId = req.company.id;

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const wfRes = await db.query(`SELECT id FROM workflow_definitions WHERE ${lookup.clause} AND company_id = $2;`, [lookup.param, companyId]);
      if (wfRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'WORKFLOW_NOT_FOUND', message: 'Workflow not found.' } });
      }
      const workflowId = wfRes.rows[0].id;

      const result = await db.query(
        `SELECT * FROM workflow_executions
         WHERE workflow_id = $1 AND company_id = $2
         ORDER BY executed_at DESC
         LIMIT 50;`,
        [workflowId, companyId]
      );
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[WorkflowsRoute] Executions history error:', err);
      return res.status(500).json({ error: { code: 'HISTORY_ERROR', message: 'Failed to fetch execution history.' } });
    }
  });

  // 7. DELETE /api/v1/workflows/:id - Delete workflow
  const handleDeleteWorkflow = async (req, res) => {
    try {
      const companyId = req.company.id;
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const wfRes = await db.query(
        `SELECT id, name FROM workflow_definitions WHERE ${lookup.clause} AND company_id = $2;`,
        [lookup.param, companyId]
      );

      if (wfRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Workflow not found.' } });
      }

      const workflow = wfRes.rows[0];

      // Delete executions first
      await db.query(`DELETE FROM workflow_executions WHERE workflow_id = $1 AND company_id = $2;`, [workflow.id, companyId]);

      const result = await db.query(
        `DELETE FROM workflow_definitions
         WHERE id = $1 AND company_id = $2
         RETURNING id, name;`,
        [workflow.id, companyId]
      );

      return res.status(200).json({
        data: { message: `Workflow '${result.rows[0].name}' deleted successfully.` }
      });
    } catch (err) {
      console.error('[WorkflowsRoute] Delete error:', err);
      return res.status(500).json({ error: { code: 'WORKFLOW_DELETE_ERROR', message: 'Failed to delete workflow.' } });
    }
  };

  router.delete('/:id', handleDeleteWorkflow);
  router.delete('/:id/delete', handleDeleteWorkflow);
  router.post('/:id/delete', handleDeleteWorkflow);

  return router;
}
