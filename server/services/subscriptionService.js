import crypto from 'crypto';
import { queryRead } from '../db/connection.js';

export const COUPON_ADMIN_EMAIL = 'inaiyakanakku@gmail.com';
export const DEFAULT_SUBSCRIPTION_UPI_ID = String(
  process.env.SUBSCRIPTION_UPI_ID || 'inaiyakanakku@upi'
).trim();
export const DEFAULT_SUBSCRIPTION_PAYEE_NAME = String(
  process.env.SUBSCRIPTION_PAYEE_NAME || 'Inaiya Kanakku'
).trim();

export const EMAIL_ADDON_PACKS = [
  { additionalPerDay: 500, monthlyInr: 99, label: '+500 / day' },
  { additionalPerDay: 1000, monthlyInr: 179, label: '+1,000 / day' },
  { additionalPerDay: 2500, monthlyInr: 399, label: '+2,500 / day' },
  { additionalPerDay: 5000, monthlyInr: 699, label: '+5,000 / day' },
];

export function calculateEmailAddonMonthlyInr(additionalPerDay) {
  const n = Math.max(0, Math.round(Number(additionalPerDay) || 0));
  if (!n) return 0;
  const preset = EMAIL_ADDON_PACKS.find((p) => p.additionalPerDay === n);
  if (preset) return preset.monthlyInr;
  if (n >= 5000) return Math.round((n / 5000) * 699);
  if (n >= 2500) return Math.round((n / 2500) * 399);
  if (n >= 1000) return Math.round((n / 1000) * 179);
  return Math.max(49, Math.round((n / 500) * 99));
}

const DEFAULT_STARTER_PLAN = {
  id: 'starter',
  name: 'Free',
  tagline: 'Essential GST billing & UPI QR invoicing for solo proprietors starting out.',
  monthly_price_inr: 0,
  annual_price_inr: 0,
  max_invoices_per_month: 50,
  max_companies: 1,
  max_team_users: 2,
  max_custom_modules: 5,
  max_emails_per_day: 50,
  features_json: [
    'Up to 50 GST invoices / month',
    'Up to 5 Custom Modules',
    '1 Company workspace',
    'Up to 2 team members',
    'Up to 50 outbound emails / day',
    'Quotations, Credit Notes & Dynamic UPI QR',
  ],
  allowed_features: [
    'core_billing',
    'quotations',
    'credit_notes',
    'customers_vendors',
    'upi_qr',
    'custom_modules_5',
    'standard_templates',
  ],
};

export function isCouponAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === COUPON_ADMIN_EMAIL;
}

