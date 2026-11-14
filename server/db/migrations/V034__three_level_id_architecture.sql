-- ============================================================================
-- Migration: V034__three_level_id_architecture.sql
-- Description: Implement Standardized Three-Level ID Strategy Across Platform
--   1. Internal Database ID (internal_id BIGINT GENERATED ALWAYS AS IDENTITY)
--   2. Organization Record ID (org_record_id NUMERIC(30,0) NOT NULL, 12-30 digits)
--   3. Public API ID (public_id UUID NOT NULL UNIQUE, UUIDv7 standard)
-- ============================================================================

-- 1. Native RFC 9562 UUIDv7 generator using built-in PostgreSQL gen_random_uuid()
CREATE OR REPLACE FUNCTION uuid_generate_v7()
RETURNS UUID AS $$
DECLARE
  unix_time_ms BIGINT;
  uuid_bytes BYTEA;
BEGIN
  unix_time_ms := floor(extract(epoch from clock_timestamp()) * 1000)::BIGINT;
  uuid_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  -- Set version 7 in byte 6
  uuid_bytes := set_byte(
    uuid_bytes,
    6,
    (112 | (get_byte(uuid_bytes, 6) & 15))
  );
  -- Set variant 10 in byte 8
  uuid_bytes := set_byte(
    uuid_bytes,
    8,
    (128 | (get_byte(uuid_bytes, 8) & 63))
  );
  -- Set 48-bit timestamp in bytes 0..5
  uuid_bytes := set_byte(uuid_bytes, 0, ((unix_time_ms >> 40) & 255)::INT);
  uuid_bytes := set_byte(uuid_bytes, 1, ((unix_time_ms >> 32) & 255)::INT);
  uuid_bytes := set_byte(uuid_bytes, 2, ((unix_time_ms >> 24) & 255)::INT);
  uuid_bytes := set_byte(uuid_bytes, 3, ((unix_time_ms >> 16) & 255)::INT);
  uuid_bytes := set_byte(uuid_bytes, 4, ((unix_time_ms >> 8) & 255)::INT);
  uuid_bytes := set_byte(uuid_bytes, 5, (unix_time_ms & 255)::INT);
  RETURN encode(uuid_bytes, 'hex')::UUID;
END;
$$ LANGUAGE plpgsql VOLATILE;

-- 2. Centralized ID Counter Table
CREATE TABLE IF NOT EXISTS organization_id_counters (
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entity_code VARCHAR(64) NOT NULL,
  last_value NUMERIC(30,0) NOT NULL DEFAULT 99999999999,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, entity_code),
  CONSTRAINT chk_counter_range CHECK (
    last_value >= 99999999999 AND 
    last_value <= 999999999999999999999999999999 AND 
    scale(last_value) = 0
  )
);

CREATE INDEX IF NOT EXISTS idx_org_id_counters_lookup ON organization_id_counters(company_id, entity_code);

-- 3. Add 3-Level ID columns to all applicable business tables

-- 3.1 customers
ALTER TABLE customers ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE customers ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.2 vendors
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.3 products
ALTER TABLE products ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE products ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE products ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.4 accounts
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.5 quotations
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.6 orders
ALTER TABLE orders ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE orders ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.7 invoices
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.8 credit_notes
ALTER TABLE credit_notes ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE credit_notes ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE credit_notes ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.9 payments
ALTER TABLE payments ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE payments ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.10 payment_refunds
ALTER TABLE payment_refunds ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE payment_refunds ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE payment_refunds ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.11 expenses
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.12 tasks
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.13 workflow_definitions
ALTER TABLE workflow_definitions ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE workflow_definitions ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE workflow_definitions ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.14 generated_documents
ALTER TABLE generated_documents ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE generated_documents ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE generated_documents ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.15 sales_persons
ALTER TABLE sales_persons ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE sales_persons ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE sales_persons ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.16 document_templates
ALTER TABLE document_templates ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE document_templates ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE document_templates ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.17 communication_templates
ALTER TABLE communication_templates ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE communication_templates ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE communication_templates ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.18 custom_modules
ALTER TABLE custom_modules ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE custom_modules ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE custom_modules ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);

