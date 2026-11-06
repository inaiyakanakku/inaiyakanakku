-- V033__add_template_image_assets.sql
-- Dedicated storage table for template images, logos, and graphic assets to prevent HTML bloating from large inlined Base64 data URIs

CREATE TABLE IF NOT EXISTS template_image_assets (
  id text PRIMARY KEY,
  company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
  original_filename text,
  mime_type text NOT NULL DEFAULT 'image/png',
  byte_size integer NOT NULL DEFAULT 0,
  image_data text NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_template_image_assets_company ON template_image_assets(company_id);
CREATE INDEX IF NOT EXISTS idx_template_image_assets_created ON template_image_assets(created_at DESC);

