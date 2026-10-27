-- Migration V017: Customer Detailed Billing and Shipping Addresses
-- Supports Address Line 1 through 5, Pincode, City, and State for both Billing and Shipping.

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS billing_address_line1 text,
  ADD COLUMN IF NOT EXISTS billing_address_line2 text,
  ADD COLUMN IF NOT EXISTS billing_address_line3 text,
  ADD COLUMN IF NOT EXISTS billing_address_line4 text,
  ADD COLUMN IF NOT EXISTS billing_address_line5 text,
  ADD COLUMN IF NOT EXISTS billing_pincode text,
  ADD COLUMN IF NOT EXISTS billing_city text,
  ADD COLUMN IF NOT EXISTS billing_state text,
  ADD COLUMN IF NOT EXISTS shipping_address_line1 text,
  ADD COLUMN IF NOT EXISTS shipping_address_line2 text,
  ADD COLUMN IF NOT EXISTS shipping_address_line3 text,
  ADD COLUMN IF NOT EXISTS shipping_address_line4 text,
  ADD COLUMN IF NOT EXISTS shipping_address_line5 text,
  ADD COLUMN IF NOT EXISTS shipping_pincode text,
  ADD COLUMN IF NOT EXISTS shipping_city text,
  ADD COLUMN IF NOT EXISTS shipping_state text;
