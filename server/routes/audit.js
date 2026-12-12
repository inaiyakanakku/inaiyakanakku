import express from 'express';
import { requirePermission } from '../middleware/auth.js';

const MODULE_TARGET_TYPES = {
  INVOICES: ['invoice', 'invoices'],
  CUSTOMERS: ['customer', 'customers'],
  PRODUCTS: ['product', 'products'],
  PAYMENTS: ['payment', 'payments'],
  ORDERS: ['order', 'orders'],
  QUOTATIONS: ['quotation', 'quotations'],
  CREDIT_NOTES: ['credit_note', 'credit_notes'],
  EXPENSES: ['expense', 'expenses'],
  VENDORS: ['vendor', 'vendors'],
  ACCOUNTS: ['account', 'accounts'],
  TASKS: ['task', 'tasks'],
  COMMUNICATIONS: ['message', 'communication', 'communications', 'email', 'whatsapp'],
  WORKFLOWS: ['workflow', 'workflows', 'scheduler', 'record_reminder'],
  SETTINGS: [
    'company',
    'company_settings',
    'template',
    'templates',
    'module',
    'custom_module',
    'layout',
    'role',
    'sales_person',
  ],
  SECURITY: ['user', 'session', 'auth', 'oidc'],
  BILLING: ['saas_coupon', 'company_subscription', 'subscription', 'email_limit_request'],
  DATA_ADMIN: ['import', 'export', 'recycle_bin', 'customization_transfer'],
};

