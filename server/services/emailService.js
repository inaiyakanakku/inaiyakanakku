import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { CircuitBreaker, fetchWithTimeout, retryWithJitter } from '../lib/resilience.js';
import { checkPlanQuota } from './subscriptionService.js';
import { syncUsageThresholdNotifications } from './notificationService.js';

const brevoBreaker = new CircuitBreaker('email-brevo', { failureThreshold: 4, cooldownMs: 30000, halfOpenMaxProbes: 1 });
const resendBreaker = new CircuitBreaker('email-resend', { failureThreshold: 4, cooldownMs: 30000, halfOpenMaxProbes: 1 });
const smtpBreaker = new CircuitBreaker('email-smtp', { failureThreshold: 4, cooldownMs: 30000, halfOpenMaxProbes: 1 });

async function resilientProviderFetch(breaker, url, options, timeoutMs = 10000) {
  return breaker.exec(() =>
    retryWithJitter(
      async () => {
        const resp = await fetchWithTimeout(url, options, timeoutMs);
        if (resp.status >= 500 || resp.status === 429) {
          const err = new Error(`Upstream email API HTTP ${resp.status}`);
          err.status = resp.status;
          throw err;
        }
        return resp;
      },
      { maxRetries: 2, baseDelayMs: 200, maxDelayMs: 1500 }
    )
  );
}

export const DEFAULT_SENDER_EMAIL = 'kanakkupro@gmail.com';
export const DEFAULT_SENDER_NAME = 'Kanakku Pro';
export const DEFAULT_RESEND_SENDER_EMAIL = 'noreply@mail.inaiyakanakku.com';
export const DEFAULT_RESEND_SENDER_NAME = 'Inaiya Kanakku';

const BASIC_EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

