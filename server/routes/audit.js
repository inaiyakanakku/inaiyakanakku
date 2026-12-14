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
  PURCHASE_BILLS: ['purchase_bill', 'purchase_bills', 'vendor_payment'],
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

const ENTITY_ENRICH_TABLES = [
  {
    targetTypes: ['customer', 'customers'],
    table: 'customers',
    labelExpr: 'display_name',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['invoice', 'invoices'],
    table: 'invoices',
    labelExpr: 'invoice_number',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['product', 'products'],
    table: 'products',
    labelExpr: 'name',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['payment', 'payments'],
    table: 'payments',
    labelExpr: 'payment_number',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['order', 'orders'],
    table: 'orders',
    labelExpr: 'order_number',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['quotation', 'quotations'],
    table: 'quotations',
    labelExpr: 'quotation_number',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['vendor', 'vendors'],
    table: 'vendors',
    labelExpr: 'display_name',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['expense', 'expenses'],
    table: 'expenses',
    labelExpr: 'expense_number',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
  {
    targetTypes: ['task', 'tasks'],
    table: 'tasks',
    labelExpr: 'title',
    routeExpr: 'COALESCE(org_record_id::text, public_id::text, id::text)',
  },
];

async function enrichAuditRows(db, companyId, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;

  const idsByTable = new Map();
  let needsSubLookup = false;
  let needsCompanyLookup = false;
  const userIds = new Set();

  for (const row of rows) {
    const tType = String(row.target_type || '').toLowerCase();
    const tid = row.target_id ? String(row.target_id).trim() : '';
    if (tType === 'company_subscription' || tType === 'subscription') {
      needsSubLookup = true;
    } else if (tType === 'company') {
      needsCompanyLookup = true;
    } else if (tType === 'user' && tid && UUID_REGEX.test(tid)) {
      userIds.add(tid);
    } else if (tid) {
      const spec = ENTITY_ENRICH_TABLES.find((s) => s.targetTypes.includes(tType));
      if (spec) {
        if (!idsByTable.has(spec.table)) idsByTable.set(spec.table, new Set());
        idsByTable.get(spec.table).add(tid);
      }
    }
  }

  const lookupMap = new Map(); // `${table}:${key}` -> { label, routeId }

  for (const spec of ENTITY_ENRICH_TABLES) {
    const idSet = idsByTable.get(spec.table);
    if (!idSet || idSet.size === 0) continue;
    const ids = Array.from(idSet);
    try {
      const r = await db.query(
        `SELECT id::text AS raw_id, ${spec.routeExpr} AS route_id, ${spec.labelExpr} AS label,
                public_id::text AS pub_id, org_record_id::text AS org_id
         FROM ${spec.table}
         WHERE company_id = $1
           AND (id::text = ANY($2::text[]) OR public_id::text = ANY($2::text[]) OR org_record_id::text = ANY($2::text[]));`,
        [companyId, ids]
      );
      for (const rec of r.rows) {
        const val = { label: rec.label, routeId: rec.route_id || rec.raw_id };
        if (rec.raw_id) lookupMap.set(`${spec.table}:${rec.raw_id}`, val);
        if (rec.pub_id) lookupMap.set(`${spec.table}:${rec.pub_id}`, val);
        if (rec.org_id) lookupMap.set(`${spec.table}:${rec.org_id}`, val);
      }
    } catch {
      // Optional enrichment fallback for partial schemas in minimal tests
    }
  }

  const planNameMap = new Map();
  let activePlanLabel = '';
  if (needsSubLookup) {
    try {
      const plansRes = await db.query(`SELECT id, name FROM saas_plans;`);
      for (const p of plansRes.rows) {
        planNameMap.set(String(p.id).toLowerCase(), p.name);
      }
      const subRes = await db.query(
        `SELECT COALESCE(sp.name, cs.plan_id) AS plan_name
         FROM company_subscriptions cs
         LEFT JOIN saas_plans sp ON sp.id = cs.plan_id
         WHERE cs.company_id = $1
         LIMIT 1;`,
        [companyId]
      );
      if (subRes.rows[0]?.plan_name) {
        activePlanLabel = `${subRes.rows[0].plan_name} Plan`;
      }
    } catch {
      // Optional
    }
  }

  let companyName = '';
  if (needsCompanyLookup) {
    try {
      const cRes = await db.query(
        `SELECT COALESCE(NULLIF(display_name, ''), legal_name) AS name FROM companies WHERE id = $1 LIMIT 1;`,
        [companyId]
      );
      companyName = cRes.rows[0]?.name || '';
    } catch {
      // Optional
    }
  }

  const userNameMap = new Map();
  if (userIds.size > 0) {
    try {
      const uRes = await db.query(
        `SELECT id::text AS id, COALESCE(NULLIF(display_name, ''), email_normalized) AS name
         FROM users WHERE id = ANY($1::uuid[]);`,
        [Array.from(userIds)]
      );
      for (const u of uRes.rows) {
        userNameMap.set(u.id, u.name);
      }
    } catch {
      // Optional
    }
  }

  return rows.map((row) => {
    const tType = String(row.target_type || '').toLowerCase();
    const tid = row.target_id ? String(row.target_id).trim() : '';
    const details =
      row.details && typeof row.details === 'string'
        ? (() => {
            try {
              return JSON.parse(row.details);
            } catch {
              return {};
            }
          })()
        : row.details || {};

    let targetLabel = null;
    let targetRouteId = tid || null;

    if (tType === 'company_subscription' || tType === 'subscription') {
      const rawPlanId = String(details.planId || details.plan_id || '').toLowerCase();
      const mappedPlan = details.planName || planNameMap.get(rawPlanId) || (rawPlanId ? rawPlanId.charAt(0).toUpperCase() + rawPlanId.slice(1) : '');
      targetLabel = mappedPlan ? (mappedPlan.toLowerCase().includes('plan') ? mappedPlan : `${mappedPlan} Plan`) : activePlanLabel || null;
      targetRouteId = null;
    } else if (tType === 'company') {
      targetLabel = details.displayName || details.display_name || companyName || null;
      targetRouteId = null;
    } else if (tType === 'user') {
      targetLabel = userNameMap.get(tid) || details.displayName || details.email || null;
      targetRouteId = null;
    } else {
      const spec = ENTITY_ENRICH_TABLES.find((s) => s.targetTypes.includes(tType));
      if (spec && tid) {
        const hit = lookupMap.get(`${spec.table}:${tid}`);
        if (hit) {
          targetLabel = hit.label || null;
          targetRouteId = hit.routeId || tid;
        }
      }
    }

    return {
      ...row,
      target_label: targetLabel,
      target_route_id: targetRouteId,
    };
  });
}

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

      const enrichedRows = await enrichAuditRows(db, companyId, eventsResult.rows);

      return res.status(200).json({
        data: enrichedRows,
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
