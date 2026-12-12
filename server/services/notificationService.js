import { getCompanySubscriptionAndUsage } from './subscriptionService.js';

export const USAGE_ALERT_THRESHOLDS = [80, 90, 95, 100];
export const ALLOWED_RECURRENCE_RULES = ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];
export const DEFAULT_NOTIFICATION_RETENTION_DAYS = 7;

export function normalizeRecurrenceRule(rule) {
  const clean = String(rule || 'NONE').trim().toUpperCase();
  return ALLOWED_RECURRENCE_RULES.includes(clean) ? clean : null;
}

/**
 * Computes the next scheduled timestamp for a recurring reminder, stepping forward
 * until strictly after `afterDate` so missed windows never trigger in a tight loop.
 */
export function computeNextRecurrenceDate(fromInput, recurrenceRule, afterDate = new Date()) {
  const rule = normalizeRecurrenceRule(recurrenceRule);
  if (!rule || rule === 'NONE') return null;

  const base = fromInput ? new Date(fromInput) : new Date(afterDate);
  if (Number.isNaN(base.getTime())) return null;

  const floorMs = new Date(afterDate).getTime();
  const next = new Date(base.getTime());

  const stepOnce = (d) => {
    if (rule === 'DAILY') {
      d.setUTCDate(d.getUTCDate() + 1);
    } else if (rule === 'WEEKLY') {
      d.setUTCDate(d.getUTCDate() + 7);
    } else if (rule === 'MONTHLY') {
      const targetDay = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + 1);
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(targetDay, lastDay));
    } else if (rule === 'YEARLY') {
      const targetMonth = d.getUTCMonth();
      const targetDay = d.getUTCDate();
      d.setUTCDate(1);
      d.setUTCFullYear(d.getUTCFullYear() + 1);
      d.setUTCMonth(targetMonth);
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), targetMonth + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(targetDay, lastDay));
    }
  };

  stepOnce(next);
  let guard = 0;
  while (next.getTime() <= floorMs && guard < 1000) {
    stepOnce(next);
    guard += 1;
  }

  return next.toISOString();
}

/**
 * Permanently clears notifications whose `notified_at` (or `created_at`) is older than
 * `retentionDays` (7 days by default).
 */
export async function purgeExpiredNotifications(
  db,
  { retentionDays = DEFAULT_NOTIFICATION_RETENTION_DAYS } = {}
) {
  if (!db) return 0;
  const days = Math.max(1, parseInt(String(retentionDays || DEFAULT_NOTIFICATION_RETENTION_DAYS), 10) || 7);
  try {
    const delRes = await db.query(
      `DELETE FROM in_app_notifications
       WHERE COALESCE(notified_at, created_at) < now() - ($1::text || ' days')::interval
       RETURNING id;`,
      [String(days)]
    );
    return delRes.rows.length;
  } catch (err) {
    console.warn('[NotificationService] Expired notification purge skipped:', err.message);
    return 0;
  }
}

