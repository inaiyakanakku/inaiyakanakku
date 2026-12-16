import crypto from 'crypto';
import { Cashfree, CFEnvironment } from 'cashfree-pg';
import { withTransaction } from '../db/connection.js';
import { recordAudit } from '../middleware/audit.js';
import { CircuitBreaker, retryWithJitter } from '../lib/resilience.js';
import { allocateDocumentNumber } from './documentSequence.js';
import { allocateOrgRecordId, generatePublicId, resolveCustomerId } from './idAllocator.js';
import { publishOutboxEvent } from './outboxService.js';
import { calculatePlanPricing, validateCouponForCheckout } from './subscriptionService.js';

const DEFAULT_API_VERSION = '2026-01-01';
const cashfreeBreaker = new CircuitBreaker('cashfree-pg', {
  failureThreshold: 5,
  cooldownMs: 30_000,
});

let testClientFactory = null;

export function setCashfreeClientFactoryForTest(factory) {
  testClientFactory = typeof factory === 'function' ? factory : null;
}

export function getCashfreeConfig() {
  const appId = String(process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = String(process.env.CASHFREE_SECRET_KEY || '').trim();
  const rawEnv = String(process.env.CASHFREE_ENV || '').trim().toUpperCase();
  const env =
    rawEnv === 'PRODUCTION' || rawEnv === 'PROD'
      ? 'PRODUCTION'
      : rawEnv === 'SANDBOX' || rawEnv === 'TEST'
      ? 'SANDBOX'
      : process.env.NODE_ENV === 'production'
      ? 'PRODUCTION'
      : 'SANDBOX';
  const apiVersion = String(process.env.CASHFREE_API_VERSION || DEFAULT_API_VERSION).trim() || DEFAULT_API_VERSION;

  return {
    configured: Boolean(appId && secretKey),
    appId,
    secretKey,
    env,
    mode: env === 'PRODUCTION' ? 'production' : 'sandbox',
    apiVersion,
  };
}

export function createCashfreeClient(override = null) {
  if (override) return override;
  if (testClientFactory) {
    const mock = testClientFactory();
    if (mock) return mock;
  }

  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    const err = new Error(
      'Cashfree Payment Gateway is not configured. Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY in environment variables.'
    );
    err.statusCode = 503;
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const cfEnv = cfg.env === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX;
  const client = new Cashfree(cfEnv, cfg.appId, cfg.secretKey);
  client.XApiVersion = cfg.apiVersion;
  return client;
}

export function normalizeCashfreePhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return '9999999999';
}

export function sanitizeCashfreeId(rawId, fallback = 'cust_inaiya') {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function resolvePublicBaseUrl(req) {
  const configured = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const vercelProdHost = String(process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || '').trim();
  if (vercelProdHost) {
    return `https://${vercelProdHost.replace(/^https?:\/\//i, '').replace(/\/+$/, '')}`;
  }
  const proto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const candidate = `${proto}://${host}`.replace(/\/+$/, '');
  const allowed = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(candidate) || allowed.includes(candidate.toLowerCase())) {
    return candidate;
  }
  return 'https://www.inaiyakanakku.com';
}

function formatCashfreeApiError(err, fallbackMessage) {
  const apiErr = err?.response?.data;
  const status = err?.response?.status || err?.statusCode || err?.status || 502;
  const msg = apiErr?.message || err?.message || fallbackMessage;
  const wrapped = new Error(msg);
  wrapped.statusCode = status >= 400 && status < 500 ? 400 : 502;
  wrapped.code = apiErr?.code || err?.code || 'CASHFREE_API_ERROR';
  wrapped.status = status;
  return wrapped;
}

export async function createCashfreeGatewayOrder(orderPayload, { clientOverride = null } = {}) {
  const client = createCashfreeClient(clientOverride);
  try {
    return await cashfreeBreaker.execute(() =>
      retryWithJitter(
        async () => {
          const response = await client.PGCreateOrder(orderPayload);
          return response?.data || response;
        },
        { maxRetries: 1 }
      )
    );
  } catch (err) {
    throw formatCashfreeApiError(err, 'Unable to initialize Cashfree payment order.');
  }
}

