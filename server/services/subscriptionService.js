import { queryRead } from '../db/connection.js';

const DEFAULT_STARTER_PLAN = {
  id: 'starter',
  name: 'Starter',
  tagline: 'For micro businesses and solo proprietors starting digital GST billing.',
  monthly_price_inr: 0,
  annual_price_inr: 0,
  max_invoices_per_month: 50,
  max_companies: 1,
  max_team_users: 2,
  max_custom_modules: 1,
  features_json: [
    'Up to 50 GST invoices / month',
    '1 Company workspace',
    'Up to 2 team members',
    'Customer & vendor ledgers',
    'UPI QR bill sharing',
  ],
};

function formatPlan(row) {
  const p = row || DEFAULT_STARTER_PLAN;
  return {
    id: p.sp_plan_id || p.plan_id || p.id,
    name: p.name,
    tagline: p.tagline,
    monthlyPriceInr: Number(p.monthly_price_inr || 0),
    annualPriceInr: Number(p.annual_price_inr || 0),
    limits: {
      invoicesPerMonth: p.max_invoices_per_month == null ? null : Number(p.max_invoices_per_month),
      companies: p.max_companies == null ? null : Number(p.max_companies),
      teamUsers: p.max_team_users == null ? null : Number(p.max_team_users),
      customModules: p.max_custom_modules == null ? null : Number(p.max_custom_modules),
    },
    features: Array.isArray(p.features_json) ? p.features_json : [],
  };
}

export async function listSaasPlans(db) {
  const res = await queryRead(
    db,
    `SELECT * FROM saas_plans WHERE is_active = true ORDER BY display_order ASC;`
  );
  return res.rows.map(formatPlan);
}

export async function getCompanySubscriptionAndUsage(db, companyId, userId = null) {
  const [subRes, starterRes, invMonthRes, membersRes, customModsRes, userCompaniesRes, billingHistoryRes] =
    await Promise.all([
      queryRead(
        db,
        `SELECT cs.*, sp.id AS sp_plan_id, sp.name, sp.tagline, sp.monthly_price_inr, sp.annual_price_inr,
                sp.max_invoices_per_month, sp.max_companies, sp.max_team_users, sp.max_custom_modules, sp.features_json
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
        `SELECT id, plan_id, amount_inr, currency, billing_cycle, status, payment_reference, period_start, period_end, created_at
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

  const plan = formatPlan(effectivePlanRow);
  const usage = {
    invoicesThisMonth: Number(invMonthRes.rows[0]?.c || 0),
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
      trialStartedAt: subRow?.trial_started_at || null,
      trialEndsAt: subRow?.trial_ends_at || null,
      hasUsedTrial: Boolean(subRow?.trial_started_at),
      currentPeriodStart: subRow?.current_period_start || null,
      currentPeriodEnd: subRow?.current_period_end || null,
      cancelAtPeriodEnd: Boolean(subRow?.cancel_at_period_end),
    },
    plan,
    usage,
    billingHistory: billingHistoryRes.rows.map((b) => ({
      id: b.id,
      planId: b.plan_id,
      amountInr: Number(b.amount_inr || 0),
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
    };

    const entry = quotaMap[resourceType];
    if (!entry || entry.limit === null) {
      return { allowed: true, planId: plan.id, planName: plan.name };
    }

    if (entry.current >= entry.limit) {
      return {
        allowed: false,
        code: 'PLAN_QUOTA_EXCEEDED',
        message: `Your ${plan.name} plan allows up to ${entry.limit} ${entry.label} (${entry.current}/${entry.limit} used). Upgrade your plan in Settings → Plan & Billing to continue.`,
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
