-- V054: Refined 3-Tier SaaS Plans (Free / Growth / Enterprise), Feature Matrix,
-- Custom Module Limits (5 / 20 / 40), and Single-Use Promo Coupons

ALTER TABLE saas_plans
  ADD COLUMN IF NOT EXISTS allowed_features jsonb NOT NULL DEFAULT '[]'::jsonb;

INSERT INTO saas_plans (
  id, name, tagline, monthly_price_inr, annual_price_inr,
  max_invoices_per_month, max_companies, max_team_users, max_custom_modules,
  features_json, allowed_features, display_order
) VALUES
(
  'starter',
  'Free',
  'Essential GST billing & UPI QR invoicing for solo proprietors starting out.',
  0,
  0,
  50,
  1,
  2,
  5,
  '["Up to 50 GST invoices / month", "Up to 5 Custom Modules", "1 Company workspace", "Up to 2 team members", "Quotations, Credit Notes & Dynamic UPI QR"]'::jsonb,
  '["core_billing", "quotations", "credit_notes", "customers_vendors", "upi_qr", "custom_modules_5", "standard_templates"]'::jsonb,
  1
),
(
  'growth',
  'Growth',
  'Unlimited invoicing, POS counter, live stock batches & GST compliance for growing businesses.',
  299,
  249,
  NULL,
  3,
  5,
  20,
  '["Unlimited GST invoices, orders & quotations", "Up to 20 Custom Modules", "Up to 3 Company workspaces", "Up to 5 team members with RBAC controls", "POS Billing, Inventory batches & Barcodes", "GSTR-1, 3B, HSN & E-Way exports + Email/WhatsApp", "Visual Template Studio & 14-day Free Trial"]'::jsonb,
  '["core_billing", "quotations", "credit_notes", "orders", "customers_vendors", "upi_qr", "pos_billing", "inventory_batches", "gst_exports", "template_studio", "email_whatsapp", "reports_financial", "custom_modules_20"]'::jsonb,
  2
),
(
  'enterprise',
  'Enterprise',
  'Multi-branch scale, workflow automation, org transfers & enterprise SSO.',
  799,
  649,
  NULL,
  NULL,
  NULL,
  40,
  '["Unlimited GST invoices & companies", "Up to 40 Custom Modules", "Unlimited team members & granular RBAC", "Workflow Automation Engine & Triggers", "Organization Customization Transfer", "Custom OIDC SSO, Salesperson tracking & Audit logs", "Priority onboarding & dedicated support"]'::jsonb,
  '["core_billing", "quotations", "credit_notes", "orders", "customers_vendors", "upi_qr", "pos_billing", "inventory_batches", "gst_exports", "template_studio", "email_whatsapp", "reports_financial", "workflows_automation", "customization_transfer", "oidc_sso", "audit_logs", "salespersons", "priority_support", "custom_modules_40"]'::jsonb,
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
  allowed_features = EXCLUDED.allowed_features,
  display_order = EXCLUDED.display_order;

CREATE TABLE IF NOT EXISTS saas_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  discount_percent integer NOT NULL CHECK (discount_percent BETWEEN 10 AND 100),
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  redeemed_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  applicable_plan_id text REFERENCES saas_plans(id) ON DELETE SET NULL,
  applicable_cycle text CHECK (applicable_cycle IN ('MONTHLY', 'ANNUAL') OR applicable_cycle IS NULL),
  note text NOT NULL DEFAULT '',
  created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by_email text NOT NULL,
  expires_at timestamptz,
  redeemed_by_company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  redeemed_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  redeemed_by_email text,
  redeemed_at timestamptz,
  subscription_invoice_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saas_coupons_status ON saas_coupons(status, created_at DESC);

ALTER TABLE subscription_invoices
  ADD COLUMN IF NOT EXISTS base_amount_inr integer,
  ADD COLUMN IF NOT EXISTS discount_percent integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount_inr integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS coupon_code text,
  ADD COLUMN IF NOT EXISTS payment_method text NOT NULL DEFAULT 'UPI';
