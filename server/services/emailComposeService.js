import crypto from 'crypto';
import { getMergeFieldsForModule, escapeHtml } from './documentEngine.js';
import { resolveEmailConfig, DEFAULT_RESEND_SENDER_EMAIL, DEFAULT_SENDER_EMAIL } from './emailService.js';
import { createOrGetInvoicePortalToken, buildInvoicePortalUrl } from './invoicePortalService.js';
import { resolveAssetUrlForStorage, isAllowedR2PublicUrl, fetchR2ObjectByUrl } from './objectStorage.js';
import { hydrateTemplateRecords } from './templateContentStorage.js';

export const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB

const DEFAULT_INVOICE_FOLLOWUP_HTML =
  '<p>Dear ${Customer.customer_name},</p>' +
  '<p>We hope you are doing well.</p>' +
  '<p>This is a friendly reminder that invoice <strong>${Invoice.invoice_number}</strong>, amounting to <strong>${Invoice.total_amount}</strong>, is due on <strong>${Invoice.due_date}</strong>.</p>' +
  '<p>You can review the invoice and complete your payment using the link below.</p>' +
  '<p style="margin:20px 0;"><a href="${Invoice.payment_url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-weight:600;font-size:14px;padding:10px 20px;border-radius:8px;text-decoration:none;">View Invoice &amp; Pay</a></p>' +
  '<p>If you have already completed the payment, please disregard this reminder.</p>' +
  '<p>If you have any questions or need assistance, feel free to contact us.</p>' +
  '<p>Thank you for your business!</p>' +
  '<p>Best regards,<br/><strong>${Company.company_name}</strong><br/>${Company.email}<br/>${Company.phone}</p>';

const DEFAULT_INVOICE_FOLLOWUP_SUBJECT =
  'Friendly Reminder: Invoice ${Invoice.invoice_number} – Payment Due';

/**
 * Ensures the built-in Invoice Follow-up email template exists for a workspace.
 */
export async function ensureDefaultEmailTemplates(db, companyId) {
  if (!db || !companyId) return;
  try {
    await db.query(
      `INSERT INTO communication_templates (
         company_id, template_key, channel, module_api_name, name, description, subject, body_content, variables, is_system
       ) VALUES ($1, 'INVOICE_FOLLOW_UP', 'EMAIL', 'invoices', 'Invoice Follow-up', $2, $3, $4, $5::jsonb, true)
       ON CONFLICT (company_id, template_key) DO NOTHING;`,
      [
        companyId,
        'Friendly payment reminder with Invoice & Customer merge fields and View Invoice & Pay button.',
        DEFAULT_INVOICE_FOLLOWUP_SUBJECT,
        DEFAULT_INVOICE_FOLLOWUP_HTML,
        JSON.stringify([
          'Customer.customer_name',
          'Invoice.invoice_number',
          'Invoice.total_amount',
          'Invoice.due_date',
          'Invoice.payment_url',
          'Company.company_name',
          'Company.email',
          'Company.phone',
        ]),
      ]
    );
  } catch {
    // Graceful no-op before V062 runs
  }
}

/**
 * Normalizes module / sourceType identifiers cleanly across system and custom modules.
 */
export function normalizeModuleAndSourceType(rawModule, rawSourceType) {
  const m = String(rawModule || '').trim().toLowerCase();
  const s = String(rawSourceType || '').trim().toUpperCase();

  const mapFromSource = {
    INVOICE: 'invoices',
    CUSTOMER: 'customers',
    VENDOR: 'vendors',
    ORDER: 'orders',
    QUOTATION: 'quotations',
    PAYMENT: 'payments',
    PRODUCT: 'products',
    EXPENSE: 'expenses',
    TASK: 'tasks',
    GENERAL: 'general',
  };

  const mapToSource = {
    invoices: 'INVOICE',
    invoice: 'INVOICE',
    customers: 'CUSTOMER',
    customer: 'CUSTOMER',
    vendors: 'VENDOR',
    vendor: 'VENDOR',
    orders: 'ORDER',
    order: 'ORDER',
    quotations: 'QUOTATION',
    quotation: 'QUOTATION',
    payments: 'PAYMENT',
    payment: 'PAYMENT',
    products: 'PRODUCT',
    product: 'PRODUCT',
    expenses: 'EXPENSE',
    expense: 'EXPENSE',
    tasks: 'TASK',
    task: 'TASK',
    general: 'GENERAL',
  };

  const moduleApiName = m
    ? m === 'invoice'
      ? 'invoices'
      : m === 'customer'
      ? 'customers'
      : m === 'vendor'
      ? 'vendors'
      : m === 'order'
      ? 'orders'
      : m === 'quotation'
      ? 'quotations'
      : m === 'payment'
      ? 'payments'
      : m === 'product'
      ? 'products'
      : m === 'expense'
      ? 'expenses'
      : m === 'task'
      ? 'tasks'
      : m
    : mapFromSource[s] || 'general';

  const sourceType = s || mapToSource[moduleApiName] || 'CUSTOM_RECORD';
  return { moduleApiName, sourceType };
}