const RECORD_FIELD_SCHEMAS = {
  INVOICE: {
    label: 'Invoice',
    defaultFields: [
      { key: 'invoice_number', label: 'Invoice Number' },
      { key: 'customer_name', label: 'Customer Name' },
      { key: 'grand_total', label: 'Grand Total (₹)' },
      { key: 'balance_due', label: 'Balance Due (₹)' },
      { key: 'amount_paid', label: 'Amount Paid (₹)' },
      { key: 'issue_date', label: 'Issue Date' },
      { key: 'due_date', label: 'Due Date' },
      { key: 'status', label: 'Status' },
      { key: 'customer_email', label: 'Customer Email' },
      { key: 'customer_phone', label: 'Customer Phone' },
    ],
  },
  CUSTOMER: {
    label: 'Customer',
    defaultFields: [
      { key: 'display_name', label: 'Customer Name' },
      { key: 'customer_code', label: 'Customer Code' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'gstin', label: 'GSTIN' },
      { key: 'customer_type', label: 'Customer Type' },
      { key: 'billing_address', label: 'Billing Address' },
      { key: 'status', label: 'Status' },
    ],
  },
  VENDOR: {
    label: 'Vendor',
    defaultFields: [
      { key: 'display_name', label: 'Vendor Name' },
      { key: 'vendor_code', label: 'Vendor Code' },
      { key: 'contact_person', label: 'Contact Person' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'payment_terms', label: 'Payment Terms' },
      { key: 'gstin', label: 'GSTIN' },
      { key: 'status', label: 'Status' },
    ],
  },
  QUOTATION: {
    label: 'Quotation',
    defaultFields: [
      { key: 'quotation_number', label: 'Quotation Number' },
      { key: 'customer_name', label: 'Customer Name' },
      { key: 'grand_total', label: 'Total Amount (₹)' },
      { key: 'issue_date', label: 'Issue Date' },
      { key: 'expiry_date', label: 'Expiry Date' },
      { key: 'status', label: 'Status' },
    ],
  },
  ORDER: {
    label: 'Order',
    defaultFields: [
      { key: 'order_number', label: 'Order Number' },
      { key: 'customer_name', label: 'Customer Name' },
      { key: 'total_amount', label: 'Order Total (₹)' },
      { key: 'order_date', label: 'Order Date' },
      { key: 'due_date', label: 'Due Date' },
      { key: 'status', label: 'Order Status' },
      { key: 'payment_status', label: 'Payment Status' },
    ],
  },
  PAYMENT: {
    label: 'Payment',
    defaultFields: [
      { key: 'payment_number', label: 'Payment Number' },
      { key: 'customer_name', label: 'Customer Name' },
      { key: 'invoice_number', label: 'Invoice Number' },
      { key: 'amount', label: 'Amount (₹)' },
      { key: 'payment_method', label: 'Method' },
      { key: 'reference_number', label: 'Reference' },
      { key: 'payment_date', label: 'Payment Date' },
      { key: 'status', label: 'Status' },
    ],
  },
  PRODUCT: {
    label: 'Product',
    defaultFields: [
      { key: 'name', label: 'Product Name' },
      { key: 'sku', label: 'SKU' },
      { key: 'hsn_sac', label: 'HSN / SAC' },
      { key: 'tax_rate', label: 'Tax Rate (%)' },
      { key: 'measurement_type', label: 'Measurement' },
      { key: 'sale_status', label: 'Status' },
    ],
  },
  EXPENSE: {
    label: 'Expense',
    defaultFields: [
      { key: 'expense_number', label: 'Expense Number' },
      { key: 'category_name', label: 'Category' },
      { key: 'vendor_name', label: 'Vendor Name' },
      { key: 'total_amount', label: 'Total Amount (₹)' },
      { key: 'expense_date', label: 'Expense Date' },
      { key: 'payment_method', label: 'Method' },
      { key: 'status', label: 'Status' },
    ],
  },
  TASK: {
    label: 'Task',
    defaultFields: [
      { key: 'title', label: 'Task Title' },
      { key: 'priority', label: 'Priority' },
      { key: 'due_date', label: 'Due Date' },
      { key: 'status', label: 'Status' },
    ],
  },
  CUSTOM_RECORD: {
    label: 'Custom Record',
    defaultFields: [
      { key: 'record_number', label: 'Record Number' },
      { key: 'status', label: 'Status' },
    ],
  },
  GENERAL: {
    label: 'General Reminder',
    defaultFields: [],
  },
};