export function normalizeCouponCode(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function generateCouponCode(discountPercent) {
  const pct = Math.min(100, Math.max(10, Math.round(Number(discountPercent) || 10)));
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `IK${pct}-${rand}${suffix}`;
}

export function calculatePlanPricing(planRow, billingCycle = 'ANNUAL') {
  const cycle = String(billingCycle || 'ANNUAL').trim().toUpperCase() === 'MONTHLY'
    ? 'MONTHLY'
    : 'ANNUAL';
  const monthlyPrice = Number(planRow?.monthly_price_inr ?? planRow?.monthlyPriceInr ?? 0);
  const annualUnitPrice = Number(planRow?.annual_price_inr ?? planRow?.annualPriceInr ?? 0);
  const unitMonthlyInr = cycle === 'MONTHLY' ? monthlyPrice : annualUnitPrice;
  const baseAmountInr = cycle === 'ANNUAL' ? annualUnitPrice * 12 : monthlyPrice;
  const annualSavingsInr = Math.max(0, monthlyPrice * 12 - annualUnitPrice * 12);
  return {
    billingCycle: cycle,
    unitMonthlyInr,
    baseAmountInr,
    annualSavingsInr,
  };
}

function resolveDefaultEmailLimit(planId) {
  if (planId === 'enterprise') return 2000;
  if (planId === 'growth') return 1000;
  return 50;
}

function formatPlan(row) {
  const p = row || DEFAULT_STARTER_PLAN;
  const planId = p.sp_plan_id || p.plan_id || p.id;
  return {
    id: planId,
    name: p.name,
    tagline: p.tagline,
    monthlyPriceInr: Number(p.monthly_price_inr || 0),
    annualPriceInr: Number(p.annual_price_inr || 0),
    limits: {
      invoicesPerMonth: p.max_invoices_per_month == null ? null : Number(p.max_invoices_per_month),
      companies: p.max_companies == null ? null : Number(p.max_companies),
      teamUsers: p.max_team_users == null ? null : Number(p.max_team_users),
      customModules: p.max_custom_modules == null ? null : Number(p.max_custom_modules),
      emailsPerDay:
        p.max_emails_per_day === undefined
          ? resolveDefaultEmailLimit(planId)
          : p.max_emails_per_day === null
          ? null
          : Number(p.max_emails_per_day),
    },
    features: Array.isArray(p.features_json) ? p.features_json : [],
    allowedFeatures: Array.isArray(p.allowed_features) ? p.allowed_features : [],
  };
}

export async function listSaasPlans(db) {
  const res = await queryRead(
    db,
    `SELECT * FROM saas_plans WHERE is_active = true ORDER BY display_order ASC;`
  );
  return res.rows.map(formatPlan);
}

/**
 * Validates a promo coupon for a given paid plan + billing cycle.
 * When `forUpdate` is true (inside a checkout transaction), locks the coupon row `FOR UPDATE`
 * and marks time-expired rows cleanly so race conditions cannot double-redeem.
 */
export async function validateCouponForCheckout(
  db,
  { code, planRow, billingCycle = 'ANNUAL', forUpdate = false } = {}
) {
  const cleanCode = normalizeCouponCode(code);
  if (!cleanCode) {
    const err = new Error('Please enter a coupon code.');
    err.code = 'COUPON_REQUIRED';
    err.statusCode = 400;
    throw err;
  }

  const pricing = calculatePlanPricing(planRow, billingCycle);
  if (pricing.baseAmountInr <= 0) {
    const err = new Error('Coupons can only be applied to paid plans (Growth or Enterprise).');
    err.code = 'COUPON_NOT_APPLICABLE_TO_FREE';
    err.statusCode = 400;
    throw err;
  }

  const lockSql = forUpdate ? ' FOR UPDATE' : '';
  const couponRes = await db.query(
    `SELECT * FROM saas_coupons WHERE UPPER(code) = $1${lockSql};`,
    [cleanCode]
  );
  if (couponRes.rows.length === 0) {
    const err = new Error(`Coupon code "${cleanCode}" was not found.`);
    err.code = 'COUPON_NOT_FOUND';
    err.statusCode = 404;
    throw err;
  }

  const coupon = couponRes.rows[0];
  if (coupon.status === 'REVOKED') {
    const err = new Error(`Coupon "${cleanCode}" has been revoked.`);
    err.code = 'COUPON_REVOKED';
    err.statusCode = 400;
    throw err;
  }

  if (
    coupon.status === 'EXPIRED' ||
    Number(coupon.redeemed_count || 0) >= Number(coupon.max_uses || 1)
  ) {
    const err = new Error(`Coupon "${cleanCode}" has already been redeemed and expired.`);
    err.code = 'COUPON_EXPIRED';
    err.statusCode = 400;
    throw err;
  }

  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) {
    if (forUpdate) {
      await db.query(`UPDATE saas_coupons SET status = 'EXPIRED', updated_at = now() WHERE id = $1;`, [
        coupon.id,
      ]);
    }
    const err = new Error(`Coupon "${cleanCode}" has expired.`);
    err.code = 'COUPON_EXPIRED';
    err.statusCode = 400;
    throw err;
  }

  const targetPlanId = String(planRow.id || '').toLowerCase();
  if (coupon.applicable_plan_id && coupon.applicable_plan_id.toLowerCase() !== targetPlanId) {
    const err = new Error(
      `Coupon "${cleanCode}" is only valid for the ${coupon.applicable_plan_id} plan.`
    );
    err.code = 'COUPON_PLAN_MISMATCH';
    err.statusCode = 400;
    throw err;
  }

  if (coupon.applicable_cycle && coupon.applicable_cycle !== pricing.billingCycle) {
    const label = coupon.applicable_cycle === 'ANNUAL' ? 'Yearly' : 'Monthly';
    const err = new Error(`Coupon "${cleanCode}" is only valid for ${label} billing.`);
    err.code = 'COUPON_CYCLE_MISMATCH';
    err.statusCode = 400;
    throw err;
  }

  const discountPercent = Math.min(100, Math.max(10, Number(coupon.discount_percent || 0)));
  const discountAmountInr = Math.min(
    pricing.baseAmountInr,
    Math.round((pricing.baseAmountInr * discountPercent) / 100)
  );
  const finalAmountInr = Math.max(0, pricing.baseAmountInr - discountAmountInr);

  return {
    coupon,
    pricing: {
      ...pricing,
      couponCode: cleanCode,
      discountPercent,
      discountAmountInr,
      finalAmountInr,
    },
  };
}

