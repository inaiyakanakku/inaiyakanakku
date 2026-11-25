-- Set Verdana as the default global product UI font (templates & previews remain isolated)
-- Also resets legacy removed font presets and initial uncustomized 'inter' default rows to 'verdana'.
ALTER TABLE company_theme_settings
  ALTER COLUMN font_preset SET DEFAULT 'verdana';

UPDATE company_theme_settings
SET font_preset = 'verdana'
WHERE font_preset IS NULL
   OR font_preset IN ('inter', 'plus-jakarta', 'outfit', 'poppins', 'montserrat', 'system-ui');
