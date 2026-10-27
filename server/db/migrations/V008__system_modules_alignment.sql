-- Migration V008: System Modules Alignment
-- The 6 core system modules are: Customers, Products, Invoice, Payment, Accounts, Orders
-- Deactivates unwanted modules in module_registry and provisions tables for invoices, payments, accounts, and orders.

-- 1. Orders Table
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  order_number text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  order_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  status text NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('DRAFT', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED')),
  payment_status text NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
  subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
  tax_total numeric(15,2) NOT NULL DEFAULT 0.00,
  total_amount numeric(15,2) NOT NULL DEFAULT 0.00,
  notes text,
  items_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, order_number)
);

CREATE INDEX IF NOT EXISTS idx_orders_company_status ON orders(company_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(company_id, customer_id);

-- Order items
CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity numeric(12,3) NOT NULL DEFAULT 1,
  unit_price numeric(15,2) NOT NULL DEFAULT 0.00,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  line_total numeric(15,2) NOT NULL DEFAULT 0.00
);

-- 2. Payments Table
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  payment_number text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  invoice_id text,
  invoice_number text,
  amount numeric(15,2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('UPI', 'BANK_TRANSFER', 'CASH', 'CHEQUE', 'CARD')),
  reference_number text,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, payment_number)
);

CREATE INDEX IF NOT EXISTS idx_payments_company_date ON payments(company_id, payment_date DESC);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(company_id, customer_id);

-- 3. Accounts Table (Chart of Accounts & General Ledger)
CREATE TABLE IF NOT EXISTS accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  account_code text NOT NULL,
  account_name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  classification text NOT NULL DEFAULT 'CURRENT_ASSET',
  balance numeric(15,2) NOT NULL DEFAULT 0.00,
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, account_code)
);

CREATE INDEX IF NOT EXISTS idx_accounts_company ON accounts(company_id, status);

-- 4. Invoices Table (Direct Sales Invoices)
CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_number text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  status text NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED')),
  subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
  tax_total numeric(15,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(15,2) NOT NULL DEFAULT 0.00,
  amount_paid numeric(15,2) NOT NULL DEFAULT 0.00,
  balance_due numeric(15,2) NOT NULL DEFAULT 0.00,
  document_id uuid REFERENCES generated_documents(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, invoice_number)
);

