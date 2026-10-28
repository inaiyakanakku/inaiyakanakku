-- V029__swipe_clean_grid_template_and_api_content.sql
-- Ensure 'Swipe Clean Grid Invoice (Default)' exists alongside 'Default Invoice for orders'
-- with exact screenshot template content (watermark removed, 7 items, round off, bank details)

INSERT INTO document_templates (
  id, company_id, name, module_api_name, document_purpose, output_format, page_size, orientation, is_default, version,
  content_html, content_css, sample_data, created_by
)
SELECT
  'a4444444-4444-4444-4444-444444444444',
  company_id,
  'Swipe Clean Grid Invoice (Default)',
  module_api_name,
  document_purpose,
  output_format,
  page_size,
  orientation,
  false,
  version,
  content_html,
  content_css,
  sample_data,
  created_by
FROM document_templates
WHERE id = 'a3333333-3333-3333-3333-333333333333'
ON CONFLICT (id) DO UPDATE SET
  name = 'Swipe Clean Grid Invoice (Default)',
  content_html = EXCLUDED.content_html,
  content_css = EXCLUDED.content_css,
  sample_data = EXCLUDED.sample_data,
  updated_at = CURRENT_TIMESTAMP;