-- 3.19 custom_records
ALTER TABLE custom_records ADD COLUMN IF NOT EXISTS internal_id BIGINT GENERATED ALWAYS AS IDENTITY;
ALTER TABLE custom_records ADD COLUMN IF NOT EXISTS public_id UUID DEFAULT uuid_generate_v7();
ALTER TABLE custom_records ADD COLUMN IF NOT EXISTS org_record_id NUMERIC(30,0);


-- 4. Backfill public_id = id for existing records (seamless 100% backward compatibility)
UPDATE customers SET public_id = id WHERE public_id IS NULL;
UPDATE vendors SET public_id = id WHERE public_id IS NULL;
UPDATE products SET public_id = id WHERE public_id IS NULL;
UPDATE accounts SET public_id = id WHERE public_id IS NULL;
UPDATE quotations SET public_id = id WHERE public_id IS NULL;
UPDATE orders SET public_id = id WHERE public_id IS NULL;
UPDATE invoices SET public_id = id WHERE public_id IS NULL;
UPDATE credit_notes SET public_id = id WHERE public_id IS NULL;
UPDATE payments SET public_id = id WHERE public_id IS NULL;
UPDATE payment_refunds SET public_id = id WHERE public_id IS NULL;
UPDATE expenses SET public_id = id WHERE public_id IS NULL;
UPDATE tasks SET public_id = id WHERE public_id IS NULL;
UPDATE workflow_definitions SET public_id = id WHERE public_id IS NULL;
UPDATE generated_documents SET public_id = id WHERE public_id IS NULL;
UPDATE sales_persons SET public_id = id WHERE public_id IS NULL;
UPDATE document_templates SET public_id = id WHERE public_id IS NULL;
UPDATE communication_templates SET public_id = id WHERE public_id IS NULL;
UPDATE custom_modules SET public_id = id WHERE public_id IS NULL;
UPDATE custom_records SET public_id = id WHERE public_id IS NULL;


-- 5. Backfill org_record_id sequentially starting at 100000000000 per company (and module for custom_records)

-- 5.1 customers
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM customers WHERE org_record_id IS NULL
)
UPDATE customers c SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE c.id = ranked.id;

-- 5.2 vendors
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM vendors WHERE org_record_id IS NULL
)
UPDATE vendors v SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE v.id = ranked.id;

-- 5.3 products
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM products WHERE org_record_id IS NULL
)
UPDATE products p SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE p.id = ranked.id;

-- 5.4 accounts
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM accounts WHERE org_record_id IS NULL
)
UPDATE accounts a SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE a.id = ranked.id;

-- 5.5 quotations
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM quotations WHERE org_record_id IS NULL
)
UPDATE quotations q SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE q.id = ranked.id;

-- 5.6 orders
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM orders WHERE org_record_id IS NULL
)
UPDATE orders o SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE o.id = ranked.id;

-- 5.7 invoices
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM invoices WHERE org_record_id IS NULL
)
UPDATE invoices i SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE i.id = ranked.id;

-- 5.8 credit_notes
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM credit_notes WHERE org_record_id IS NULL
)
UPDATE credit_notes cn SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE cn.id = ranked.id;

-- 5.9 payments
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM payments WHERE org_record_id IS NULL
)
UPDATE payments py SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE py.id = ranked.id;

-- 5.10 payment_refunds
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM payment_refunds WHERE org_record_id IS NULL
)
UPDATE payment_refunds pr SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE pr.id = ranked.id;

-- 5.11 expenses
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM expenses WHERE org_record_id IS NULL
)
UPDATE expenses e SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE e.id = ranked.id;

-- 5.12 tasks
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM tasks WHERE org_record_id IS NULL
)
UPDATE tasks t SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE t.id = ranked.id;

