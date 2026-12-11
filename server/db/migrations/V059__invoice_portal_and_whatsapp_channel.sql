-- V059: Public Customer Invoice Portal Tokens & Payment Claims

CREATE TABLE IF NOT EXISTS invoice_portal_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  allow_payment_claim boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  view_count integer NOT NULL DEFAULT 0,
  last_viewed_at timestamptz,
  payment_claimed_at timestamptz,
  claimed_utr text,
  claimed_amount numeric(15,2),
  claimed_method text,
  claimed_note text,
  created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_invoice_portal_tokens_token
  ON invoice_portal_tokens(token);

CREATE INDEX IF NOT EXISTS idx_invoice_portal_tokens_invoice
  ON invoice_portal_tokens(company_id, invoice_id);
