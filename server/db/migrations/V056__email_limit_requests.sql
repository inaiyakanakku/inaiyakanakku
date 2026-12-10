-- V056: Additional Daily Email Limit Requests & Company Add-On Allowance

ALTER TABLE company_subscriptions
  ADD COLUMN IF NOT EXISTS extra_emails_per_day integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS email_limit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  requester_email text NOT NULL,
  current_plan_id text NOT NULL,
  current_daily_limit integer NOT NULL DEFAULT 50,
  requested_additional_per_day integer NOT NULL CHECK (requested_additional_per_day > 0),
  estimated_monthly_addon_inr integer NOT NULL DEFAULT 0,
  payment_preference text NOT NULL DEFAULT 'UPI' CHECK (payment_preference IN ('UPI', 'INVOICE_LINK', 'MANUAL_REVIEW')),
  payment_reference text,
  business_reason text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  admin_note text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_limit_requests_company ON email_limit_requests(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_limit_requests_status ON email_limit_requests(status, created_at DESC);
