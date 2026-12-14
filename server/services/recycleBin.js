import { buildRecordLookup } from './idAllocator.js';

/**
 * Normalized descriptor table for all soft-deletable system modules.
 * Custom modules (`custom:<api_name>`) are resolved dynamically via `custom_modules` + `custom_records`.
 */
export const SYSTEM_RECYCLE_MODULES = [
  {
    key: 'invoices',
    label: 'Invoices',
    table: 'invoices',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.invoice_number, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.customer_name, t.invoice_number, 'Invoice')`,
    subtitleExpr: `'Total: ₹' || COALESCE(t.grand_total::text, '0') || ' • ' || COALESCE(t.status, '')`,
  },
  {
    key: 'customers',
    label: 'Customers',
    table: 'customers',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.customer_code, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.display_name, 'Customer')`,
    subtitleExpr: `TRIM(BOTH ' • ' FROM CONCAT_WS(' • ', NULLIF(t.email, ''), NULLIF(t.phone, ''), t.customer_type))`,
    restoreSetSql: `deleted_at = NULL, deleted_by_user_id = NULL, status = 'ACTIVE', updated_at = now()`,
  },
  {
    key: 'products',
    label: 'Products',
    table: 'products',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.sku, t.hsn_sac, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.name, 'Product')`,
    subtitleExpr: `COALESCE(t.measurement_type, '') || COALESCE(' • Tax ' || t.tax_rate::text || '%', '')`,
    restoreSetSql: `deleted_at = NULL, deleted_by_user_id = NULL, sale_status = CASE WHEN sale_status = 'ARCHIVED' THEN 'AVAILABLE' ELSE sale_status END, updated_at = now()`,
  },
  {
    key: 'quotations',
    label: 'Quotations',
    table: 'quotations',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.quotation_number, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.customer_name, t.quotation_number, 'Quotation')`,
    subtitleExpr: `'Total: ₹' || COALESCE(t.grand_total::text, '0') || ' • ' || COALESCE(t.status, '')`,
  },
  {
    key: 'orders',
    label: 'Orders',
    table: 'orders',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.order_number, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.customer_name, t.order_number, 'Order')`,
    subtitleExpr: `'Total: ₹' || COALESCE(t.total_amount::text, '0') || ' • ' || COALESCE(t.status, '')`,
  },
  {
    key: 'payments',
    label: 'Payments',
    table: 'payments',
    hasThreeLevelId: true,
    hasUpdatedAt: false,
    numberExpr: `COALESCE(t.payment_number, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.customer_name, t.payment_number, 'Payment')`,
    subtitleExpr: `'Amount: ₹' || COALESCE(t.amount::text, '0') || ' • ' || COALESCE(t.payment_method, '')`,
  },
  {
    key: 'expenses',
    label: 'Expenses',
    table: 'expenses',
    hasThreeLevelId: true,
    hasUpdatedAt: false,
    numberExpr: `COALESCE(t.expense_number, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.category_name, 'Expense') || COALESCE(' (' || NULLIF(t.vendor_name, '') || ')', '')`,
    subtitleExpr: `'Total: ₹' || COALESCE(t.total_amount::text, '0') || ' • ' || COALESCE(t.payment_method, '')`,
  },
  {
    key: 'accounts',
    label: 'Accounts',
    table: 'accounts',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.account_code, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.account_name, 'Account')`,
    subtitleExpr: `COALESCE(t.account_type, '') || ' • ' || COALESCE(t.classification, '') || ' • Balance: ₹' || COALESCE(t.balance::text, '0')`,
  },
  {
    key: 'vendors',
    label: 'Vendors',
    table: 'vendors',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.vendor_code, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.display_name, 'Vendor')`,
    subtitleExpr: `TRIM(BOTH ' • ' FROM CONCAT_WS(' • ', NULLIF(t.contact_person, ''), NULLIF(t.phone, ''), NULLIF(t.email, '')))`,
  },
  {
    key: 'tasks',
    label: 'Tasks',
    table: 'tasks',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.title, 'Task')`,
    subtitleExpr: `COALESCE(t.priority, '') || ' • ' || COALESCE(t.status, '')`,
  },
  {
    key: 'inventory',
    label: 'Inventory Movements',
    table: 'stock_movements',
    hasThreeLevelId: false,
    hasUpdatedAt: false,
    numberExpr: `COALESCE(t.movement_number, '')`,
    titleExpr: `COALESCE(t.product_name, 'Stock Movement')`,
    subtitleExpr: `COALESCE(t.movement_type, '') || ' • Qty: ' || COALESCE(t.quantity::text, '0')`,
  },
  {
    key: 'credit_notes',
    label: 'Credit / Debit Notes',
    table: 'credit_notes',
    hasThreeLevelId: true,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.note_number, t.org_record_id::text, '')`,
    titleExpr: `COALESCE(t.customer_name, t.note_number, 'Credit Note')`,
    subtitleExpr: `COALESCE(t.note_type, '') || ' • ₹' || COALESCE(t.grand_total::text, '0')`,
  },
  {
    key: 'purchase_bills',
    label: 'Purchase Bills',
    table: 'purchase_bills',
    hasThreeLevelId: false,
    hasUpdatedAt: true,
    numberExpr: `COALESCE(t.bill_number, '')`,
    titleExpr: `COALESCE(t.vendor_name, t.bill_number, 'Purchase Bill')`,
    subtitleExpr: `'Total: ₹' || COALESCE(t.grand_total::text, '0') || ' • ' || COALESCE(t.status, '')`,
  },
];

const SYSTEM_MODULE_BY_KEY = new Map(SYSTEM_RECYCLE_MODULES.map((m) => [m.key, m]));

function isValidIsoDate(val) {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function buildDateAndSearchClauses({ startDate, endDate, search, searchColumnsSql, alias = 't' }, initialParams = []) {
  const params = [...initialParams];
  const clauses = [`${alias}.deleted_at IS NOT NULL`];

  if (isValidIsoDate(startDate)) {
    params.push(startDate.trim());
    clauses.push(`${alias}.deleted_at >= $${params.length}::date`);
  }
  if (isValidIsoDate(endDate)) {
    params.push(endDate.trim());
    clauses.push(`${alias}.deleted_at < ($${params.length}::date + interval '1 day')`);
  }
  if (typeof search === 'string' && search.trim()) {
    params.push(`%${search.trim()}%`);
    const pIdx = params.length;
    const orParts = searchColumnsSql.map((col) => `COALESCE(${col}, '') ILIKE $${pIdx}`);
    clauses.push(`(${orParts.join(' OR ')})`);
  }

  return { whereSql: clauses.join(' AND '), params };
}

async function fetchActiveCustomModules(db, companyId) {
  const res = await db.query(
    `SELECT id, api_name, label_singular, label_plural, status
       FROM custom_modules
      WHERE company_id = $1 AND status != 'ARCHIVED'
      ORDER BY created_at ASC;`,
    [companyId]
  );
  return res.rows;
}

/**
 * List deleted items in the Recycle Bin with module, date-range, and search filters.
 */
export async function listRecycleBinItems(
  db,
  companyId,
  { module = 'ALL', startDate = '', endDate = '', search = '', limit = 200, offset = 0 } = {}
) {
  const normalizedModule = String(module || 'ALL').trim() || 'ALL';
  const customModules = await fetchActiveCustomModules(db, companyId);

  const availableModules = [
    ...SYSTEM_RECYCLE_MODULES.map((m) => ({ key: m.key, label: m.label, isSystem: true })),
    ...customModules.map((cm) => ({
      key: `custom:${cm.api_name}`,
      label: cm.label_plural || cm.label_singular || cm.api_name,
      isSystem: false,
    })),
  ];

  const countsByModule = {};
  for (const mod of availableModules) countsByModule[mod.key] = 0;

  // Query counts per system module (respecting dateRange + search when calculating counts? No: keep overall counts for pills!)
  for (const desc of SYSTEM_RECYCLE_MODULES) {
    const cntRes = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM ${desc.table} WHERE company_id = $1 AND deleted_at IS NOT NULL;`,
      [companyId]
    );
    countsByModule[desc.key] = Number(cntRes.rows[0]?.cnt || 0);
  }

  const customCntRes = await db.query(
    `SELECT cm.api_name, COUNT(cr.id)::int AS cnt
       FROM custom_records cr
       JOIN custom_modules cm ON cr.module_id = cm.id
      WHERE cr.company_id = $1 AND cr.deleted_at IS NOT NULL
      GROUP BY cm.api_name;`,
    [companyId]
  );
  for (const row of customCntRes.rows) {
    countsByModule[`custom:${row.api_name}`] = Number(row.cnt || 0);
  }

  const targetSystemModules =
    normalizedModule === 'ALL'
      ? SYSTEM_RECYCLE_MODULES
      : SYSTEM_MODULE_BY_KEY.has(normalizedModule)
        ? [SYSTEM_MODULE_BY_KEY.get(normalizedModule)]
        : [];

  const allItems = [];

  for (const desc of targetSystemModules) {
    const publicIdExpr = desc.hasThreeLevelId ? 'COALESCE(t.public_id, t.id)' : 't.id';
    const searchCols = [
      desc.numberExpr,
      desc.titleExpr,
      desc.subtitleExpr,
      `'${desc.label.replace(/'/g, "''")}'`,
      'u.display_name',
      'u.email_normalized',
    ];
    const { whereSql, params } = buildDateAndSearchClauses(
      { startDate, endDate, search, searchColumnsSql: searchCols },
      [companyId]
    );

    const rowsRes = await db.query(
      `SELECT
         ${publicIdExpr}::text AS id,
         t.id::text AS internal_id,
         '${desc.key}' AS module,
         '${desc.label.replace(/'/g, "''")}' AS module_label,
         ${desc.numberExpr} AS record_number,
         ${desc.titleExpr} AS title,
         ${desc.subtitleExpr} AS subtitle,
         t.deleted_at,
         u.display_name AS deleted_by_name,
         u.email_normalized AS deleted_by_email
       FROM ${desc.table} t
       LEFT JOIN users u ON t.deleted_by_user_id = u.id
       WHERE t.company_id = $1 AND ${whereSql}
       ORDER BY t.deleted_at DESC;`,
      params
    );
    allItems.push(...rowsRes.rows);
  }

  // Custom module deleted records
  const includeCustom =
    normalizedModule === 'ALL' ||
    normalizedModule === 'custom' ||
    normalizedModule.startsWith('custom:');

  if (includeCustom) {
    const customApiFilter = normalizedModule.startsWith('custom:')
      ? normalizedModule.slice('custom:'.length)
      : null;

    const searchCols = [
      't.record_number',
      'cm.label_plural',
      'cm.label_singular',
      'cm.api_name',
      't.data::text',
      'u.display_name',
      'u.email_normalized',
    ];
    const initParams = customApiFilter ? [companyId, customApiFilter] : [companyId];
    const { whereSql, params } = buildDateAndSearchClauses(
      { startDate, endDate, search, searchColumnsSql: searchCols },
      initParams
    );

    const apiCondition = customApiFilter ? ` AND cm.api_name = $2` : '';

    const customRowsRes = await db.query(
      `SELECT
         COALESCE(t.public_id, t.id)::text AS id,
         t.id::text AS internal_id,
         ('custom:' || cm.api_name) AS module,
         COALESCE(cm.label_plural, cm.label_singular, cm.api_name) AS module_label,
         COALESCE(t.record_number, t.org_record_id::text, '') AS record_number,
         COALESCE(
           NULLIF(t.data->>'name', ''),
           NULLIF(t.data->>'title', ''),
           NULLIF(t.data->>'display_name', ''),
           NULLIF(t.data->>'subject', ''),
           NULLIF(t.record_number, ''),
           'Custom Record'
         ) AS title,
         COALESCE(t.data::text, '') AS subtitle,
         t.deleted_at,
         u.display_name AS deleted_by_name,
         u.email_normalized AS deleted_by_email
       FROM custom_records t
       JOIN custom_modules cm ON t.module_id = cm.id
       LEFT JOIN users u ON t.deleted_by_user_id = u.id
       WHERE t.company_id = $1${apiCondition} AND ${whereSql}
       ORDER BY t.deleted_at DESC;`,
      params
    );

    for (const row of customRowsRes.rows) {
      let compactSub = '';
      try {
        const parsed = typeof row.subtitle === 'string' && row.subtitle.startsWith('{')
          ? JSON.parse(row.subtitle)
          : null;
        if (parsed && typeof parsed === 'object') {
          compactSub = Object.entries(parsed)
            .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
            .slice(0, 3)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' • ');
        }
      } catch {
        compactSub = '';
      }
      allItems.push({ ...row, subtitle: compactSub || row.record_number || 'Custom module record' });
    }
  }

  allItems.sort((a, b) => new Date(b.deleted_at).getTime() - new Date(a.deleted_at).getTime());

  const totalMatching = allItems.length;
  const totalInBin = Object.values(countsByModule).reduce((sum, n) => sum + Number(n || 0), 0);
  const safeOffset = Math.max(0, Number(offset) || 0);
  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));

  return {
    items: allItems.slice(safeOffset, safeOffset + safeLimit).map((item) => ({
      id: item.id,
      internalId: item.internal_id,
      module: item.module,
      moduleLabel: item.module_label,
      recordNumber: item.record_number,
      title: item.title,
      subtitle: item.subtitle,
      deletedAt: item.deleted_at,
      deletedByName: item.deleted_by_name || null,
      deletedByEmail: item.deleted_by_email || null,
    })),
    totalMatching,
    totalCount: totalInBin,
    countsByModule,
    availableModules,
  };
}

