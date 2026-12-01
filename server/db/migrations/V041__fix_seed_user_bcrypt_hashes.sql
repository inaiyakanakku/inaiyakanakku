-- Migration V041: Replace placeholder seed password hash with genuine bcrypt hash
-- Allows removing the emergency fallback password check from auth.js cleanly.
UPDATE users
SET password_hash = '$2b$10$BlvdkzPIZGv65ZMN6oq.met7cKft2MydCBiRuEO.vQJ0aNR/O7Ej2'
WHERE password_hash = '$2a$10$7Z25fD1rVb6b3MkWXv2Bge0Q2r8Kk1c7iB3P2uO1cZ3rO1uQ1cZ3r';