function formatFieldDisplayValue(key, rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return '';
  if (rawValue instanceof Date) {
    return rawValue.toISOString().slice(0, 10);
  }
  const str = String(rawValue).trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
    return str.slice(0, 10);
  }
  const lowerKey = key.toLowerCase();
  if (
    (lowerKey.includes('total') ||
      lowerKey.includes('amount') ||
      lowerKey.includes('balance') ||
      lowerKey.includes('paid') ||
      lowerKey.includes('cost') ||
      lowerKey.includes('price')) &&
    !Number.isNaN(Number(str))
  ) {
    return `₹${Number(str).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }
  return str;
}

export function resolveRecordActionUrl(sourceType, sourceId, moduleId = null) {
  const st = String(sourceType || 'GENERAL').toUpperCase();
  switch (st) {
    case 'INVOICE':
      return sourceId ? `#invoices/${sourceId}` : '#invoices';
    case 'CUSTOMER':
      return '#customers';
    case 'VENDOR':
      return '#vendors';
    case 'QUOTATION':
      return '#quotations';
    case 'ORDER':
      return '#orders';
    case 'PAYMENT':
      return '#payments';
    case 'PRODUCT':
      return '#products';
    case 'EXPENSE':
      return '#expenses';
    case 'TASK':
      return '#tasks';
    case 'CUSTOM_RECORD':
      return moduleId ? `#custom/${moduleId}` : '#dashboard';
    default:
      return '#notifications';
  }
}

export function renderReminderMessage(template, values = {}) {
  const raw = String(template || '');
  if (!raw) return '';
  const normalizedMap = new Map();
  for (const [k, v] of Object.entries(values || {})) {
    normalizedMap.set(String(k).trim().toLowerCase(), v == null ? '' : String(v));
  }
  return raw.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, tokenKey) => {
    const clean = String(tokenKey).trim().toLowerCase();
    if (normalizedMap.has(clean)) {
      const val = normalizedMap.get(clean);
      return val !== '' ? val : match;
    }
    return match;
  });
}

/**
 * Fetches normalized field definitions + real values for a specific record (or generic catalog for a sourceType).
 */
