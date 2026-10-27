-- V009: Invoice line items, custom headers, banking, and signatures for full-page invoice billing
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS items jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS custom_headers jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS bank_account_id text,
  ADD COLUMN IF NOT EXISTS bank_name text,
  ADD COLUMN IF NOT EXISTS payment_mode text,
  ADD COLUMN IF NOT EXISTS signature_id text,
  ADD COLUMN IF NOT EXISTS signature_name text,
  ADD COLUMN IF NOT EXISTS signature_image_url text,
  ADD COLUMN IF NOT EXISTS terms_conditions text,
  ADD COLUMN IF NOT EXISTS eway_bill boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS einvoice boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS round_off numeric(10,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS extra_discount numeric(10,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS tds_applicable boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS tcs_applicable boolean DEFAULT false;