/**
 * Strips dangerous HTML vectors (script/iframe/object, on* handlers, unsafe href schemes).
 */
export function sanitizeComposeHtml(html) {
  let clean = String(html || '');
  clean = clean
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, ' $1="#"');
  return clean;
}

/**
 * Extracts readable plain text from email HTML.
 */
export function htmlToPlainText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Validates links inside HTML before dispatch to reject unsafe URL protocols.
 */
export function validateComposeLinks(html) {
  const raw = String(html || '');
  const hrefMatches = [...raw.matchAll(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
  const invalidLinks = [];
  for (const m of hrefMatches) {
    const url = String(m[1] ?? m[2] ?? '').trim();
    if (!url || url === '#' || url.startsWith('${') || url.startsWith('{{')) continue;
    if (/^(?:javascript|vbscript|data:text\/html):/i.test(url)) {
      invalidLinks.push(url);
      continue;
    }
    if (!/^(?:https?:\/\/|mailto:|tel:|\/)/i.test(url)) {
      invalidLinks.push(url);
    }
  }
  return {
    valid: invalidLinks.length === 0,
    invalidLinks,
  };
}

function formatMoney(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return String(val ?? '');
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDateClean(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  const str = String(val).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : str;
}

/**
 * Resolves company, user, record, and related record values into a case-insensitive merge map.
 */
export async function buildMergeContextForRecord(
  db,
  { companyId, userId = null, moduleApiName = 'general', sourceType = 'GENERAL', sourceId = null, baseUrl = '' }
) {
  const normalized = normalizeModuleAndSourceType(moduleApiName, sourceType);
  const effectiveModule = normalized.moduleApiName;
  const effectiveSource = normalized.sourceType;
  const mergeMap = new Map();

  const setToken = (key, value) => {
    if (value === undefined || value === null) return;
    const str = String(value).trim();
    if (!str) return;
    const cleanKey = String(key).trim().toLowerCase();
    mergeMap.set(cleanKey, str);
  };

  let recordLabel = '';
  let recipientEmail = '';
  let recipientName = '';
  let customerId = null;

  if (!db || !companyId) {
    return { mergeMap, recordLabel, recipientEmail, recipientName, customerId, moduleApiName: effectiveModule, sourceType: effectiveSource };
  }

  // 1. Company profile & settings
  const compRes = await db.query(
    `SELECT c.display_name, c.legal_name, c.country_code,
            g.gstin, g.state_name,
            (SELECT setting_value FROM company_settings WHERE company_id = c.id AND setting_key = 'contact_email' LIMIT 1) AS contact_email,
            (SELECT setting_value FROM company_settings WHERE company_id = c.id AND setting_key = 'contact_phone' LIMIT 1) AS contact_phone,
            (SELECT setting_value FROM company_settings WHERE company_id = c.id AND setting_key = 'address_line1' LIMIT 1) AS address_line1,
            (SELECT setting_value FROM company_settings WHERE company_id = c.id AND setting_key = 'city' LIMIT 1) AS city,
            (SELECT setting_value FROM company_settings WHERE company_id = c.id AND setting_key = 'postal_code' LIMIT 1) AS postal_code,
            (SELECT setting_value FROM company_settings WHERE company_id = c.id AND setting_key = 'website' LIMIT 1) AS website
     FROM companies c
     LEFT JOIN company_gst_profiles g ON g.company_id = c.id
     WHERE c.id = $1 LIMIT 1;`,
    [companyId]
  );

  const comp = compRes.rows[0] || {};
  const companyCfg = await resolveEmailConfig(db, companyId).catch(() => ({}));
  const companyEmail =
    comp.contact_email || companyCfg.replyTo || companyCfg.fromEmail || 'billing@inaiyakanakku.com';
  const companyPhone = comp.contact_phone || '+91 98421 00000';
  const companyName = comp.display_name || comp.legal_name || 'Inaiya Kanakku';

  setToken('company.company_name', companyName);
  setToken('company.display_name', comp.display_name || companyName);
  setToken('company.legal_name', comp.legal_name || companyName);
  setToken('company.email', companyEmail);
  setToken('company.contact_email', companyEmail);
  setToken('company.phone', companyPhone);
  setToken('company.contact_phone', companyPhone);
  setToken('company.gstin', comp.gstin || '');
  setToken('company.address_line1', comp.address_line1 || '');
  setToken('company.city', comp.city || '');
  setToken('company.state_name', comp.state_name || '');
  setToken('company.postal_code', comp.postal_code || '');
  setToken('company.website', comp.website || '');
  setToken('company_name', companyName);

  // 2. Current User
  if (userId) {
    const userRes = await db.query(
      `SELECT id, display_name, email_normalized FROM users WHERE id = $1 LIMIT 1;`,
      [userId]
    );
    const u = userRes.rows[0];
    if (u) {
      setToken('current_user.display_name', u.display_name);
      setToken('current_user.email', u.email_normalized);
      setToken('currentuser.display_name', u.display_name);
      setToken('currentuser.email', u.email_normalized);
    }
  }

  // 3. Record + Related Record context
  if (sourceId) {
    const sid = String(sourceId).trim();

    if (effectiveSource === 'INVOICE' || effectiveModule === 'invoices') {
      const invRes = await db.query(
        `SELECT i.*, c.display_name AS c_display_name, c.legal_name AS c_legal_name,
                c.email AS c_email, c.phone AS c_phone, c.customer_code AS c_code,
                c.gstin AS c_gstin, c.billing_address AS c_billing_address,
                c.billing_city AS c_city, c.billing_state AS c_state, c.billing_pincode AS c_pin
         FROM invoices i
         LEFT JOIN customers c ON c.id = i.customer_id
         WHERE i.company_id = $1 AND i.deleted_at IS NULL
           AND (i.id::text = $2 OR i.public_id::text = $2 OR i.org_record_id::text = $2)
         LIMIT 1;`,
        [companyId, sid]
      );
      const inv = invRes.rows[0];
      if (inv) {
        recordLabel = `${inv.invoice_number} · ${inv.customer_name || ''}`.replace(/ · $/, '');
        customerId = inv.customer_id || null;
        recipientEmail = inv.c_email || inv.customer_email || '';
        recipientName = inv.c_display_name || inv.customer_name || '';

        let paymentUrl = baseUrl ? `${String(baseUrl).replace(/\/+$/, '')}/#/invoices/${inv.id}` : '';
        try {
          const { tokenRow } = await createOrGetInvoicePortalToken(db, {
            companyId,
            invoiceId: inv.id,
            userId,
          });
          if (tokenRow?.token) {
            paymentUrl = buildInvoicePortalUrl(baseUrl || 'https://www.inaiyakanakku.com', tokenRow.token);
          }
        } catch {
          // Safe fallback to app URL
        }

        const formattedTotal = formatMoney(inv.grand_total);
        const formattedBalance = formatMoney(inv.balance_due);
        const formattedPaid = formatMoney(inv.amount_paid);
        const formattedDue = inv.due_date ? formatDateClean(inv.due_date) : 'Immediate';
        const formattedIssue = formatDateClean(inv.issue_date);

        setToken('invoice.invoice_number', inv.invoice_number);
        setToken('invoice.number', inv.invoice_number);
        setToken('invoices.invoice_number', inv.invoice_number);
        setToken('document.document_number', inv.invoice_number);
        setToken('invoice_number', inv.invoice_number);

        setToken('invoice.total_amount', formattedTotal);
        setToken('invoice.amount', formattedTotal);
        setToken('invoice.grand_total', formattedTotal);
        setToken('document.grand_total', formattedTotal);
        setToken('document.net_amount', formattedBalance);
        setToken('grand_total', formattedTotal);
        setToken('invoice.balance_due', formattedBalance);
        setToken('balance_due', formattedBalance);
        setToken('document.already_paid', formattedPaid);
        setToken('document.subtotal', formatMoney(inv.subtotal));
        setToken('document.tax_total', formatMoney(inv.tax_total));

        setToken('invoice.due_date', formattedDue);
        setToken('document.due_date', formattedDue);
        setToken('due_date', formattedDue);
        setToken('invoice.issue_date', formattedIssue);
        setToken('document.issue_date', formattedIssue);
        setToken('invoice.status', inv.status);
        setToken('invoice.place_of_supply', inv.place_of_supply);
        setToken('document.place_of_supply', inv.place_of_supply);
        setToken('document.notes', inv.notes || '');
        setToken('invoice.notes', inv.notes || '');
        setToken('invoice.payment_url', paymentUrl);
        setToken('document.payment_url', paymentUrl);

        setToken('customer.customer_name', recipientName);
        setToken('customer.name', recipientName);
        setToken('customers.customer_name', recipientName);
        setToken('customers.name', recipientName);
        setToken('customer_name', recipientName);
        setToken('customer.email', recipientEmail);
        setToken('customers.email', recipientEmail);
        setToken('customer.phone', inv.c_phone || '');
        setToken('customers.phone', inv.c_phone || '');
        setToken('customer.customer_code', inv.c_code || '');
        setToken('customers.customer_code', inv.c_code || '');
        setToken('customer.gstin', inv.c_gstin || '');
        setToken('customers.gstin', inv.c_gstin || '');
        setToken('customers.address', inv.c_billing_address || inv.billing_address || '');
        setToken('customers.city', inv.c_city || '');
        setToken('customers.state_name', inv.c_state || '');
        setToken('customers.postal_code', inv.c_pin || '');
      }
    } else if (effectiveSource === 'CUSTOMER' || effectiveModule === 'customers') {
      const cRes = await db.query(
        `SELECT * FROM customers WHERE company_id = $1 AND deleted_at IS NULL
           AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2) LIMIT 1;`,
        [companyId, sid]
      );
      const cust = cRes.rows[0];
      if (cust) {
        recordLabel = cust.display_name;
        customerId = cust.id;
        recipientEmail = cust.email || '';
        recipientName = cust.display_name || '';
        setToken('customer.customer_name', cust.display_name);
        setToken('customer.name', cust.display_name);
        setToken('customers.customer_name', cust.display_name);
        setToken('customers.name', cust.display_name);
        setToken('customer_name', cust.display_name);
        setToken('customers.customer_code', cust.customer_code || '');
        setToken('customers.gstin', cust.gstin || '');
        setToken('customers.phone', cust.phone || '');
        setToken('customer.phone', cust.phone || '');
        setToken('customers.email', cust.email || '');
        setToken('customer.email', cust.email || '');
        setToken('customers.address', cust.billing_address || '');
        setToken('customers.city', cust.billing_city || '');
        setToken('customers.state_name', cust.billing_state || '');
        setToken('customers.postal_code', cust.billing_pincode || '');
      }
    } else if (effectiveSource === 'VENDOR' || effectiveModule === 'vendors') {
      const vRes = await db.query(
        `SELECT * FROM vendors WHERE company_id = $1 AND deleted_at IS NULL
           AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2) LIMIT 1;`,
        [companyId, sid]
      );
      const ven = vRes.rows[0];
      if (ven) {
        recordLabel = ven.display_name;
        recipientEmail = ven.email || '';
        recipientName = ven.display_name || '';
        setToken('vendor.vendor_name', ven.display_name);
        setToken('vendors.vendor_name', ven.display_name);
        setToken('vendors.vendor_code', ven.vendor_code || '');
        setToken('vendors.gstin', ven.gstin || '');
        setToken('vendors.contact_person', ven.contact_person || '');
        setToken('vendors.phone', ven.phone || '');
        setToken('vendors.email', ven.email || '');
        setToken('vendors.address', ven.address || '');
      }
    } else if (effectiveSource === 'ORDER' || effectiveModule === 'orders') {
      const oRes = await db.query(
        `SELECT o.*, c.email AS c_email, c.phone AS c_phone, c.display_name AS c_name, c.gstin AS c_gstin
         FROM orders o
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.company_id = $1 AND o.deleted_at IS NULL
           AND (o.id::text = $2 OR o.public_id::text = $2 OR o.org_record_id::text = $2)
         LIMIT 1;`,
        [companyId, sid]
      );
      const ord = oRes.rows[0];
      if (ord) {
        recordLabel = `${ord.order_number} · ${ord.customer_name}`;
        customerId = ord.customer_id || null;
        recipientEmail = ord.c_email || '';
        recipientName = ord.c_name || ord.customer_name || '';
        setToken('order.order_number', ord.order_number);
        setToken('orders.order_number', ord.order_number);
        setToken('orders.order_date', formatDateClean(ord.order_date));
        setToken('orders.delivery_date', formatDateClean(ord.due_date));
        setToken('orders.customer_name', ord.customer_name);
        setToken('orders.status', ord.status);
        setToken('orders.total_amount', formatMoney(ord.total_amount));
        setToken('orders.subtotal', formatMoney(ord.subtotal));
        setToken('orders.tax_total', formatMoney(ord.tax_total));
        setToken('orders.notes', ord.notes || '');
        setToken('customer.customer_name', recipientName);
        setToken('customers.customer_name', recipientName);
        setToken('customers.email', recipientEmail);
        setToken('customers.phone', ord.c_phone || '');
      }
    } else if (effectiveSource === 'QUOTATION' || effectiveModule === 'quotations') {
      const qRes = await db.query(
        `SELECT q.*, c.email AS c_email, c.phone AS c_phone, c.display_name AS c_name
         FROM quotations q
         LEFT JOIN customers c ON c.id = q.customer_id
         WHERE q.company_id = $1 AND q.deleted_at IS NULL
           AND (q.id::text = $2 OR q.public_id::text = $2 OR q.org_record_id::text = $2)
         LIMIT 1;`,
        [companyId, sid]
      );
      const quo = qRes.rows[0];
      if (quo) {
        recordLabel = `${quo.quotation_number} · ${quo.customer_name}`;
        customerId = quo.customer_id || null;
        recipientEmail = quo.c_email || '';
        recipientName = quo.c_name || quo.customer_name || '';
        setToken('quotation.quotation_number', quo.quotation_number);
        setToken('quotations.quotation_number', quo.quotation_number);
        setToken('document.document_number', quo.quotation_number);
        setToken('quotations.grand_total', formatMoney(quo.grand_total));
        setToken('document.grand_total', formatMoney(quo.grand_total));
        setToken('quotations.issue_date', formatDateClean(quo.issue_date));
        setToken('quotations.expiry_date', formatDateClean(quo.expiry_date));
        setToken('customer.customer_name', recipientName);
        setToken('customers.customer_name', recipientName);
        setToken('customers.email', recipientEmail);
        setToken('customers.phone', quo.c_phone || '');
      }
    } else if (effectiveSource === 'PAYMENT' || effectiveModule === 'payments') {
      const pRes = await db.query(
        `SELECT p.*, c.email AS c_email, c.phone AS c_phone, c.display_name AS c_name
         FROM payments p
         LEFT JOIN customers c ON c.id = p.customer_id
         WHERE p.company_id = $1 AND p.deleted_at IS NULL
           AND (p.id::text = $2 OR p.public_id::text = $2 OR p.org_record_id::text = $2)
         LIMIT 1;`,
        [companyId, sid]
      );
      const pmt = pRes.rows[0];
      if (pmt) {
        recordLabel = `${pmt.payment_number} · ${pmt.customer_name}`;
        customerId = pmt.customer_id || null;
        recipientEmail = pmt.c_email || '';
        recipientName = pmt.c_name || pmt.customer_name || '';
        setToken('payments.payment_number', pmt.payment_number);
        setToken('payments.amount', formatMoney(pmt.amount));
        setToken('payments.payment_date', formatDateClean(pmt.payment_date));
        setToken('payments.payment_mode', pmt.payment_method);
        setToken('payments.reference_number', pmt.reference_number || '');
        setToken('payments.status', pmt.status);
        setToken('payments.notes', pmt.notes || '');
        setToken('customers.name', recipientName);
        setToken('customer.customer_name', recipientName);
        setToken('customers.email', recipientEmail);
        setToken('customers.phone', pmt.c_phone || '');
        setToken('invoices.invoice_number', pmt.invoice_number || '');
      }
    } else {
      // Custom module / CUSTOM_RECORD resolution (Leads, Deals, Assets, any custom module)
      const crRes = await db.query(
        `SELECT cr.*, cm.api_name AS module_api_name, cm.label_singular
         FROM custom_records cr
         JOIN custom_modules cm ON cm.id = cr.module_id
         WHERE cr.company_id = $1 AND cr.deleted_at IS NULL
           AND (cr.id::text = $2 OR cr.public_id::text = $2 OR cr.org_record_id::text = $2)
         LIMIT 1;`,
        [companyId, sid]
      );
      const cr = crRes.rows[0];
      if (cr) {
        const data = cr.data && typeof cr.data === 'object' ? cr.data : {};
        recordLabel = cr.record_number || data.name || data.title || cr.id;
        const modName = cr.module_api_name || effectiveModule;
        const singular = String(cr.label_singular || modName).toLowerCase().replace(/\s+/g, '_');

        setToken(`${modName}.record_number`, cr.record_number || '');
        setToken(`${modName}.status`, cr.status || '');

        for (const [k, v] of Object.entries(data)) {
          if (v === undefined || v === null) continue;
          const cleanField = String(k).toLowerCase();
          setToken(`${modName}.${cleanField}`, v);
          setToken(`${singular}.${cleanField}`, v);
          setToken(cleanField, v);
          if (!recipientEmail && (cleanField.includes('email')) && typeof v === 'string' && v.includes('@')) {
            recipientEmail = v.trim();
          }
          if (!recipientName && (cleanField === 'name' || cleanField === 'full_name' || cleanField === 'contact_name')) {
            recipientName = String(v).trim();
          }
        }
      }
    }
  }

  return {
    mergeMap,
    recordLabel,
    recipientEmail,
    recipientName,
    customerId,
    moduleApiName: effectiveModule,
    sourceType: effectiveSource,
  };
}

/**
 * Resolves ${Module.field} and {{field}} merge placeholders into an editable snapshot,
 * reporting any unresolved tokens so users can review/fill them before sending.
 */
export function renderComposeTemplate({ subject = '', bodyHtml = '', mergeMap = new Map() }) {
  const unresolvedSet = new Set();

  const replaceText = (raw, { escapeForHtml = false } = {}) => {
    let out = String(raw || '');
    // Replace legacy literal "[View Invoice & Pay]" placeholder if present outside an anchor tag
    if (escapeForHtml && out.includes('[View Invoice & Pay]') && mergeMap.has('invoice.payment_url')) {
      const url = escapeHtml(mergeMap.get('invoice.payment_url'));
      out = out.replace(
        /\[View Invoice &(?:amp;)? Pay\]/g,
        `<a href="${url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-weight:600;font-size:14px;padding:10px 20px;border-radius:8px;text-decoration:none;">View Invoice &amp; Pay</a>`
      );
    }

    // Replace ${Namespace.field} placeholders
    out = out.replace(/\$\{\s*([A-Za-z0-9_.-]+)\s*\}/g, (match, tokenKey) => {
      const lookup = String(tokenKey).trim().toLowerCase();
      if (mergeMap.has(lookup)) {
        const val = mergeMap.get(lookup);
        return escapeForHtml ? escapeHtml(val) : val;
      }
      const shortKey = lookup.includes('.') ? lookup.split('.').slice(1).join('.') : lookup;
      if (mergeMap.has(shortKey)) {
        const val = mergeMap.get(shortKey);
        return escapeForHtml ? escapeHtml(val) : val;
      }
      unresolvedSet.add(match);
      return match;
    });

    // Replace {{field}} placeholders
    out = out.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (match, tokenKey) => {
      const lookup = String(tokenKey).trim().toLowerCase();
      if (mergeMap.has(lookup)) {
        const val = mergeMap.get(lookup);
        return escapeForHtml ? escapeHtml(val) : val;
      }
      unresolvedSet.add(match);
      return match;
    });

    return out;
  };

  const resolvedSubject = replaceText(subject, { escapeForHtml: false });
  const resolvedHtml = sanitizeComposeHtml(replaceText(bodyHtml, { escapeForHtml: true }));
  const resolvedText = htmlToPlainText(resolvedHtml);

  return {
    subject: resolvedSubject,
    bodyHtml: resolvedHtml,
    bodyText: resolvedText,
    unresolvedTokens: Array.from(unresolvedSet),
  };
}

/**
 * Loads context-aware templates (both communication_templates and Email templates from Email Template Builder).
 */
export async function listContextualEmailTemplates(db, companyId, moduleApiName = 'general') {
  await ensureDefaultEmailTemplates(db, companyId);

  const normalizedMod = normalizeModuleAndSourceType(moduleApiName, '').moduleApiName;

  const commRes = await db.query(
    `SELECT id, template_key, name, description, module_api_name, subject, body_content, variables, is_system
     FROM communication_templates
     WHERE company_id = $1 AND channel = 'EMAIL'
     ORDER BY is_system DESC, name ASC;`,
    [companyId]
  );

  let docTemplates = [];
  try {
    const docRes = await db.query(
      `SELECT * FROM document_templates
       WHERE company_id = $1
         AND deleted_at IS NULL
         AND is_active = true
         AND (UPPER(COALESCE(document_purpose, '')) = 'EMAIL' OR LOWER(module_api_name) = 'email_templates')
       ORDER BY is_default DESC, updated_at DESC;`,
      [companyId]
    );
    docTemplates = await hydrateTemplateRecords(docRes.rows, db);
  } catch {
    docTemplates = [];
  }

  const combined = [
    ...commRes.rows.map((t) => {
      const tmplMod = normalizeModuleAndSourceType(t.module_api_name || 'general', '').moduleApiName;
      const isContextMatch =
        normalizedMod === 'general' ||
        tmplMod === normalizedMod ||
        tmplMod === 'general' ||
        tmplMod === 'email_templates';
      return {
        id: t.id,
        templateKey: t.template_key,
        name: t.name,
        description: t.description || '',
        moduleApiName: tmplMod,
        subject: t.subject || '',
        bodyHtml: t.body_content || '',
        bodyText: htmlToPlainText(t.body_content || ''),
        variables: Array.isArray(t.variables) ? t.variables : [],
        source: 'COMMUNICATION_TEMPLATE',
        isSystem: Boolean(t.is_system),
        isContextMatch,
      };
    }),
    ...docTemplates.map((d) => {
      const tmplMod = normalizeModuleAndSourceType(d.module_api_name || 'email_templates', '').moduleApiName;
      const sampleSubject =
        (d.sample_data && typeof d.sample_data === 'object' ? d.sample_data.subject : '') || d.name;
      const isContextMatch =
        normalizedMod === 'general' ||
        tmplMod === normalizedMod ||
        tmplMod === 'email_templates';
      return {
        id: d.id,
        templateKey: `DOC_TMPL_${d.id.slice(0, 8).toUpperCase()}`,
        name: d.name,
        description: d.description || 'Email Template Builder layout',
        moduleApiName: tmplMod,
        subject: String(sampleSubject || d.name),
        bodyHtml: d.content_html || '',
        bodyText: htmlToPlainText(d.content_html || ''),
        variables: [],
        source: 'DOCUMENT_TEMPLATE',
        isSystem: false,
        isContextMatch,
      };
    }),
  ];

  // Prioritize matching context templates first while keeping all templates searchable
  combined.sort((a, b) => {
    if (a.isContextMatch !== b.isContextMatch) return a.isContextMatch ? -1 : 1;
    if (a.isSystem !== b.isSystem) return a.isSystem ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return combined;
}

/**
 * Returns full composer initialization context for any module/record or global launch.
 */
export async function getComposeContext(
  db,
  { companyId, userId = null, moduleApiName = 'general', sourceType = 'GENERAL', sourceId = null, baseUrl = '' }
) {
  const emailCfg = await resolveEmailConfig(db, companyId).catch(() => ({}));
  const compRes = await db.query(`SELECT display_name FROM companies WHERE id = $1 LIMIT 1;`, [companyId]);
  const userRes = userId
    ? await db.query(`SELECT display_name, email_normalized FROM users WHERE id = $1 LIMIT 1;`, [userId])
    : { rows: [] };

  const companyDisplayName = compRes.rows[0]?.display_name || 'Inaiya Kanakku';
  const currentUser = userRes.rows[0] || null;

  const senderAccounts = [];
  const primaryEmail =
    emailCfg.fromEmail ||
    (emailCfg.provider === 'RESEND' ? DEFAULT_RESEND_SENDER_EMAIL : DEFAULT_SENDER_EMAIL);
  senderAccounts.push({
    email: primaryEmail,
    name: emailCfg.fromName || companyDisplayName,
    replyTo: emailCfg.replyTo || primaryEmail,
    label: `${emailCfg.fromName || companyDisplayName} • ${primaryEmail}`,
    mode: emailCfg.mode || 'PLATFORM_DEFAULT',
    isDefault: true,
  });

  if (emailCfg.replyTo && emailCfg.replyTo.toLowerCase() !== primaryEmail.toLowerCase()) {
    senderAccounts.push({
      email: emailCfg.replyTo,
      name: emailCfg.fromName || companyDisplayName,
      replyTo: emailCfg.replyTo,
      label: `${companyDisplayName} Reply Inbox • ${emailCfg.replyTo}`,
      mode: 'COMPANY_INBOX',
      isDefault: false,
    });
  }

  if (
    currentUser?.email_normalized &&
    !senderAccounts.some((s) => s.email.toLowerCase() === currentUser.email_normalized.toLowerCase())
  ) {
    senderAccounts.push({
      email: currentUser.email_normalized,
      name: currentUser.display_name || companyDisplayName,
      replyTo: currentUser.email_normalized,
      label: `${currentUser.display_name || 'My Account'} • ${currentUser.email_normalized}`,
      mode: 'USER_IDENTITY',
      isDefault: false,
    });
  }

  const normalized = normalizeModuleAndSourceType(moduleApiName, sourceType);
  const effectiveModule = normalized.moduleApiName;

  const [templates, mergeGroupsRaw, sigRes, resolvedRecord, custSugRes, venSugRes, customModRes] =
    await Promise.all([
      listContextualEmailTemplates(db, companyId, effectiveModule),
      getMergeFieldsForModule(db, companyId, effectiveModule).catch(() => []),
      db
        .query(
          `SELECT id, title, signer_name, signer_designation, image_data, is_default
           FROM signature_assets
           WHERE company_id = $1
           ORDER BY is_default DESC, created_at DESC LIMIT 10;`,
          [companyId]
        )
        .catch(() => ({ rows: [] })),
      buildMergeContextForRecord(db, {
        companyId,
        userId,
        moduleApiName: effectiveModule,
        sourceType: normalized.sourceType,
        sourceId,
        baseUrl,
      }),
      db
        .query(
          `SELECT display_name, email FROM customers
           WHERE company_id = $1 AND deleted_at IS NULL AND email IS NOT NULL AND email != ''
           ORDER BY updated_at DESC LIMIT 25;`,
          [companyId]
        )
        .catch(() => ({ rows: [] })),
      db
        .query(
          `SELECT display_name, email FROM vendors
           WHERE company_id = $1 AND deleted_at IS NULL AND email IS NOT NULL AND email != ''
           ORDER BY updated_at DESC LIMIT 15;`,
          [companyId]
        )
        .catch(() => ({ rows: [] })),
      db
        .query(
          `SELECT id, api_name, label_singular, label_plural
           FROM custom_modules
           WHERE company_id = $1 AND status = 'ACTIVE'
           ORDER BY label_plural ASC;`,
          [companyId]
        )
        .catch(() => ({ rows: [] })),
    ]);

  // Include Invoice payment URL token cleanly in Invoice merge groups
  const mergeFieldGroups = Array.isArray(mergeGroupsRaw) ? [...mergeGroupsRaw] : [];
  if (effectiveModule === 'invoices' && mergeFieldGroups[0]?.tokens) {
    const hasPayToken = mergeFieldGroups[0].tokens.some((t) =>
      String(t.token).toLowerCase().includes('payment_url')
    );
    if (!hasPayToken) {
      mergeFieldGroups[0] = {
        ...mergeFieldGroups[0],
        tokens: [
          ...mergeFieldGroups[0].tokens,
          {
            token: '${Invoice.payment_url}',
            label: 'Invoice Portal Payment Link',
            example: 'https://www.inaiyakanakku.com/portal/invoice/...',
          },
        ],
      };
    }
  }

  // Build plain record serialized object of mergeMap entries for UI preview & live merge inspection
  const resolvedValues = {};
  for (const [k, v] of resolvedRecord.mergeMap.entries()) {
    resolvedValues[k] = v;
  }

  const recipientSuggestions = Array.from(
    new Map(
      [...custSugRes.rows, ...venSugRes.rows].map((r) => [
        String(r.email).trim().toLowerCase(),
        String(r.email).trim().toLowerCase(),
      ])
    ).values()
  );

  return {
    moduleApiName: resolvedRecord.moduleApiName,
    sourceType: resolvedRecord.sourceType,
    recordLabel: resolvedRecord.recordLabel,
    recipientEmail: resolvedRecord.recipientEmail,
    recipientName: resolvedRecord.recipientName,
    customerId: resolvedRecord.customerId,
    senderAccounts,
    templates,
    mergeFieldGroups,
    signatures: sigRes.rows,
    customModules: customModRes.rows,
    recipientSuggestions,
    resolvedValues,
  };
}

/**
 * Validates and persists an email attachment or inline image into Cloudflare R2
 * (`tenants/<companyId>/email-attachments/<id>.<ext>`), returning clean R2 URL + metadata.
 */
export async function storeEmailAttachmentAsset({ companyId, fileName, mimeType, size, dataUrl, inline = false }) {
  const cleanName = String(fileName || 'attachment').replace(/[^\w.\- ()]/g, '_').slice(0, 120);
  const cleanMime = String(mimeType || 'application/octet-stream').trim().toLowerCase();

  if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(cleanMime)) {
    const err = new Error(`File type "${cleanMime}" is not supported for email attachments.`);
    err.statusCode = 400;
    err.code = 'UNSUPPORTED_ATTACHMENT_TYPE';
    throw err;
  }

  const rawData = String(dataUrl || '').trim();
  const base64Body = rawData.includes(',') ? rawData.split(',')[1] : rawData;
  const approxBytes = Number(size) || Math.floor((base64Body.length * 3) / 4);
  if (approxBytes > MAX_ATTACHMENT_BYTES) {
    const err = new Error('Attachment exceeds the 10 MB maximum file size limit.');
    err.statusCode = 400;
    err.code = 'ATTACHMENT_TOO_LARGE';
    throw err;
  }

  const resolved = await resolveAssetUrlForStorage(rawData, {
    companyId,
    folder: inline ? 'email-inline-images' : 'email-attachments',
    fallbackMime: cleanMime,
  });

  return {
    id: crypto.randomUUID(),
    name: cleanName,
    mimeType: cleanMime,
    size: approxBytes,
    url: resolved.url,
    inline: Boolean(inline),
    storage: resolved.storage || 'r2',
  };
}

/**
 * Converts persisted attachment metadata (`url`, `name`, `mimeType`) into provider-compatible
 * `{ filename, content, contentType }` buffers for Nodemailer/Brevo/Resend when hosted on R2.
 */
export async function hydrateOutboundAttachments(attachments = []) {
  if (!Array.isArray(attachments) || attachments.length === 0) return [];
  const hydrated = [];
  for (const item of attachments) {
    if (!item || item.isExternalLink) continue;
    const rawUrl = String(item.url || '').trim();
    if (!rawUrl) continue;
    try {
      if (rawUrl.startsWith('data:')) {
        const match = rawUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
        if (match) {
          hydrated.push({
            filename: item.name || 'attachment',
            contentType: item.mimeType || match[1],
            content: Buffer.from(match[2], 'base64'),
            contentBase64: match[2],
            url: rawUrl,
          });
        }
      } else if (isAllowedR2PublicUrl(rawUrl)) {
        const fetched = await fetchR2ObjectByUrl(rawUrl);
        hydrated.push({
          filename: item.name || 'attachment',
          contentType: item.mimeType || fetched.contentType,
          content: fetched.buffer,
          contentBase64: fetched.buffer.toString('base64'),
          url: rawUrl,
        });
      }
    } catch (err) {
      console.warn('[EmailCompose] Attachment fetch skipped:', err.message);
    }
  }
  return hydrated;
}