/**
 * Clean up relational child rows/references before permanently deleting records.
 */
async function cleanupBeforePermanentDelete(db, companyId, moduleKey, internalIds) {
  if (!internalIds || internalIds.length === 0) return;

  if (moduleKey === 'invoices') {
    await db.query(
      `UPDATE quotations SET converted_invoice_id = NULL WHERE company_id = $1 AND converted_invoice_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
    await db.query(
      `DELETE FROM credit_notes WHERE company_id = $1 AND invoice_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
    await db.query(
      `DELETE FROM payment_allocations WHERE company_id = $1 AND invoice_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
  } else if (moduleKey === 'products') {
    await db.query(
      `DELETE FROM product_pricing_profiles WHERE company_id = $1 AND product_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
    await db.query(
      `DELETE FROM product_sales_options WHERE company_id = $1 AND product_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
    await db.query(
      `DELETE FROM stock_movements WHERE company_id = $1 AND product_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
  } else if (moduleKey === 'payments') {
    await db.query(
      `DELETE FROM payment_allocations WHERE company_id = $1 AND payment_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
    await db.query(
      `DELETE FROM payment_refunds WHERE company_id = $1 AND payment_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
  } else if (moduleKey === 'orders') {
    await db.query(
      `DELETE FROM order_items WHERE order_id = ANY($1::uuid[]);`,
      [internalIds]
    );
  } else if (moduleKey === 'tasks') {
    await db.query(
      `DELETE FROM task_comments WHERE company_id = $1 AND task_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
  } else if (moduleKey.startsWith('custom:')) {
    await db.query(
      `DELETE FROM custom_record_comments WHERE company_id = $1 AND record_id = ANY($2::uuid[]);`,
      [companyId, internalIds]
    );
  }
}

/**
 * Restore either explicit selected items OR all matching filtered items back to active state.
 */
export async function restoreRecycleBinItems(
  db,
  companyId,
  actorUserId,
  { items = [], scope = 'SELECTED', module = 'ALL', startDate = '', endDate = '', search = '' } = {}
) {
  let targetItems = Array.isArray(items) ? items : [];

  if (scope === 'ALL' || scope === 'FILTERED') {
    const listed = await listRecycleBinItems(db, companyId, {
      module: scope === 'ALL' ? 'ALL' : module,
      startDate: scope === 'ALL' ? '' : startDate,
      endDate: scope === 'ALL' ? '' : endDate,
      search: scope === 'ALL' ? '' : search,
      limit: 500,
      offset: 0,
    });
    targetItems = listed.items.map((i) => ({ module: i.module, id: i.id }));
  }

  let restoredCount = 0;
  const restoredByModule = {};

  for (const item of targetItems) {
    const modKey = String(item?.module || '').trim();
    const recId = String(item?.id || '').trim();
    if (!modKey || !recId) continue;

    if (modKey.startsWith('custom:')) {
      const apiName = modKey.slice('custom:'.length);
      const lookup = buildRecordLookup(recId, 'cr', 1);
      if (!lookup.isValid) continue;

      const updRes = await db.query(
        `UPDATE custom_records cr
            SET deleted_at = NULL,
                deleted_by_user_id = NULL,
                status = 'ACTIVE',
                updated_at = now()
           FROM custom_modules cm
          WHERE cr.module_id = cm.id
            AND cm.api_name = $2
            AND cr.company_id = $3
            AND cr.deleted_at IS NOT NULL
            AND ${lookup.clause}
          RETURNING cr.id;`,
        [lookup.param, apiName, companyId]
      );
      if (updRes.rows.length > 0) {
        restoredCount += updRes.rows.length;
        restoredByModule[modKey] = (restoredByModule[modKey] || 0) + updRes.rows.length;
      }
      continue;
    }

    const desc = SYSTEM_MODULE_BY_KEY.get(modKey);
    if (!desc) continue;

    const lookup = buildRecordLookup(recId, desc.hasThreeLevelId ? '' : 'non_three_level', 1);
    const clause = desc.hasThreeLevelId ? lookup.clause : `id = $1`;
    const param = desc.hasThreeLevelId ? lookup.param : recId;
    if (desc.hasThreeLevelId && !lookup.isValid) continue;

    const setSql =
      desc.restoreSetSql ||
      (desc.hasUpdatedAt
        ? `deleted_at = NULL, deleted_by_user_id = NULL, updated_at = now()`
        : `deleted_at = NULL, deleted_by_user_id = NULL`);

    const updRes = await db.query(
      `UPDATE ${desc.table}
          SET ${setSql}
        WHERE ${clause}
          AND company_id = $2
          AND deleted_at IS NOT NULL
        RETURNING id;`,
      [param, companyId]
    );
    if (updRes.rows.length > 0) {
      restoredCount += updRes.rows.length;
      restoredByModule[modKey] = (restoredByModule[modKey] || 0) + updRes.rows.length;
    }
  }

  if (restoredCount > 0) {
    await db.query(
      `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, details)
       VALUES ($1, $2, 'RECYCLE_BIN_RESTORE', 'recycle_bin', $3);`,
      [companyId, actorUserId, JSON.stringify({ restoredCount, restoredByModule, scope })]
    );
  }

  return { restoredCount, restoredByModule };
}

/**
 * Permanently purge selected items OR all/filtered Recycle Bin items.
 */
export async function permanentDeleteRecycleBinItems(
  db,
  companyId,
  actorUserId,
  { items = [], scope = 'SELECTED', module = 'ALL', startDate = '', endDate = '', search = '' } = {}
) {
  let targetItems = Array.isArray(items) ? items : [];

  if (scope === 'ALL' || scope === 'FILTERED') {
    const listed = await listRecycleBinItems(db, companyId, {
      module: scope === 'ALL' ? 'ALL' : module,
      startDate: scope === 'ALL' ? '' : startDate,
      endDate: scope === 'ALL' ? '' : endDate,
      search: scope === 'ALL' ? '' : search,
      limit: 500,
      offset: 0,
    });
    targetItems = listed.items.map((i) => ({ module: i.module, id: i.id }));
  }

  // Group internal IDs per module so cleanup and deletion run cleanly per table
  const groupedIds = new Map();

  for (const item of targetItems) {
    const modKey = String(item?.module || '').trim();
    const recId = String(item?.id || '').trim();
    if (!modKey || !recId) continue;

    if (modKey.startsWith('custom:')) {
      const apiName = modKey.slice('custom:'.length);
      const lookup = buildRecordLookup(recId, 'cr', 1);
      if (!lookup.isValid) continue;

      const findRes = await db.query(
        `SELECT cr.id
           FROM custom_records cr
           JOIN custom_modules cm ON cr.module_id = cm.id
          WHERE ${lookup.clause}
            AND cm.api_name = $2
            AND cr.company_id = $3
            AND cr.deleted_at IS NOT NULL;`,
        [lookup.param, apiName, companyId]
      );
      if (findRes.rows.length > 0) {
        if (!groupedIds.has(modKey)) groupedIds.set(modKey, []);
        groupedIds.get(modKey).push(findRes.rows[0].id);
      }
      continue;
    }

    const desc = SYSTEM_MODULE_BY_KEY.get(modKey);
    if (!desc) continue;

    const lookup = desc.hasThreeLevelId ? buildRecordLookup(recId, '', 1) : { isValid: true, clause: 'id = $1', param: recId };
    if (!lookup.isValid) continue;

    const findRes = await db.query(
      `SELECT id FROM ${desc.table} WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NOT NULL;`,
      [lookup.param, companyId]
    );
    if (findRes.rows.length > 0) {
      if (!groupedIds.has(modKey)) groupedIds.set(modKey, []);
      groupedIds.get(modKey).push(findRes.rows[0].id);
    }
  }

  let deletedCount = 0;
  const deletedByModule = {};

  for (const [modKey, rawIds] of groupedIds.entries()) {
    const uniqueIds = Array.from(new Set(rawIds));
    if (uniqueIds.length === 0) continue;

    await cleanupBeforePermanentDelete(db, companyId, modKey, uniqueIds);

    const table = modKey.startsWith('custom:')
      ? 'custom_records'
      : SYSTEM_MODULE_BY_KEY.get(modKey)?.table;
    if (!table) continue;

    const delRes = await db.query(
      `DELETE FROM ${table}
        WHERE company_id = $1
          AND deleted_at IS NOT NULL
          AND id = ANY($2::uuid[])
        RETURNING id;`,
      [companyId, uniqueIds]
    );
    deletedCount += delRes.rows.length;
    deletedByModule[modKey] = (deletedByModule[modKey] || 0) + delRes.rows.length;
  }

  if (deletedCount > 0) {
    await db.query(
      `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, details)
       VALUES ($1, $2, 'RECYCLE_BIN_PERMANENT_DELETE', 'recycle_bin', $3);`,
      [companyId, actorUserId, JSON.stringify({ deletedCount, deletedByModule, scope })]
    );
  }

  return { deletedCount, deletedByModule };
}

/**
 * Shared soft-delete helper for bulk-delete endpoints across system modules.
 * Moves selected records to Recycle Bin (`deleted_at = now()`) instead of hard-deleting.
 */
export async function softDeleteRecordsByIds(
  db,
  { table, companyId, userId, ids, hasThreeLevelId = true, hasUpdatedAt = true, extraSetSql = '', extraWhereSql = '' }
) {
  const uniqueIds = Array.from(new Set((Array.isArray(ids) ? ids : []).map((x) => String(x || '').trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { deletedCount: 0, deletedRows: [] };
  }

  const deletedRows = [];
  for (const rawId of uniqueIds) {
    const lookup = hasThreeLevelId
      ? buildRecordLookup(rawId, '', 2)
      : { isValid: true, clause: 'id = $2', param: rawId };
    if (!lookup.isValid) continue;

    const updatedPart = hasUpdatedAt ? ', updated_at = now()' : '';
    const res = await db.query(
      `UPDATE ${table}
          SET deleted_at = now(),
              deleted_by_user_id = $3${extraSetSql}${updatedPart}
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND ${lookup.clause}${extraWhereSql}
        RETURNING *;`,
      [companyId, lookup.param, userId || null]
    );
    if (res.rows.length > 0) deletedRows.push(res.rows[0]);
  }

  return { deletedCount: deletedRows.length, deletedRows };
}
