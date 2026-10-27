-- V014: Page Layouts & Theme Customizations
-- Supports granular form layout customization (Create, Quick Create, Quick View, Detailed View)
-- and centralized Save/Cancel button theming.

-- 1. Page Layouts Table
CREATE TABLE IF NOT EXISTS page_layouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  layout_type text NOT NULL CHECK (layout_type IN ('CREATE', 'QUICK_CREATE', 'QUICK_VIEW', 'DETAILED_VIEW')),
  name text NOT NULL DEFAULT 'Default Layout',
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_company_entity_layout UNIQUE (company_id, entity_type, layout_type)
);

CREATE INDEX IF NOT EXISTS idx_page_layouts_lookup ON page_layouts(company_id, entity_type, layout_type);

-- 2. Company Theme Settings Table
CREATE TABLE IF NOT EXISTS company_theme_settings (
  company_id uuid PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  theme_preset text NOT NULL DEFAULT 'indigo',
  display_mode text NOT NULL DEFAULT 'light',
  custom_primary text NOT NULL DEFAULT '#4f46e5',
  radius_preset text NOT NULL DEFAULT 'lg',
  font_preset text NOT NULL DEFAULT 'inter',
  save_button_theme text NOT NULL DEFAULT 'primary',
  save_button_custom_color text,
  cancel_button_theme text NOT NULL DEFAULT 'outline_neutral',
  cancel_button_custom_color text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Seed Default Layouts for AK Millet Snacks (11111111-1111-1111-1111-111111111111)
-- INVOICES: CREATE LAYOUT
INSERT INTO page_layouts (company_id, entity_type, layout_type, name, fields, sections)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'INVOICES',
  'CREATE',
  'Standard Invoice Creation Form',
  '[
    {"key": "customer_id", "label": "Customer", "type": "SELECT", "required": true, "visible": true, "section": "header", "colSpan": 1, "order": 1},
    {"key": "issue_date", "label": "Invoice Date", "type": "DATE", "required": true, "visible": true, "section": "header", "colSpan": 1, "order": 2},
    {"key": "due_date", "label": "Payment Due Date", "type": "DATE", "required": false, "visible": true, "section": "header", "colSpan": 1, "order": 3},
    {"key": "place_of_supply", "label": "Place of Supply", "type": "SELECT", "required": true, "visible": true, "section": "header", "colSpan": 1, "order": 4},
    {"key": "global_discount_percent", "label": "Apply discount(%) to all items", "type": "NUMBER", "required": false, "visible": true, "section": "discount", "colSpan": 2, "order": 5},
    {"key": "items", "label": "Line Items & Taxes", "type": "ITEMS_TABLE", "required": true, "visible": true, "section": "items", "colSpan": 2, "order": 6},
    {"key": "payment_method", "label": "Default Payment Mode", "type": "SELECT", "required": false, "visible": true, "section": "settlement", "colSpan": 1, "order": 7},
    {"key": "notes", "label": "Customer Notes & Terms", "type": "TEXTAREA", "required": false, "visible": true, "section": "footer", "colSpan": 2, "order": 8}
  ]'::jsonb,
  '[
    {"id": "header", "title": "Billed Entity & Dates"},
    {"id": "discount", "title": "Global Discounts"},
    {"id": "items", "title": "Itemized Charges & Taxes"},
    {"id": "settlement", "title": "Payment Preferences"},
    {"id": "footer", "title": "Terms & Notes"}
  ]'::jsonb
) ON CONFLICT (company_id, entity_type, layout_type) DO NOTHING;

-- INVOICES: QUICK CREATE LAYOUT
INSERT INTO page_layouts (company_id, entity_type, layout_type, name, fields, sections)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'INVOICES',
  'QUICK_CREATE',
  'Rapid Counter Invoice Entry',
  '[
    {"key": "customer_id", "label": "Customer", "type": "SELECT", "required": true, "visible": true, "section": "quick", "colSpan": 2, "order": 1},
    {"key": "issue_date", "label": "Issue Date", "type": "DATE", "required": true, "visible": true, "section": "quick", "colSpan": 1, "order": 2},
    {"key": "quick_amount", "label": "Total Amount (₹)", "type": "NUMBER", "required": true, "visible": true, "section": "quick", "colSpan": 1, "order": 3},
    {"key": "payment_method", "label": "Payment Mode", "type": "SELECT", "required": true, "visible": true, "section": "quick", "colSpan": 2, "order": 4}
  ]'::jsonb,
  '[{"id": "quick", "title": "Express Fields"}]'::jsonb
) ON CONFLICT (company_id, entity_type, layout_type) DO NOTHING;

