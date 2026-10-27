-- V006: Custom Records, Lookups, Comments and Import Jobs (Phase 5)

-- 1. Custom Record Comments Table
CREATE TABLE IF NOT EXISTS custom_record_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  record_id uuid NOT NULL REFERENCES custom_records(id) ON DELETE CASCADE,
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  comment_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_record_comments ON custom_record_comments(record_id, created_at ASC);

-- 2. Custom Module Import Jobs Table
CREATE TABLE IF NOT EXISTS custom_import_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  module_id uuid NOT NULL REFERENCES custom_modules(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
  dry_run boolean NOT NULL DEFAULT false,
  total_rows integer NOT NULL DEFAULT 0,
  imported_rows integer NOT NULL DEFAULT 0,
  failed_rows integer NOT NULL DEFAULT 0,
  errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_import_jobs_module ON custom_import_jobs(company_id, module_id, created_at DESC);

-- 3. Seed Reference Records for AK Millet Snacks Equipment Tracker
INSERT INTO custom_records (id, company_id, module_id, record_number, data, status, created_by) VALUES
  (
    '10101010-1010-1010-1010-101010101001',
    '11111111-1111-1111-1111-111111111111',
    'e1111111-1111-1111-1111-111111111111',
    'EQ-0001',
    '{"serial_number": "ROAST-2024-001", "equipment_type": "ROASTER", "purchase_date": "2024-03-15", "purchase_cost": 245000, "notes": "Heavy-duty electric rotary drum roaster for ragi and thinai roasting."}'::jsonb,
    'ACTIVE',
    '33333333-3333-3333-3333-333333333333'
  ),
  (
    '10101010-1010-1010-1010-101010101002',
    '11111111-1111-1111-1111-111111111111',
    'e1111111-1111-1111-1111-111111111111',
    'EQ-0002',
    '{"serial_number": "DEHULL-2024-002", "equipment_type": "DEHULLER", "purchase_date": "2024-04-10", "purchase_cost": 180000, "notes": "High-efficiency centrifugal dehuller for varagu and kuthiraivali grains."}'::jsonb,
    'ACTIVE',
    '33333333-3333-3333-3333-333333333333'
  ),
  (
    '10101010-1010-1010-1010-101010101003',
    '11111111-1111-1111-1111-111111111111',
    'e1111111-1111-1111-1111-111111111111',
    'EQ-0003',
    '{"serial_number": "SEAL-2024-003", "equipment_type": "SEALER", "purchase_date": "2024-05-20", "purchase_cost": 95000, "notes": "Continuous nitrogen-flush band sealer for snack pouches."}'::jsonb,
    'ACTIVE',
    '33333333-3333-3333-3333-333333333333'
  )
ON CONFLICT DO NOTHING;

-- Seed comments on EQ-0001
INSERT INTO custom_record_comments (id, company_id, record_id, author_id, comment_text, created_at) VALUES
  (
    '20202020-2020-2020-2020-202020202001',
    '11111111-1111-1111-1111-111111111111',
    '10101010-1010-1010-1010-101010101001',
    '33333333-3333-3333-3333-333333333333',
    'Machine commissioned successfully by Coimbatore engineering team. Calibrated to 165°C.',
    now() - interval '30 days'
  ),
  (
    '20202020-2020-2020-2020-202020202002',
    '11111111-1111-1111-1111-111111111111',
    '10101010-1010-1010-1010-101010101001',
    '44444444-4444-4444-4444-444444444444',
    'Quarterly maintenance and bearing lubrication completed.',
    now() - interval '2 days'
  )
ON CONFLICT DO NOTHING;

-- Update auto_number_next counter on equipment_tracker to 4
UPDATE custom_modules
SET auto_number_next = 4
WHERE id = 'e1111111-1111-1111-1111-111111111111';
