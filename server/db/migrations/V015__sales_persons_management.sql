-- V015: Sales Persons Management & Configurable Invoice Assignment
-- Allows configuring sales persons in Settings and selecting them via dropdown in invoices and proposals.

CREATE TABLE IF NOT EXISTS sales_persons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) >= 1),
  email text,
  phone text,
  code text,
  commission_rate numeric(5,2) DEFAULT 0.00,
  is_active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_persons_company ON sales_persons(company_id, is_active);

-- Seed Default Sales Persons for AK Millet Snacks (11111111-1111-1111-1111-111111111111)
INSERT INTO sales_persons (company_id, name, email, phone, code, commission_rate, is_active, is_default)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Anand Kumar', 'anand@akmillets.com', '+91 98401 11223', 'SP-001', 2.50, true, true),
  ('11111111-1111-1111-1111-111111111111', 'Rajesh Kumar', 'rajesh@akmillets.com', '+91 98402 22334', 'SP-002', 2.00, true, false),
  ('11111111-1111-1111-1111-111111111111', 'Kavitha M.', 'kavitha@akmillets.com', '+91 98403 33445', 'SP-003', 3.00, true, false),
  ('11111111-1111-1111-1111-111111111111', 'Suresh Raina', 'suresh@akmillets.com', '+91 98404 44556', 'SP-004', 1.50, true, false)
ON CONFLICT DO NOTHING;

-- Seed Default Sales Persons for Zenith Logistics (22222222-2222-2222-2222-222222222222)
INSERT INTO sales_persons (company_id, name, email, phone, code, commission_rate, is_active, is_default)
VALUES
  ('22222222-2222-2222-2222-222222222222', 'Vikram Seth', 'vikram@zenithlogistics.in', '+91 98409 11001', 'SP-001', 2.00, true, true),
  ('22222222-2222-2222-2222-222222222222', 'Pooja Sharma', 'pooja@zenithlogistics.in', '+91 98409 22002', 'SP-002', 2.50, true, false)
ON CONFLICT DO NOTHING;
