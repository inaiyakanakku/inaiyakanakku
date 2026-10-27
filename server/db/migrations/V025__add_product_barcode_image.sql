-- V025__add_product_barcode_image.sql
-- Add barcode_image_url column to products table for storing generated barcode images

ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode_image_url text;
