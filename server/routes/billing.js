import express from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { withTransaction } from '../db/connection.js';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { buildUpiUri } from '../lib/upiHelper.js';
import {
  COUPON_ADMIN_EMAIL,
  DEFAULT_SUBSCRIPTION_PAYEE_NAME,
  DEFAULT_SUBSCRIPTION_UPI_ID,
  calculatePlanPricing,
  generateCouponCode,
  getCompanySubscriptionAndUsage,
  isCouponAdminEmail,
  listSaasPlans,
  normalizeCouponCode,
  validateCouponForCheckout,
} from '../services/subscriptionService.js';
import {
  createCashfreeGatewayOrder,
  getCashfreeConfig,
  normalizeCashfreePhone,
  processCashfreeWebhook,
  resolvePublicBaseUrl,
  sanitizeCashfreeId,
  verifyAndFulfillCashfreeOrder,
} from '../services/cashfreeService.js';

function requireCouponAdmin(req, res, next) {
  if (!isCouponAdminEmail(req.user?.email)) {
    return res.status(403).json({
      error: {
        code: 'COUPON_ADMIN_ONLY',
        message: `Only ${COUPON_ADMIN_EMAIL} is authorized to manage promo coupons.`,
      },
    });
  }
  return next();
}

function serializeCouponRow(c) {
  return {
    id: c.id,
    code: c.code,
    discountPercent: Number(c.discount_percent || 0),
    maxUses: Number(c.max_uses || 1),
    redeemedCount: Number(c.redeemed_count || 0),
    status: c.status,
    applicablePlanId: c.applicable_plan_id || null,
    applicableCycle: c.applicable_cycle || null,
    note: c.note || '',
    createdByEmail: c.created_by_email,
    expiresAt: c.expires_at || null,
    redeemedByCompanyId: c.redeemed_by_company_id || null,
    redeemedByEmail: c.redeemed_by_email || null,
    redeemedAt: c.redeemed_at || null,
    subscriptionInvoiceId: c.subscription_invoice_id || null,
    createdAt: c.created_at,
  };
}

