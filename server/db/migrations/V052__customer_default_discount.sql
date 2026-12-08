-- =========================================================================
-- V052: Default Discount Percentage per Customer
-- Allows storing a 0-100% default overall invoice discount on each customer.
-- =========================================================================

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS default_discount_percent NUMERIC(6, 2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'customers_default_discount_percent_range_chk'
  ) THEN
    ALTER TABLE customers
      ADD CONSTRAINT customers_default_discount_percent_range_chk
      CHECK (default_discount_percent >= 0 AND default_discount_percent <= 100);
  END IF;
END $$;
