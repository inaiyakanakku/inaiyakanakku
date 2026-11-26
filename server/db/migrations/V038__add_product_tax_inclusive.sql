ALTER TABLE products
  ADD COLUMN IF NOT EXISTS is_tax_inclusive boolean NOT NULL DEFAULT false;