function stripEnvWrappers(value) {
  let s = String(value ?? '').trim();
  // Remove literal escaped newlines/tabs (e.g. "\n" pasted in hosting env UIs) and control chars
  s = s.replace(/(?:\\r|\\n|\\t)+$/g, '').replace(/[\r\n\t]+/g, ' ').trim();
  while (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Strips delimiters (`<`, `>`, `"`, `,`, `;`, newlines) that invalidate `Name <email>` headers.
 */
export function sanitizeDisplayName(rawName) {
  return stripEnvWrappers(rawName)
    .replace(/[<>"\\;,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a bare email address (and optional display name) from inputs such as
 * `"Name <user@domain.com>"`, `<user@domain.com>`, or `"user@domain.com"`.
 */
export function parseSenderIdentity(rawEmail, rawName = '') {
  const cleaned = stripEnvWrappers(rawEmail);
  let candidate = cleaned;
  let embeddedName = '';

  const bracketMatch = cleaned.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>?\s*$/);
  if (bracketMatch) {
    embeddedName = sanitizeDisplayName(bracketMatch[1]);
    candidate = bracketMatch[2].trim();
  } else {
    candidate = cleaned.replace(/[<>]/g, '').trim();
  }

  const email = BASIC_EMAIL_RE.test(candidate) ? candidate : '';
  const name = sanitizeDisplayName(rawName) || embeddedName;
  return { email, name };
}

/**
 * Formats an address strictly as `Name <email@example.com>` or `email@example.com`.
 */
export function formatEmailAddress(rawEmail, rawName = '') {
  const { email, name } = parseSenderIdentity(rawEmail, rawName);
  if (!email) return '';
  return name ? `${name} <${email}>` : email;
}

/** 1x1 transparent GIF buffer for open-tracking pixels */
export const TRACKING_PIXEL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

/**
 * Escapes HTML special characters for safe plain-text-to-HTML conversion.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Converts plain text (including raw http/https URLs) into clean responsive HTML.
 */
export function textToEmailHtml(text, subject = '') {
  const escaped = escapeHtml(text);
  const withLinks = escaped.replace(
    /(https?:\/\/[^\s<>"']+)/gi,
    (match) => `<a href="${match}" style="color:#4f46e5;text-decoration:underline;word-break:break-all;">${match}</a>`
  );
  const paragraphs = withLinks.replace(/\r?\n/g, '<br />');
  return [
    '<!DOCTYPE html>',
    '<html><body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">',
    '<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;line-height:1.6;font-size:14px;">',
    subject ? `<h2 style="margin:0 0 16px 0;font-size:16px;color:#0f172a;">${escapeHtml(subject)}</h2>` : '',
    `<div>${paragraphs}</div>`,
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px 0;" />',
    '<div style="font-size:12px;color:#64748b;">Sent via Kanakku Pro</div>',
    '</div></body></html>',
  ].join('');
}

/**
 * Resolves the public application base URL from APP_URL or request headers.
 */
export function resolveAppBaseUrl(req) {
  const configured = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && !configured.includes('your-domain.com')) {
    return configured;
  }
  if (!req) return 'http://localhost:3000';

  const origin = String(req.headers?.origin || '').trim().replace(/\/+$/, '');
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin;
  }

  const forwardedHost = String(req.headers?.['x-forwarded-host'] || '').split(',')[0].trim();
  const host = forwardedHost || (typeof req.get === 'function' ? req.get('host') : req.headers?.host) || 'localhost:3000';
  const forwardedProto = String(req.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  let protocol = forwardedProto || 'http';
  if (!forwardedProto && (req.connection || req.socket)) {
    try {
      protocol = req.protocol || 'http';
    } catch {
      protocol = 'http';
    }
  }
  return `${protocol}://${host}`;
}

/**
 * Instruments HTML emails with self-hosted Click Redirect & 1x1 Open Pixel tracking.
 */
export function instrumentHtmlForTracking({
  html,
  baseUrl,
  trackingToken,
  trackOpens = true,
  trackClicks = true,
}) {
  if (!html || !baseUrl || !trackingToken) return html || '';
  const cleanBase = String(baseUrl).replace(/\/+$/, '');
  let out = String(html);

  if (trackClicks) {
    out = out.replace(
      /<a\b([^>]*?)\bhref=(["'])(https?:\/\/[^"']+)\2([^>]*)>/gi,
      (full, pre, quote, url, post) => {
        if (url.includes('/api/v1/communications/track/click/')) return full;
        const trackedUrl = `${cleanBase}/api/v1/communications/track/click/${trackingToken}?url=${encodeURIComponent(url)}`;
        return `<a${pre} href=${quote}${trackedUrl}${quote}${post}>`;
      }
    );
  }

  if (trackOpens) {
    const pixelUrl = `${cleanBase}/api/v1/communications/track/open/${trackingToken}`;
    const pixelTag = `<img src="${pixelUrl}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0;" />`;
    if (/<\/body>/i.test(out)) {
      out = out.replace(/<\/body>/i, `${pixelTag}</body>`);
    } else {
      out += pixelTag;
    }
  }

  return out;
}

/**
 * Validates that a click-tracking redirect target is strictly http:// or https://.
 */
export function isSafeHttpUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Classifies transport/SMTP errors into HARD_BOUNCED, SOFT_BOUNCED, or FAILED (Not Delivered).
 */
export function classifyEmailError(err) {
  const message = String(err?.response || err?.message || 'Email delivery failed');
  const lower = message.toLowerCase();
  const code = Number(err?.responseCode || 0);
  const netCode = String(err?.code || '').toUpperCase();

  // Authentication / configuration / HTTP client errors are NOT recipient bounces
  if (
    code === 535 ||
    code === 534 ||
    code === 530 ||
    (err?.isHttp && code >= 400 && code < 500 && code !== 429) ||
    code === 401 ||
    code === 403 ||
    lower.includes('invalid login') ||
    lower.includes('username and password not accepted') ||
    lower.includes('application-specific password') ||
    lower.includes('unauthorized') ||
    lower.includes('unrecognised ip') ||
    lower.includes('authorised_ips') ||
    lower.includes('api key')
  ) {
    return { status: 'FAILED', bounceType: null, reason: message };
  }

  // Soft bounces (temporary / deferred / quota / rate-limit / timeout)
  if (
    (code >= 400 && code < 500) ||
    /\b4\.\d+\.\d+\b/.test(message) ||
    lower.includes('soft bounce') ||
    lower.includes('mailbox full') ||
    lower.includes('over quota') ||
    lower.includes('quota exceeded') ||
    lower.includes('temporarily') ||
    lower.includes('try again later') ||
    lower.includes('greylist') ||
    lower.includes('rate limit') ||
    lower.includes('throttl') ||
    lower.includes('deferred') ||
    netCode === 'ETIMEDOUT' ||
    netCode === 'ECONNRESET' ||
    netCode === 'EAI_AGAIN'
  ) {
    return { status: 'SOFT_BOUNCED', bounceType: 'SOFT', reason: message };
  }

  // Hard bounces (permanent address / domain rejection)
  if (
    code === 550 ||
    code === 551 ||
    code === 552 ||
    code === 553 ||
    code === 554 ||
    /\b5\.[1-7]\.\d+\b/.test(message) ||
    lower.includes('hard bounce') ||
    lower.includes('user unknown') ||
    lower.includes('no such user') ||
    lower.includes('does not exist') ||
    lower.includes('mailbox unavailable') ||
    lower.includes('address rejected') ||
    lower.includes('recipient rejected') ||
    lower.includes('invalid recipient') ||
    lower.includes('relay access denied') ||
    lower.includes('bad destination')
  ) {
    return { status: 'HARD_BOUNCED', bounceType: 'HARD', reason: message };
  }

  return { status: 'FAILED', bounceType: null, reason: message };
}

/**
 * Resolves platform-wide default email credentials from environment variables.
 * Configured once by the platform owner so all tenants can send out of the box.
 */
export function resolvePlatformEmailConfig() {
  const env = process.env;
  let provider = String(
    env.EMAIL_PROVIDER ||
      (env.BREVO_API_KEY ? 'BREVO' : env.RESEND_API_KEY ? 'RESEND' : env.SMTP_PASS ? 'GMAIL_SMTP' : 'GMAIL_SMTP')
  )
    .trim()
    .toUpperCase();

  const smtpUser = stripEnvWrappers(env.SMTP_USER ?? env.MAIL_FROM ?? DEFAULT_SENDER_EMAIL);
  const smtpPass = String(env.SMTP_PASS ?? '').trim();
  const apiKey = stripEnvWrappers(
    (provider === 'BREVO'
      ? env.BREVO_API_KEY
      : provider === 'RESEND'
      ? env.RESEND_API_KEY
      : env.BREVO_API_KEY || env.RESEND_API_KEY) ?? ''
  );

  let smtpHost = stripEnvWrappers(env.SMTP_HOST ?? '');
  if (!smtpHost) {
    if (provider === 'GMAIL_SMTP') smtpHost = 'smtp.gmail.com';
    else if (provider === 'BREVO') smtpHost = 'smtp-relay.brevo.com';
  }

  const smtpPort = Number(env.SMTP_PORT ?? (provider === 'GMAIL_SMTP' ? 465 : 587)) || 587;
  const smtpSecure =
    env.SMTP_SECURE !== undefined ? String(env.SMTP_SECURE).toLowerCase() === 'true' : smtpPort === 465;

  const defaultEmailForProvider =
    provider === 'RESEND' ? DEFAULT_RESEND_SENDER_EMAIL : DEFAULT_SENDER_EMAIL;
  const defaultNameForProvider =
    provider === 'RESEND' ? DEFAULT_RESEND_SENDER_NAME : DEFAULT_SENDER_NAME;

  const parsedEnvFrom = parseSenderIdentity(env.MAIL_FROM);
  const parsedSmtpUser = parseSenderIdentity(smtpUser);
  const fromEmail =
    parsedEnvFrom.email ||
    (provider !== 'RESEND' && parsedSmtpUser.email ? parsedSmtpUser.email : defaultEmailForProvider);
  const fromName =
    sanitizeDisplayName(env.MAIL_FROM_NAME) || parsedEnvFrom.name || defaultNameForProvider;

  let isConfigured = false;
  if (provider === 'BREVO' || provider === 'RESEND') isConfigured = Boolean(apiKey);
  else if (provider === 'GMAIL_SMTP') isConfigured = Boolean(smtpUser && smtpPass);
  else if (provider === 'CUSTOM_SMTP') isConfigured = Boolean(smtpHost && smtpPort);

  return {
    provider,
    isConfigured,
    fromEmail,
    fromName,
    replyTo: fromEmail,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    apiKey,
    webhookSecret: String(env.EMAIL_WEBHOOK_SECRET ?? '').trim(),
  };
}

/**
 * Reads raw organization-specific email override JSON from company_settings.
 */
export async function getRawCompanyEmailSettings(db, companyId) {
  if (!db || !companyId) return {};
  try {
    const res = await db.query(
      `SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'email_settings';`,
      [companyId]
    );
    if (res.rows.length > 0 && res.rows[0].setting_value) {
      const raw = res.rows[0].setting_value;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
  } catch {
    // Fallback cleanly
  }
  return {};
}

/**
 * Resolves effective email configuration for a company.
 * Defaults to Platform Default (env-configured kanakkupro@gmail.com) so tenants need zero setup,
 * while optionally allowing a per-company CUSTOM override.
 */
export async function resolveEmailConfig(db, companyId) {
  const platform = resolvePlatformEmailConfig();
  const dbSettings = await getRawCompanyEmailSettings(db, companyId);

  let orgDisplayName = '';
  let orgContactEmail = '';
  if (db && companyId) {
    try {
      const orgRes = await db.query(
        `SELECT c.display_name, cp.contact_email
         FROM companies c
         LEFT JOIN company_profiles cp ON cp.company_id = c.id
         WHERE c.id = $1
         LIMIT 1;`,
        [companyId]
      );
      if (orgRes.rows.length > 0) {
        orgDisplayName = String(orgRes.rows[0].display_name || '').trim();
        orgContactEmail = String(orgRes.rows[0].contact_email || '').trim();
      }
    } catch {
      // Optional enrichment only
    }
  }

  const mode =
    dbSettings.mode === 'CUSTOM' || (!dbSettings.mode && (dbSettings.smtpPass || dbSettings.apiKey))
      ? 'CUSTOM'
      : 'PLATFORM_DEFAULT';

  const trackOpens = dbSettings.trackOpens !== undefined ? Boolean(dbSettings.trackOpens) : true;
  const trackClicks = dbSettings.trackClicks !== undefined ? Boolean(dbSettings.trackClicks) : true;

  if (mode === 'PLATFORM_DEFAULT') {
    const cleanOrgName = sanitizeDisplayName(orgDisplayName);
    const customFromName = sanitizeDisplayName(dbSettings.fromName);
    const cleanPlatformName = sanitizeDisplayName(platform.fromName) || DEFAULT_SENDER_NAME;
    const cleanReplyTo =
      parseSenderIdentity(dbSettings.replyTo).email ||
      parseSenderIdentity(orgContactEmail).email ||
      platform.fromEmail;
    return {
      mode: 'PLATFORM_DEFAULT',
      provider: platform.provider,
      isConfigured: platform.isConfigured,
      platformConfigured: platform.isConfigured,
      platformProvider: platform.provider,
      platformSenderEmail: platform.fromEmail,
      fromEmail: platform.fromEmail,
      fromName: customFromName || (cleanOrgName ? `${cleanOrgName} via ${cleanPlatformName}` : cleanPlatformName),
      replyTo: cleanReplyTo,
      smtpHost: platform.smtpHost,
      smtpPort: platform.smtpPort,
      smtpSecure: platform.smtpSecure,
      smtpUser: platform.smtpUser,
      smtpPass: platform.smtpPass,
      apiKey: platform.apiKey,
      trackOpens,
      trackClicks,
      webhookSecret: String(dbSettings.webhookSecret || platform.webhookSecret || '').trim(),
      source: 'PLATFORM_DEFAULT',
    };
  }

  const provider = String(dbSettings.provider || 'GMAIL_SMTP').trim().toUpperCase();
  const rawSmtpUser = stripEnvWrappers(
    dbSettings.smtpUser && String(dbSettings.smtpUser).trim()
      ? dbSettings.smtpUser
      : dbSettings.fromEmail ?? ''
  );
  const smtpPass = String(dbSettings.smtpPass ?? '').trim();
  const apiKey = stripEnvWrappers(dbSettings.apiKey ?? '');

  let smtpHost = stripEnvWrappers(dbSettings.smtpHost ?? '');
  if (!smtpHost) {
    if (provider === 'GMAIL_SMTP') smtpHost = 'smtp.gmail.com';
    else if (provider === 'BREVO') smtpHost = 'smtp-relay.brevo.com';
  }

  const smtpPort = Number(dbSettings.smtpPort ?? (provider === 'GMAIL_SMTP' ? 465 : 587)) || 587;
  const smtpSecure =
    dbSettings.smtpSecure !== undefined ? Boolean(dbSettings.smtpSecure) : smtpPort === 465;

  const parsedCustomFrom = parseSenderIdentity(dbSettings.fromEmail);
  const parsedCustomSmtpUser = parseSenderIdentity(rawSmtpUser);
  const defaultCustomEmail =
    provider === 'RESEND' ? DEFAULT_RESEND_SENDER_EMAIL : platform.fromEmail;
  const fromEmail = parsedCustomFrom.email || parsedCustomSmtpUser.email || defaultCustomEmail;
  const smtpUser = parsedCustomSmtpUser.email || rawSmtpUser;
  const fromName =
    sanitizeDisplayName(dbSettings.fromName) ||
    parsedCustomFrom.name ||
    sanitizeDisplayName(orgDisplayName) ||
    (provider === 'RESEND' ? DEFAULT_RESEND_SENDER_NAME : DEFAULT_SENDER_NAME);
  const replyTo = parseSenderIdentity(dbSettings.replyTo).email || fromEmail;

  let isConfigured = false;
  if (provider === 'BREVO' || provider === 'RESEND') isConfigured = Boolean(apiKey);
  else if (provider === 'GMAIL_SMTP') isConfigured = Boolean(smtpUser && smtpPass);
  else if (provider === 'CUSTOM_SMTP') isConfigured = Boolean(smtpHost && smtpPort);

  return {
    mode: 'CUSTOM',
    provider,
    isConfigured,
    platformConfigured: platform.isConfigured,
    platformProvider: platform.provider,
    platformSenderEmail: platform.fromEmail,
    fromEmail,
    fromName,
    replyTo,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    apiKey,
    trackOpens,
    trackClicks,
    webhookSecret: String(dbSettings.webhookSecret || platform.webhookSecret || '').trim(),
    source: 'COMPANY_OVERRIDE',
  };
}

/**
 * Returns a sanitized config summary safe to expose to authenticated admins.
 */
export function sanitizeEmailConfigForClient(cfg) {
  return {
    mode: cfg.mode || 'PLATFORM_DEFAULT',
    provider: cfg.provider,
    isConfigured: cfg.isConfigured,
    platformConfigured: Boolean(cfg.platformConfigured),
    platformProvider: cfg.platformProvider || cfg.provider,
    platformSenderEmail: cfg.platformSenderEmail || DEFAULT_SENDER_EMAIL,
    fromEmail: cfg.fromEmail,
    fromName: cfg.fromName,
    replyTo: cfg.replyTo,
    smtpHost: cfg.smtpHost,
    smtpPort: cfg.smtpPort,
    smtpSecure: cfg.smtpSecure,
    smtpUser: cfg.smtpUser,
    hasSmtpPass: cfg.mode === 'CUSTOM' ? Boolean(cfg.smtpPass) : false,
    hasApiKey: cfg.mode === 'CUSTOM' ? Boolean(cfg.apiKey) : false,
    trackOpens: cfg.trackOpens,
    trackClicks: cfg.trackClicks,
    hasWebhookSecret: Boolean(cfg.webhookSecret),
    source: cfg.source,
  };
}

function parseEmailList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((s) => String(s || '').trim()).filter(Boolean);
  }
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Resolves company/customer correlation cleanly from record identifiers or email addresses.
 */
export async function resolveRecordCustomerId(db, { companyId, sourceType, sourceId, customerId, email }) {
  if (!db || !companyId) return null;
  if (customerId) {
    const r = await db.query(
      `SELECT id FROM customers WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2) LIMIT 1;`,
      [companyId, String(customerId).trim()]
    );
    if (r.rows[0]?.id) return r.rows[0].id;
  }

  const normalizedType = String(sourceType || '').toUpperCase();
  const sid = sourceId ? String(sourceId).trim() : '';

  if (sid) {
    if (normalizedType === 'CUSTOMER') {
      const r = await db.query(
        `SELECT id FROM customers WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2) LIMIT 1;`,
        [companyId, sid]
      );
      if (r.rows[0]?.id) return r.rows[0].id;
    } else if (normalizedType === 'INVOICE') {
      const r = await db.query(
        `SELECT customer_id FROM invoices WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR invoice_number = $2) LIMIT 1;`,
        [companyId, sid]
      );
      if (r.rows[0]?.customer_id) return r.rows[0].customer_id;
    } else if (normalizedType === 'QUOTATION') {
      const r = await db.query(
        `SELECT customer_id FROM quotations WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR quotation_number = $2) LIMIT 1;`,
        [companyId, sid]
      );
      if (r.rows[0]?.customer_id) return r.rows[0].customer_id;
    } else if (normalizedType === 'ORDER') {
      const r = await db.query(
        `SELECT customer_id FROM orders WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR order_number = $2) LIMIT 1;`,
        [companyId, sid]
      );
      if (r.rows[0]?.customer_id) return r.rows[0].customer_id;
    } else if (normalizedType === 'PAYMENT') {
      const r = await db.query(
        `SELECT customer_id FROM payments WHERE company_id = $1 AND (id::text = $2 OR public_id::text = $2 OR org_record_id::text = $2 OR payment_number = $2) LIMIT 1;`,
        [companyId, sid]
      );
      if (r.rows[0]?.customer_id) return r.rows[0].customer_id;
    }
  }

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (cleanEmail) {
    const r = await db.query(
      `SELECT id FROM customers WHERE company_id = $1 AND LOWER(email) = $2 LIMIT 1;`,
      [companyId, cleanEmail]
    );
    if (r.rows[0]?.id) return r.rows[0].id;
  }

  return null;
}

/**
 * Sends a single email via configured transport (SMTP via nodemailer, Brevo API, or Resend API).
 */
export async function sendEmail(
  db,
  {
    companyId,
    to,
    toList = [],
    toName = '',
    fromEmail: fromEmailOverride = '',
    fromName: fromNameOverride = '',
    cc = [],
    bcc = [],
    inReplyTo = null,
    subject = '',
    text = '',
    html = '',
    baseUrl = '',
    trackingToken = '',
    attachments = [],
  }
) {
  const normalizedToList = parseEmailList(Array.isArray(toList) && toList.length > 0 ? toList : to)
    .map((e) => parseSenderIdentity(e).email || stripEnvWrappers(e))
    .filter(Boolean);
  const primaryTo = normalizedToList[0] || stripEnvWrappers(to);
  const ccList = parseEmailList(cc)
    .map((e) => parseSenderIdentity(e).email || stripEnvWrappers(e))
    .filter(Boolean);
  const bccList = parseEmailList(bcc)
    .map((e) => parseSenderIdentity(e).email || stripEnvWrappers(e))
    .filter(Boolean);
  const cfg = await resolveEmailConfig(db, companyId);
  const fallbackFrom =
    cfg.provider === 'RESEND' ? DEFAULT_RESEND_SENDER_EMAIL : DEFAULT_SENDER_EMAIL;
  const overrideIdentity = parseSenderIdentity(fromEmailOverride, fromNameOverride);
  const cleanFromIdentity = parseSenderIdentity(cfg.fromEmail, cfg.fromName);
  const isResendRelay = cfg.provider === 'RESEND' && cfg.mode !== 'CUSTOM';
  const effectiveFromEmail =
    !isResendRelay && overrideIdentity.email
      ? overrideIdentity.email
      : cleanFromIdentity.email || fallbackFrom;
  const effectiveFromName = overrideIdentity.name || cleanFromIdentity.name;
  const formattedFrom = formatEmailAddress(effectiveFromEmail, effectiveFromName) || effectiveFromEmail;
  const formattedToList =
    normalizedToList.length > 0
      ? normalizedToList.map((addr, idx) =>
          idx === 0 ? formatEmailAddress(addr, toName) || addr : addr
        )
      : [formatEmailAddress(primaryTo, toName) || primaryTo];
  const formattedTo = formattedToList[0];
  const effectiveReplyTo =
    overrideIdentity.email || parseSenderIdentity(cfg.replyTo).email || effectiveFromEmail;

  const rawHtml = html || textToEmailHtml(text, subject);
  const trackedHtml = instrumentHtmlForTracking({
    html: rawHtml,
    baseUrl,
    trackingToken,
    trackOpens: cfg.trackOpens,
    trackClicks: cfg.trackClicks,
  });

  // Allow deterministic transport injection in Vitest tests
  if (db?._emailTransport && typeof db._emailTransport.sendMail === 'function') {
    try {
      const info = await db._emailTransport.sendMail({
        from: formattedFrom,
        to: formattedToList.join(', '),
        ...(ccList.length > 0 ? { cc: ccList.join(', ') } : {}),
        ...(bccList.length > 0 ? { bcc: bccList.join(', ') } : {}),
        ...(inReplyTo ? { inReplyTo } : {}),
        replyTo: effectiveReplyTo,
        subject,
        text,
        html: trackedHtml,
        trackingToken,
        attachments,
      });
      return {
        sent: true,
        simulated: false,
        provider: db._emailTransport.providerName || cfg.provider || 'TEST_TRANSPORT',
        status: 'SENT',
        providerMessageId: info?.messageId || `msg_${crypto.randomBytes(8).toString('hex')}`,
        fromEmail: cfg.fromEmail,
        trackedHtml,
        trackingToken,
        bounceType: null,
        reason: null,
        error: null,
      };
    } catch (err) {
      const classified = classifyEmailError(err);
      return {
        sent: false,
        simulated: false,
        provider: db._emailTransport.providerName || cfg.provider || 'TEST_TRANSPORT',
        status: classified.status,
        providerMessageId: null,
        fromEmail: cfg.fromEmail,
        trackedHtml,
        trackingToken,
        bounceType: classified.bounceType,
        reason: classified.reason,
        error: classified.reason,
      };
    }
  }

  if (!cfg.isConfigured) {
    const missingMsg =
      cfg.provider === 'BREVO'
        ? 'Brevo API key is not configured. Add BREVO_API_KEY or configure it in Settings -> Email & SMTP.'
        : cfg.provider === 'RESEND'
        ? 'Resend API key is not configured. Add RESEND_API_KEY or configure it in Settings -> Email & SMTP.'
        : `Email credentials are not configured for ${cfg.fromEmail}. Add a Google App Password (SMTP_PASS) or Brevo key in Settings -> Email & SMTP.`;

    return {
      sent: false,
      simulated: false,
      notConfigured: true,
      provider: cfg.provider,
      status: 'FAILED',
      providerMessageId: null,
      fromEmail: cfg.fromEmail,
      trackedHtml,
      trackingToken,
      bounceType: null,
      reason: missingMsg,
      error: missingMsg,
    };
  }

  // 1. Brevo REST API
  if (cfg.provider === 'BREVO') {
    try {
      const response = await resilientProviderFetch(
        brevoBreaker,
        'https://api.brevo.com/v3/smtp/email',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'api-key': cfg.apiKey,
          },
          body: JSON.stringify({
            sender: { name: effectiveFromName || DEFAULT_SENDER_NAME, email: effectiveFromEmail },
            to: (normalizedToList.length > 0 ? normalizedToList : [primaryTo]).map((addr, idx) => ({
              email: addr,
              ...(idx === 0 && sanitizeDisplayName(toName) ? { name: sanitizeDisplayName(toName) } : {}),
            })),
            ...(ccList.length > 0 ? { cc: ccList.map((email) => ({ email })) } : {}),
            ...(bccList.length > 0 ? { bcc: bccList.map((email) => ({ email })) } : {}),
            replyTo: { email: effectiveReplyTo, name: effectiveFromName || DEFAULT_SENDER_NAME },
            subject: subject || '(No Subject)',
            htmlContent: trackedHtml,
            textContent: text || undefined,
            ...(Array.isArray(attachments) && attachments.some((a) => a?.contentBase64)
              ? {
                  attachment: attachments
                    .filter((a) => a?.contentBase64)
                    .map((a) => ({ name: a.filename || 'attachment', content: a.contentBase64 })),
                }
              : {}),
            tags: trackingToken ? [trackingToken] : undefined,
            headers: {
              ...(trackingToken ? { 'X-Mailin-custom': trackingToken } : {}),
              ...(inReplyTo ? { 'In-Reply-To': inReplyTo } : {}),
            },
          }),
        },
        10000
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg = payload?.message || `Brevo API HTTP ${response.status}`;
        const classified = classifyEmailError({ responseCode: response.status, isHttp: true, message: msg });
        return {
          sent: false,
          simulated: false,
          provider: 'BREVO',
          status: classified.status,
          providerMessageId: null,
          fromEmail: cfg.fromEmail,
          trackedHtml,
          trackingToken,
          bounceType: classified.bounceType,
          reason: classified.reason,
          error: classified.reason,
        };
      }

      return {
        sent: true,
        simulated: false,
        provider: 'BREVO',
        status: 'SENT',
        providerMessageId: payload?.messageId || `brevo_${crypto.randomBytes(8).toString('hex')}`,
        fromEmail: cfg.fromEmail,
        trackedHtml,
        trackingToken,
        bounceType: null,
        reason: null,
        error: null,
      };
    } catch (err) {
      const classified = classifyEmailError(err);
      return {
        sent: false,
        simulated: false,
        provider: 'BREVO',
        status: classified.status,
        providerMessageId: null,
        fromEmail: cfg.fromEmail,
        trackedHtml,
        trackingToken,
        bounceType: classified.bounceType,
        reason: classified.reason,
        error: classified.reason,
      };
    }
  }

  // 2. Resend REST API
  if (cfg.provider === 'RESEND') {
    try {
      const response = await resilientProviderFetch(
        resendBreaker,
        'https://api.resend.com/emails',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify({
            from: formattedFrom,
            to: formattedToList,
            ...(ccList.length > 0 ? { cc: ccList } : {}),
            ...(bccList.length > 0 ? { bcc: bccList } : {}),
            reply_to: effectiveReplyTo,
            subject: subject || '(No Subject)',
            html: trackedHtml,
            text: text || undefined,
            ...(Array.isArray(attachments) && attachments.some((a) => a?.contentBase64)
              ? {
                  attachments: attachments
                    .filter((a) => a?.contentBase64)
                    .map((a) => ({ filename: a.filename || 'attachment', content: a.contentBase64 })),
                }
              : {}),
            headers: inReplyTo ? { 'In-Reply-To': inReplyTo } : undefined,
            tags: trackingToken ? [{ name: 'tracking_token', value: trackingToken }] : undefined,
          }),
        },
        10000
      );

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg = payload?.message || `Resend API HTTP ${response.status}`;
        const classified = classifyEmailError({ responseCode: response.status, isHttp: true, message: msg });
        return {
          sent: false,
          simulated: false,
          provider: 'RESEND',
          status: classified.status,
          providerMessageId: null,
          fromEmail: cfg.fromEmail,
          trackedHtml,
          trackingToken,
          bounceType: classified.bounceType,
          reason: classified.reason,
          error: classified.reason,
        };
      }

      return {
        sent: true,
        simulated: false,
        provider: 'RESEND',
        status: 'SENT',
        providerMessageId: payload?.id || `resend_${crypto.randomBytes(8).toString('hex')}`,
        fromEmail: cfg.fromEmail,
        trackedHtml,
        trackingToken,
        bounceType: null,
        reason: null,
        error: null,
      };
    } catch (err) {
      const classified = classifyEmailError(err);
      return {
        sent: false,
        simulated: false,
        provider: 'RESEND',
        status: classified.status,
        providerMessageId: null,
        fromEmail: cfg.fromEmail,
        trackedHtml,
        trackingToken,
        bounceType: classified.bounceType,
        reason: classified.reason,
        error: classified.reason,
      };
    }
  }

  // 3. Nodemailer SMTP (Gmail SMTP or Custom SMTP)
  try {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      ...(cfg.smtpUser && cfg.smtpPass
        ? {
            auth: {
              user: cfg.smtpUser,
              pass: cfg.smtpPass,
            },
          }
        : {}),
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const info = await smtpBreaker.exec(() =>
      retryWithJitter(
        () =>
          transporter.sendMail({
            from: formattedFrom,
            to: formattedToList.join(', '),
            ...(ccList.length > 0 ? { cc: ccList.join(', ') } : {}),
            ...(bccList.length > 0 ? { bcc: bccList.join(', ') } : {}),
            ...(inReplyTo ? { inReplyTo } : {}),
            replyTo: effectiveReplyTo,
            subject: subject || '(No Subject)',
            text,
            html: trackedHtml,
            attachments:
              Array.isArray(attachments) && attachments.length > 0
                ? attachments.map((a) => ({
                    filename: a.filename || a.name || 'attachment',
                    content: a.content,
                    contentType: a.contentType || a.mimeType,
                  }))
                : undefined,
          }),
        { maxRetries: 1, baseDelayMs: 250, maxDelayMs: 1000 }
      )
    );

    return {
      sent: true,
      simulated: false,
      provider: cfg.provider,
      status: 'SENT',
      providerMessageId: info?.messageId || `smtp_${crypto.randomBytes(8).toString('hex')}`,
      fromEmail: cfg.fromEmail,
      trackedHtml,
      trackingToken,
      bounceType: null,
      reason: null,
      error: null,
    };
  } catch (err) {
    const classified = classifyEmailError(err);
    return {
      sent: false,
      simulated: false,
      provider: cfg.provider,
      status: classified.status,
      providerMessageId: null,
      fromEmail: cfg.fromEmail,
      trackedHtml,
      trackingToken,
      bounceType: classified.bounceType,
      reason: classified.reason,
      error: classified.reason,
    };
  }
}

/**
 * Verifies current provider credentials without sending an actual email.
 */
export async function verifyEmailConnection(db, companyId) {
  const cfg = await resolveEmailConfig(db, companyId);
  if (!cfg.isConfigured) {
    return { ok: false, provider: cfg.provider, message: 'Email credentials are not configured yet.' };
  }

  if (cfg.provider === 'BREVO') {
    const res = await fetchWithTimeout('https://api.brevo.com/v3/account', {
      headers: { 'api-key': cfg.apiKey },
    }, 8000);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, provider: 'BREVO', message: err?.message || `Brevo returned HTTP ${res.status}` };
    }
    const acct = await res.json().catch(() => ({}));
    return { ok: true, provider: 'BREVO', message: `Connected to Brevo (${acct.email || cfg.fromEmail})` };
  }

  if (cfg.provider === 'RESEND') {
    const res = await fetchWithTimeout('https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${cfg.apiKey}` },
    }, 8000);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, provider: 'RESEND', message: err?.message || `Resend returned HTTP ${res.status}` };
    }
    return { ok: true, provider: 'RESEND', message: 'Connected to Resend API.' };
  }

  const transporter = nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpSecure,
    ...(cfg.smtpUser && cfg.smtpPass ? { auth: { user: cfg.smtpUser, pass: cfg.smtpPass } } : {}),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
  });

  await transporter.verify();
  return {
    ok: true,
    provider: cfg.provider,
    message: `SMTP connection verified (${cfg.smtpHost}:${cfg.smtpPort} as ${cfg.smtpUser || cfg.fromEmail})`,
  };
}