-- 5.13 workflow_definitions
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM workflow_definitions WHERE org_record_id IS NULL
)
UPDATE workflow_definitions wd SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE wd.id = ranked.id;

-- 5.14 generated_documents
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM generated_documents WHERE org_record_id IS NULL
)
UPDATE generated_documents gd SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE gd.id = ranked.id;

-- 5.15 sales_persons
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM sales_persons WHERE org_record_id IS NULL
)
UPDATE sales_persons sp SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE sp.id = ranked.id;

-- 5.16 document_templates
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM document_templates WHERE org_record_id IS NULL
)
UPDATE document_templates dt SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE dt.id = ranked.id;

-- 5.17 communication_templates
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM communication_templates WHERE org_record_id IS NULL
)
UPDATE communication_templates ct SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE ct.id = ranked.id;

-- 5.18 custom_modules
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM custom_modules WHERE org_record_id IS NULL
)
UPDATE custom_modules cm SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE cm.id = ranked.id;

-- 5.19 custom_records (partitioned by company_id AND module_id)
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY company_id, module_id ORDER BY created_at ASC, id ASC) - 1 AS rnk
  FROM custom_records WHERE org_record_id IS NULL
)
UPDATE custom_records cr SET org_record_id = 100000000000 + ranked.rnk FROM ranked WHERE cr.id = ranked.id;


-- 6. Initialize organization_id_counters with maximum backfilled values per entity

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'customers', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM customers GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'vendors', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM vendors GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'products', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM products GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'accounts', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM accounts GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'quotations', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM quotations GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'orders', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM orders GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'invoices', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM invoices GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'credit_notes', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM credit_notes GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'payments', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM payments GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'payment_refunds', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM payment_refunds GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'expenses', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM expenses GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'tasks', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM tasks GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'workflow_definitions', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM workflow_definitions GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'generated_documents', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM generated_documents GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'sales_persons', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM sales_persons GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'document_templates', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM document_templates GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'communication_templates', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM communication_templates GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, 'custom_modules', COALESCE(MAX(org_record_id), 99999999999), now(), now()
FROM custom_modules GROUP BY company_id
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

-- Custom records counters by module api_name
INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT cr.company_id, cm.api_name, COALESCE(MAX(cr.org_record_id), 99999999999), now(), now()
FROM custom_records cr
JOIN custom_modules cm ON cr.module_id = cm.id
GROUP BY cr.company_id, cm.api_name
ON CONFLICT (company_id, entity_code) DO UPDATE SET last_value = GREATEST(organization_id_counters.last_value, EXCLUDED.last_value);

-- Also ensure every existing custom module has a counter row
INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
SELECT company_id, api_name, 99999999999, now(), now()
FROM custom_modules
ON CONFLICT (company_id, entity_code) DO NOTHING;


-- 7. Enforce constraints across all 19 tables