CREATE INDEX IF NOT EXISTS idx_invoices_company_status ON invoices(company_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(company_id, issue_date DESC);

-- 5. Align module_registry: Set unwanted modules to DISABLED and upsert the 6 System Modules
UPDATE module_registry
SET status = 'DISABLED'
WHERE module_key NOT IN ('customers', 'products', 'invoices', 'payments', 'accounts', 'orders');

INSERT INTO module_registry (module_key, display_name, description, icon, is_system, status, display_order) VALUES
  ('customers', 'Customers', 'Directory of retail and wholesale customer accounts, contacts, and GST profiles', 'users', true, 'ACTIVE', 1),
  ('products', 'Products', 'Catalog items, measurement units, price profiles and SKU inventory', 'package', true, 'ACTIVE', 2),
  ('invoices', 'Invoices', 'Billing terminal, sales invoice generation, PDF issuance and verification', 'receipt', true, 'ACTIVE', 3),
  ('payments', 'Payments', 'Payment collections, receipts, bank accounts, UPI settlements, and ledger', 'credit-card', true, 'ACTIVE', 4),
  ('accounts', 'Accounts', 'Chart of accounts, customer balances, receivables, payables, and ledger summaries', 'building', true, 'ACTIVE', 5),
  ('orders', 'Orders', 'Sales orders, fulfillment tracking, order items, and status conversions', 'shopping-bag', true, 'ACTIVE', 6)
ON CONFLICT (module_key) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  is_system = true,
  status = 'ACTIVE',
  display_order = EXCLUDED.display_order;

-- 6. Seed initial demo data for the 6 system modules for AK Millet Snacks
-- Seed Chart of Accounts
INSERT INTO accounts (company_id, account_code, account_name, account_type, classification, balance) VALUES
  ('11111111-1111-1111-1111-111111111111', '1010', 'HDFC Bank Primary Current Account', 'ASSET', 'BANK', 485000.00),
  ('11111111-1111-1111-1111-111111111111', '1020', 'UPI & Digital Settlements Account', 'ASSET', 'BANK', 124500.00),
  ('11111111-1111-1111-1111-111111111111', '1030', 'Cash on Hand (Counter Register)', 'ASSET', 'CASH', 28500.00),
  ('11111111-1111-1111-1111-111111111111', '1200', 'Accounts Receivable (Trade Debtors)', 'ASSET', 'RECEIVABLE', 95400.00),
  ('11111111-1111-1111-1111-111111111111', '2010', 'Accounts Payable (Trade Creditors)', 'LIABILITY', 'PAYABLE', 42000.00),
  ('11111111-1111-1111-1111-111111111111', '2100', 'GST Output Tax Payable (CGST+SGST)', 'LIABILITY', 'TAX', 38200.00),
  ('11111111-1111-1111-1111-111111111111', '4010', 'Sales Revenue - Millet Confectionery', 'REVENUE', 'OPERATING_REVENUE', 742000.00),
  ('11111111-1111-1111-1111-111111111111', '4020', 'Sales Revenue - Roasted Flakes & Snacks', 'REVENUE', 'OPERATING_REVENUE', 510000.00)
ON CONFLICT (company_id, account_code) DO NOTHING;

-- Seed Sample Invoices
INSERT INTO invoices (company_id, invoice_number, customer_name, issue_date, due_date, status, subtotal, tax_total, grand_total, amount_paid, balance_due, notes) VALUES
  ('11111111-1111-1111-1111-111111111111', 'INV-2026-001', 'Aarav Patel (Retail Customer)', CURRENT_DATE - INTERVAL '5 days', CURRENT_DATE + INTERVAL '10 days', 'PAID', 1200.00, 60.00, 1260.00, 1260.00, 0.00, 'Immediate counter settlement via UPI'),
  ('11111111-1111-1111-1111-111111111111', 'INV-2026-002', 'Meenakshi Sundaram Traders', CURRENT_DATE - INTERVAL '3 days', CURRENT_DATE + INTERVAL '15 days', 'PARTIALLY_PAID', 8400.00, 420.00, 8820.00, 4000.00, 4820.00, 'Wholesale batch order - 50% advance received'),
  ('11111111-1111-1111-1111-111111111111', 'INV-2026-003', 'Chennai Organic Supermarket', CURRENT_DATE - INTERVAL '1 day', CURRENT_DATE + INTERVAL '20 days', 'ISSUED', 16500.00, 825.00, 17325.00, 0.00, 17325.00, 'Credit terms: Net 20 days')
ON CONFLICT (company_id, invoice_number) DO NOTHING;

-- Seed Sample Payments
INSERT INTO payments (company_id, payment_number, customer_name, invoice_number, amount, payment_method, reference_number, payment_date, status, notes) VALUES
  ('11111111-1111-1111-1111-111111111111', 'PAY-2026-001', 'Aarav Patel', 'INV-2026-001', 1260.00, 'UPI', 'UPI/20261020/99881122', CURRENT_DATE - INTERVAL '5 days', 'COMPLETED', 'Received via PhonePe QR'),
  ('11111111-1111-1111-1111-111111111111', 'PAY-2026-002', 'Meenakshi Sundaram Traders', 'INV-2026-002', 4000.00, 'BANK_TRANSFER', 'HDFC/NEFT/0049281', CURRENT_DATE - INTERVAL '3 days', 'COMPLETED', 'Part advance settlement'),
  ('11111111-1111-1111-1111-111111111111', 'PAY-2026-003', 'Walk-in Retail Customer', NULL, 380.00, 'CASH', 'REC-CASH-1024', CURRENT_DATE, 'COMPLETED', 'Counter cash register collection')
ON CONFLICT (company_id, payment_number) DO NOTHING;

-- Seed Sample Orders
INSERT INTO orders (company_id, order_number, customer_name, order_date, due_date, status, payment_status, subtotal, tax_total, total_amount, items_count, notes) VALUES
  ('11111111-1111-1111-1111-111111111111', 'ORD-2026-001', 'Meenakshi Sundaram Traders', CURRENT_DATE - INTERVAL '4 days', CURRENT_DATE + INTERVAL '3 days', 'PROCESSING', 'PARTIAL', 8400.00, 420.00, 8820.00, 4, 'Baking fresh batch of Ragi Laddu and Varagu Pakoda'),
  ('11111111-1111-1111-1111-111111111111', 'ORD-2026-002', 'Chennai Organic Supermarket', CURRENT_DATE - INTERVAL '2 days', CURRENT_DATE + INTERVAL '5 days', 'CONFIRMED', 'UNPAID', 16500.00, 825.00, 17325.00, 6, 'Bulk packaging with nitrogen seal'),
  ('11111111-1111-1111-1111-111111111111', 'ORD-2026-003', 'Kappalur Canteen Services', CURRENT_DATE, CURRENT_DATE + INTERVAL '2 days', 'SHIPPED', 'PAID', 3400.00, 170.00, 3570.00, 2, 'Ready for dispatch via local transport')
ON CONFLICT (company_id, order_number) DO NOTHING;
