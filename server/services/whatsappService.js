import crypto from 'crypto';
import { CircuitBreaker, fetchWithTimeout, retryWithJitter } from '../lib/resilience.js';
import { resolveRecordCustomerId } from './emailService.js';

const whatsappBreaker = new CircuitBreaker('whatsapp-cloud-api', {
  failureThreshold: 4,
  cooldownMs: 30000,
  halfOpenMaxProbes: 1,
});

export function normalizeWhatsappPhone(rawPhone, defaultCountryCode = '91') {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `${defaultCountryCode}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${defaultCountryCode}${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsappWebUrl(phone, text = '') {
  const cleanPhone = normalizeWhatsappPhone(phone);
  const encodedText = encodeURIComponent(String(text || ''));
  if (cleanPhone) {
    return `https://wa.me/${cleanPhone}${encodedText ? `?text=${encodedText}` : ''}`;
  }
  return `https://wa.me/${encodedText ? `?text=${encodedText}` : ''}`;
}

export async function getRawCompanyWhatsappSettings(db, companyId) {
  if (!db || !companyId) return {};
  try {
    const res = await db.query(
      `SELECT setting_value FROM company_settings
       WHERE company_id = $1 AND setting_key = 'whatsapp_settings';`,
      [companyId]
    );
    if (res.rows[0]?.setting_value) {
      const raw = res.rows[0].setting_value;
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    }
  } catch {
    // Fallback cleanly
  }
  return {};
}