-- 7.1 customers
ALTER TABLE customers ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE customers ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE customers ADD CONSTRAINT uq_customers_public_id UNIQUE (public_id);
ALTER TABLE customers ADD CONSTRAINT uq_customers_internal_id UNIQUE (internal_id);
ALTER TABLE customers ADD CONSTRAINT uq_customers_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE customers ADD CONSTRAINT chk_customers_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.2 vendors
ALTER TABLE vendors ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE vendors ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE vendors ADD CONSTRAINT uq_vendors_public_id UNIQUE (public_id);
ALTER TABLE vendors ADD CONSTRAINT uq_vendors_internal_id UNIQUE (internal_id);
ALTER TABLE vendors ADD CONSTRAINT uq_vendors_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE vendors ADD CONSTRAINT chk_vendors_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.3 products
ALTER TABLE products ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE products ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE products ADD CONSTRAINT uq_products_public_id UNIQUE (public_id);
ALTER TABLE products ADD CONSTRAINT uq_products_internal_id UNIQUE (internal_id);
ALTER TABLE products ADD CONSTRAINT uq_products_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE products ADD CONSTRAINT chk_products_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.4 accounts
ALTER TABLE accounts ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE accounts ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE accounts ADD CONSTRAINT uq_accounts_public_id UNIQUE (public_id);
ALTER TABLE accounts ADD CONSTRAINT uq_accounts_internal_id UNIQUE (internal_id);
ALTER TABLE accounts ADD CONSTRAINT uq_accounts_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE accounts ADD CONSTRAINT chk_accounts_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.5 quotations
ALTER TABLE quotations ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE quotations ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE quotations ADD CONSTRAINT uq_quotations_public_id UNIQUE (public_id);
ALTER TABLE quotations ADD CONSTRAINT uq_quotations_internal_id UNIQUE (internal_id);
ALTER TABLE quotations ADD CONSTRAINT uq_quotations_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE quotations ADD CONSTRAINT chk_quotations_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.6 orders
ALTER TABLE orders ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE orders ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE orders ADD CONSTRAINT uq_orders_public_id UNIQUE (public_id);
ALTER TABLE orders ADD CONSTRAINT uq_orders_internal_id UNIQUE (internal_id);
ALTER TABLE orders ADD CONSTRAINT uq_orders_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE orders ADD CONSTRAINT chk_orders_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.7 invoices
ALTER TABLE invoices ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE invoices ADD CONSTRAINT uq_invoices_public_id UNIQUE (public_id);
ALTER TABLE invoices ADD CONSTRAINT uq_invoices_internal_id UNIQUE (internal_id);
ALTER TABLE invoices ADD CONSTRAINT uq_invoices_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE invoices ADD CONSTRAINT chk_invoices_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.8 credit_notes
ALTER TABLE credit_notes ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE credit_notes ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE credit_notes ADD CONSTRAINT uq_credit_notes_public_id UNIQUE (public_id);
ALTER TABLE credit_notes ADD CONSTRAINT uq_credit_notes_internal_id UNIQUE (internal_id);
ALTER TABLE credit_notes ADD CONSTRAINT uq_credit_notes_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE credit_notes ADD CONSTRAINT chk_credit_notes_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.9 payments
ALTER TABLE payments ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE payments ADD CONSTRAINT uq_payments_public_id UNIQUE (public_id);
ALTER TABLE payments ADD CONSTRAINT uq_payments_internal_id UNIQUE (internal_id);
ALTER TABLE payments ADD CONSTRAINT uq_payments_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE payments ADD CONSTRAINT chk_payments_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.10 payment_refunds
ALTER TABLE payment_refunds ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE payment_refunds ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE payment_refunds ADD CONSTRAINT uq_payment_refunds_public_id UNIQUE (public_id);
ALTER TABLE payment_refunds ADD CONSTRAINT uq_payment_refunds_internal_id UNIQUE (internal_id);
ALTER TABLE payment_refunds ADD CONSTRAINT uq_payment_refunds_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE payment_refunds ADD CONSTRAINT chk_payment_refunds_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.11 expenses
ALTER TABLE expenses ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE expenses ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE expenses ADD CONSTRAINT uq_expenses_public_id UNIQUE (public_id);
ALTER TABLE expenses ADD CONSTRAINT uq_expenses_internal_id UNIQUE (internal_id);
ALTER TABLE expenses ADD CONSTRAINT uq_expenses_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE expenses ADD CONSTRAINT chk_expenses_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.12 tasks
ALTER TABLE tasks ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE tasks ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE tasks ADD CONSTRAINT uq_tasks_public_id UNIQUE (public_id);
ALTER TABLE tasks ADD CONSTRAINT uq_tasks_internal_id UNIQUE (internal_id);
ALTER TABLE tasks ADD CONSTRAINT uq_tasks_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE tasks ADD CONSTRAINT chk_tasks_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.13 workflow_definitions
ALTER TABLE workflow_definitions ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE workflow_definitions ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE workflow_definitions ADD CONSTRAINT uq_workflow_definitions_public_id UNIQUE (public_id);
ALTER TABLE workflow_definitions ADD CONSTRAINT uq_workflow_definitions_internal_id UNIQUE (internal_id);
ALTER TABLE workflow_definitions ADD CONSTRAINT uq_workflow_definitions_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE workflow_definitions ADD CONSTRAINT chk_workflow_definitions_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.14 generated_documents
ALTER TABLE generated_documents ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE generated_documents ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE generated_documents ADD CONSTRAINT uq_generated_documents_public_id UNIQUE (public_id);
ALTER TABLE generated_documents ADD CONSTRAINT uq_generated_documents_internal_id UNIQUE (internal_id);
ALTER TABLE generated_documents ADD CONSTRAINT uq_generated_documents_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE generated_documents ADD CONSTRAINT chk_generated_documents_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.15 sales_persons
ALTER TABLE sales_persons ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE sales_persons ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE sales_persons ADD CONSTRAINT uq_sales_persons_public_id UNIQUE (public_id);
ALTER TABLE sales_persons ADD CONSTRAINT uq_sales_persons_internal_id UNIQUE (internal_id);
ALTER TABLE sales_persons ADD CONSTRAINT uq_sales_persons_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE sales_persons ADD CONSTRAINT chk_sales_persons_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.16 document_templates
ALTER TABLE document_templates ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE document_templates ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE document_templates ADD CONSTRAINT uq_document_templates_public_id UNIQUE (public_id);
ALTER TABLE document_templates ADD CONSTRAINT uq_document_templates_internal_id UNIQUE (internal_id);
ALTER TABLE document_templates ADD CONSTRAINT uq_document_templates_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE document_templates ADD CONSTRAINT chk_document_templates_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.17 communication_templates
ALTER TABLE communication_templates ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE communication_templates ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE communication_templates ADD CONSTRAINT uq_communication_templates_public_id UNIQUE (public_id);
ALTER TABLE communication_templates ADD CONSTRAINT uq_communication_templates_internal_id UNIQUE (internal_id);
ALTER TABLE communication_templates ADD CONSTRAINT uq_communication_templates_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE communication_templates ADD CONSTRAINT chk_communication_templates_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.18 custom_modules
ALTER TABLE custom_modules ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE custom_modules ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE custom_modules ADD CONSTRAINT uq_custom_modules_public_id UNIQUE (public_id);
ALTER TABLE custom_modules ADD CONSTRAINT uq_custom_modules_internal_id UNIQUE (internal_id);
ALTER TABLE custom_modules ADD CONSTRAINT uq_custom_modules_company_org_record_id UNIQUE (company_id, org_record_id);
ALTER TABLE custom_modules ADD CONSTRAINT chk_custom_modules_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 7.19 custom_records (Tenant-scoped uniqueness by module: UNIQUE(company_id, module_id, org_record_id))
ALTER TABLE custom_records ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE custom_records ALTER COLUMN org_record_id SET NOT NULL;
ALTER TABLE custom_records ADD CONSTRAINT uq_custom_records_public_id UNIQUE (public_id);
ALTER TABLE custom_records ADD CONSTRAINT uq_custom_records_internal_id UNIQUE (internal_id);
ALTER TABLE custom_records ADD CONSTRAINT uq_custom_records_company_module_org_record_id UNIQUE (company_id, module_id, org_record_id);
ALTER TABLE custom_records ADD CONSTRAINT chk_custom_records_org_record_id CHECK (
  org_record_id >= 100000000000 AND 
  org_record_id <= 999999999999999999999999999999 AND 
  scale(org_record_id) = 0
);

