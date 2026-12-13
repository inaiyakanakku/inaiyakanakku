import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';

export function createTasksRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/tasks
  router.get('/', authenticate, requirePermission('tasks:view'), async (req, res) => {
    const { status, priority, assignedTo, limit = 50, offset = 0 } = req.query;
    const companyId = req.company.id;

    try {
      let query = `
        SELECT t.id, t.title, t.description, t.priority, t.status,
               t.due_date, t.reminder_at, t.completed_at, t.related_entity_type, t.related_entity_id,
               t.created_at, t.updated_at,
               creator.display_name AS creator_name,
               assignee.id AS assignee_id, assignee.display_name AS assignee_name, assignee.email_normalized AS assignee_email
        FROM tasks t
        LEFT JOIN users creator ON t.created_by = creator.id
        LEFT JOIN users assignee ON t.assigned_to = assignee.id
        WHERE t.company_id = $1 AND t.deleted_at IS NULL
      `;
      const params = [companyId];
      let paramIndex = 2;

      if (status && status !== 'ALL') {
        query += ` AND t.status = $${paramIndex++}`;
        params.push(status);
      }

      if (priority && priority !== 'ALL') {
        query += ` AND t.priority = $${paramIndex++}`;
        params.push(priority);
      }

      if (assignedTo) {
        query += ` AND t.assigned_to = $${paramIndex++}`;
        params.push(assignedTo);
      }

      query += ` ORDER BY CASE t.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC, t.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++};`;
      params.push(parseInt(limit, 10), parseInt(offset, 10));

      const result = await db.query(query, params);
      const countRes = await db.query(`SELECT COUNT(*) AS total FROM tasks WHERE company_id = $1 AND deleted_at IS NULL;`, [companyId]);

      return res.status(200).json({
        data: serializeRecord(result.rows),
        pagination: {
          total: parseInt(countRes.rows[0].total, 10),
          limit: parseInt(limit, 10),
          offset: parseInt(offset, 10),
        },
      });
    } catch (err) {
      console.error('[TasksRoute] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list tasks.' } });
    }
  });

  // GET /api/v1/tasks/:id
  const handleGetTask = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const taskRes = await db.query(
        `SELECT * FROM tasks WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL;`,
        [lookup.param, req.company.id]
      );
      if (taskRes.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const task = taskRes.rows[0];
      const commentsRes = await db.query(
        `SELECT tc.*, u.display_name AS author_name FROM task_comments tc LEFT JOIN users u ON tc.author_user_id = u.id WHERE tc.task_id = $1 ORDER BY tc.created_at ASC;`,
        [task.id]
      );

      return res.status(200).json({
        data: {
          ...serializeRecord(task),
          comments: commentsRes.rows || [],
        },
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'FETCH_ERROR' } });
    }
  };

  router.get('/:id', authenticate, requirePermission('tasks:view'), handleGetTask);
  router.get('/:id/edit', authenticate, requirePermission('tasks:view'), handleGetTask);

  // POST /api/v1/tasks
  const handleCreateTask = async (req, res) => {
    const {
      title,
      description,
      priority = 'MEDIUM',
      assignedTo,
      dueDate,
      relatedEntityType,
      relatedEntityId,
    } = req.body || {};

    if (!title || title.trim().length < 2) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Task title is required.' } });
    }

    const companyId = req.company.id;

    // Strict Tenant Isolation check: Assignee must have active membership in THIS company
    if (assignedTo) {
      const memberCheck = await db.query(
        `SELECT 1 FROM company_memberships WHERE company_id = $1 AND user_id = $2 AND status = 'ACTIVE';`,
        [companyId, assignedTo]
      );
      if (memberCheck.rows.length === 0) {
        return res.status(400).json({
          error: { code: 'CROSS_TENANT_ASSIGNMENT', message: 'Cannot assign a task to a user who does not belong to your company.' },
        });
      }
    }

    try {
      const orgRecordId = await allocateOrgRecordId(companyId, 'tasks', db);
      const publicId = generatePublicId();

      const result = await db.query(
        `INSERT INTO tasks (
          company_id, title, description, priority, status, created_by, assigned_to,
          due_date, related_entity_type, related_entity_id, updated_at,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, 'OPEN', $5, $6, $7, $8, $9, now(), $10, $11)
        RETURNING *;`,
        [
          companyId,
          title.trim(),
          description || null,
          priority,
          req.user.id,
          assignedTo || null,
          dueDate || null,
          relatedEntityType || null,
          relatedEntityId || null,
          publicId,
          orgRecordId,
        ]
      );

      const task = result.rows[0];

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'TASK_CREATE',
        targetType: 'task',
        targetId: task.id,
        details: { title: task.title, priority: task.priority },
        ipAddress: req.ip,
      });

      return res.status(201).json({ data: serializeRecord(task) });
    } catch (err) {
      console.error('[TasksRoute] Create error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create task.' } });
    }
  };

  router.post('/', authenticate, requirePermission('tasks:manage'), handleCreateTask);
  router.post('/create', authenticate, requirePermission('tasks:manage'), handleCreateTask);

  // PATCH /api/v1/tasks/:id
  const handleUpdateTask = async (req, res) => {
    const { title, description, priority, status, assignedTo, dueDate } = req.body || {};
    const companyId = req.company.id;

    const lookup = buildRecordLookup(req.params.id, '', 2);
    if (!lookup.isValid) {
      return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
    }

    if (assignedTo) {
      const memberCheck = await db.query(
        `SELECT 1 FROM company_memberships WHERE company_id = $1 AND user_id = $2 AND status = 'ACTIVE';`,
        [companyId, assignedTo]
      );
      if (memberCheck.rows.length === 0) {
        return res.status(400).json({ error: { code: 'CROSS_TENANT_ASSIGNMENT', message: 'Invalid assignee for this company.' } });
      }
    }

    try {
      const updates = [];
      const params = [companyId, lookup.param];
      let pIdx = 3;

      if (title !== undefined) {
        const trimmed = String(title ?? '').trim();
        if (!trimmed) {
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Task title cannot be empty.' } });
        }
        updates.push(`title = $${pIdx++}`);
        params.push(trimmed);
      }
      if (description !== undefined) {
        updates.push(`description = $${pIdx++}`);
        params.push(description === null ? null : String(description));
      }
      if (priority !== undefined) {
        updates.push(`priority = $${pIdx++}`);
        params.push(priority);
      }
      if (status !== undefined) {
        updates.push(`status = $${pIdx++}`);
        params.push(status);
        if (status === 'COMPLETED') {
          updates.push(`completed_at = now()`);
        } else {
          updates.push(`completed_at = NULL`);
        }
      }
      if (assignedTo !== undefined) {
        updates.push(`assigned_to = $${pIdx++}`);
        params.push(assignedTo === '' || assignedTo === null ? null : assignedTo);
      }
      if (dueDate !== undefined) {
        updates.push(`due_date = $${pIdx++}`);
        params.push(dueDate === '' || dueDate === null ? null : dueDate);
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: { code: 'NO_CHANGES', message: 'No updatable fields provided.' } });
      }
      updates.push(`updated_at = now()`);

      const result = await db.query(
        `UPDATE tasks
         SET ${updates.join(', ')}
         WHERE company_id = $1 AND ${lookup.clause}
         RETURNING *;`,
        params
      );

      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR' } });
    }
  };

  router.patch('/:id', authenticate, requirePermission('tasks:manage'), handleUpdateTask);
  router.put('/:id', authenticate, requirePermission('tasks:manage'), handleUpdateTask);
  router.post('/:id/edit', authenticate, requirePermission('tasks:manage'), handleUpdateTask);
  router.patch('/:id/edit', authenticate, requirePermission('tasks:manage'), handleUpdateTask);
  router.put('/:id/edit', authenticate, requirePermission('tasks:manage'), handleUpdateTask);

  // POST / PATCH /api/v1/tasks/:id/complete
  const handleComplete = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE tasks SET status = 'COMPLETED', completed_at = now(), updated_at = now()
         WHERE ${lookup.clause} AND company_id = $2
         RETURNING *;`,
        [lookup.param, req.company.id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'TASK_COMPLETE',
        targetType: 'task',
        targetId: result.rows[0].id,
        ipAddress: req.ip,
      });

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (e) {
      return res.status(500).json({ error: { code: 'COMPLETE_ERROR' } });
    }
  };

  router.post('/:id/complete', authenticate, requirePermission('tasks:manage'), handleComplete);
  router.patch('/:id/complete', authenticate, requirePermission('tasks:manage'), handleComplete);

  // POST /api/v1/tasks/:id/comments
  router.post('/:id/comments', authenticate, requirePermission('tasks:manage'), async (req, res) => {
    const { commentText } = req.body || {};
    if (!commentText || !commentText.trim()) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Comment text is required.' } });
    }

    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const taskRes = await db.query(`SELECT id FROM tasks WHERE ${lookup.clause} AND company_id = $2;`, [lookup.param, req.company.id]);
      if (taskRes.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const result = await db.query(
        `INSERT INTO task_comments (company_id, task_id, author_user_id, comment_text)
         VALUES ($1, $2, $3, $4)
         RETURNING *;`,
        [req.company.id, taskRes.rows[0].id, req.user.id, commentText.trim()]
      );
      return res.status(201).json({ data: result.rows[0] });
    } catch (e) {
      return res.status(500).json({ error: { code: 'COMMENT_ERROR' } });
    }
  });

  // DELETE /api/v1/tasks/:id (Soft delete to Recycle Bin)
  const handleDeleteTask = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const taskRes = await db.query(
        `UPDATE tasks
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
          WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL
          RETURNING id, public_id, title;`,
        [lookup.param, req.company.id, req.user?.id || null]
      );

      if (taskRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Task not found.' } });
      }

      const task = taskRes.rows[0];
      return res.status(200).json({
        data: { message: `Task '${task.title}' moved to Recycle Bin.` }
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'TASK_DELETE_ERROR', message: 'Failed to delete task.' } });
    }
  };

  router.post('/bulk-delete', authenticate, requirePermission('tasks:manage'), async (req, res) => {
    try {
      const ids = req.body?.taskIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'tasks',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'BULK_DELETE_ERROR', message: 'Failed to delete selected tasks.' } });
    }
  });

  router.delete('/:id', authenticate, requirePermission('tasks:manage'), handleDeleteTask);
  router.delete('/:id/delete', authenticate, requirePermission('tasks:manage'), handleDeleteTask);
  router.post('/:id/delete', authenticate, requirePermission('tasks:manage'), handleDeleteTask);

  return router;
}
