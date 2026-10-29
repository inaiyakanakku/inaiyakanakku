-- V031: Add updated_by to custom_modules for tracking Last Modified By
ALTER TABLE custom_modules ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id) ON DELETE SET NULL;
