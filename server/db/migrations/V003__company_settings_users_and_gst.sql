-- Phase 2: Company Settings, Users, Roles & GST Profile Migration

-- 1. Company Profiles (Extended legal and contact metadata)
CREATE TABLE IF NOT EXISTS company_profiles (
  company_id uuid PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  address_line1 text,
  address_line2 text,
  city text,
  state_region text,
  postal_code text,
  contact_phone text,
  contact_email text,
  website text,
  logo_file_id text,
  financial_year_start_month smallint NOT NULL DEFAULT 4 CHECK (financial_year_start_month BETWEEN 1 AND 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Typed Company Settings
CREATE TABLE IF NOT EXISTS company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  setting_key text NOT NULL,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  value_type text NOT NULL DEFAULT 'STRING' CHECK (value_type IN ('STRING', 'NUMBER', 'BOOLEAN', 'JSON')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, setting_key)
);

CREATE INDEX IF NOT EXISTS idx_company_settings_key ON company_settings(company_id, setting_key);

-- 3. Company GST Profiles (Seller registration and tax configuration)
CREATE TABLE IF NOT EXISTS company_gst_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  legal_name text NOT NULL CHECK (length(btrim(legal_name)) >= 2),
  trade_name text,
  gstin text NOT NULL CHECK (length(btrim(gstin)) = 15),
  registration_type text NOT NULL DEFAULT 'REGULAR' CHECK (registration_type IN ('REGULAR', 'COMPOSITION', 'UNREGISTERED', 'OVERSEAS', 'OTHER')),
  state_code char(2) NOT NULL DEFAULT '33',
  state_name text NOT NULL DEFAULT 'Tamil Nadu',
  verification_status text NOT NULL DEFAULT 'FORMAT_VALID' CHECK (verification_status IN ('FORMAT_VALID', 'PENDING_VERIFICATION', 'GOVERNMENT_VERIFIED', 'INVALID')),
  is_composition boolean NOT NULL DEFAULT false,
  effective_from date DEFAULT CURRENT_DATE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id)
);

CREATE INDEX IF NOT EXISTS idx_company_gst_lookup ON company_gst_profiles(company_id, gstin);

-- 4. Document Sequences (Atomic sequential numbering per document type)
CREATE TABLE IF NOT EXISTS document_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('INVOICE', 'QUOTATION', 'ORDER', 'RECEIPT', 'CREDIT_NOTE')),
  prefix text NOT NULL DEFAULT 'INV-',
  next_number bigint NOT NULL DEFAULT 1 CHECK (next_number > 0),
  padding_width smallint NOT NULL DEFAULT 4 CHECK (padding_width BETWEEN 1 AND 18),
  period_key text NOT NULL DEFAULT 'ALL_TIME',
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, document_type, period_key)
);

CREATE INDEX IF NOT EXISTS idx_document_sequences ON document_sequences(company_id, document_type);

-- 5. Dashboard Widget Preferences
CREATE TABLE IF NOT EXISTS dashboard_widget_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  widget_key text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  position_order integer NOT NULL DEFAULT 0,
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id, widget_key)
);

-- Seed Phase 2 records for AK Millet Snacks and Zenith Logistics
INSERT INTO company_profiles (company_id, address_line1, city, state_region, postal_code, contact_phone, contact_email, website) VALUES
  ('11111111-1111-1111-1111-111111111111', '124 Millet Harvest Lane, T. Nagar', 'Chennai', 'Tamil Nadu', '600017', '+91 98401 23456', 'billing@akmillets.com', 'https://akmillets.com'),
  ('22222222-2222-2222-2222-222222222222', '45 Cargo Expressway, Guindy', 'Chennai', 'Tamil Nadu', '600032', '+91 98409 87654', 'ops@zenithlogistics.in', 'https://zenithlogistics.in')
ON CONFLICT (company_id) DO NOTHING;

INSERT INTO company_gst_profiles (company_id, legal_name, trade_name, gstin, registration_type, state_code, state_name, verification_status) VALUES
  ('11111111-1111-1111-1111-111111111111', 'AK Millet Snacks Private Limited', 'AK Millet Snacks', '33AAACA1234A1Z5', 'REGULAR', '33', 'Tamil Nadu', 'FORMAT_VALID'),
  ('22222222-2222-2222-2222-222222222222', 'Zenith Logistics Enterprises', 'Zenith Logistics', '33BBBCB5678B1Z2', 'REGULAR', '33', 'Tamil Nadu', 'FORMAT_VALID')
ON CONFLICT (company_id) DO NOTHING;

-- Document sequence for AK Millet Snacks: prefix 'AKM-', next 1, width 4 -> 'AKM-0001'
INSERT INTO document_sequences (company_id, document_type, prefix, next_number, padding_width) VALUES
  ('11111111-1111-1111-1111-111111111111', 'INVOICE', 'AKM-', 1, 4),
  ('11111111-1111-1111-1111-111111111111', 'QUOTATION', 'AKQ-', 1, 4),
  ('22222222-2222-2222-2222-222222222222', 'INVOICE', 'ZEN-', 1, 4)
ON CONFLICT (company_id, document_type, period_key) DO NOTHING;