export async function resolveWhatsappConfig(db, companyId) {
  const envPhoneNumberId = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const envAccessToken = String(process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const envApiVersion = String(process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const envDefaultCountry = String(process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || '91').trim();

  const dbSettings = await getRawCompanyWhatsappSettings(db, companyId);
  const phoneNumberId = String(dbSettings.phoneNumberId || envPhoneNumberId || '').trim();
  const accessToken = String(dbSettings.accessToken || envAccessToken || '').trim();
  const apiVersion = String(dbSettings.apiVersion || envApiVersion || 'v21.0').trim();
  const businessAccountId = String(dbSettings.businessAccountId || '').trim();
  const defaultCountryCode = String(dbSettings.defaultCountryCode || envDefaultCountry || '91').trim();
  const isCloudConfigured = Boolean(phoneNumberId && accessToken);
  const requestedMode = String(dbSettings.mode || '').toUpperCase();
  const mode =
    requestedMode === 'WA_ME_LINK'
      ? 'WA_ME_LINK'
      : isCloudConfigured
      ? 'META_CLOUD'
      : 'WA_ME_LINK';

  return {
    mode,
    provider: isCloudConfigured && mode === 'META_CLOUD' ? 'META_CLOUD_API' : 'WA_ME_LINK',
    isCloudConfigured,
    phoneNumberId,
    accessToken,
    apiVersion,
    businessAccountId,
    defaultCountryCode,
    source: dbSettings.phoneNumberId || dbSettings.accessToken ? 'COMPANY_OVERRIDE' : 'PLATFORM_DEFAULT',
  };
}

export function sanitizeWhatsappConfigForClient(cfg) {
  return {
    mode: cfg.mode || 'WA_ME_LINK',
    provider: cfg.provider || 'WA_ME_LINK',
    isCloudConfigured: Boolean(cfg.isCloudConfigured),
    phoneNumberId: cfg.phoneNumberId || '',
    hasAccessToken: Boolean(cfg.accessToken),
    apiVersion: cfg.apiVersion || 'v21.0',
    businessAccountId: cfg.businessAccountId || '',
    defaultCountryCode: cfg.defaultCountryCode || '91',
    source: cfg.source || 'PLATFORM_DEFAULT',
  };
}

export async function sendWhatsappMessage(
  db,
  {
    companyId,
    toPhone,
    bodyText = '',
    templateName = null,
    templateLanguage = 'en',
    templateParams = [],
    previewUrl = true,
  }
) {
  const cfg = await resolveWhatsappConfig(db, companyId);
  const normalizedPhone = normalizeWhatsappPhone(toPhone, cfg.defaultCountryCode);
  const whatsappUrl = buildWhatsappWebUrl(normalizedPhone || toPhone, bodyText);

  if (!normalizedPhone || normalizedPhone.length < 8) {
    return {
      sent: false,
      provider: cfg.provider,
      status: 'FAILED',
      providerMessageId: null,
      whatsappUrl,
      error: 'A valid WhatsApp phone number (with country code or 10-digit Indian mobile) is required.',
    };
  }

  // Deterministic Vitest transport injection
  if (db?._whatsappTransport && typeof db._whatsappTransport.sendMessage === 'function') {
    try {
      const info = await db._whatsappTransport.sendMessage({
        to: normalizedPhone,
        body: bodyText,
        templateName,
        templateLanguage,
        templateParams,
        phoneNumberId: cfg.phoneNumberId,
      });
      return {
        sent: true,
        provider: db._whatsappTransport.providerName || 'TEST_WHATSAPP',
        status: 'SENT',
        providerMessageId: info?.messageId || `wa_${crypto.randomBytes(8).toString('hex')}`,
        whatsappUrl,
        error: null,
      };
    } catch (err) {
      return {
        sent: false,
        provider: db._whatsappTransport.providerName || 'TEST_WHATSAPP',
        status: 'FAILED',
        providerMessageId: null,
        whatsappUrl,
        error: err.message || 'WhatsApp transport failed.',
      };
    }
  }

  if (!cfg.isCloudConfigured || cfg.mode !== 'META_CLOUD') {
    return {
      sent: false,
      notConfigured: true,
      provider: 'WA_ME_LINK',
      status: 'FAILED',
      providerMessageId: null,
      whatsappUrl,
      error: 'WhatsApp Cloud API is not configured. Add Phone Number ID & Access Token in Communications, or use the direct wa.me link.',
    };
  }

  const graphPayload = templateName
    ? {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizedPhone,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLanguage || 'en' },
          ...(Array.isArray(templateParams) && templateParams.length > 0
            ? {
                components: [
                  {
                    type: 'body',
                    parameters: templateParams.map((val) => ({ type: 'text', text: String(val) })),
                  },
                ],
              }
            : {}),
        },
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizedPhone,
        type: 'text',
        text: {
          preview_url: Boolean(previewUrl),
          body: String(bodyText || '').slice(0, 4096),
        },
      };

  try {
    const url = `https://graph.facebook.com/${cfg.apiVersion}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
    const resp = await whatsappBreaker.exec(() =>
      retryWithJitter(
        async () => {
          const r = await fetchWithTimeout(
            url,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${cfg.accessToken}`,
              },
              body: JSON.stringify(graphPayload),
            },
            10000
          );
          if (r.status >= 500 || r.status === 429) {
            const retryErr = new Error(`WhatsApp Cloud API HTTP ${r.status}`);
            retryErr.status = r.status;
            throw retryErr;
          }
          return r;
        },
        { maxRetries: 2, baseDelayMs: 250, maxDelayMs: 1500 }
      )
    );

    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        sent: false,
        provider: 'META_CLOUD_API',
        status: 'FAILED',
        providerMessageId: null,
        whatsappUrl,
        error: payload?.error?.message || `WhatsApp Cloud API HTTP ${resp.status}`,
      };
    }

    return {
      sent: true,
      provider: 'META_CLOUD_API',
      status: 'SENT',
      providerMessageId: payload?.messages?.[0]?.id || `wamid_${crypto.randomBytes(8).toString('hex')}`,
      whatsappUrl,
      error: null,
    };
  } catch (err) {
    return {
      sent: false,
      provider: 'META_CLOUD_API',
      status: 'FAILED',
      providerMessageId: null,
      whatsappUrl,
      error: err.message || 'Failed to send WhatsApp message.',
    };
  }
}