export async function getCompanySubscriptionAndUsage(db, companyId, userId = null, userEmail = null) {
  const [subRes, starterRes, invMonthRes, emailsTodayRes, membersRes, customModsRes, userCompaniesRes, billingHistoryRes] =
    await Promise.all([
      queryRead(
        db,
        `SELECT cs.*, sp.id AS sp_plan_id, sp.name, sp.tagline, sp.monthly_price_inr, sp.annual_price_inr,
                sp.max_invoices_per_month, sp.max_companies, sp.max_team_users, sp.max_custom_modules,
                sp.max_emails_per_day, sp.features_json, sp.allowed_features
         FROM company_subscriptions cs
         JOIN saas_plans sp ON sp.id = cs.plan_id
         WHERE cs.company_id = $1;`,
        [companyId]
      ),
      queryRead(db, `SELECT * FROM saas_plans WHERE id = 'starter';`),
      queryRead(
        db,
        `SELECT COUNT(*)::int AS c
         FROM invoices
         WHERE company_id = $1
           AND deleted_at IS NULL
           AND status <> 'CANCELLED'
           AND created_at >= date_trunc('month', now());`,
        [companyId]
      ),
      queryRead(
        db,
        `SELECT COUNT(*)::int AS c
         FROM message_dispatches
         WHERE company_id = $1
           AND channel = 'EMAIL'
           AND COALESCE(direction, 'OUTBOUND') = 'OUTBOUND'
           AND status NOT IN ('FAILED', 'QUEUED')
           AND created_at >= date_trunc('day', now());`,
        [companyId]
      ).catch(() => ({ rows: [{ c: 0 }] })),
      queryRead(
        db,
        `SELECT COUNT(*)::int AS c
         FROM company_memberships
         WHERE company_id = $1 AND status = 'ACTIVE';`,
        [companyId]
      ),
      queryRead(
        db,
        `SELECT COUNT(*)::int AS c
         FROM custom_modules
         WHERE company_id = $1 AND status <> 'DISABLED';`,
        [companyId]
      ).catch(() => ({ rows: [{ c: 0 }] })),
      userId
        ? queryRead(
            db,
            `SELECT COUNT(*)::int AS c
             FROM company_memberships
             WHERE user_id = $1 AND status = 'ACTIVE';`,
            [userId]
          )
        : Promise.resolve({ rows: [{ c: 1 }] }),
      queryRead(
        db,
        `SELECT id, plan_id, amount_inr, base_amount_inr, discount_percent, discount_amount_inr,
                coupon_code, payment_method, currency, billing_cycle, status, payment_reference,
                period_start, period_end, created_at
         FROM subscription_invoices
         WHERE company_id = $1
         ORDER BY created_at DESC
         LIMIT 20;`,
        [companyId]
      ).catch(() => ({ rows: [] })),
    ]);

  const subRow = subRes.rows[0] || null;
  let effectivePlanRow = subRow || starterRes.rows[0] || DEFAULT_STARTER_PLAN;
  let effectiveStatus = subRow ? subRow.status : 'ACTIVE';

  // Auto-downgrade expired trials cleanly
  if (
    subRow &&
    subRow.status === 'TRIALING' &&
    subRow.trial_ends_at &&
    new Date(subRow.trial_ends_at).getTime() < Date.now()
  ) {
    effectivePlanRow = starterRes.rows[0] || DEFAULT_STARTER_PLAN;
    effectiveStatus = 'ACTIVE';
  }

  const basePlan = formatPlan(effectivePlanRow);
  const extraEmailsPerDay = Math.max(0, Number(subRow?.extra_emails_per_day || 0));
  const baseEmailsPerDay = basePlan.limits.emailsPerDay;
  const effectiveEmailsPerDay =
    baseEmailsPerDay == null ? null : baseEmailsPerDay + extraEmailsPerDay;
  const plan = {
    ...basePlan,
    limits: {
      ...basePlan.limits,
      baseEmailsPerDay,
      extraEmailsPerDay,
      emailsPerDay: effectiveEmailsPerDay,
    },
  };
  const usage = {
    invoicesThisMonth: Number(invMonthRes.rows[0]?.c || 0),
    emailsToday: Number(emailsTodayRes.rows[0]?.c || 0),
    teamUsers: Number(membersRes.rows[0]?.c || 0),
    customModules: Number(customModsRes.rows[0]?.c || 0),
    companies: Number(userCompaniesRes.rows[0]?.c || 1),
  };

  return {
    subscription: {
      companyId,
      planId: plan.id,
      planName: plan.name,
      status: effectiveStatus,
      billingCycle: subRow?.billing_cycle || 'ANNUAL',
      extraEmailsPerDay,
      trialStartedAt: subRow?.trial_started_at || null,
      trialEndsAt: subRow?.trial_ends_at || null,
      hasUsedTrial: Boolean(subRow?.trial_started_at),
      currentPeriodStart: subRow?.current_period_start || null,
      currentPeriodEnd: subRow?.current_period_end || null,
      cancelAtPeriodEnd: Boolean(subRow?.cancel_at_period_end),
    },
    plan,
    usage,
    isCouponAdmin: isCouponAdminEmail(userEmail),
    billingHistory: billingHistoryRes.rows.map((b) => ({
      id: b.id,
      planId: b.plan_id,
      amountInr: Number(b.amount_inr || 0),
      baseAmountInr: b.base_amount_inr == null ? Number(b.amount_inr || 0) : Number(b.base_amount_inr),
      discountPercent: Number(b.discount_percent || 0),
      discountAmountInr: Number(b.discount_amount_inr || 0),
      couponCode: b.coupon_code || null,
      paymentMethod: b.payment_method || 'UPI',
      currency: b.currency || 'INR',
      billingCycle: b.billing_cycle,
      status: b.status,
      paymentReference: b.payment_reference,
      periodStart: b.period_start,
      periodEnd: b.period_end,
      createdAt: b.created_at,
    })),
  };
}

