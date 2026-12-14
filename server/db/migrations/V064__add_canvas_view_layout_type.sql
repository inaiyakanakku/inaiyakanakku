-- Migration V064: Add CANVAS_VIEW layout_type to page_layouts check constraint
ALTER TABLE page_layouts DROP CONSTRAINT IF EXISTS page_layouts_layout_type_check;
ALTER TABLE page_layouts ADD CONSTRAINT page_layouts_layout_type_check
  CHECK (layout_type IN ('CREATE', 'QUICK_CREATE', 'QUICK_VIEW', 'DETAILED_VIEW', 'DOCUMENT_SETTINGS', 'LIST_VIEW', 'CANVAS_VIEW'));
