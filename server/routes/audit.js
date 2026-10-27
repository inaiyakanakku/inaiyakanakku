import express from 'express';
import { requirePermission } from '../middleware/auth.js';

export function createAuditRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/audit-events
  router.get('/', authenticate, requirePermission('audit:view'), async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit || '50', 10), 1), 100);
    const offset = Math.max(parseInt(req.query.offset || '0', 10), 0);

    try {
      const countResult = await db.query(
        `SELECT COUNT(*) AS total FROM audit_events WHERE company_id = $1;`,
        [req.company.id]
      );
      const total = parseInt(countResult.rows[0].total, 10);

      const eventsResult = await db.query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.ip_address, a.occurred_at,
                u.display_name AS actor_name, u.email_normalized AS actor_email
         FROM audit_events a
         LEFT JOIN users u ON a.actor_user_id = u.id
         WHERE a.company_id = $1
         ORDER BY a.occurred_at DESC
         LIMIT $2 OFFSET $3;`,
        [req.company.id, limit, offset]
      );

      return res.status(200).json({
        data: eventsResult.rows,
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + limit < total
        }
      });
    } catch (err) {
      console.error('[AuditRoute] Error fetching audit events:', err);
      return res.status(500).json({
        error: { code: 'AUDIT_FETCH_ERROR', message: 'Failed to fetch audit events.' }
      });
    }
  });

  return router;
}