-- 8. Automatic ID Allocation Triggers Across All 19 Applicable Business Entities
CREATE OR REPLACE FUNCTION trg_allocate_org_record_id()
RETURNS TRIGGER AS $$
DECLARE
  v_entity_code VARCHAR(64);
  v_next_val NUMERIC(30,0);
BEGIN
  -- 1. Ensure public_id is populated with UUIDv7
  IF NEW.public_id IS NULL THEN
    NEW.public_id := uuid_generate_v7();
  END IF;

  -- 2. Resolve entity_code for counters
  IF TG_TABLE_NAME = 'custom_records' THEN
    SELECT api_name INTO v_entity_code FROM custom_modules WHERE id = NEW.module_id;
    IF v_entity_code IS NULL THEN
      v_entity_code := 'custom_records';
    END IF;
  ELSE
    v_entity_code := TG_TABLE_NAME;
  END IF;

  -- 3. If org_record_id is not supplied, allocate atomically from counters
  IF NEW.org_record_id IS NULL AND NEW.company_id IS NOT NULL THEN
    INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
    VALUES (NEW.company_id, v_entity_code, 100000000000, now(), now())
    ON CONFLICT (company_id, entity_code)
    DO UPDATE SET
      last_value = CASE
        WHEN organization_id_counters.last_value < 100000000000 THEN 100000000000
        ELSE organization_id_counters.last_value + 1
      END,
      updated_at = now()
    RETURNING last_value INTO v_next_val;

    NEW.org_record_id := v_next_val;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_customers_id_alloc ON customers;
