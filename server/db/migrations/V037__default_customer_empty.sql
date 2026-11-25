-- Default invoice customer configuration permanently defaults to EMPTY
UPDATE company_settings
SET setting_value = '{"value": "EMPTY"}'::jsonb,
    updated_at = now()
WHERE setting_key = 'default_customer_mode';
