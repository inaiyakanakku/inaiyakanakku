-- V027__add_user_image_url.sql
-- Add image_url column to users table for storing profile pictures, avatars, and user images

ALTER TABLE users ADD COLUMN IF NOT EXISTS image_url text;