const OPERATION_PATTERNS = {
  CREATED: ['CREATE', 'CREATED', 'REGISTER', 'ISSUE', 'ISSUED', 'ADDED', 'GENERATE'],
  UPDATED: ['UPDATE', 'UPDATED', 'EDIT', 'EDITED', 'CHANGE', 'CHANGED', 'SWITCH', 'STATUS'],
  DELETED: ['DELETE', 'DELETED', 'ARCHIVE', 'ARCHIVED', 'CANCEL', 'CANCELLED', 'PURGE', 'REVOKE', 'REMOVED'],
  RESTORED: ['RESTORE', 'RESTORED'],
  SENT: ['SENT', 'SEND', 'DISPATCH', 'DISPATCHED', 'INVITE', 'ACCEPTED', 'CLAIM'],
  EXECUTED: ['RUN', 'EXECUTED', 'EXECUTE', 'COMPLETE', 'COMPLETED', 'PROCESS', 'PROCESSED', 'TRIGGER'],
  IMPORT_EXPORT: ['IMPORT', 'EXPORT', 'TRANSFER'],
  SECURITY: ['LOGIN', 'LOGOUT', 'OIDC', 'PASSWORD', 'AUTH'],
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createAuditRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/audit-events
  router.get('/', authenticate, requirePermission('audit:view'), async (req, res) => {
    const limit = Math.min(Math.max(parseInt(String(req.query.limit || '50'), 10) || 50, 1), 200);
    const offset = Math.max(parseInt(String(req.query.offset || '0'), 10) || 0, 0);

    try {
      const companyId = req.company.id;
      const conditions = ['a.company_id = $1'];
      const params = [companyId];

      const pushParam = (val) => {
        params.push(val);
        return `$${params.length}`;
      };

      const rawModule = String(req.query.module || '').trim();
      if (rawModule && rawModule.toUpperCase() !== 'ALL') {
        const modKey = rawModule.toUpperCase();
        const mappedTargets = MODULE_TARGET_TYPES[modKey];
        if (mappedTargets && mappedTargets.length > 0) {
          const ph = pushParam(mappedTargets);
          conditions.push(`LOWER(a.target_type) = ANY(${ph}::text[])`);
        } else {
          const ph = pushParam(rawModule.toLowerCase());
          conditions.push(`LOWER(a.target_type) = ${ph}`);
        }
      }

      const rawOperation = String(req.query.operation || '').trim().toUpperCase();
      if (rawOperation && rawOperation !== 'ALL') {
        const tokens = OPERATION_PATTERNS[rawOperation];
        if (tokens && tokens.length > 0) {
          const orParts = tokens.map((tok) => {
            const ph = pushParam(`%${tok}%`);
            return `UPPER(a.action) LIKE ${ph}`;
          });
          conditions.push(`(${orParts.join(' OR ')})`);
        } else {
          const ph = pushParam(`%${rawOperation}%`);
          conditions.push(`UPPER(a.action) LIKE ${ph}`);
        }
      }

      const rawActor = String(req.query.actor || '').trim();
      if (rawActor && rawActor.toUpperCase() !== 'ALL') {
        if (rawActor.toUpperCase() === 'SYSTEM') {
          conditions.push(`a.actor_user_id IS NULL`);
        } else if (UUID_REGEX.test(rawActor)) {
          const ph = pushParam(rawActor);
          conditions.push(`a.actor_user_id = ${ph}`);
        } else {
          const ph = pushParam(`%${rawActor.toLowerCase()}%`);
          conditions.push(`(LOWER(COALESCE(u.display_name, '')) LIKE ${ph} OR LOWER(COALESCE(u.email_normalized, '')) LIKE ${ph})`);
        }
      }

      const singleDate = String(req.query.date || '').trim();
      const startDate = String(req.query.startDate || singleDate || '').trim();
      const endDate = String(req.query.endDate || singleDate || '').trim();
      const startAt = String(req.query.startAt || '').trim();
      const endAt = String(req.query.endAt || '').trim();

      if (startAt && !Number.isNaN(Date.parse(startAt))) {
        const ph = pushParam(new Date(startAt).toISOString());
        conditions.push(`a.occurred_at >= ${ph}::timestamptz`);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        const ph = pushParam(startDate);
        conditions.push(`a.occurred_at >= ${ph}::date`);
      }

      if (endAt && !Number.isNaN(Date.parse(endAt))) {
        const ph = pushParam(new Date(endAt).toISOString());
        conditions.push(`a.occurred_at <= ${ph}::timestamptz`);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        const ph = pushParam(endDate);
        conditions.push(`a.occurred_at < (${ph}::date + INTERVAL '1 day')`);
      }

      const search = String(req.query.search || '').trim();
      if (search) {
        const ph = pushParam(`%${search.toLowerCase()}%`);
        conditions.push(
          `(LOWER(a.action) LIKE ${ph} OR LOWER(a.target_type) LIKE ${ph} OR LOWER(COALESCE(a.target_id, '')) LIKE ${ph} OR LOWER(COALESCE(u.display_name, '')) LIKE ${ph} OR LOWER(COALESCE(u.email_normalized, '')) LIKE ${ph} OR LOWER(a.details::text) LIKE ${ph})`
        );
      }

      const whereSql = conditions.join(' AND ');

      const countResult = await db.query(
        `SELECT COUNT(*)::int AS total
         FROM audit_events a
         LEFT JOIN users u ON a.actor_user_id = u.id
         WHERE ${whereSql};`,
        params
      );
      const total = Number(countResult.rows[0]?.total || 0);

      const limitPh = `$${params.length + 1}`;
      const offsetPh = `$${params.length + 2}`;
      const eventsResult = await db.query(
        `SELECT a.id, a.actor_user_id, a.action, a.target_type, a.target_id, a.details, a.ip_address, a.occurred_at,
                u.display_name AS actor_name, u.email_normalized AS actor_email
         FROM audit_events a
         LEFT JOIN users u ON a.actor_user_id = u.id
         WHERE ${whereSql}
         ORDER BY a.occurred_at DESC
         LIMIT ${limitPh} OFFSET ${offsetPh};`,
        [...params, limit, offset]
      );

      let facets = { actors: [], targetTypes: [], hasSystemEvents: false };
      if (req.query.includeFacets === '1' || req.query.includeFacets === 'true') {
        const [actorsRes, sysRes, targetsRes] = await Promise.all([
          db.query(
            `SELECT DISTINCT u.id, COALESCE(NULLIF(u.display_name, ''), u.email_normalized) AS name, u.email_normalized AS email
             FROM audit_events a
             JOIN users u ON u.id = a.actor_user_id
             WHERE a.company_id = $1
             ORDER BY name ASC;`,
            [companyId]
          ),
          db.query(
            `SELECT EXISTS(SELECT 1 FROM audit_events WHERE company_id = $1 AND actor_user_id IS NULL) AS has_system;`,
            [companyId]
          ),
          db.query(
            `SELECT DISTINCT LOWER(target_type) AS target_type
             FROM audit_events
             WHERE company_id = $1
             ORDER BY target_type ASC;`,
            [companyId]
          ),
        ]);
        facets = {
          actors: actorsRes.rows,
          hasSystemEvents: Boolean(sysRes.rows[0]?.has_system),
          targetTypes: targetsRes.rows.map((r) => r.target_type).filter(Boolean),
        };
      }

      return res.status(200).json({
        data: eventsResult.rows,
        pagination: {
          total,
          limit,
          offset,
          hasMore: offset + eventsResult.rows.length < total,
        },
        facets,
      });
    } catch (err) {
      console.error('[AuditRoute] Error fetching audit events:', err);
      return res.status(500).json({
        error: { code: 'AUDIT_FETCH_ERROR', message: 'Failed to fetch audit events.' },
      });
    }
  });

  return router;
}
