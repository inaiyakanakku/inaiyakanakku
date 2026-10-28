-- V026__add_accounts_customers_photo.sql
-- Add image_url column to customers and accounts tables for storing profile photos, avatars, and institution/passbook logos

ALTER TABLE customers ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS image_url text;

