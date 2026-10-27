-- V023__allow_unregistered_gst_profile.sql
-- Allow NULL or empty gstin when company GST registration type is UNREGISTERED

ALTER TABLE company_gst_profiles ALTER COLUMN gstin DROP NOT NULL;
ALTER TABLE company_gst_profiles DROP CONSTRAINT IF EXISTS company_gst_profiles_gstin_check;
ALTER TABLE company_gst_profiles ADD CONSTRAINT company_gst_profiles_gstin_check 
  CHECK (registration_type = 'UNREGISTERED' OR gstin IS NULL OR length(btrim(gstin)) = 15);