export function createBillingRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/billing/plans — Publicly list available SaaS plans
  router.get('/plans', async (req, res) => {
    try {
      const plans = await listSaasPlans(db);
      return res.status(200).json({ data: plans });
    } catch (err) {
      console.error('[BillingRoute] Failed to list plans:', err);
      return res.status(500).json({
        error: { code: 'FETCH_ERROR', message: 'Failed to load subscription plans.' },
      });
    }
  });

  // GET /api/v1/billing/subscription — Current company plan, live usage meters, and billing history
  router.get('/subscription', authenticate, async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    try {
      const data = await getCompanySubscriptionAndUsage(
        db,
        req.company.id,
        req.user?.id || null,
        req.user?.email || null
      );
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[BillingRoute] Failed to fetch subscription:', err);
      return res.status(500).json({
        error: { code: 'FETCH_ERROR', message: 'Failed to fetch current subscription.' },
      });
    }
  });

  // POST /api/v1/billing/checkout-preview — Compute plan pricing, validate optional coupon & generate UPI QR
  router.post('/checkout-preview', authenticate, async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    const planId = String(req.body?.planId || '').trim().toLowerCase();
    const billingCycle = String(req.body?.billingCycle || 'ANNUAL').trim().toUpperCase() === 'MONTHLY'
      ? 'MONTHLY'
      : 'ANNUAL';
    const rawCoupon = req.body?.couponCode ? String(req.body.couponCode).trim() : '';

    if (!['starter', 'growth', 'enterprise'].includes(planId)) {
      return res.status(400).json({
        error: { code: 'INVALID_PLAN', message: 'Selected planId is invalid.' },
      });
    }

    try {
      const planRes = await db.query(`SELECT * FROM saas_plans WHERE id = $1 AND is_active = true;`, [planId]);
      if (planRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' },
        });
      }
      const planRow = planRes.rows[0];
      let pricing = {
        ...calculatePlanPricing(planRow, billingCycle),
        couponCode: null,
        discountPercent: 0,
        discountAmountInr: 0,
        finalAmountInr: calculatePlanPricing(planRow, billingCycle).baseAmountInr,
      };
      let couponMeta = null;

      if (rawCoupon) {
        const validated = await validateCouponForCheckout(db, {
          code: rawCoupon,
          planRow,
          billingCycle,
          forUpdate: false,
        });
        pricing = validated.pricing;
        couponMeta = {
          code: validated.coupon.code,
          discountPercent: validated.pricing.discountPercent,
          note: validated.coupon.note || '',
        };
      }

      let upiUri = null;
      let upiQrDataUrl = null;
      if (pricing.finalAmountInr > 0) {
        upiUri = buildUpiUri({
          upiId: DEFAULT_SUBSCRIPTION_UPI_ID,
          payeeName: DEFAULT_SUBSCRIPTION_PAYEE_NAME,
          amount: pricing.finalAmountInr,
          transactionNote: `${planRow.name} (${billingCycle})`,
        });
        upiQrDataUrl = await QRCode.toDataURL(upiUri, {
          width: 240,
          margin: 1,
          errorCorrectionLevel: 'M',
        });
      }

      const cfCfg = getCashfreeConfig();

      return res.status(200).json({
        data: {
          plan: {
            id: planRow.id,
            name: planRow.name,
            tagline: planRow.tagline,
          },
          pricing,
          coupon: couponMeta,
          payment: {
            upiId: DEFAULT_SUBSCRIPTION_UPI_ID,
            payeeName: DEFAULT_SUBSCRIPTION_PAYEE_NAME,
            upiUri,
            upiQrDataUrl,
            cashfree: {
              enabled: cfCfg.configured,
              mode: cfCfg.mode,
            },
          },
        },
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      }
      console.error('[BillingRoute] Checkout preview error:', err);
      return res.status(500).json({
        error: { code: 'PREVIEW_ERROR', message: 'Failed to calculate checkout summary.' },
      });
    }
  });

  // POST /api/v1/billing/coupons/validate — Alias for coupon validation inside checkout
  router.post('/coupons/validate', authenticate, async (req, res) => {
    const planId = String(req.body?.planId || '').trim().toLowerCase();
    const billingCycle = String(req.body?.billingCycle || 'ANNUAL').trim().toUpperCase() === 'MONTHLY'
      ? 'MONTHLY'
      : 'ANNUAL';
    const couponCode = String(req.body?.couponCode || req.body?.code || '').trim();

    if (!['starter', 'growth', 'enterprise'].includes(planId)) {
      return res.status(400).json({
        error: { code: 'INVALID_PLAN', message: 'Selected planId is invalid.' },
      });
    }

    try {
      const planRes = await db.query(`SELECT * FROM saas_plans WHERE id = $1 AND is_active = true;`, [planId]);
      if (planRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' },
        });
      }
      const validated = await validateCouponForCheckout(db, {
        code: couponCode,
        planRow: planRes.rows[0],
        billingCycle,
        forUpdate: false,
      });
      return res.status(200).json({
        data: {
          valid: true,
          coupon: serializeCouponRow(validated.coupon),
          pricing: validated.pricing,
        },
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      }
      console.error('[BillingRoute] Coupon validation failed:', err);
      return res.status(500).json({
        error: { code: 'COUPON_VALIDATE_ERROR', message: 'Failed to validate coupon code.' },
      });
    }
  });

  // GET /api/v1/billing/coupons — Admin-only list of generated coupons (inaiyakanakku@gmail.com)
  router.get('/coupons', authenticate, requireCouponAdmin, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT * FROM saas_coupons ORDER BY created_at DESC LIMIT 200;`
      );
      const coupons = result.rows.map(serializeCouponRow);
      const stats = coupons.reduce(
        (acc, c) => {
          acc.total += 1;
          if (c.status === 'ACTIVE') acc.active += 1;
          else if (c.status === 'EXPIRED') acc.expired += 1;
          else if (c.status === 'REVOKED') acc.revoked += 1;
          return acc;
        },
        { total: 0, active: 0, expired: 0, revoked: 0 }
      );
      return res.status(200).json({ data: { coupons, stats } });
    } catch (err) {
      console.error('[BillingRoute] List coupons error:', err);
      return res.status(500).json({
        error: { code: 'FETCH_ERROR', message: 'Failed to list promo coupons.' },
      });
    }
  });

  // POST /api/v1/billing/coupons — Admin-only single-use coupon generator (10% to 100%)
  router.post('/coupons', authenticate, requireCouponAdmin, async (req, res) => {
    const discountPercent = Math.round(Number(req.body?.discountPercent ?? 0));
    if (!Number.isFinite(discountPercent) || discountPercent < 10 || discountPercent > 100) {
      return res.status(400).json({
        error: {
          code: 'INVALID_DISCOUNT_PERCENT',
          message: 'Discount percentage must be between 10% and 100%.',
        },
      });
    }

    const customRawCode = req.body?.code ? normalizeCouponCode(req.body.code) : '';
    if (customRawCode && !/^[A-Z0-9-]{4,24}$/.test(customRawCode)) {
      return res.status(400).json({
        error: {
          code: 'INVALID_COUPON_CODE',
          message: 'Coupon code must be 4-24 characters using only A-Z, 0-9, and hyphens.',
        },
      });
    }

    const finalCode = customRawCode || generateCouponCode(discountPercent);
    const maxUses = Math.max(1, Math.min(100, Number(req.body?.maxUses) || 1));
    const rawPlan = req.body?.applicablePlanId ? String(req.body.applicablePlanId).trim().toLowerCase() : null;
    const applicablePlanId = rawPlan && ['growth', 'enterprise'].includes(rawPlan) ? rawPlan : null;
    const rawCycle = req.body?.applicableCycle ? String(req.body.applicableCycle).trim().toUpperCase() : null;
    const applicableCycle = rawCycle && ['MONTHLY', 'ANNUAL'].includes(rawCycle) ? rawCycle : null;
    const note = String(req.body?.note || '').trim().slice(0, 200);

    let expiresAt = null;
    if (req.body?.expiresAt) {
      const parsed = new Date(req.body.expiresAt);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        return res.status(400).json({
          error: { code: 'INVALID_EXPIRY', message: 'Expiry date must be a valid future timestamp.' },
        });
      }
      expiresAt = parsed.toISOString();
    } else if (req.body?.expiresInDays && Number(req.body.expiresInDays) > 0) {
      const days = Math.min(3650, Number(req.body.expiresInDays));
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    try {
      const dup = await db.query(`SELECT id FROM saas_coupons WHERE UPPER(code) = $1;`, [finalCode]);
      if (dup.rows.length > 0) {
        return res.status(409).json({
          error: { code: 'COUPON_EXISTS', message: `Coupon code "${finalCode}" already exists.` },
        });
      }

      const ins = await db.query(
        `INSERT INTO saas_coupons (
           code, discount_percent, max_uses, applicable_plan_id, applicable_cycle,
           note, created_by_user_id, created_by_email, expires_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *;`,
        [
          finalCode,
          discountPercent,
          maxUses,
          applicablePlanId,
          applicableCycle,
          note,
          req.user.id,
          req.user.email,
          expiresAt,
        ]
      );

      if (req.company?.id) {
        await recordAudit(db, {
          companyId: req.company.id,
          actorUserId: req.user.id,
          action: 'COUPON_CREATED',
          targetType: 'saas_coupon',
          targetId: ins.rows[0].id,
          details: { code: finalCode, discountPercent, maxUses, applicablePlanId, applicableCycle },
          ipAddress: req.ip,
        });
      }

      return res.status(201).json({ data: serializeCouponRow(ins.rows[0]) });
    } catch (err) {
      console.error('[BillingRoute] Create coupon error:', err);
      return res.status(500).json({
        error: { code: 'COUPON_CREATE_ERROR', message: 'Failed to generate promo coupon.' },
      });
    }
  });

  // POST /api/v1/billing/coupons/:id/revoke — Revoke an unused coupon (inaiyakanakku@gmail.com)
  router.post('/coupons/:id/revoke', authenticate, requireCouponAdmin, async (req, res) => {
    try {
      const upd = await db.query(
        `UPDATE saas_coupons
         SET status = 'REVOKED', updated_at = now()
         WHERE id = $1 AND status = 'ACTIVE'
         RETURNING *;`,
        [req.params.id]
      );
      if (upd.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'COUPON_NOT_ACTIVE', message: 'Active coupon not found or already used/expired.' },
        });
      }
      return res.status(200).json({ data: serializeCouponRow(upd.rows[0]) });
    } catch (err) {
      console.error('[BillingRoute] Revoke coupon error:', err);
      return res.status(500).json({
        error: { code: 'COUPON_REVOKE_ERROR', message: 'Failed to revoke coupon.' },
      });
    }
  });

  // POST /api/v1/billing/start-trial — Start 14-day free trial of Growth
  router.post('/start-trial', authenticate, requirePermission('company:manage'), async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    try {
      const existing = await db.query(
        `SELECT * FROM company_subscriptions WHERE company_id = $1;`,
        [req.company.id]
      );
      if (existing.rows[0]?.trial_started_at) {
        return res.status(409).json({
          error: {
            code: 'TRIAL_ALREADY_USED',
            message: 'Your 14-day free trial has already been activated for this workspace.',
          },
        });
      }

      await withTransaction(db, async (tx) => {
        await tx.query(
          `INSERT INTO company_subscriptions (
             company_id, plan_id, status, billing_cycle,
             trial_started_at, trial_ends_at, current_period_start, current_period_end
           )
           VALUES (
             $1, 'growth', 'TRIALING', 'ANNUAL',
             now(), now() + interval '14 days', now(), now() + interval '14 days'
           )
           ON CONFLICT (company_id) DO UPDATE SET
             plan_id = 'growth',
             status = 'TRIALING',
             trial_started_at = now(),
             trial_ends_at = now() + interval '14 days',
             current_period_start = now(),
             current_period_end = now() + interval '14 days',
             cancel_at_period_end = false,
             updated_at = now();`,
          [req.company.id]
        );

        await recordAudit(tx, {
          companyId: req.company.id,
          actorUserId: req.user.id,
          action: 'SUBSCRIPTION_TRIAL_STARTED',
          targetType: 'company_subscription',
          targetId: req.company.id,
          details: { planId: 'growth', planName: 'Growth', trialDays: 14 },
          ipAddress: req.ip,
        });
      });

      const data = await getCompanySubscriptionAndUsage(
        db,
        req.company.id,
        req.user.id,
        req.user.email
      );
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[BillingRoute] Trial activation failed:', err);
      return res.status(500).json({
        error: { code: 'TRIAL_ERROR', message: 'Failed to start free trial.' },
      });
    }
  });

  // POST /api/v1/billing/upgrade — Idempotent plan upgrade/downgrade with atomic single-use coupon redemption
  router.post('/upgrade', authenticate, requirePermission('company:manage'), async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    const planId = String(req.body?.planId || '').trim().toLowerCase();
    const billingCycle = String(req.body?.billingCycle || 'ANNUAL').trim().toUpperCase() === 'MONTHLY'
      ? 'MONTHLY'
      : 'ANNUAL';
    const idempotencyKey = String(req.body?.idempotencyKey || req.headers['idempotency-key'] || '').trim() || null;
    const rawCouponCode = req.body?.couponCode ? normalizeCouponCode(req.body.couponCode) : '';
    const rawPaymentMethod = String(req.body?.paymentMethod || 'UPI').trim().toUpperCase();

    if (!['starter', 'growth', 'enterprise'].includes(planId)) {
      return res.status(400).json({
        error: { code: 'INVALID_PLAN', message: 'Selected planId is invalid.' },
      });
    }

    try {
      if (idempotencyKey) {
        const dupRes = await db.query(
          `SELECT id FROM subscription_invoices WHERE idempotency_key = $1 AND company_id = $2;`,
          [idempotencyKey, req.company.id]
        );
        if (dupRes.rows.length > 0) {
          const data = await getCompanySubscriptionAndUsage(
            db,
            req.company.id,
            req.user.id,
            req.user.email
          );
          return res.status(200).json({ data, idempotentReplay: true });
        }
      }

      const planRes = await db.query(`SELECT * FROM saas_plans WHERE id = $1 AND is_active = true;`, [planId]);
      if (planRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' },
        });
      }
      const targetPlan = planRes.rows[0];
      const basePricing = calculatePlanPricing(targetPlan, billingCycle);
      const periodInterval = billingCycle === 'ANNUAL' ? '1 year' : '1 month';

      await withTransaction(db, async (tx) => {
        let finalAmountInr = basePricing.baseAmountInr;
        let discountPercent = 0;
        let discountAmountInr = 0;
        let redeemedCoupon = null;

        if (rawCouponCode) {
          const validated = await validateCouponForCheckout(tx, {
            code: rawCouponCode,
            planRow: targetPlan,
            billingCycle,
            forUpdate: true,
          });
          redeemedCoupon = validated.coupon;
          finalAmountInr = validated.pricing.finalAmountInr;
          discountPercent = validated.pricing.discountPercent;
          discountAmountInr = validated.pricing.discountAmountInr;
        }

        const cashfreeActive = getCashfreeConfig().configured;
        if (
          finalAmountInr > 0 &&
          planId !== 'starter' &&
          (cashfreeActive || process.env.NODE_ENV === 'production')
        ) {
          const err = new Error('Paid subscription upgrades must be completed through Cashfree Checkout verification.');
          err.code = 'PAYMENT_GATEWAY_REQUIRED';
          err.statusCode = 400;
          throw err;
        }

        const effectiveMethod =
          planId === 'starter'
            ? 'FREE_DOWNGRADE'
            : finalAmountInr === 0 && redeemedCoupon
            ? 'COUPON_100'
            : rawPaymentMethod === 'TEST_CONFIRMATION'
            ? 'TEST_CONFIRMATION'
            : 'UPI';

        const suppliedRef = String(req.body?.paymentReference || '').trim();
        if (finalAmountInr > 0 && effectiveMethod === 'UPI' && suppliedRef && suppliedRef.length < 4) {
          const err = new Error('Please enter a valid UPI UTR / transaction reference (min 4 characters).');
          err.code = 'INVALID_PAYMENT_REFERENCE';
          err.statusCode = 400;
          throw err;
        }

        const paymentReference = suppliedRef || (
          effectiveMethod === 'COUPON_100'
            ? `CPN-${redeemedCoupon.code}`
            : effectiveMethod === 'FREE_DOWNGRADE'
            ? `FREE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
            : effectiveMethod === 'TEST_CONFIRMATION'
            ? `TEST-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
            : `UPI-${crypto.randomBytes(4).toString('hex').toUpperCase()}`
        );

        await tx.query(
          `INSERT INTO company_subscriptions (
             company_id, plan_id, status, billing_cycle,
             current_period_start, current_period_end, cancel_at_period_end, payment_provider, updated_at
           )
           VALUES (
             $1, $2, 'ACTIVE', $3,
             now(), now() + $4::interval, false, $5, now()
           )
           ON CONFLICT (company_id) DO UPDATE SET
             plan_id = EXCLUDED.plan_id,
             status = 'ACTIVE',
             billing_cycle = EXCLUDED.billing_cycle,
             current_period_start = now(),
             current_period_end = now() + $4::interval,
             cancel_at_period_end = false,
             payment_provider = EXCLUDED.payment_provider,
             updated_at = now();`,
          [req.company.id, planId, billingCycle, periodInterval, effectiveMethod]
        );

        const invIns = await tx.query(
          `INSERT INTO subscription_invoices (
             company_id, plan_id, amount_inr, base_amount_inr, discount_percent, discount_amount_inr,
             coupon_code, payment_method, currency, billing_cycle, status,
             payment_reference, idempotency_key, period_start, period_end
           )
           VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, 'INR', $9, 'PAID',
             $10, $11, now(), now() + $12::interval
           )
           RETURNING id;`,
          [
            req.company.id,
            planId,
            finalAmountInr,
            basePricing.baseAmountInr,
            discountPercent,
            discountAmountInr,
            redeemedCoupon ? redeemedCoupon.code : null,
            effectiveMethod,
            billingCycle,
            paymentReference,
            idempotencyKey,
            periodInterval,
          ]
        );

        if (redeemedCoupon) {
          await tx.query(
            `UPDATE saas_coupons
             SET redeemed_count = redeemed_count + 1,
                 status = CASE WHEN redeemed_count + 1 >= max_uses THEN 'EXPIRED' ELSE 'ACTIVE' END,
                 redeemed_by_company_id = $2,
                 redeemed_by_user_id = $3,
                 redeemed_by_email = $4,
                 redeemed_at = now(),
                 subscription_invoice_id = $5,
                 updated_at = now()
             WHERE id = $1;`,
            [
              redeemedCoupon.id,
              req.company.id,
              req.user.id,
              req.user.email || null,
              invIns.rows[0].id,
            ]
          );
        }

        await recordAudit(tx, {
          companyId: req.company.id,
          actorUserId: req.user.id,
          action: 'SUBSCRIPTION_PLAN_CHANGED',
          targetType: 'company_subscription',
          targetId: req.company.id,
          details: {
            planId,
            planName: targetPlan?.name || planId,
            billingCycle,
            baseAmountInr: basePricing.baseAmountInr,
            discountPercent,
            discountAmountInr,
            amountInr: finalAmountInr,
            couponCode: redeemedCoupon?.code || null,
            paymentMethod: effectiveMethod,
            paymentReference,
          },
          ipAddress: req.ip,
        });
      });

      const data = await getCompanySubscriptionAndUsage(
        db,
        req.company.id,
        req.user.id,
        req.user.email
      );
      return res.status(200).json({ data });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code, message: err.message } });
      }
      console.error('[BillingRoute] Plan upgrade failed:', err);
      return res.status(500).json({
        error: { code: 'UPGRADE_ERROR', message: 'Failed to update subscription plan.' },
      });
    }
  });

  // POST /api/v1/billing/cashfree/webhook — Alias for Cashfree subscription payment webhooks
  router.post('/cashfree/webhook', async (req, res) => {
    try {
      const rawBody =
        typeof req.rawBody === 'string'
          ? req.rawBody
          : Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : '';
      const result = await processCashfreeWebhook(db, {
        rawBody,
        timestamp: req.headers['x-webhook-timestamp'],
        signature: req.headers['x-webhook-signature'],
        idempotencyKey: req.headers['x-idempotency-key'] || null,
        ipAddress: req.ip,
      });
      return res.status(200).json({ status: 'ok', ...result });
    } catch (err) {
      if (err?.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code || 'WEBHOOK_ERROR', message: err.message } });
      }
      console.error('[BillingRoute] Cashfree webhook error:', err);
      return res.status(500).json({
        error: { code: 'WEBHOOK_PROCESS_ERROR', message: 'Failed to process Cashfree webhook.' },
      });
    }
  });

  // POST /api/v1/billing/cashfree/create-order — Create authoritative Cashfree order for plan upgrade
  router.post('/cashfree/create-order', authenticate, requirePermission('company:manage'), async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    const planId = String(req.body?.planId || '').trim().toLowerCase();
    const billingCycle = String(req.body?.billingCycle || 'ANNUAL').trim().toUpperCase() === 'MONTHLY'
      ? 'MONTHLY'
      : 'ANNUAL';
    const rawCouponCode = req.body?.couponCode ? normalizeCouponCode(req.body.couponCode) : '';

    if (!['growth', 'enterprise'].includes(planId)) {
      return res.status(400).json({
        error: { code: 'INVALID_PLAN', message: 'Cashfree checkout applies to paid Growth and Enterprise plans.' },
      });
    }

    try {
      const cfCfg = getCashfreeConfig();
      if (!cfCfg.configured) {
        return res.status(503).json({
          error: {
            code: 'CASHFREE_NOT_CONFIGURED',
            message: 'Cashfree Payment Gateway is not configured on this server.',
          },
        });
      }

      const planRes = await db.query(`SELECT * FROM saas_plans WHERE id = $1 AND is_active = true;`, [planId]);
      if (planRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'PLAN_NOT_FOUND', message: 'Subscription plan not found.' },
        });
      }
      const targetPlan = planRes.rows[0];
      const basePricing = calculatePlanPricing(targetPlan, billingCycle);
      let pricing = {
        ...basePricing,
        couponCode: null,
        discountPercent: 0,
        discountAmountInr: 0,
        finalAmountInr: basePricing.baseAmountInr,
      };
      let validatedCouponCode = null;

      if (rawCouponCode) {
        const validated = await validateCouponForCheckout(db, {
          code: rawCouponCode,
          planRow: targetPlan,
          billingCycle,
          forUpdate: false,
        });
        pricing = validated.pricing;
        validatedCouponCode = validated.coupon.code;
      }

      if (pricing.finalAmountInr <= 0) {
        return res.status(200).json({
          data: {
            zeroAmount: true,
            amountInr: 0,
            planId,
            billingCycle,
            couponCode: validatedCouponCode,
          },
        });
      }

      const profRes = await db.query(
        `SELECT contact_phone, contact_email FROM company_profiles WHERE company_id = $1 LIMIT 1;`,
        [req.company.id]
      );
      const prof = profRes.rows[0] || {};
      const orderId = `CFSUB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const baseUrl = resolvePublicBaseUrl(req);
      const returnUrl = `${baseUrl}/subscription`;
      const notifyUrl = `${baseUrl}/api/v1/payments/cashfree/webhook`;

      const insRes = await db.query(
        `INSERT INTO cashfree_payment_orders (
           company_id, purpose, order_id, order_amount, order_currency, order_status,
           plan_id, billing_cycle, coupon_code, created_by_user_id, metadata
         )
         VALUES ($1, 'SUBSCRIPTION', $2, $3, 'INR', 'CREATED', $4, $5, $6, $7, $8::jsonb)
         RETURNING *;`,
        [
          req.company.id,
          orderId,
          pricing.finalAmountInr,
          planId,
          billingCycle,
          validatedCouponCode,
          req.user.id,
          JSON.stringify({ planName: targetPlan.name, userEmail: req.user.email || null }),
        ]
      );
      const localOrder = insRes.rows[0];

      const gatewayOrder = await createCashfreeGatewayOrder({
        order_id: orderId,
        order_amount: Number(pricing.finalAmountInr),
        order_currency: 'INR',
        customer_details: {
          customer_id: sanitizeCashfreeId(`cmp_${req.company.id}`),
          customer_name: String(req.company.displayName || req.user.displayName || 'Merchant').slice(0, 100),
          customer_email: String(req.user.email || prof.contact_email || 'billing@inaiyakanakku.com').slice(0, 100),
          customer_phone: normalizeCashfreePhone(prof.contact_phone),
        },
        order_meta: {
          return_url: returnUrl,
          notify_url: notifyUrl,
        },
        order_note: `${targetPlan.name} (${billingCycle}) — ${req.company.displayName || 'Workspace'}`.slice(0, 180),
      });

      await db.query(
        `UPDATE cashfree_payment_orders
         SET cf_order_id = $2,
             payment_session_id = $3,
             order_status = 'ACTIVE',
             gateway_status = $4,
             updated_at = now()
         WHERE id = $1;`,
        [
          localOrder.id,
          gatewayOrder?.cf_order_id ? String(gatewayOrder.cf_order_id) : null,
          gatewayOrder?.payment_session_id || null,
          gatewayOrder?.order_status || 'ACTIVE',
        ]
      );

      return res.status(200).json({
        data: {
          zeroAmount: false,
          orderId,
          cfOrderId: gatewayOrder?.cf_order_id || null,
          paymentSessionId: gatewayOrder?.payment_session_id,
          mode: cfCfg.mode,
          amountInr: pricing.finalAmountInr,
          currency: 'INR',
        },
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code || 'CASHFREE_ORDER_ERROR', message: err.message } });
      }
      console.error('[BillingRoute] Cashfree create-order failed:', err);
      return res.status(500).json({
        error: { code: 'CASHFREE_ORDER_ERROR', message: 'Failed to create Cashfree payment order.' },
      });
    }
  });

  // POST /api/v1/billing/cashfree/verify — Re-verify order status server-side and activate subscription
  router.post('/cashfree/verify', authenticate, requirePermission('company:manage'), async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    const orderId = String(req.body?.orderId || req.body?.order_id || '').trim();
    if (!orderId) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'orderId is required.' },
      });
    }

    try {
      const orderRes = await db.query(
        `SELECT * FROM cashfree_payment_orders
         WHERE order_id = $1 AND company_id = $2 AND purpose = 'SUBSCRIPTION'
         LIMIT 1;`,
        [orderId, req.company.id]
      );
      const orderRow = orderRes.rows[0];
      if (!orderRow) {
        return res.status(404).json({
          error: { code: 'ORDER_NOT_FOUND', message: 'Cashfree order not found for this workspace.' },
        });
      }

      const verifyResult = await verifyAndFulfillCashfreeOrder(db, {
        orderRow,
        actorUserId: req.user.id,
        ipAddress: req.ip,
      });

      const subscription = await getCompanySubscriptionAndUsage(
        db,
        req.company.id,
        req.user.id,
        req.user.email
      );

      return res.status(200).json({
        data: {
          orderId,
          status: verifyResult.status,
          paid: Boolean(verifyResult.paid),
          verified: Boolean(verifyResult.verified),
          alreadyFulfilled: Boolean(verifyResult.alreadyFulfilled),
          subscription,
        },
      });
    } catch (err) {
      if (err.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code || 'VERIFY_ERROR', message: err.message } });
      }
      console.error('[BillingRoute] Cashfree verify failed:', err);
      return res.status(500).json({
        error: { code: 'CASHFREE_VERIFY_ERROR', message: 'Failed to verify Cashfree payment.' },
      });
    }
  });

  // POST /api/v1/billing/cancel — Cancel auto-renewal at period end (or revert to Free)
  router.post('/cancel', authenticate, requirePermission('company:manage'), async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    try {
      await withTransaction(db, async (tx) => {
        const subRes = await tx.query(
          `UPDATE company_subscriptions
           SET cancel_at_period_end = true, updated_at = now()
           WHERE company_id = $1
           RETURNING plan_id;`,
          [req.company.id]
        );
        const currentPlanId = subRes.rows[0]?.plan_id || null;
        await recordAudit(tx, {
          companyId: req.company.id,
          actorUserId: req.user.id,
          action: 'SUBSCRIPTION_CANCEL_SCHEDULED',
          targetType: 'company_subscription',
          targetId: req.company.id,
          details: currentPlanId ? { planId: currentPlanId } : {},
          ipAddress: req.ip,
        });
      });

      const data = await getCompanySubscriptionAndUsage(
        db,
        req.company.id,
        req.user.id,
        req.user.email
      );
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[BillingRoute] Cancel failed:', err);
      return res.status(500).json({
        error: { code: 'CANCEL_ERROR', message: 'Failed to cancel subscription renewal.' },
      });
    }
  });

  return router;
}
