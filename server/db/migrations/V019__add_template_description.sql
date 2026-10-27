-- Migration V019: Add description to document_templates
-- Supports template description when creating and customizing templates module-wise

ALTER TABLE document_templates ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';

-- Update existing seeded templates with descriptive summaries
UPDATE document_templates
SET description = 'Standard GST compliant tax invoice with 3-column header, itemized tax grid, bank details and recipient copy designation.'
WHERE id = 'a1111111-1111-1111-1111-111111111111' AND (description IS NULL OR description = '');

UPDATE document_templates
SET description = 'Compact continuous roll 80mm thermal receipt for fast over-the-counter POS billing.'
WHERE id = 'a2222222-2222-2222-2222-222222222222' AND (description IS NULL OR description = '');

UPDATE document_templates
SET description = 'High-density commercial tax invoice grid matching Swipe format with copy selectors, watermark, and bank details.'
WHERE id = 'a3333333-3333-3333-3333-333333333333' AND (description IS NULL OR description = '');
