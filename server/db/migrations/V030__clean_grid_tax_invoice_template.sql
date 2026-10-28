-- V030__clean_grid_tax_invoice_template.sql
-- 1. Remove requested templates: 'Swipe Clean Grid Invoice (Default)', 'AKM Standard GST Tax Invoice (A4)', 'AKM Express Counter Receipt (Thermal 80mm)'
DELETE FROM document_templates
WHERE name IN (
  'Swipe Clean Grid Invoice (Default)',
  'AKM Standard GST Tax Invoice (A4)',
  'AKM Express Counter Receipt (Thermal 80mm)',
  'AKM Retail Thermal Receipt (80mm)'
) OR id = 'a4444444-4444-4444-4444-444444444444';

-- 2. Insert new Clean Grid Tax Invoice template inspired by AK Millet Snacks invoice
INSERT INTO document_templates (
  id, company_id, name, module_api_name, document_purpose, output_format, page_size, orientation, is_default, version,
  content_html, content_css, sample_data, created_by
)
SELECT
  'a5555555-5555-5555-5555-555555555555',
  company_id,
  'Clean Grid Tax Invoice',
  'invoices',
  'INVOICE',
  'PDF',
  'A4',
  'PORTRAIT',
  false,
  1,
  content_html,
  content_css,
  sample_data,
  created_by
FROM document_templates
WHERE id = 'a3333333-3333-3333-3333-333333333333'
ON CONFLICT (id) DO UPDATE SET
  name = 'Clean Grid Tax Invoice',
  content_html = EXCLUDED.content_html,
  content_css = EXCLUDED.content_css,
  sample_data = EXCLUDED.sample_data,
  updated_at = CURRENT_TIMESTAMP;
