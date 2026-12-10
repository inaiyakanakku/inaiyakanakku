-- V053: Add content_r2_url to document_templates and document_template_versions
-- Enables offloading template HTML/CSS/header/footer bundles to Cloudflare R2 object storage
-- while keeping lightweight metadata, search fields, and version history in PostgreSQL.

ALTER TABLE document_templates
  ADD COLUMN IF NOT EXISTS content_r2_url TEXT DEFAULT NULL;

ALTER TABLE document_template_versions
  ADD COLUMN IF NOT EXISTS content_r2_url TEXT DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_doc_templates_content_r2_url
  ON document_templates(company_id)
  WHERE content_r2_url IS NOT NULL;