function extractEmailAddress(raw) {
  const s = String(raw || '').trim();
  const match = s.match(/<([^>]+)>/);
  return (match ? match[1] : s).trim().toLowerCase();
}

function extractDisplayName(raw) {
  const s = String(raw || '').trim();
  const match = s.match(/^"?([^"<]+)"?\s*<[^>]+>$/);
  return match ? match[1].trim() : '';
}

/**
 * Normalizes inbound webhook events from Brevo, Resend, or generic callbacks.
 */
export function normalizeEmailWebhookPayload(item) {
  if (!item || typeof item !== 'object') return null;

  // Resend webhook format: { type: 'email.bounced' | 'email.received', data: { email_id, ... } }
  if (typeof item.type === 'string' && item.type.startsWith('email.') && item.data) {
    const typeLower = item.type.toLowerCase();
    const d = item.data;

    if (typeLower === 'email.received') {
      const fromRaw = d.from || '';
      const toList = Array.isArray(d.to) ? d.to : d.to ? [d.to] : [];
      return {
        direction: 'INBOUND',
        provider: 'RESEND',
        providerMessageId: d.email_id || d.message_id || null,
        senderEmail: extractEmailAddress(fromRaw),
        senderName: extractDisplayName(fromRaw),
        recipientEmail: extractEmailAddress(toList[0] || ''),
        subject: d.subject || '(No Subject)',
        bodyText: d.text || d.body_text || '',
        bodyHtml: d.html || d.body_html || '',
        inReplyTo: d.in_reply_to || d.headers?.['in-reply-to'] || null,
        receivedAt: d.created_at || new Date().toISOString(),
        status: 'RECEIVED',
        eventType: 'RECEIVED',
        rawPayload: item,
      };
    }

    const tagToken = Array.isArray(d.tags)
      ? d.tags.find((t) => t?.name === 'tracking_token')?.value
      : d.tags?.tracking_token;
    let status = 'SENT';
    let eventType = 'SENT';
    let bounceType = null;
    let reason = d.bounce?.message || d.reason || null;
    const targetUrl = d.click?.link || null;

    if (typeLower === 'email.delivered') {
      status = 'DELIVERED';
      eventType = 'DELIVERED';
    } else if (typeLower === 'email.opened') {
      status = 'OPENED';
      eventType = 'OPENED';
    } else if (typeLower === 'email.clicked') {
      status = 'CLICKED';
      eventType = 'CLICKED';
    } else if (typeLower === 'email.delivery_delayed') {
      status = 'SOFT_BOUNCED';
      eventType = 'SOFT_BOUNCED';
      bounceType = 'SOFT';
    } else if (typeLower === 'email.bounced') {
      const sub = String(d.bounce?.subType || d.bounce?.type || '').toLowerCase();
      const isSoft = sub.includes('transient') || sub.includes('soft');
      status = isSoft ? 'SOFT_BOUNCED' : 'HARD_BOUNCED';
      eventType = status;
      bounceType = isSoft ? 'SOFT' : 'HARD';
    } else if (typeLower === 'email.complained') {
      status = 'FAILED';
      eventType = 'COMPLAINED';
      reason = reason || 'Recipient marked email as spam/complaint';
    } else if (typeLower === 'email.failed') {
      status = 'FAILED';
      eventType = 'FAILED';
    }

    return {
      direction: 'OUTBOUND',
      providerMessageId: d.email_id || null,
      trackingToken: tagToken || null,
      status,
      eventType,
      bounceType,
      reason,
      targetUrl,
      rawPayload: item,
    };
  }

  // Generic inbound email format (if forwarded from external webhook/worker)
  if (
    String(item.direction || '').toUpperCase() === 'INBOUND' ||
    String(item.event || item.status || '').toUpperCase() === 'RECEIVED'
  ) {
    const fromRaw = item.fromEmail || item.from || item.sender || '';
    const toRaw = item.toEmail || item.to || item.recipient || '';
    return {
      direction: 'INBOUND',
      provider: item.provider || 'WEBHOOK',
      providerMessageId: item.messageId || item.providerMessageId || null,
      senderEmail: extractEmailAddress(fromRaw),
      senderName: item.senderName || extractDisplayName(fromRaw),
      recipientEmail: extractEmailAddress(toRaw),
      subject: item.subject || '(No Subject)',
      bodyText: item.bodyText || item.text || item.body || '',
      bodyHtml: item.bodyHtml || item.html || '',
      inReplyTo: item.inReplyTo || null,
      sourceType: item.sourceType || null,
      sourceId: item.sourceId || null,
      customerId: item.customerId || null,
      companyId: item.companyId || null,
      receivedAt: item.receivedAt || new Date().toISOString(),
      status: 'RECEIVED',
      eventType: 'RECEIVED',
      rawPayload: item,
    };
  }

  // Brevo or generic format
  const rawEvent = String(item.event || item.status || 'DELIVERED').trim().toUpperCase();
  const providerMessageId = item['message-id'] || item.messageId || item.providerMessageId || null;
  const trackingToken =
    item.trackingToken ||
    item['X-Mailin-custom'] ||
    (Array.isArray(item.tags) ? item.tags[0] : item.tag) ||
    null;
  const targetUrl = item.link || item.url || item.targetUrl || null;
  let reason = item.reason || item.errorDetails || item.error || null;

  let status = 'DELIVERED';
  let eventType = 'DELIVERED';
  let bounceType = item.bounceType ? String(item.bounceType).toUpperCase() : null;

  if (rawEvent === 'SENT' || rawEvent === 'REQUEST') {
    status = 'SENT';
    eventType = 'SENT';
  } else if (rawEvent === 'DELIVERED') {
    status = 'DELIVERED';
    eventType = 'DELIVERED';
  } else if (rawEvent === 'OPENED' || rawEvent === 'UNIQUE_OPENED' || rawEvent === 'OPEN') {
    status = 'OPENED';
    eventType = 'OPENED';
  } else if (rawEvent === 'CLICK' || rawEvent === 'CLICKED') {
    status = 'CLICKED';
    eventType = 'CLICKED';
  } else if (rawEvent === 'SOFT_BOUNCE' || rawEvent === 'SOFT_BOUNCED' || rawEvent === 'DEFERRED') {
    status = 'SOFT_BOUNCED';
    eventType = 'SOFT_BOUNCED';
    bounceType = 'SOFT';
  } else if (rawEvent === 'HARD_BOUNCE' || rawEvent === 'HARD_BOUNCED' || rawEvent === 'INVALID_EMAIL') {
    status = 'HARD_BOUNCED';
    eventType = 'HARD_BOUNCED';
    bounceType = 'HARD';
  } else if (rawEvent === 'BOUNCED' || rawEvent === 'BOUNCE') {
    const isSoft = bounceType === 'SOFT';
    status = isSoft ? 'SOFT_BOUNCED' : 'HARD_BOUNCED';
    eventType = status;
    bounceType = isSoft ? 'SOFT' : 'HARD';
  } else if (rawEvent === 'SPAM' || rawEvent === 'COMPLAINED') {
    status = 'FAILED';
    eventType = 'COMPLAINED';
    reason = reason || 'Spam complaint';
  } else if (rawEvent === 'UNSUBSCRIBED') {
    status = 'DELIVERED';
    eventType = 'UNSUBSCRIBED';
  } else if (rawEvent === 'BLOCKED' || rawEvent === 'ERROR' || rawEvent === 'FAILED' || rawEvent === 'NOT_DELIVERED') {
    status = 'FAILED';
    eventType = 'FAILED';
  }

  return {
    providerMessageId,
    trackingToken,
    status,
    eventType,
    bounceType,
    reason,
    targetUrl,
    rawPayload: item,
  };
}

