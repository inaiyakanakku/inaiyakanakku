-- V032: Add extra_settings to company_theme_settings for full visual appearance synchronization
ALTER TABLE company_theme_settings ADD COLUMN IF NOT EXISTS extra_settings jsonb NOT NULL DEFAULT '{}'::jsonb;

