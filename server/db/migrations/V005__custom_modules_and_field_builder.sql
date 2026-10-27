-- V005: Custom Modules & Field Builder v1
-- Allows authorized company administrators to define custom business modules and dynamic typed fields

-- 1. Custom Modules Definition Table
CREATE TABLE IF NOT EXISTS custom_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  api_name text NOT NULL,
  label_singular text NOT NULL,
  label_plural text NOT NULL,
  description text,
  icon text NOT NULL DEFAULT 'Layers',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
  version integer NOT NULL DEFAULT 1,
  has_owner boolean NOT NULL DEFAULT true,
  has_auto_number boolean NOT NULL DEFAULT false,
  auto_number_prefix text,
  auto_number_width integer NOT NULL DEFAULT 4,
  auto_number_next integer NOT NULL DEFAULT 1,
  has_timeline boolean NOT NULL DEFAULT true,
  has_attachments boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_custom_modules_company_api_name UNIQUE (company_id, api_name)
);

CREATE INDEX IF NOT EXISTS idx_custom_modules_company ON custom_modules(company_id, status);
CREATE INDEX IF NOT EXISTS idx_custom_modules_api_name ON custom_modules(company_id, api_name);

-- 2. Custom Fields Definition Table
CREATE TABLE IF NOT EXISTS custom_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES custom_modules(id) ON DELETE CASCADE,
  api_name text NOT NULL,
  label text NOT NULL,
  field_type text NOT NULL CHECK (field_type IN (
    'TEXT', 'LONG_TEXT', 'NUMBER', 'DECIMAL', 'CURRENCY',
    'DATE', 'DATETIME', 'BOOLEAN', 'PICKLIST', 'MULTI_SELECT',
    'EMAIL', 'PHONE', 'URL', 'AUTO_NUMBER', 'LOOKUP'
  )),
  is_required boolean NOT NULL DEFAULT false,
  is_unique boolean NOT NULL DEFAULT false,
  default_value text,
  help_text text,
  display_order integer NOT NULL DEFAULT 0,
  min_value numeric,
  max_value numeric,
  min_length integer,
  max_length integer,
  regex_pattern text,
  lookup_target_module text,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DEPRECATED', 'ARCHIVED')),
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_custom_fields_module_api_name UNIQUE (module_id, api_name)
);

CREATE INDEX IF NOT EXISTS idx_custom_fields_module ON custom_fields(module_id, display_order ASC);

-- 3. Custom Field Options (for PICKLIST and MULTI_SELECT)
CREATE TABLE IF NOT EXISTS custom_field_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  field_id uuid NOT NULL REFERENCES custom_fields(id) ON DELETE CASCADE,
  label text NOT NULL,
  value text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_field_options_field ON custom_field_options(field_id, display_order ASC);

-- 4. Custom Records Table (Generic schema-flexible storage for custom module records)
CREATE TABLE IF NOT EXISTS custom_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES custom_modules(id) ON DELETE CASCADE,
  record_number text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_records_company_module ON custom_records(company_id, module_id, status);
CREATE INDEX IF NOT EXISTS idx_custom_records_data_gin ON custom_records USING gin (data);

-- 5. Seed sample custom module for AK Millet Snacks
INSERT INTO custom_modules (
  id, company_id, api_name, label_singular, label_plural, description, icon, status, has_auto_number, auto_number_prefix
) VALUES (
  'e1111111-1111-1111-1111-111111111111',
  '11111111-1111-1111-1111-111111111111',
  'equipment_tracker',
  'Equipment',
  'Equipment Registry',
  'Track kitchen processing machines, roasters, dehullers, and packaging units.',
  'Cpu',
  'ACTIVE',
  true,
  'EQ-'
) ON CONFLICT (company_id, api_name) DO NOTHING;

-- Seed custom fields for equipment_tracker
INSERT INTO custom_fields (
  id, company_id, module_id, api_name, label, field_type, is_required, is_unique, display_order, help_text
) VALUES
  ('f1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'serial_number', 'Serial Number', 'TEXT', true, true, 1, 'Manufacturer machine serial tag'),
  ('f2222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'equipment_type', 'Equipment Type', 'PICKLIST', true, false, 2, 'Category of milling/packaging machine'),
  ('f3333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'purchase_date', 'Installation Date', 'DATE', false, false, 3, 'Date placed into commercial service'),
  ('f4444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'purchase_cost', 'Capital Asset Value', 'CURRENCY', false, false, 4, 'Invoice asset cost in INR'),
  ('f5555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'e1111111-1111-1111-1111-111111111111', 'notes', 'Maintenance Notes', 'LONG_TEXT', false, false, 5, 'Calibration and service notes')
ON CONFLICT (module_id, api_name) DO NOTHING;

-- Seed picklist options for equipment_type
INSERT INTO custom_field_options (company_id, field_id, label, value, display_order, is_default) VALUES
  ('11111111-1111-1111-1111-111111111111', 'f2222222-2222-2222-2222-222222222222', 'Millet Roaster', 'ROASTER', 1, true),
  ('11111111-1111-1111-1111-111111111111', 'f2222222-2222-2222-2222-222222222222', 'Dehulling Machine', 'DEHULLER', 2, false),
  ('11111111-1111-1111-1111-111111111111', 'f2222222-2222-2222-2222-222222222222', 'Flaking Mill', 'FLAKING_MILL', 3, false),
  ('11111111-1111-1111-1111-111111111111', 'f2222222-2222-2222-2222-222222222222', 'Nitrogen Packaging Sealer', 'SEALER', 4, false),
  ('11111111-1111-1111-1111-111111111111', 'f2222222-2222-2222-2222-222222222222', 'Digital Counter Scale', 'SCALE', 5, false)
ON CONFLICT DO NOTHING;