export async function getRecordFieldsAndValues(
  db,
  { companyId, sourceType = 'GENERAL', sourceId = null, moduleId = null }
) {
  const st = String(sourceType || 'GENERAL').toUpperCase();
  const schema = RECORD_FIELD_SCHEMAS[st] || RECORD_FIELD_SCHEMAS.GENERAL;
  let values = {};
  let recordLabel = '';
  const dynamicCustomFields = [];

  if (db && companyId && sourceId) {
    try {
      if (st === 'INVOICE') {
        const res = await db.query(
          `SELECT i.invoice_number, i.customer_name, i.issue_date, i.due_date, i.status,
                  i.grand_total, i.amount_paid, i.balance_due, i.notes,
                  c.email AS customer_email, c.phone AS customer_phone
           FROM invoices i
           LEFT JOIN customers c ON c.id = i.customer_id
           WHERE i.company_id = $1 AND (i.id::text = $2 OR i.public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = `${res.rows[0].invoice_number || ''} · ${res.rows[0].customer_name || ''}`.replace(/^ · | · $/g, '');
        }
      } else if (st === 'CUSTOMER') {
        const res = await db.query(
          `SELECT display_name, customer_code, phone, email, gstin, customer_type, billing_address, status
           FROM customers WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = res.rows[0].display_name || '';
        }
      } else if (st === 'VENDOR') {
        const res = await db.query(
          `SELECT display_name, vendor_code, contact_person, phone, email, payment_terms, gstin, status
           FROM vendors WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = res.rows[0].display_name || '';
        }
      } else if (st === 'QUOTATION') {
        const res = await db.query(
          `SELECT quotation_number, customer_name, issue_date, expiry_date, status, grand_total
           FROM quotations WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = `${res.rows[0].quotation_number || ''} · ${res.rows[0].customer_name || ''}`.replace(/^ · | · $/g, '');
        }
      } else if (st === 'ORDER') {
        const res = await db.query(
          `SELECT order_number, customer_name, order_date, due_date, status, payment_status, total_amount
           FROM orders WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = `${res.rows[0].order_number || ''} · ${res.rows[0].customer_name || ''}`.replace(/^ · | · $/g, '');
        }
      } else if (st === 'PAYMENT') {
        const res = await db.query(
          `SELECT payment_number, customer_name, invoice_number, amount, payment_method, reference_number, payment_date, status
           FROM payments WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = `${res.rows[0].payment_number || ''} · ${res.rows[0].customer_name || ''}`.replace(/^ · | · $/g, '');
        }
      } else if (st === 'PRODUCT') {
        const res = await db.query(
          `SELECT name, sku, hsn_sac, tax_rate, measurement_type, sale_status
           FROM products WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = res.rows[0].name || '';
        }
      } else if (st === 'EXPENSE') {
        const res = await db.query(
          `SELECT expense_number, category_name, vendor_name, expense_date, total_amount, payment_method, status
           FROM expenses WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = `${res.rows[0].expense_number || ''} · ${res.rows[0].category_name || ''}`.replace(/^ · | · $/g, '');
        }
      } else if (st === 'TASK') {
        const res = await db.query(
          `SELECT title, priority, due_date, status
           FROM tasks WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (res.rows[0]) {
          values = res.rows[0];
          recordLabel = res.rows[0].title || '';
        }
      } else if (st === 'CUSTOM_RECORD') {
        const recRes = await db.query(
          `SELECT cr.id, cr.module_id, cr.record_number, cr.status, cr.data,
                  cm.label_singular AS module_label
           FROM custom_records cr
           LEFT JOIN custom_modules cm ON cm.id = cr.module_id
           WHERE cr.company_id = $1 AND (cr.id::text = $2 OR cr.public_id::text = $2 OR cr.org_record_id::text = $2) LIMIT 1;`,
          [companyId, String(sourceId)]
        );
        if (recRes.rows[0]) {
          const rec = recRes.rows[0];
          const dataObj = typeof rec.data === 'string' ? JSON.parse(rec.data || '{}') : (rec.data || {});
          values = {
            record_number: rec.record_number,
            status: rec.status,
            ...dataObj,
          };
          const resolvedModuleId = rec.module_id || moduleId;
          recordLabel = `${rec.module_label || 'Record'} ${rec.record_number || ''}`.trim();
          if (resolvedModuleId) {
            const fieldsRes = await db.query(
              `SELECT cf.api_name, cf.label
               FROM custom_fields cf
               LEFT JOIN custom_modules cm ON cm.id = cf.module_id
               WHERE cf.company_id = $1
                 AND (cf.module_id::text = $2 OR cm.public_id::text = $2 OR cm.org_record_id::text = $2)
                 AND cf.status = 'ACTIVE'
               ORDER BY cf.display_order ASC, cf.created_at ASC;`,
              [companyId, String(resolvedModuleId)]
            );
            for (const cf of fieldsRes.rows) {
              dynamicCustomFields.push({ key: cf.api_name, label: cf.label });
            }
          }
          // Include any extra JSON keys not yet in schema
          for (const dataKey of Object.keys(dataObj)) {
            if (!dynamicCustomFields.some((f) => f.key === dataKey)) {
              dynamicCustomFields.push({
                key: dataKey,
                label: dataKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
              });
            }
          }
        }
      }
    } catch {
      // Optional record lookup fallback
    }
  } else if (db && companyId && st === 'CUSTOM_RECORD' && moduleId) {
    try {
      const fieldsRes = await db.query(
        `SELECT api_name, label FROM custom_fields
         WHERE company_id = $1 AND module_id::text = $2 AND status = 'ACTIVE'
         ORDER BY display_order ASC, created_at ASC;`,
        [companyId, String(moduleId)]
      );
      for (const cf of fieldsRes.rows) {
        dynamicCustomFields.push({ key: cf.api_name, label: cf.label });
      }
    } catch {
      // Optional
    }
  }

  const formattedValues = {};
  for (const [k, v] of Object.entries(values)) {
    const fmt = formatFieldDisplayValue(k, v);
    if (fmt) formattedValues[k] = fmt;
  }

  const combinedFields = [...schema.defaultFields, ...dynamicCustomFields].map((f) => ({
    key: f.key,
    label: f.label,
    sampleValue: formattedValues[f.key] || '',
  }));

  return {
    sourceType: st,
    sourceLabel: schema.label,
    recordLabel,
    fields: combinedFields,
    values: formattedValues,
  };
}

/**
 * Evaluates current subscription usage vs limits at 80%, 90%, 95%, and 100% thresholds,
 * persisting idempotent 'USAGE_ALERT' notifications without duplicate spam.
 */
export async function syncUsageThresholdNotifications(
  db,
  { companyId, userId = null, snapshot = null }
) {
  if (!db || !companyId) return { usageSummary: [], insertedAlerts: [] };

  try {
    const subData = snapshot || (await getCompanySubscriptionAndUsage(db, companyId, userId));
    const plan = subData.plan;
    const usage = subData.usage || {};
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10).replace(/-/g, '');
    const monthKey = dayKey.slice(0, 6);

    const metrics = [
      {
        key: 'emails',
        label: 'Daily Emails',
        current: Number(usage.emailsToday || 0),
        limit: plan?.limits?.emailsPerDay ?? null,
        period: dayKey,
        actionUrl: '#settings/email_smtp',
      },
      {
        key: 'invoices',
        label: 'Monthly Invoices',
        current: Number(usage.invoicesThisMonth || 0),
        limit: plan?.limits?.invoicesPerMonth ?? null,
        period: monthKey,
        actionUrl: '#subscription',
      },
      {
        key: 'custom_modules',
        label: 'Custom Modules',
        current: Number(usage.customModules || 0),
        limit: plan?.limits?.customModules ?? null,
        period: `cap_${plan?.limits?.customModules ?? 'u'}`,
        actionUrl: '#subscription',
      },
      {
        key: 'team_users',
        label: 'Team Members',
        current: Number(usage.teamUsers || 0),
        limit: plan?.limits?.teamUsers ?? null,
        period: `cap_${plan?.limits?.teamUsers ?? 'u'}`,
        actionUrl: '#subscription',
      },
      {
        key: 'companies',
        label: 'Workspaces',
        current: Number(usage.companies || 1),
        limit: plan?.limits?.companies ?? null,
        period: `cap_${plan?.limits?.companies ?? 'u'}`,
        actionUrl: '#subscription',
      },
    ];

    const usageSummary = [];
    const insertedAlerts = [];

    for (const metric of metrics) {
      if (metric.limit === null || metric.limit <= 0) {
        usageSummary.push({
          key: metric.key,
          label: metric.label,
          current: metric.current,
          limit: null,
          percent: 0,
          thresholdsCrossed: [],
          highestThreshold: null,
          actionUrl: metric.actionUrl,
        });
        continue;
      }

      const rawPct = (metric.current * 100) / metric.limit;
      const percent = Math.min(100, Math.round(rawPct));
      const crossed = USAGE_ALERT_THRESHOLDS.filter((t) => rawPct >= t);
      const highestThreshold = crossed.length > 0 ? crossed[crossed.length - 1] : null;

      usageSummary.push({
        key: metric.key,
        label: metric.label,
        current: metric.current,
        limit: metric.limit,
        percent,
        thresholdsCrossed: crossed,
        highestThreshold,
        actionUrl: metric.actionUrl,
      });

      if (highestThreshold !== null) {
        const eventKey = `usage:${metric.key}:${metric.period}:t${highestThreshold}`;
        const isMax = highestThreshold === 100;
        const title = isMax
          ? `100% ${metric.label} Limit Reached (${metric.current}/${metric.limit})`
          : `${highestThreshold}% ${metric.label} Usage Alert (${metric.current}/${metric.limit})`;
        const extraHint =
          metric.key === 'emails'
            ? ' You can request additional daily email capacity or upgrade in Settings → Email & SMTP.'
            : ' Upgrade your plan from Profile → Subscription to unlock more capacity.';
        const message = isMax
          ? `You have reached 100% (${metric.current} of ${metric.limit}) of your ${plan.name} plan ${metric.label.toLowerCase()} quota.${extraHint}`
          : `You have completed ${percent}% (${metric.current} of ${metric.limit}) of your ${plan.name} plan ${metric.label.toLowerCase()} allowance.${extraHint}`;

        const ins = await db.query(
          `INSERT INTO in_app_notifications (
             company_id, user_id, title, message, category,
             link_url, action_url, event_key, metadata_json, is_read, notified_at
           ) VALUES (
             $1, $2, $3, $4, 'USAGE_ALERT',
             $5, $5, $6, $7::jsonb, false, now()
           )
           ON CONFLICT (company_id, event_key) WHERE event_key IS NOT NULL DO NOTHING
           RETURNING *;`,
          [
            companyId,
            userId,
            title,
            message,
            metric.actionUrl,
            eventKey,
            JSON.stringify({
              resourceType: metric.key,
              threshold: highestThreshold,
              current: metric.current,
              limit: metric.limit,
              percent,
              planId: plan.id,
              planName: plan.name,
            }),
          ]
        );
        if (ins.rows[0]) {
          insertedAlerts.push(ins.rows[0]);
        }
      }
    }

    return { usageSummary, insertedAlerts };
  } catch (err) {
    console.warn('[NotificationService] Usage threshold check skipped:', err.message);
    return { usageSummary: [], insertedAlerts: [] };
  }
}

/**
 * Promotes any PENDING reminders whose remind_at <= now() into TRIGGERED status and creates
 * an in-app 'REMINDER' notification with the rendered record-field message.
 */
export async function syncDueRecordReminders(db, { companyId }) {
  if (!db || !companyId) return [];
  try {
    const dueRes = await db.query(
      `UPDATE record_reminders
       SET status = 'TRIGGERED',
           notified_at = COALESCE(notified_at, now()),
           occurrence_count = COALESCE(occurrence_count, 0) + 1,
           updated_at = now()
       WHERE company_id = $1
         AND status = 'PENDING'
         AND remind_at <= now()
       RETURNING *;`,
      [companyId]
    );

    const notifications = [];
    for (const rem of dueRes.rows) {
      const actionUrl = resolveRecordActionUrl(rem.source_type, rem.source_id, rem.module_id);
      const prefix = rem.record_label ? `[${rem.record_label}] ` : '';
      const notifTitle = rem.title ? `${prefix}${rem.title}` : `${prefix}Record Reminder`;
      const occ = Number(rem.occurrence_count || 1);
      const eventKey = `reminder:${rem.id}:${occ}`;

      const ins = await db.query(
        `INSERT INTO in_app_notifications (
           company_id, user_id, title, message, category,
           link_url, action_url, source_type, source_id, reminder_id, event_key, metadata_json, is_read, notified_at
         ) VALUES (
           $1, $2, $3, $4, 'REMINDER',
           $5, $5, $6, $7, $8, $9, $10::jsonb, false, now()
         )
         ON CONFLICT (company_id, event_key) WHERE event_key IS NOT NULL DO NOTHING
         RETURNING *;`,
        [
          companyId,
          rem.user_id || null,
          notifTitle,
          rem.rendered_message || rem.message_template,
          actionUrl,
          rem.source_type,
          rem.source_id,
          rem.id,
          eventKey,
          JSON.stringify({
            reminderId: rem.id,
            sourceType: rem.source_type,
            sourceId: rem.source_id,
            moduleId: rem.module_id || null,
            recordLabel: rem.record_label || null,
            recurrenceRule: rem.recurrence_rule || 'NONE',
            occurrenceCount: occ,
          }),
        ]
      );
      if (ins.rows[0]) {
        notifications.push(ins.rows[0]);
      }
    }

    return notifications;
  } catch (err) {
    console.warn('[NotificationService] Due reminder sync skipped:', err.message);
    return [];
  }
}
