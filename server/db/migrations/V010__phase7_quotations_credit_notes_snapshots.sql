-- V010: Phase 7 — Quotations, Credit Notes, Immutable Snapshots, and Controlled Cancellation

-- 1. Extend invoices table with issue snapshot, cancellation tracking, and place of supply
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS issue_snapshot jsonb,
  ADD COLUMN IF NOT EXISTS place_of_supply text DEFAULT '33-Tamil Nadu',
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS discount_total numeric(15,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS cgst_total numeric(15,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS sgst_total numeric(15,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS igst_total numeric(15,2) DEFAULT 0.00;

-- 2. Quotations / Estimates Table
CREATE TABLE IF NOT EXISTS quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  quotation_number text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  place_of_supply text DEFAULT '33-Tamil Nadu',
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  expiry_date date,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CONVERTED')),
  subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
  tax_total numeric(15,2) NOT NULL DEFAULT 0.00,
  discount_total numeric(15,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(15,2) NOT NULL DEFAULT 0.00,
  round_off numeric(10,2) DEFAULT 0.00,
  items jsonb DEFAULT '[]'::jsonb,
  notes text,
  terms_conditions text,
  converted_invoice_id uuid REFERENCES invoices(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, quotation_number)
);

CREATE INDEX IF NOT EXISTS idx_quotations_company_status ON quotations(company_id, status);
CREATE INDEX IF NOT EXISTS idx_quotations_date ON quotations(company_id, issue_date DESC);

-- 3. Credit & Debit Notes Table
CREATE TABLE IF NOT EXISTS credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  note_number text NOT NULL,
  note_type text NOT NULL DEFAULT 'CREDIT' CHECK (note_type IN ('CREDIT', 'DEBIT')),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  invoice_number text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  reason text NOT NULL CHECK (reason IN ('SALES_RETURN', 'POST_SALE_DISCOUNT', 'DEFICIENCY_IN_SERVICES', 'CORRECTION', 'OTHER')),
  reason_details text,
  items jsonb DEFAULT '[]'::jsonb,
  subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
  tax_total numeric(15,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(15,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('DRAFT', 'ISSUED', 'ADJUSTED', 'CANCELLED')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, note_number)
);

CREATE INDEX IF NOT EXISTS idx_credit_notes_company ON credit_notes(company_id, note_type);
CREATE INDEX IF NOT EXISTS idx_credit_notes_invoice ON credit_notes(company_id, invoice_id);

-- 4. Seed sample quotation and credit note for AK Millet Snacks
INSERT INTO quotations (
  company_id, quotation_number, customer_name, place_of_supply, issue_date, expiry_date,
  status, subtotal, tax_total, grand_total, items, notes
) VALUES (
  '11111111-1111-1111-1111-111111111111',
  'QUO-2026-0001',
  'Annapoorna Caterers',
  '33-Tamil Nadu',
  CURRENT_DATE,
  CURRENT_DATE + interval '14 days',
  'SENT',
  2400.00,
  120.00,
  2520.00,
  '[{"productName": "Ragi Laddu 150g", "quantity": 20, "unitPrice": 95, "taxPercent": 5, "total": 1900}, {"productName": "Varagu Ribbon Pakoda 150g", "quantity": 5, "unitPrice": 100, "taxPercent": 5, "total": 500}]'::jsonb,
  'Bulk seasonal festival quotation with 14-day validity.'
) ON CONFLICT DO NOTHING;