CREATE TRIGGER trg_customers_id_alloc BEFORE INSERT ON customers FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_vendors_id_alloc ON vendors;
CREATE TRIGGER trg_vendors_id_alloc BEFORE INSERT ON vendors FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_products_id_alloc ON products;
CREATE TRIGGER trg_products_id_alloc BEFORE INSERT ON products FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_accounts_id_alloc ON accounts;
CREATE TRIGGER trg_accounts_id_alloc BEFORE INSERT ON accounts FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_quotations_id_alloc ON quotations;
CREATE TRIGGER trg_quotations_id_alloc BEFORE INSERT ON quotations FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_orders_id_alloc ON orders;
CREATE TRIGGER trg_orders_id_alloc BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_invoices_id_alloc ON invoices;
CREATE TRIGGER trg_invoices_id_alloc BEFORE INSERT ON invoices FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_credit_notes_id_alloc ON credit_notes;
CREATE TRIGGER trg_credit_notes_id_alloc BEFORE INSERT ON credit_notes FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_payments_id_alloc ON payments;
CREATE TRIGGER trg_payments_id_alloc BEFORE INSERT ON payments FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_payment_refunds_id_alloc ON payment_refunds;
CREATE TRIGGER trg_payment_refunds_id_alloc BEFORE INSERT ON payment_refunds FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_expenses_id_alloc ON expenses;
CREATE TRIGGER trg_expenses_id_alloc BEFORE INSERT ON expenses FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_tasks_id_alloc ON tasks;
CREATE TRIGGER trg_tasks_id_alloc BEFORE INSERT ON tasks FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_workflow_definitions_id_alloc ON workflow_definitions;
CREATE TRIGGER trg_workflow_definitions_id_alloc BEFORE INSERT ON workflow_definitions FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_generated_documents_id_alloc ON generated_documents;
CREATE TRIGGER trg_generated_documents_id_alloc BEFORE INSERT ON generated_documents FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_sales_persons_id_alloc ON sales_persons;
CREATE TRIGGER trg_sales_persons_id_alloc BEFORE INSERT ON sales_persons FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_document_templates_id_alloc ON document_templates;
CREATE TRIGGER trg_document_templates_id_alloc BEFORE INSERT ON document_templates FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_communication_templates_id_alloc ON communication_templates;
CREATE TRIGGER trg_communication_templates_id_alloc BEFORE INSERT ON communication_templates FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_custom_modules_id_alloc ON custom_modules;
CREATE TRIGGER trg_custom_modules_id_alloc BEFORE INSERT ON custom_modules FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();

DROP TRIGGER IF EXISTS trg_custom_records_id_alloc ON custom_records;
CREATE TRIGGER trg_custom_records_id_alloc BEFORE INSERT ON custom_records FOR EACH ROW EXECUTE FUNCTION trg_allocate_org_record_id();