-- INVOICES: QUICK VIEW LAYOUT
INSERT INTO page_layouts (company_id, entity_type, layout_type, name, fields, sections)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'INVOICES',
  'QUICK_VIEW',
  'Sidebar Glance Card',
  '[
    {"key": "invoice_number", "label": "Invoice #", "type": "TEXT", "required": true, "visible": true, "section": "glance", "colSpan": 1, "order": 1},
    {"key": "customer_name", "label": "Billed Customer", "type": "TEXT", "required": true, "visible": true, "section": "glance", "colSpan": 1, "order": 2},
    {"key": "grand_total", "label": "Invoice Total (₹)", "type": "NUMBER", "required": true, "visible": true, "section": "glance", "colSpan": 1, "order": 3},
    {"key": "balance_due", "label": "Balance Due (₹)", "type": "NUMBER", "required": true, "visible": true, "section": "glance", "colSpan": 1, "order": 4},
    {"key": "status", "label": "Status", "type": "BADGE", "required": true, "visible": true, "section": "glance", "colSpan": 1, "order": 5}
  ]'::jsonb,
  '[{"id": "glance", "title": "Summary Glance"}]'::jsonb
) ON CONFLICT (company_id, entity_type, layout_type) DO NOTHING;

-- INVOICES: DETAILED VIEW LAYOUT
INSERT INTO page_layouts (company_id, entity_type, layout_type, name, fields, sections)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'INVOICES',
  'DETAILED_VIEW',
  'Comprehensive Record View',
  '[
    {"key": "invoice_number", "label": "Invoice Number", "type": "TEXT", "required": true, "visible": true, "section": "header", "colSpan": 1, "order": 1},
    {"key": "customer_info", "label": "Customer & GST Details", "type": "CARD", "required": true, "visible": true, "section": "header", "colSpan": 1, "order": 2},
    {"key": "financial_summary", "label": "Totals & Balance Due", "type": "METRICS", "required": true, "visible": true, "section": "metrics", "colSpan": 2, "order": 3},
    {"key": "items_table", "label": "Itemized Breakdown", "type": "ITEMS_TABLE", "required": true, "visible": true, "section": "items", "colSpan": 2, "order": 4},
    {"key": "payment_history", "label": "Payment Settlements", "type": "TABLE", "required": false, "visible": true, "section": "settlements", "colSpan": 2, "order": 5},
    {"key": "credit_notes", "label": "Credit / Debit Notes", "type": "TABLE", "required": false, "visible": true, "section": "adjustments", "colSpan": 2, "order": 6},
    {"key": "audit_trail", "label": "Activity & Audit Log", "type": "TIMELINE", "required": false, "visible": true, "section": "timeline", "colSpan": 2, "order": 7}
  ]'::jsonb,
  '[
    {"id": "header", "title": "Invoice Overview"},
    {"id": "metrics", "title": "Financial Reconciliations"},
    {"id": "items", "title": "Line Items"},
    {"id": "settlements", "title": "Receipts & Collections"},
    {"id": "adjustments", "title": "Notes & Adjustments"},
    {"id": "timeline", "title": "Audit Trail"}
  ]'::jsonb
) ON CONFLICT (company_id, entity_type, layout_type) DO NOTHING;

-- Seed default company theme settings for AK Millet
INSERT INTO company_theme_settings (
  company_id, theme_preset, display_mode, custom_primary, radius_preset, font_preset, save_button_theme, cancel_button_theme
) VALUES (
  '11111111-1111-1111-1111-111111111111',
  'indigo',
  'light',
  '#4f46e5',
  'lg',
  'inter',
  'primary',
  'outline_neutral'
) ON CONFLICT (company_id) DO NOTHING;