/**
 * Inserts a granular email/dispatch lifecycle event into email_tracking_events.
 */
export async function recordTrackingEvent(
  db,
  {
    companyId,
    dispatchId,
    eventType,
    provider = null,
    targetUrl = null,
    bounceType = null,
    reason = null,
    ipAddress = null,
    userAgent = null,
    rawPayload = {},
  }
) {
  if (!db || !companyId || !dispatchId || !eventType) return null;
  const res = await db.query(
    `INSERT INTO email_tracking_events (
      company_id, dispatch_id, event_type, provider, target_url,
      bounce_type, reason, ip_address, user_agent, raw_payload
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *;`,
    [
      companyId,
      dispatchId,
      eventType,
      provider,
      targetUrl,
      bounceType,
      reason,
      ipAddress,
      userAgent,
      JSON.stringify(rawPayload || {}),
    ]
  );
  return res.rows[0] || null;
}

/**
 * Unified helper to send a tracked EMAIL (or queue/simulate when appropriate),
 * persist to message_dispatches, and log initial event in email_tracking_events.
 */
export async function dispatchTrackedEmail(
  db,
  {
    companyId,
    dispatchNumber,
    recipient,
    toEmails = [],
    recipientName = '',
    fromEmail: requestedFromEmail = null,
    fromName: requestedFromName = '',
    cc = [],
    bcc = [],
    inReplyTo = null,
    subject = '',
    bodyText = '',
    bodyHtml = '',
    templateKey = null,
    templateId = null,
    templateSource = null,
    resolvedSnapshot = null,
    draftId = null,
    scheduledAt = null,
    attachments = [],
    attachmentsMeta = [],
    sourceType = null,
    sourceId = null,
    customerId = null,
    idempotencyKey = null,
    baseUrl = '',
    queueOnly = false,
    simulateFailure = false,
    forcedStatus = null,
    forcedError = null,
    existingDispatchId = null,
    trackingToken: providedTrackingToken = null,
    providerIdPrefix = 'sim_msg',
    allowSimulatedInTest = process.env.VITEST === 'true',
  }
) {
  const trackingToken = providedTrackingToken || crypto.randomBytes(16).toString('hex');
  const toListNormalized = parseEmailList(Array.isArray(toEmails) && toEmails.length > 0 ? toEmails : recipient);
  const emailClean = toListNormalized[0] || String(recipient || '').trim();
  const toEmailsStr = toListNormalized.join(', ') || emailClean;

  // Enforce plan-based daily outbound email limit before creating/sending a dispatch
  if (!simulateFailure && forcedStatus !== 'FAILED' && !queueOnly && forcedStatus !== 'QUEUED') {
    const quota = await checkPlanQuota(db, companyId, null, 'emails');
    if (!quota.allowed) {
      return {
        dispatch: null,
        emailSent: false,
        emailError: quota.message,
        quotaExceeded: true,
        quota,
        trackingToken,
        status: 'FAILED',
        provider: null,
      };
    }
  }
  const ccStr = parseEmailList(cc).join(', ') || null;
  const bccStr = parseEmailList(bcc).join(', ') || null;
  const resolvedCustomerId = await resolveRecordCustomerId(db, {
    companyId,
    sourceType,
    sourceId,
    customerId,
    email: emailClean,
  });

  let status = 'QUEUED';
  let provider = null;
  let providerMessageId = null;
  let fromEmail = requestedFromEmail || null;
  let trackedHtml = bodyHtml || textToEmailHtml(bodyText, subject);
  let bounceType = null;
  let bounceReason = null;
  let errorDetails = forcedError || null;
  let sentAt = null;
  let deliveredAt = null;
  let bouncedAt = null;
  let emailSent = false;
  let emailError = null;
  let eventType = 'QUEUED';

  if (simulateFailure || forcedStatus === 'FAILED') {
    status = 'FAILED';
    eventType = 'FAILED';
    errorDetails = forcedError || 'Simulated gateway delivery failure';
    emailError = errorDetails;
  } else if (queueOnly || forcedStatus === 'QUEUED') {
    status = 'QUEUED';
    eventType = 'QUEUED';
  } else if (allowSimulatedInTest && !db?._emailTransport && !process.env.ALLOW_REAL_EMAIL_IN_TEST) {
    // Preserve offline Vitest determinism when no mock _emailTransport is attached
    status = forcedStatus || 'DELIVERED';
    eventType = status === 'SENT' ? 'SENT' : 'DELIVERED';
    provider = 'SIMULATED';
    providerMessageId = `${providerIdPrefix}_${crypto.randomBytes(8).toString('hex')}`;
    sentAt = new Date().toISOString();
    if (status === 'DELIVERED') deliveredAt = sentAt;
    errorDetails = null;
  } else {
    const result = await sendEmail(db, {
      companyId,
      to: emailClean,
      toList: toListNormalized,
      toName: recipientName,
      fromEmail: requestedFromEmail || '',
      fromName: requestedFromName || '',
      cc,
      bcc,
      inReplyTo,
      subject,
      text: bodyText,
      html: bodyHtml,
      baseUrl,
      trackingToken,
      attachments,
    });

    provider = result.provider;
    fromEmail = result.fromEmail;
    trackedHtml = result.trackedHtml;

    if (result.sent) {
      emailSent = true;
      status = 'SENT';
      eventType = 'SENT';
      providerMessageId = result.providerMessageId;
      sentAt = new Date().toISOString();
    } else if (result.notConfigured && allowSimulatedInTest && !db?._emailTransport) {
      status = forcedStatus || 'DELIVERED';
      eventType = status === 'SENT' ? 'SENT' : 'DELIVERED';
      provider = 'SIMULATED';
      providerMessageId = `${providerIdPrefix}_${crypto.randomBytes(8).toString('hex')}`;
      sentAt = new Date().toISOString();
      if (status === 'DELIVERED') deliveredAt = sentAt;
      errorDetails = null;
    } else {
      status = result.status || 'FAILED';
      eventType = status === 'SOFT_BOUNCED' || status === 'HARD_BOUNCED' ? status : 'FAILED';
      bounceType = result.bounceType || null;
      bounceReason = result.reason || result.error || null;
      errorDetails = result.error || bounceReason;
      emailError = errorDetails;
      if (bounceType) bouncedAt = new Date().toISOString();
    }
  }

  let dispatchRow;
  if (existingDispatchId) {
    const updRes = await db.query(
      `UPDATE message_dispatches
       SET status = $1,
           provider = COALESCE($2, provider),
           from_email = COALESCE($3, from_email),
           body_html = COALESCE($4, body_html),
           tracking_token = $5,
           provider_message_id = COALESCE($6, provider_message_id),
           error_details = $7,
           bounce_type = $8,
           bounce_reason = $9,
           sent_at = COALESCE($10, sent_at),
           delivered_at = COALESCE($11, delivered_at),
           bounced_at = COALESCE($12, bounced_at),
           customer_id = COALESCE($13, customer_id)
       WHERE company_id = $14 AND id = $15
       RETURNING *;`,
      [
        status,
        provider,
        fromEmail,
        trackedHtml,
        trackingToken,
        providerMessageId,
        errorDetails,
        bounceType,
        bounceReason,
        sentAt,
        deliveredAt,
        bouncedAt,
        resolvedCustomerId,
        companyId,
        existingDispatchId,
      ]
    );
    dispatchRow = updRes.rows[0];
  } else {
    const insRes = await db.query(
      `INSERT INTO message_dispatches (
        company_id, dispatch_number, channel, direction, recipient, to_emails, recipient_name,
        sender_email, sender_name, subject, body_text, body_html, template_key,
        template_id, template_source, resolved_snapshot, attachments_json, scheduled_at, draft_id,
        source_type, source_id, customer_id, cc_emails, bcc_emails, in_reply_to,
        status, provider, from_email, provider_message_id, idempotency_key,
        tracking_token, error_details, bounce_type, bounce_reason,
        sent_at, delivered_at, bounced_at
      ) VALUES (
        $1, $2, 'EMAIL', 'OUTBOUND', $3, $4, $5,
        $6, $7, $8, $9, $10, $11,
        $12, $13, $14::jsonb, $15::jsonb, $16, $17,
        $18, $19, $20, $21, $22, $23,
        $24, $25, $26, $27, $28,
        $29, $30, $31, $32,
        $33, $34, $35
      ) RETURNING *;`,
      [
        companyId,
        dispatchNumber,
        emailClean,
        toEmailsStr,
        String(recipientName || '').trim(),
        fromEmail,
        requestedFromName || null,
        subject || null,
        bodyText,
        trackedHtml,
        templateKey || null,
        templateId || null,
        templateSource || null,
        resolvedSnapshot ? JSON.stringify(resolvedSnapshot) : null,
        JSON.stringify(Array.isArray(attachmentsMeta) ? attachmentsMeta : []),
        scheduledAt || null,
        draftId || null,
        sourceType ? String(sourceType).toUpperCase() : null,
        sourceId ? String(sourceId) : null,
        resolvedCustomerId,
        ccStr,
        bccStr,
        inReplyTo || null,
        status,
        provider,
        fromEmail,
        providerMessageId,
        idempotencyKey || null,
        trackingToken,
        errorDetails,
        bounceType,
        bounceReason,
        sentAt,
        deliveredAt,
        bouncedAt,
      ]
    );
    dispatchRow = insRes.rows[0];
  }

  if (dispatchRow) {
    await recordTrackingEvent(db, {
      companyId,
      dispatchId: dispatchRow.id,
      eventType,
      provider,
      bounceType,
      reason: bounceReason || errorDetails,
      rawPayload: { sourceType, sourceId, trackingToken, customerId: resolvedCustomerId },
    });
    if (status !== 'FAILED' && status !== 'QUEUED') {
      await syncUsageThresholdNotifications(db, { companyId }).catch(() => {});
    }
  }

  return {
    dispatch: dispatchRow,
    emailSent,
    emailError,
    trackingToken,
    status,
    provider,
  };
}

