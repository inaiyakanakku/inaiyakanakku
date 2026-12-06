-- V050: SaaS Subscription Plans, Tenant Subscriptions & Billing History

CREATE TABLE IF NOT EXISTS saas_plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  tagline text NOT NULL,
  monthly_price_inr integer NOT NULL DEFAULT 0,
  annual_price_inr integer NOT NULL DEFAULT 0,
  max_invoices_per_month integer, -- NULL = unlimited
  max_companies integer,          -- NULL = unlimited
  max_team_users integer,         -- NULL = unlimited
  max_custom_modules integer,     -- NULL = unlimited
  features_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  display_order integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO saas_plans (
  id, name, tagline, monthly_price_inr, annual_price_inr,
  max_invoices_per_month, max_companies, max_team_users, max_custom_modules,
  features_json, display_order
) VALUES
(
  'starter',
  'Starter',
  'For micro businesses and solo proprietors starting digital GST billing.',
  0,
  0,
  50,
  1,
  2,
  1,
  '["Up to 50 GST invoices / month", "1 Company workspace", "Up to 2 team members", "Customer & vendor ledgers", "UPI QR bill sharing"]'::jsonb,
  1
),
(
  'growth',
  'Growth Business',
  'Complete invoicing, inventory, CRM, and tax compliance for growing teams.',
  649,
  499,
  NULL,
  3,
  5,
  10,
  '["Unlimited GST invoices & quotations", "Up to 3 Company workspaces", "Up to 5 team users with RBAC controls", "Live inventory, batches & barcodes", "1-click GSTR-1, 3B & E-Way exports"]'::jsonb,
  2
),
(
  'enterprise',
  'Enterprise',
  'Tailored automation, multi-branch reporting, and dedicated onboarding support.',
  1599,
  1299,
  NULL,
  NULL,
  NULL,
  NULL,
  '["Unlimited companies & warehouses", "Unlimited team users & approval rules", "Custom invoice studio & workflows", "Scheduled GST & board reports", "Priority phone & onboarding support"]'::jsonb,
  3
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  tagline = EXCLUDED.tagline,
  monthly_price_inr = EXCLUDED.monthly_price_inr,
  annual_price_inr = EXCLUDED.annual_price_inr,
  max_invoices_per_month = EXCLUDED.max_invoices_per_month,
  max_companies = EXCLUDED.max_companies,
  max_team_users = EXCLUDED.max_team_users,
  max_custom_modules = EXCLUDED.max_custom_modules,
  features_json = EXCLUDED.features_json,
  display_order = EXCLUDED.display_order;

CREATE TABLE IF NOT EXISTS company_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL UNIQUE REFERENCES companies(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES saas_plans(id) DEFAULT 'starter',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELLED')),
  billing_cycle text NOT NULL DEFAULT 'ANNUAL' CHECK (billing_cycle IN ('MONTHLY', 'ANNUAL')),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  payment_provider text NOT NULL DEFAULT 'MANUAL',
  provider_subscription_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_company_subscriptions_plan ON company_subscriptions(plan_id, status);

CREATE TABLE IF NOT EXISTS subscription_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan_id text NOT NULL REFERENCES saas_plans(id),
  amount_inr integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  billing_cycle text NOT NULL DEFAULT 'ANNUAL',
  status text NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'PENDING', 'FAILED')),
  payment_reference text,
  idempotency_key text UNIQUE,
  period_start timestamptz NOT NULL DEFAULT now(),
  period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscription_invoices_company ON subscription_invoices(company_id, created_at DESC);
