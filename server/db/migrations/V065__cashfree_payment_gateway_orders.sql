-- V065: Cashfree Payment Gateway Orders (Authoritative Checkout State & Webhook Idempotency)

CREATE TABLE IF NOT EXISTS cashfree_payment_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('SUBSCRIPTION', 'INVOICE_PORTAL')),
  order_id text NOT NULL UNIQUE,
  cf_order_id text,
  payment_session_id text,
  cf_payment_id text,
  order_amount numeric(15,2) NOT NULL CHECK (order_amount > 0),
  order_currency text NOT NULL DEFAULT 'INR',
  order_status text NOT NULL DEFAULT 'CREATED'
    CHECK (order_status IN ('CREATED', 'ACTIVE', 'PAID', 'FAILED', 'USER_DROPPED', 'EXPIRED', 'TERMINATED')),
  plan_id text,
  billing_cycle text,
  coupon_code text,
  invoice_id uuid REFERENCES invoices(id) ON DELETE SET NULL,
  portal_token text,
  payment_method text,
  payment_group text,
  gateway_status text,
  failure_reason text,
  fulfilled_at timestamptz,
  subscription_invoice_id uuid,
  payment_id uuid,
  created_by_user_id uuid,
  webhook_idempotency_key text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cashfree_orders_company_purpose
  ON cashfree_payment_orders(company_id, purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cashfree_orders_invoice
  ON cashfree_payment_orders(invoice_id)
  WHERE invoice_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cashfree_orders_status
  ON cashfree_payment_orders(order_status, updated_at DESC);