export async function fetchCashfreeGatewayOrder(orderId, { clientOverride = null } = {}) {
  const client = createCashfreeClient(clientOverride);
  try {
    return await cashfreeBreaker.execute(() =>
      retryWithJitter(
        async () => {
          const response = await client.PGFetchOrder(String(orderId));
          return response?.data || response;
        },
        { maxRetries: 1 }
      )
    );
  } catch (err) {
    throw formatCashfreeApiError(err, 'Unable to fetch Cashfree order status.');
  }
}

export async function fetchCashfreeGatewayPayments(orderId, { clientOverride = null } = {}) {
  const client = createCashfreeClient(clientOverride);
  try {
    const response = await cashfreeBreaker.execute(async () => {
      if (typeof client.PGOrderFetchPayments !== 'function') return [];
      const res = await client.PGOrderFetchPayments(String(orderId));
      return res?.data || res || [];
    });
    return Array.isArray(response) ? response : [];
  } catch {
    return [];
  }
}

export function verifyCashfreeWebhookSignature({ rawBody, timestamp, signature, secretKey } = {}) {
  const secret = String(secretKey || getCashfreeConfig().secretKey || '').trim();
  if (!secret) {
    const err = new Error('Cashfree webhook secret key is not configured.');
    err.statusCode = 503;
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }
  const cleanTs = String(timestamp || '').trim();
  const cleanSig = String(signature || '').trim();
  const bodyStr = typeof rawBody === 'string' ? rawBody : Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : '';

  if (!cleanTs || !cleanSig || !bodyStr) {
    const err = new Error('Missing Cashfree webhook signature headers or raw body.');
    err.statusCode = 401;
    err.code = 'MISSING_WEBHOOK_SIGNATURE';
    throw err;
  }

  const numericTs = /^\d+$/.test(cleanTs) ? Number(cleanTs) : Date.parse(cleanTs);
  const eventMs =
    Number.isFinite(numericTs) && /^\d+$/.test(cleanTs) && numericTs < 1e12
      ? numericTs * 1000
      : numericTs;
  if (!Number.isFinite(eventMs) || Math.abs(Date.now() - eventMs) > 5 * 60 * 1000) {
    const err = new Error('Cashfree webhook timestamp is missing, invalid, or outside the 5-minute replay window.');
    err.statusCode = 401;
    err.code = 'EXPIRED_WEBHOOK_TIMESTAMP';
    throw err;
  }

  const computedDigest = crypto
    .createHmac('sha256', secret)
    .update(`${cleanTs}${bodyStr}`)
    .digest('base64');

  const sigBuf = Buffer.from(cleanSig, 'utf8');
  const compBuf = Buffer.from(computedDigest, 'utf8');
  if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
    const err = new Error('Cashfree webhook signature verification failed.');
    err.statusCode = 401;
    err.code = 'INVALID_WEBHOOK_SIGNATURE';
    throw err;
  }

  try {
    return JSON.parse(bodyStr);
  } catch {
    const err = new Error('Malformed Cashfree webhook JSON body.');
    err.statusCode = 400;
    err.code = 'INVALID_WEBHOOK_JSON';
    throw err;
  }
}

export function mapCashfreePaymentMethod(paymentGroupOrMethod) {
  const raw = String(paymentGroupOrMethod || '').trim().toLowerCase();
  if (raw.includes('upi')) return 'UPI';
  if (raw.includes('net_banking') || raw.includes('netbanking') || raw.includes('bank')) return 'BANK_TRANSFER';
  return 'CARD';
}