/**
 * Checks whether creating a resource is allowed under the active plan.
 * Returns { allowed: true } or { allowed: false, code, message, limit, current, planId, planName }.
 */
export async function checkPlanQuota(db, companyId, userId, resourceType) {
  try {
    const { plan, usage } = await getCompanySubscriptionAndUsage(db, companyId, userId);

    const quotaMap = {
      invoices: {
        current: usage.invoicesThisMonth,
        limit: plan.limits.invoicesPerMonth,
        label: 'monthly invoices',
      },
      team_users: {
        current: usage.teamUsers,
        limit: plan.limits.teamUsers,
        label: 'team members',
      },
      companies: {
        current: usage.companies,
        limit: plan.limits.companies,
        label: 'company workspaces',
      },
      custom_modules: {
        current: usage.customModules,
        limit: plan.limits.customModules,
        label: 'custom modules',
      },
      emails: {
        current: usage.emailsToday,
        limit: plan.limits.emailsPerDay,
        label: 'daily outbound emails',
      },
    };

    const entry = quotaMap[resourceType];
    if (!entry || entry.limit === null) {
      return { allowed: true, planId: plan.id, planName: plan.name };
    }

    if (entry.current >= entry.limit) {
      return {
        allowed: false,
        code: 'PLAN_QUOTA_EXCEEDED',
        message: `Your ${plan.name} plan allows up to ${entry.limit} ${entry.label} (${entry.current}/${entry.limit} used). Upgrade your plan from the Profile Menu → Subscription to continue.`,
        limit: entry.limit,
        current: entry.current,
        resourceType,
        planId: plan.id,
        planName: plan.name,
      };
    }

    return { allowed: true, planId: plan.id, planName: plan.name };
  } catch (err) {
    // Fail-open if billing tables are not migrated yet in an older environment
    console.warn('[SubscriptionService] Quota check skipped:', err.message);
    return { allowed: true };
  }
}
