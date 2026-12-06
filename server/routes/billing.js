import express from 'express';
import crypto from 'crypto';
import { withTransaction } from '../db/connection.js';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import {
  listSaasPlans,
  getCompanySubscriptionAndUsage,
} from '../services/subscriptionService.js';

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
      const data = await getCompanySubscriptionAndUsage(db, req.company.id, req.user?.id || null);
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[BillingRoute] Failed to fetch subscription:', err);
      return res.status(500).json({
        error: { code: 'FETCH_ERROR', message: 'Failed to fetch current subscription.' },
      });
    }
  });

  // POST /api/v1/billing/start-trial — Start 14-day free trial of Growth Business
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
          details: { planId: 'growth', trialDays: 14 },
          ipAddress: req.ip,
        });
      });

      const data = await getCompanySubscriptionAndUsage(db, req.company.id, req.user.id);
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[BillingRoute] Trial activation failed:', err);
      return res.status(500).json({
        error: { code: 'TRIAL_ERROR', message: 'Failed to start free trial.' },
      });
    }
  });

  // POST /api/v1/billing/upgrade — Idempotent plan upgrade / switch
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
          const data = await getCompanySubscriptionAndUsage(db, req.company.id, req.user.id);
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
      const unitMonthly = billingCycle === 'MONTHLY'
        ? Number(targetPlan.monthly_price_inr || 0)
        : Number(targetPlan.annual_price_inr || 0);
      const amountInr = billingCycle === 'ANNUAL' ? unitMonthly * 12 : unitMonthly;
      const periodInterval = billingCycle === 'ANNUAL' ? '1 year' : '1 month';
      const paymentReference = String(req.body?.paymentReference || `SUB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`).trim();

      await withTransaction(db, async (tx) => {
        await tx.query(
          `INSERT INTO company_subscriptions (
             company_id, plan_id, status, billing_cycle,
             current_period_start, current_period_end, cancel_at_period_end, payment_provider, updated_at
           )
           VALUES (
             $1, $2, 'ACTIVE', $3,
             now(), now() + $4::interval, false, 'MANUAL', now()
           )
           ON CONFLICT (company_id) DO UPDATE SET
             plan_id = EXCLUDED.plan_id,
             status = 'ACTIVE',
             billing_cycle = EXCLUDED.billing_cycle,
             current_period_start = now(),
             current_period_end = now() + $4::interval,
             cancel_at_period_end = false,
             updated_at = now();`,
          [req.company.id, planId, billingCycle, periodInterval]
        );

        await tx.query(
          `INSERT INTO subscription_invoices (
             company_id, plan_id, amount_inr, currency, billing_cycle, status,
             payment_reference, idempotency_key, period_start, period_end
           )
           VALUES (
             $1, $2, $3, 'INR', $4, 'PAID',
             $5, $6, now(), now() + $7::interval
           );`,
          [req.company.id, planId, amountInr, billingCycle, paymentReference, idempotencyKey, periodInterval]
        );

        await recordAudit(tx, {
          companyId: req.company.id,
          actorUserId: req.user.id,
          action: 'SUBSCRIPTION_PLAN_CHANGED',
          targetType: 'company_subscription',
          targetId: req.company.id,
          details: { planId, billingCycle, amountInr, paymentReference },
          ipAddress: req.ip,
        });
      });

      const data = await getCompanySubscriptionAndUsage(db, req.company.id, req.user.id);
      return res.status(200).json({ data });
    } catch (err) {
      console.error('[BillingRoute] Plan upgrade failed:', err);
      return res.status(500).json({
        error: { code: 'UPGRADE_ERROR', message: 'Failed to update subscription plan.' },
      });
    }
  });

  // POST /api/v1/billing/cancel — Cancel auto-renewal at period end (or revert to Starter)
  router.post('/cancel', authenticate, requirePermission('company:manage'), async (req, res) => {
    if (!req.company) {
      return res.status(400).json({
        error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' },
      });
    }

    try {
      await withTransaction(db, async (tx) => {
        await tx.query(
          `UPDATE company_subscriptions
           SET cancel_at_period_end = true, updated_at = now()
           WHERE company_id = $1;`,
          [req.company.id]
        );
        await recordAudit(tx, {
          companyId: req.company.id,
          actorUserId: req.user.id,
          action: 'SUBSCRIPTION_CANCEL_SCHEDULED',
          targetType: 'company_subscription',
          targetId: req.company.id,
          details: {},
          ipAddress: req.ip,
        });
      });

      const data = await getCompanySubscriptionAndUsage(db, req.company.id, req.user.id);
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
