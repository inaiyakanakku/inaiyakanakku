import express from 'express';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import { executeWorkflowDefinition } from '../services/workflowExecutor.js';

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

      const result = await executeWorkflowDefinition(db, {
        workflow,
        companyId,
        userId: req.user?.id || null,
        triggerEvent,
        recordData,
        deduplicationKey,
      });

      if (result.isDuplicate) {
        return res.status(200).json({
          data: result.execution,
          isDuplicate: true,
          message: result.message,
        });
      }
      if (result.status === 'SKIPPED') {
        return res.status(200).json({
          data: result.execution,
          status: 'SKIPPED',
          message: result.message,
        });
      }
      return res.status(200).json({ data: result.execution });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code || 'WORKFLOW_ERROR', message: err.message } });
      }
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
