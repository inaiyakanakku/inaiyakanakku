-- V047: Set Emerald Wealth, Segoe UI, Snug font scale, and Subtle sidebar icons/header as platform defaults

ALTER TABLE company_theme_settings
  ALTER COLUMN theme_preset SET DEFAULT 'emerald',
  ALTER COLUMN custom_primary SET DEFAULT '#059669',
  ALTER COLUMN font_preset SET DEFAULT 'segoe-ui';

UPDATE company_theme_settings
SET
  theme_preset = CASE WHEN theme_preset = 'indigo' THEN 'emerald' ELSE theme_preset END,
  custom_primary = CASE WHEN custom_primary IN ('#4f46e5', '#4F46E5') THEN '#059669' ELSE custom_primary END,
  font_preset = CASE WHEN font_preset IS NULL OR font_preset = 'verdana' THEN 'segoe-ui' ELSE font_preset END,
  extra_settings = COALESCE(extra_settings, '{}'::jsonb)
    || CASE
         WHEN NOT (COALESCE(extra_settings, '{}'::jsonb) ? 'sidebarIconStyle')
           OR extra_settings->>'sidebarIconStyle' = 'themed'
         THEN '{"sidebarIconStyle":"subtle"}'::jsonb
         ELSE '{}'::jsonb
       END
    || CASE
         WHEN NOT (COALESCE(extra_settings, '{}'::jsonb) ? 'sidebarHeaderStyle')
           OR extra_settings->>'sidebarHeaderStyle' = 'line'
         THEN '{"sidebarHeaderStyle":"subtle"}'::jsonb
         ELSE '{}'::jsonb
       END
    || CASE
         WHEN NOT (COALESCE(extra_settings, '{}'::jsonb) ? 'fontSizePreset')
           OR extra_settings->>'fontSizePreset' = 'normal'
         THEN '{"fontSizePreset":"snug"}'::jsonb
         ELSE '{}'::jsonb
       END;
