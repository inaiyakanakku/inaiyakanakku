-- V016: Frequent billing product tracking and default customer configuration
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS billing_frequency integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_products_billing_frequency ON products(company_id, billing_frequency DESC);

-- Update seed products to have realistic billing frequencies for immediate frequent product ranking
UPDATE products
SET billing_frequency = 48
WHERE lower(name) LIKE '%ragi%laddu%' OR lower(name) LIKE '%ragi%';

UPDATE products
SET billing_frequency = 36
WHERE lower(name) LIKE '%varagu%pakoda%' OR lower(name) LIKE '%ribbon%';

UPDATE products
SET billing_frequency = 24
WHERE lower(name) LIKE '%kambu%' OR lower(name) LIKE '%cookies%';

UPDATE products
SET billing_frequency = 18
WHERE lower(name) LIKE '%murukku%';

-- Seed default company setting for default_customer_mode: 'EMPTY'
INSERT INTO company_settings (company_id, setting_key, setting_value, value_type)
SELECT id, 'default_customer_mode', '{"value": "EMPTY"}'::jsonb, 'JSON'
FROM companies
ON CONFLICT (company_id, setting_key) DO NOTHING;
