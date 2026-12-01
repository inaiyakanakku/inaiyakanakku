-- Migration V040: Add billing_country and shipping_country to customers table
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS billing_country text,
  ADD COLUMN IF NOT EXISTS shipping_country text;
