-- V048: Set Semantic as the default Sidebar Icon Color Style for all organizations

UPDATE company_theme_settings
SET extra_settings = jsonb_set(
  COALESCE(extra_settings, '{}'::jsonb),
  '{sidebarIconStyle}',
  '"semantic"'::jsonb,
  true
)
WHERE NOT (COALESCE(extra_settings, '{}'::jsonb) ? 'sidebarIconStyle')
   OR extra_settings->>'sidebarIconStyle' IN ('subtle', 'themed');