function pickBestPaymentAttempt(payments = []) {
  if (!Array.isArray(payments) || payments.length === 0) return null;
  return (
    payments.find((p) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS') ||
    payments[0] ||
    null
  );
}

export async function fulfillCashfreeSubscriptionOrder(
  db,
  { orderRow, gatewayOrder, gatewayPayment = null, webhookIdempotencyKey = null, actorUserId = null, ipAddress = null }
) {
  return withTransaction(db, async (tx) => {
    const lockRes = await tx.query(
      `SELECT * FROM cashfree_payment_orders WHERE id = $1 FOR UPDATE;`,
      [orderRow.id]
    );
    const locked = lockRes.rows[0];
    if (!locked) {
      const err = new Error('Cashfree subscription order record not found.');
      err.statusCode = 404;
      err.code = 'ORDER_NOT_FOUND';
      throw err;
    }

    if (locked.fulfilled_at || locked.order_status === 'PAID') {
      return { alreadyFulfilled: true, order: locked };
    }

    const gatewayStatus = String(gatewayOrder?.order_status || '').toUpperCase();
    if (gatewayStatus !== 'PAID') {
      return { alreadyFulfilled: false, order: locked, status: gatewayStatus || locked.order_status };
    }

    const expectedAmt = Number(locked.order_amount || 0);
    const paidAmt = Number(gatewayOrder?.order_amount ?? expectedAmt);
    if (!Number.isFinite(paidAmt) || paidAmt + 0.01 < expectedAmt) {
      const err = new Error(`Paid Cashfree amount (${paidAmt}) does not match expected order amount (${expectedAmt}).`);
      err.statusCode = 400;
      err.code = 'AMOUNT_MISMATCH';
      throw err;
    }

    const planRes = await tx.query(`SELECT * FROM saas_plans WHERE id = $1 LIMIT 1;`, [locked.plan_id]);
    if (planRes.rows.length === 0) {
      const err = new Error(`Subscription plan "${locked.plan_id}" not found.`);
      err.statusCode = 404;
      err.code = 'PLAN_NOT_FOUND';
      throw err;
    }
    const targetPlan = planRes.rows[0];
    const billingCycle = String(locked.billing_cycle || 'ANNUAL').toUpperCase() === 'MONTHLY' ? 'MONTHLY' : 'ANNUAL';
    const basePricing = calculatePlanPricing(targetPlan, billingCycle);
    const periodInterval = billingCycle === 'ANNUAL' ? '1 year' : '1 month';

    let discountPercent = 0;
    let discountAmountInr = 0;
    let redeemedCoupon = null;
    if (locked.coupon_code) {
      try {
        const validated = await validateCouponForCheckout(tx, {
          code: locked.coupon_code,
          planRow: targetPlan,
          billingCycle,
          forUpdate: true,
        });
        redeemedCoupon = validated.coupon;
        discountPercent = validated.pricing.discountPercent;
        discountAmountInr = validated.pricing.discountAmountInr;
      } catch {
        // Coupon was already applied at order creation; still fulfill the PAID order cleanly
        discountAmountInr = Math.max(0, Math.round(basePricing.baseAmountInr - expectedAmt));
        discountPercent =
          basePricing.baseAmountInr > 0
            ? Math.round((discountAmountInr / basePricing.baseAmountInr) * 100)
            : 0;
      }
    }

    const cfPaymentId = gatewayPayment?.cf_payment_id ? String(gatewayPayment.cf_payment_id) : null;
    const paymentGroup = String(gatewayPayment?.payment_group || gatewayPayment?.payment_method || 'cashfree').trim();
    const paymentReference = cfPaymentId || String(gatewayOrder?.cf_order_id || locked.order_id);
    const effectiveUserId = actorUserId || locked.created_by_user_id || null;

    await tx.query(
      `INSERT INTO company_subscriptions (
         company_id, plan_id, status, billing_cycle,
         current_period_start, current_period_end, cancel_at_period_end,
         payment_provider, provider_subscription_id, updated_at
       )
       VALUES (
         $1, $2, 'ACTIVE', $3,
         now(), now() + $4::interval, false,
         'CASHFREE', $5, now()
       )
       ON CONFLICT (company_id) DO UPDATE SET
         plan_id = EXCLUDED.plan_id,
         status = 'ACTIVE',
         billing_cycle = EXCLUDED.billing_cycle,
         current_period_start = now(),
         current_period_end = now() + $4::interval,
         cancel_at_period_end = false,
         payment_provider = 'CASHFREE',
         provider_subscription_id = COALESCE(EXCLUDED.provider_subscription_id, company_subscriptions.provider_subscription_id),
         updated_at = now();`,
      [locked.company_id, locked.plan_id, billingCycle, periodInterval, String(gatewayOrder?.cf_order_id || locked.order_id)]
    );

    const invIdempotencyKey = `cf:${locked.order_id}`;
    const existingSubInv = await tx.query(
      `SELECT id FROM subscription_invoices WHERE idempotency_key = $1 LIMIT 1;`,
      [invIdempotencyKey]
    );

    let subInvoiceId = existingSubInv.rows[0]?.id || null;
    if (!subInvoiceId) {
      const subInvRes = await tx.query(
        `INSERT INTO subscription_invoices (
           company_id, plan_id, amount_inr, base_amount_inr, discount_percent, discount_amount_inr,
           coupon_code, payment_method, currency, billing_cycle, status,
           payment_reference, idempotency_key, period_start, period_end
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, 'CASHFREE', 'INR', $8, 'PAID',
           $9, $10, now(), now() + $11::interval
         )
         RETURNING id;`,
        [
          locked.company_id,
          locked.plan_id,
          Math.round(expectedAmt),
          basePricing.baseAmountInr,
          discountPercent,
          discountAmountInr,
          locked.coupon_code || null,
          billingCycle,
          paymentReference,
          invIdempotencyKey,
          periodInterval,
        ]
      );
      subInvoiceId = subInvRes.rows[0]?.id || null;
    }

    if (redeemedCoupon) {
      await tx.query(
        `UPDATE saas_coupons
         SET redeemed_count = redeemed_count + 1,
             status = CASE WHEN redeemed_count + 1 >= max_uses THEN 'EXPIRED' ELSE 'ACTIVE' END,
             redeemed_by_company_id = $2,
             redeemed_by_user_id = $3,
             redeemed_at = now(),
             subscription_invoice_id = COALESCE($4, subscription_invoice_id),
             updated_at = now()
         WHERE id = $1;`,
        [redeemedCoupon.id, locked.company_id, effectiveUserId, subInvoiceId]
      );
    }

    const updatedOrder = await tx.query(
      `UPDATE cashfree_payment_orders
       SET order_status = 'PAID',
           cf_order_id = COALESCE($2, cf_order_id),
           cf_payment_id = COALESCE($3, cf_payment_id),
           payment_method = COALESCE($4, payment_method),
           payment_group = COALESCE($5, payment_group),
           gateway_status = 'PAID',
           subscription_invoice_id = $6,
           webhook_idempotency_key = COALESCE($7, webhook_idempotency_key),
           fulfilled_at = now(),
           updated_at = now()
       WHERE id = $1
       RETURNING *;`,
      [
        locked.id,
        gatewayOrder?.cf_order_id ? String(gatewayOrder.cf_order_id) : null,
        cfPaymentId,
        mapCashfreePaymentMethod(paymentGroup),
        paymentGroup,
        subInvoiceId,
        webhookIdempotencyKey,
      ]
    );

    if (effectiveUserId) {
      await recordAudit(tx, {
        companyId: locked.company_id,
        actorUserId: effectiveUserId,
        action: 'SUBSCRIPTION_PLAN_CHANGED',
        targetType: 'company_subscription',
        targetId: locked.company_id,
        details: {
          planId: locked.plan_id,
          planName: targetPlan.name || locked.plan_id,
          billingCycle,
          amountInr: expectedAmt,
          couponCode: locked.coupon_code || null,
          paymentMethod: 'CASHFREE',
          paymentReference,
          cashfreeOrderId: locked.order_id,
          cfPaymentId,
        },
        ipAddress,
      });
    }

    return { alreadyFulfilled: false, fulfilled: true, order: updatedOrder.rows[0] };
  });
}

export async function fulfillCashfreeInvoicePortalOrder(
  db,
  { orderRow, gatewayOrder, gatewayPayment = null, webhookIdempotencyKey = null, ipAddress = null }
) {
  return withTransaction(db, async (tx) => {
    const lockRes = await tx.query(
      `SELECT * FROM cashfree_payment_orders WHERE id = $1 FOR UPDATE;`,
      [orderRow.id]
    );
    const locked = lockRes.rows[0];
    if (!locked) {
      const err = new Error('Cashfree invoice payment order not found.');
      err.statusCode = 404;
      err.code = 'ORDER_NOT_FOUND';
      throw err;
    }

    if (locked.fulfilled_at || locked.order_status === 'PAID') {
      return { alreadyFulfilled: true, order: locked };
    }

    const gatewayStatus = String(gatewayOrder?.order_status || '').toUpperCase();
    if (gatewayStatus !== 'PAID') {
      return { alreadyFulfilled: false, order: locked, status: gatewayStatus || locked.order_status };
    }

    const expectedAmt = Number(locked.order_amount || 0);
    const paidAmt = Number(gatewayOrder?.order_amount ?? expectedAmt);
    if (!Number.isFinite(paidAmt) || paidAmt + 0.01 < expectedAmt) {
      const err = new Error(`Paid Cashfree amount (${paidAmt}) does not match expected invoice payment amount (${expectedAmt}).`);
      err.statusCode = 400;
      err.code = 'AMOUNT_MISMATCH';
      throw err;
    }

    const cfPaymentId = gatewayPayment?.cf_payment_id ? String(gatewayPayment.cf_payment_id) : locked.order_id;
    const paymentGroup = String(gatewayPayment?.payment_group || gatewayPayment?.payment_method || 'cashfree').trim();
    const mappedMethod = mapCashfreePaymentMethod(paymentGroup);
    const payIdempotencyKey = `cf:${locked.order_id}`;

    const existingPayRes = await tx.query(
      `SELECT * FROM payments
       WHERE company_id = $1 AND (gateway_payment_id = $2 OR idempotency_key = $3)
       LIMIT 1;`,
      [locked.company_id, cfPaymentId, payIdempotencyKey]
    );

    if (existingPayRes.rows.length > 0) {
      const existingPay = existingPayRes.rows[0];
      const upd = await tx.query(
        `UPDATE cashfree_payment_orders
         SET order_status = 'PAID',
             cf_order_id = COALESCE($2, cf_order_id),
             cf_payment_id = COALESCE($3, cf_payment_id),
             payment_method = COALESCE($4, payment_method),
             payment_group = COALESCE($5, payment_group),
             gateway_status = 'PAID',
             payment_id = COALESCE(payment_id, $6),
             fulfilled_at = COALESCE(fulfilled_at, now()),
             updated_at = now()
         WHERE id = $1
         RETURNING *;`,
        [
          locked.id,
          gatewayOrder?.cf_order_id ? String(gatewayOrder.cf_order_id) : null,
          cfPaymentId,
          mappedMethod,
          paymentGroup,
          existingPay.id,
        ]
      );
      return { alreadyFulfilled: true, order: upd.rows[0], payment: existingPay };
    }

    const invRes = await tx.query(
      `SELECT * FROM invoices WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL FOR UPDATE;`,
      [locked.invoice_id, locked.company_id]
    );
    const inv = invRes.rows[0] || null;
    const resolvedCustomerId = inv?.customer_id || (await resolveCustomerId(locked.company_id, null, inv?.customer_name, tx));

    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const paySeqAlloc = await allocateDocumentNumber(tx, locked.company_id, 'RECEIPT', {
      tableName: 'payments',
      numberColumn: 'payment_number',
      fallbackPrefix: `PAY-${todayStr}-`,
      fallbackPaddingWidth: 4,
    });
    const paymentNumber = paySeqAlloc.number;
    const orgRecordId = await allocateOrgRecordId(locked.company_id, 'payments', tx);
    const publicId = generatePublicId();
    const paymentAmt = Math.round(paidAmt * 100) / 100;

    const balanceDue = inv ? Math.max(0, Number(inv.balance_due ?? inv.grand_total ?? 0)) : 0;
    const allocAmount = inv ? Math.min(paymentAmt, balanceDue) : 0;
    const unallocatedAmount = Math.max(0, Math.round((paymentAmt - allocAmount) * 100) / 100);

    const insertPay = await tx.query(
      `INSERT INTO payments (
         company_id, payment_number, customer_id, customer_name, invoice_id, invoice_number,
         amount, unallocated_amount, payment_method, source_type, gateway_provider,
         gateway_order_id, gateway_payment_id, idempotency_key, reference_number,
         payment_date, status, notes, metadata, public_id, org_record_id
       )
       VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, 'GATEWAY', 'CASHFREE',
         $10, $11, $12, $13,
         CURRENT_DATE, 'COMPLETED', $14, $15::jsonb, $16, $17
       )
       RETURNING *;`,
      [
        locked.company_id,
        paymentNumber,
        resolvedCustomerId,
        inv?.customer_name || 'Online Customer',
        inv?.id || null,
        inv?.invoice_number || null,
        paymentAmt,
        unallocatedAmount,
        mappedMethod,
        locked.order_id,
        cfPaymentId,
        payIdempotencyKey,
        cfPaymentId,
        `Cashfree online payment (${paymentGroup || mappedMethod})`,
        JSON.stringify({
          cashfreeOrderId: locked.order_id,
          cfOrderId: gatewayOrder?.cf_order_id || locked.cf_order_id || null,
          cfPaymentId,
          paymentGroup,
        }),
        publicId,
        orgRecordId,
      ]
    );
    const createdPayment = insertPay.rows[0];

    if (inv && allocAmount > 0) {
      await tx.query(
        `INSERT INTO payment_allocations (company_id, payment_id, invoice_id, invoice_number, allocated_amount, notes)
         VALUES ($1, $2, $3, $4, $5, 'Cashfree gateway payment allocation')
         ON CONFLICT (payment_id, invoice_id) DO NOTHING;`,
        [locked.company_id, createdPayment.id, inv.id, inv.invoice_number, allocAmount]
      );

      await tx.query(
        `UPDATE invoices
         SET amount_paid = COALESCE(amount_paid, 0) + $1,
             balance_due = GREATEST(0, COALESCE(grand_total, 0) - (COALESCE(amount_paid, 0) + $1)),
             status = CASE WHEN (COALESCE(amount_paid, 0) + $1) + 0.01 >= COALESCE(grand_total, 0) THEN 'PAID' ELSE 'PARTIALLY_PAID' END,
             updated_at = now()
         WHERE id = $2;`,
        [allocAmount, inv.id]
      );
    }

    if (locked.portal_token) {
      await tx.query(
        `UPDATE invoice_portal_tokens
         SET payment_claimed_at = COALESCE(payment_claimed_at, now()),
             claimed_utr = $2,
             claimed_amount = $3,
             claimed_method = $4,
             claimed_note = COALESCE(claimed_note, 'Verified via Cashfree Payment Gateway'),
             updated_at = now()
         WHERE token = $1;`,
        [locked.portal_token, cfPaymentId, paymentAmt, mappedMethod]
      );
    }

    const updatedOrder = await tx.query(
      `UPDATE cashfree_payment_orders
       SET order_status = 'PAID',
           cf_order_id = COALESCE($2, cf_order_id),
           cf_payment_id = COALESCE($3, cf_payment_id),
           payment_method = $4,
           payment_group = $5,
           gateway_status = 'PAID',
           payment_id = $6,
           webhook_idempotency_key = COALESCE($7, webhook_idempotency_key),
           fulfilled_at = now(),
           updated_at = now()
       WHERE id = $1
       RETURNING *;`,
      [
        locked.id,
        gatewayOrder?.cf_order_id ? String(gatewayOrder.cf_order_id) : null,
        cfPaymentId,
        mappedMethod,
        paymentGroup,
        createdPayment.id,
        webhookIdempotencyKey,
      ]
    );

    await publishOutboxEvent(tx, {
      companyId: locked.company_id,
      aggregateType: 'payment',
      aggregateId: createdPayment.id,
      eventType: 'PAYMENT_RECORDED',
      deduplicationKey: `payment-recorded:${createdPayment.id}`,
      payload: {
        paymentId: createdPayment.id,
        paymentNumber,
        amount: paymentAmt,
        paymentMethod: mappedMethod,
        gatewayProvider: 'CASHFREE',
        invoiceId: inv?.id || null,
        invoiceNumber: inv?.invoice_number || null,
      },
    });

    await recordAudit(tx, {
      companyId: locked.company_id,
      actorUserId: inv?.created_by_user_id || locked.created_by_user_id || null,
      action: 'PAYMENT_GATEWAY_CONFIRMED',
      targetType: 'payment',
      targetId: createdPayment.id,
      details: {
        gatewayProvider: 'CASHFREE',
        cashfreeOrderId: locked.order_id,
        cfPaymentId,
        paymentNumber,
        amount: paymentAmt,
        invoiceNumber: inv?.invoice_number || null,
      },
      ipAddress,
    });

    return { alreadyFulfilled: false, fulfilled: true, order: updatedOrder.rows[0], payment: createdPayment };
  });
}

export async function verifyAndFulfillCashfreeOrder(
  db,
  { orderRow, actorUserId = null, ipAddress = null, clientOverride = null, webhookIdempotencyKey = null }
) {
  const gatewayOrder = await fetchCashfreeGatewayOrder(orderRow.order_id, { clientOverride });
  const gatewayStatus = String(gatewayOrder?.order_status || '').toUpperCase();

  if (gatewayStatus !== 'PAID') {
    const allowedStatuses = new Set(['CREATED', 'ACTIVE', 'FAILED', 'USER_DROPPED', 'EXPIRED', 'TERMINATED']);
    const nextStatus = allowedStatuses.has(gatewayStatus) ? gatewayStatus : orderRow.order_status;
    await db.query(
      `UPDATE cashfree_payment_orders
       SET order_status = $2,
           gateway_status = $3,
           cf_order_id = COALESCE($4, cf_order_id),
           updated_at = now()
       WHERE id = $1 AND fulfilled_at IS NULL;`,
      [
        orderRow.id,
        nextStatus,
        gatewayStatus || null,
        gatewayOrder?.cf_order_id ? String(gatewayOrder.cf_order_id) : null,
      ]
    );
    return { verified: false, paid: false, status: gatewayStatus || 'ACTIVE', gatewayOrder };
  }

  const attempts = await fetchCashfreeGatewayPayments(orderRow.order_id, { clientOverride });
  const bestPayment = pickBestPaymentAttempt(attempts);

  if (orderRow.purpose === 'SUBSCRIPTION') {
    const result = await fulfillCashfreeSubscriptionOrder(db, {
      orderRow,
      gatewayOrder,
      gatewayPayment: bestPayment,
      webhookIdempotencyKey,
      actorUserId,
      ipAddress,
    });
    return { verified: true, paid: true, status: 'PAID', ...result };
  }

  if (orderRow.purpose === 'INVOICE_PORTAL') {
    const result = await fulfillCashfreeInvoicePortalOrder(db, {
      orderRow,
      gatewayOrder,
      gatewayPayment: bestPayment,
      webhookIdempotencyKey,
      ipAddress,
    });
    return { verified: true, paid: true, status: 'PAID', ...result };
  }

  const err = new Error(`Unsupported Cashfree order purpose: ${orderRow.purpose}`);
  err.statusCode = 400;
  err.code = 'UNSUPPORTED_ORDER_PURPOSE';
  throw err;
}

export async function processCashfreeWebhook(
  db,
  { rawBody, timestamp, signature, idempotencyKey = null, ipAddress = null, clientOverride = null }
) {
  const event = verifyCashfreeWebhookSignature({ rawBody, timestamp, signature });
  const eventType = String(event?.type || '').toUpperCase();
  const data = event?.data || {};
  const orderId = String(data?.order?.order_id || '').trim();
  const cleanIdem = idempotencyKey ? String(idempotencyKey).trim() : null;

  if (!orderId) {
    return { ignored: true, reason: 'missing_order_id', eventType };
  }

  const existingOrderRes = await db.query(
    `SELECT * FROM cashfree_payment_orders WHERE order_id = $1 LIMIT 1;`,
    [orderId]
  );
  const orderRow = existingOrderRes.rows[0];
  if (!orderRow) {
    return { ignored: true, reason: 'order_not_found', orderId, eventType };
  }

  if (cleanIdem && orderRow.webhook_idempotency_key === cleanIdem && orderRow.fulfilled_at) {
    return { alreadyProcessed: true, orderId, eventType, order: orderRow };
  }

  if (eventType === 'PAYMENT_SUCCESS_WEBHOOK') {
    const paymentStatus = String(data?.payment?.payment_status || '').toUpperCase();
    if (paymentStatus && paymentStatus !== 'SUCCESS') {
      await db.query(
        `UPDATE cashfree_payment_orders
         SET gateway_status = $2,
             webhook_idempotency_key = COALESCE($3, webhook_idempotency_key),
             updated_at = now()
         WHERE id = $1 AND fulfilled_at IS NULL;`,
        [orderRow.id, paymentStatus, cleanIdem]
      );
      return { processed: true, pending: true, orderId, eventType, paymentStatus };
    }

    // Mandatory server-side verification via GET /pg/orders/{order_id}
    const verifiedResult = await verifyAndFulfillCashfreeOrder(db, {
      orderRow,
      ipAddress,
      clientOverride,
      webhookIdempotencyKey: cleanIdem,
    });
    return { processed: true, orderId, eventType, ...verifiedResult };
  }

  if (eventType === 'PAYMENT_FAILED_WEBHOOK' || eventType === 'PAYMENT_USER_DROPPED_WEBHOOK') {
    const nextStatus = eventType === 'PAYMENT_USER_DROPPED_WEBHOOK' ? 'USER_DROPPED' : 'FAILED';
    const reason =
      data?.error_details?.error_description ||
      data?.error_details?.error_reason ||
      data?.payment?.payment_message ||
      nextStatus;
    await db.query(
      `UPDATE cashfree_payment_orders
       SET order_status = $2,
           gateway_status = $3,
           cf_payment_id = COALESCE($4, cf_payment_id),
           failure_reason = $5,
           webhook_idempotency_key = COALESCE($6, webhook_idempotency_key),
           updated_at = now()
       WHERE id = $1 AND fulfilled_at IS NULL;`,
      [
        orderRow.id,
        nextStatus,
        String(data?.payment?.payment_status || nextStatus).toUpperCase(),
        data?.payment?.cf_payment_id ? String(data.payment.cf_payment_id) : null,
        String(reason).slice(0, 500),
        cleanIdem,
      ]
    );
    return { processed: true, orderId, eventType, status: nextStatus };
  }

  return { ignored: true, reason: 'unhandled_event_type', orderId, eventType };
}