/**
 * Records an inbound/received email reply and correlates it to a company/record cleanly.
 */
export async function recordInboundEmail(
  db,
  {
    companyId = null,
    senderEmail,
    senderName = '',
    recipientEmail = '',
    subject = '(No Subject)',
    bodyText = '',
    bodyHtml = '',
    sourceType = null,
    sourceId = null,
    customerId = null,
    provider = 'WEBHOOK',
    providerMessageId = null,
    inReplyTo = null,
    receivedAt = null,
    rawPayload = {},
  }
) {
  const fromClean = String(senderEmail || '').trim().toLowerCase();
  if (!fromClean) return null;

  let resolvedCompanyId = companyId;
  let resolvedSourceType = sourceType ? String(sourceType).toUpperCase() : null;
  let resolvedSourceId = sourceId ? String(sourceId) : null;
  let resolvedCustomerId = customerId || null;

  if (!resolvedCompanyId || (!resolvedSourceId && !resolvedCustomerId)) {
    const refMatch = String(inReplyTo || subject || '').match(/(MSG-\d{8}-\d{4})/i);
    if (inReplyTo) {
      const priorRes = await db.query(
        `SELECT company_id, source_type, source_id, customer_id
         FROM message_dispatches
         WHERE provider_message_id = $1 OR tracking_token = $1 OR dispatch_number = $1
         ORDER BY created_at DESC LIMIT 1;`,
        [String(inReplyTo).trim()]
      );
      if (priorRes.rows[0]) {
        const p = priorRes.rows[0];
        resolvedCompanyId = resolvedCompanyId || p.company_id;
        resolvedSourceType = resolvedSourceType || p.source_type;
        resolvedSourceId = resolvedSourceId || p.source_id;
        resolvedCustomerId = resolvedCustomerId || p.customer_id;
      }
    } else if (refMatch) {
      const priorRes = await db.query(
        `SELECT company_id, source_type, source_id, customer_id
         FROM message_dispatches
         WHERE dispatch_number = $1
         ORDER BY created_at DESC LIMIT 1;`,
        [refMatch[1].toUpperCase()]
      );
      if (priorRes.rows[0]) {
        const p = priorRes.rows[0];
        resolvedCompanyId = resolvedCompanyId || p.company_id;
        resolvedSourceType = resolvedSourceType || p.source_type;
        resolvedSourceId = resolvedSourceId || p.source_id;
        resolvedCustomerId = resolvedCustomerId || p.customer_id;
      }
    }
  }

  if (!resolvedCompanyId) {
    const recentOut = await db.query(
      `SELECT company_id, source_type, source_id, customer_id
       FROM message_dispatches
       WHERE channel = 'EMAIL' AND direction = 'OUTBOUND' AND LOWER(recipient) = $1
       ORDER BY created_at DESC LIMIT 1;`,
      [fromClean]
    );
    if (recentOut.rows[0]) {
      const p = recentOut.rows[0];
      resolvedCompanyId = p.company_id;
      resolvedSourceType = resolvedSourceType || p.source_type;
      resolvedSourceId = resolvedSourceId || p.source_id;
      resolvedCustomerId = resolvedCustomerId || p.customer_id;
    }
  }

  if (!resolvedCompanyId) {
    const custMatch = await db.query(
      `SELECT company_id, id FROM customers WHERE LOWER(email) = $1 LIMIT 1;`,
      [fromClean]
    );
    if (custMatch.rows[0]) {
      resolvedCompanyId = custMatch.rows[0].company_id;
      resolvedCustomerId = resolvedCustomerId || custMatch.rows[0].id;
      resolvedSourceType = resolvedSourceType || 'CUSTOMER';
      resolvedSourceId = resolvedSourceId || custMatch.rows[0].id;
    }
  }

  if (!resolvedCompanyId) return null;

  if (!resolvedCustomerId) {
    resolvedCustomerId = await resolveRecordCustomerId(db, {
      companyId: resolvedCompanyId,
      sourceType: resolvedSourceType,
      sourceId: resolvedSourceId,
      email: fromClean,
    });
  }

  const countRes = await db.query(
    `SELECT COUNT(*) FROM message_dispatches WHERE company_id = $1;`,
    [resolvedCompanyId]
  );
  const nextNum = parseInt(countRes.rows[0]?.count || '0', 10) + 1;
  const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const dispatchNumber = `MSG-${todayStr}-${String(nextNum).padStart(4, '0')}`;
  const effectiveReceivedAt = receivedAt || new Date().toISOString();

  const insRes = await db.query(
    `INSERT INTO message_dispatches (
      company_id, dispatch_number, channel, direction, recipient, recipient_name,
      sender_email, sender_name, subject, body_text, body_html,
      source_type, source_id, customer_id, in_reply_to,
      status, provider, from_email, provider_message_id, received_at
    ) VALUES (
      $1, $2, 'EMAIL', 'INBOUND', $3, $4,
      $5, $6, $7, $8, $9,
      $10, $11, $12, $13,
      'RECEIVED', $14, $15, $16, $17
    ) RETURNING *;`,
    [
      resolvedCompanyId,
      dispatchNumber,
      recipientEmail || 'inbox',
      senderName || fromClean,
      fromClean,
      senderName || null,
      subject || '(No Subject)',
      bodyText || '(Empty email body)',
      bodyHtml || textToEmailHtml(bodyText || '(Empty email body)', subject),
      resolvedSourceType,
      resolvedSourceId,
      resolvedCustomerId,
      inReplyTo || null,
      provider,
      fromClean,
      providerMessageId || `inb_${crypto.randomBytes(8).toString('hex')}`,
      effectiveReceivedAt,
    ]
  );

  const row = insRes.rows[0];
  if (row) {
    await recordTrackingEvent(db, {
      companyId: resolvedCompanyId,
      dispatchId: row.id,
      eventType: 'RECEIVED',
      provider,
      rawPayload: { ...rawPayload, senderEmail: fromClean, inReplyTo },
    });
  }

  return row;
}