export async function dispatchTrackedWhatsapp(
  db,
  {
    companyId,
    dispatchNumber,
    recipientPhone,
    recipientName = '',
    bodyText = '',
    templateKey = null,
    templateName = null,
    templateParams = [],
    sourceType = null,
    sourceId = null,
    customerId = null,
    idempotencyKey = null,
    queueOnly = false,
    simulateFailure = false,
    forcedStatus = null,
    forcedError = null,
    existingDispatchId = null,
    providerIdPrefix = 'sim_wa',
    allowManualLinkFallback = false,
    allowSimulatedInTest = process.env.VITEST === 'true',
  }
) {
  const phoneClean = String(recipientPhone || '').trim();
  const whatsappUrl = buildWhatsappWebUrl(phoneClean, bodyText);
  const resolvedCustomerId = await resolveRecordCustomerId(db, {
    companyId,
    sourceType,
    sourceId,
    customerId,
    email: null,
  });

  let status = 'QUEUED';
  let provider = 'WA_ME_LINK';
  let providerMessageId = null;
  let errorDetails = forcedError || null;
  let sentAt = null;
  let deliveredAt = null;
  let whatsappSent = false;

  if (simulateFailure || forcedStatus === 'FAILED') {
    status = 'FAILED';
    errorDetails = forcedError || 'Simulated WhatsApp delivery failure';
  } else if (queueOnly || forcedStatus === 'QUEUED') {
    status = 'QUEUED';
  } else if (
    allowSimulatedInTest &&
    !db?._whatsappTransport &&
    !process.env.ALLOW_REAL_WHATSAPP_IN_TEST
  ) {
    status = forcedStatus || 'DELIVERED';
    provider = 'SIMULATED_WHATSAPP';
    providerMessageId = `${providerIdPrefix}_${crypto.randomBytes(8).toString('hex')}`;
    sentAt = new Date().toISOString();
    if (status === 'DELIVERED') deliveredAt = sentAt;
    whatsappSent = true;
    errorDetails = null;
  } else {
    const res = await sendWhatsappMessage(db, {
      companyId,
      toPhone: phoneClean,
      bodyText,
      templateName,
      templateParams,
    });
    provider = res.provider;
    if (res.sent) {
      whatsappSent = true;
      status = 'SENT';
      providerMessageId = res.providerMessageId;
      sentAt = new Date().toISOString();
    } else if (res.notConfigured && allowManualLinkFallback) {
      return {
        dispatch: null,
        whatsappSent: false,
        manualLinkOnly: true,
        notConfigured: true,
        whatsappUrl,
        whatsappError: null,
        status: 'WA_ME_LINK',
        provider: 'WA_ME_LINK',
      };
    } else if (res.notConfigured && allowSimulatedInTest && !db?._whatsappTransport) {
      status = forcedStatus || 'DELIVERED';
      provider = 'SIMULATED_WHATSAPP';
      providerMessageId = `${providerIdPrefix}_${crypto.randomBytes(8).toString('hex')}`;
      sentAt = new Date().toISOString();
      if (status === 'DELIVERED') deliveredAt = sentAt;
      whatsappSent = true;
      errorDetails = null;
    } else {
      status = 'FAILED';
      errorDetails = res.error || 'WhatsApp delivery failed.';
    }
  }

  let row;
  if (existingDispatchId) {
    const updRes = await db.query(
      `UPDATE message_dispatches
       SET status = $1,
           provider = $2,
           provider_message_id = COALESCE($3, provider_message_id),
           error_details = $4,
           bounce_type = NULL,
           bounce_reason = NULL,
           sent_at = COALESCE(sent_at, $5),
           delivered_at = COALESCE(delivered_at, $6)
       WHERE company_id = $7 AND id = $8
       RETURNING *;`,
      [
        status,
        provider,
        providerMessageId,
        errorDetails,
        sentAt,
        deliveredAt,
        companyId,
        existingDispatchId,
      ]
    );
    row = updRes.rows[0];
  } else {
    const insRes = await db.query(
      `INSERT INTO message_dispatches (
         company_id, dispatch_number, channel, direction, recipient, recipient_name,
         subject, body_text, template_key, source_type, source_id, customer_id,
         status, provider, provider_message_id, idempotency_key, error_details,
         sent_at, delivered_at
       ) VALUES (
         $1, $2, 'WHATSAPP', 'OUTBOUND', $3, $4,
         NULL, $5, $6, $7, $8, $9,
         $10, $11, $12, $13, $14,
         $15, $16
       ) RETURNING *;`,
      [
        companyId,
        dispatchNumber,
        phoneClean,
        String(recipientName || '').trim(),
        bodyText,
        templateKey || null,
        sourceType ? String(sourceType).toUpperCase() : null,
        sourceId ? String(sourceId) : null,
        resolvedCustomerId,
        status,
        provider,
        providerMessageId,
        idempotencyKey || null,
        errorDetails,
        sentAt,
        deliveredAt,
      ]
    );
    row = insRes.rows[0];
  }

  return {
    dispatch: row,
    whatsappSent,
    manualLinkOnly: false,
    whatsappUrl,
    whatsappError: whatsappSent ? null : errorDetails,
    status,
    provider,
  };
}
