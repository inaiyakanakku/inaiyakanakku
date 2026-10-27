-- Phase 3: System Modules, Products, Pricing Engine, and Task Management

-- 1. Customers
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_code text,
  display_name text NOT NULL CHECK (length(btrim(display_name)) >= 2),
  legal_name text,
  phone text,
  email text,
  billing_address text,
  shipping_address text,
  customer_type text NOT NULL DEFAULT 'RETAIL' CHECK (customer_type IN ('RETAIL', 'WHOLESALE', 'CORPORATE')),
  gstin text,
  gst_registration_status text NOT NULL DEFAULT 'UNREGISTERED' CHECK (gst_registration_status IN ('REGISTERED', 'UNREGISTERED', 'COMPOSITION', 'OVERSEAS', 'UNKNOWN')),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, customer_code)
);

CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(company_id, lower(display_name));
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(company_id, phone);

-- 2. Vendors / Suppliers
CREATE TABLE IF NOT EXISTS vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  vendor_code text,
  display_name text NOT NULL CHECK (length(btrim(display_name)) >= 2),
  legal_name text,
  contact_person text,
  phone text,
  email text,
  address text,
  gstin text,
  payment_terms text DEFAULT 'Net 30',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, vendor_code)
);

CREATE INDEX IF NOT EXISTS idx_vendors_name ON vendors(company_id, lower(display_name));

-- 3. Product Categories
CREATE TABLE IF NOT EXISTS product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) >= 2),
  measurement_type text CHECK (measurement_type IN ('WEIGHT', 'VOLUME', 'QUANTITY')),
  active boolean NOT NULL DEFAULT true,
  in_counter_billing boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

-- 4. Units of Measure
CREATE TABLE IF NOT EXISTS units_of_measure (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
  code text NOT NULL,
  dimension text NOT NULL CHECK (dimension IN ('WEIGHT', 'VOLUME', 'QUANTITY')),
  display_label text NOT NULL,
  conversion_factor numeric(19,6) NOT NULL DEFAULT 1.0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, code)
);

-- 5. Products Catalog
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category_id uuid REFERENCES product_categories(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) >= 2),
  description text,
  sku text,
  hsn_sac text,
  measurement_type text NOT NULL CHECK (measurement_type IN ('WEIGHT', 'VOLUME', 'QUANTITY')),
  sale_status text NOT NULL DEFAULT 'AVAILABLE' CHECK (sale_status IN ('AVAILABLE', 'UNAVAILABLE', 'ARCHIVED')),
  tax_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  pricing_setup_status text NOT NULL DEFAULT 'CONFIGURED' CHECK (pricing_setup_status IN ('CONFIGURED', 'NEEDS_RECONFIGURATION')),
  pricing_version integer NOT NULL DEFAULT 1 CHECK (pricing_version > 0),
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_products_sale_status ON products(company_id, sale_status);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(company_id, category_id);

-- 6. Product Pricing Profiles
CREATE TABLE IF NOT EXISTS product_pricing_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  measurement_type text NOT NULL CHECK (measurement_type IN ('WEIGHT', 'VOLUME', 'QUANTITY')),
  selling_mode text NOT NULL DEFAULT 'PACK_AND_WEIGHT' CHECK (selling_mode IN ('PACK_AND_WEIGHT', 'PACK_ONLY', 'WEIGHT_ONLY', 'EXPLICIT_SIZES', 'UNIT_RATE')),
  per_kg_rate numeric(19,4),
  unit_rate numeric(19,4),
  unit_label text,
  min_weight_grams numeric(19,4) DEFAULT 1.0,
  max_weight_grams numeric(19,4) DEFAULT 25000.0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, product_id)
);

-- 7. Product Sales Options (Priced packs & volume sizes)
CREATE TABLE IF NOT EXISTS product_sales_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  option_code text NOT NULL,
  option_label text NOT NULL,
  measurement_value numeric(19,6) NOT NULL,
  price numeric(19,4) NOT NULL CHECK (price >= 0),
  display_order integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, product_id, option_code)
);

-- 8. Company Payment Accounts
CREATE TABLE IF NOT EXISTS company_payment_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  account_name text NOT NULL,
  account_type text NOT NULL CHECK (account_type IN ('CASH', 'BANK', 'UPI', 'GATEWAY')),
  account_number text,
  ifsc_or_routing text,
  is_default boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, account_name)
);

-- 9. Tasks & Activities
CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  priority text NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  due_date date,
  reminder_at timestamptz,
  completed_at timestamptz,
  related_entity_type text,
  related_entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tasks_company_status ON tasks(company_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned ON tasks(company_id, assigned_to, status);

-- 10. Task Comments
CREATE TABLE IF NOT EXISTS task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  comment_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed Phase 3 initial business records for AK Millet Snacks
-- Categories:
INSERT INTO product_categories (id, company_id, name, measurement_type, display_order) VALUES
  ('a1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'Millet Snacks & Sweets', 'WEIGHT', 1),
  ('a2222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Millet Beverages', 'VOLUME', 2),
  ('a3333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Bakery & Packets', 'QUANTITY', 3)
ON CONFLICT (company_id, name) DO NOTHING;

-- Products:
-- 1. Ragi Laddu (WEIGHT: fixed 150g pack @ ₹95, ₹700/kg)
INSERT INTO products (id, company_id, category_id, name, sku, hsn_sac, measurement_type, sale_status, tax_rate) VALUES
  ('b1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Ragi Laddu', 'AK-RAGI-01', '1904', 'WEIGHT', 'AVAILABLE', 5.00),
  ('b2222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Varagu Ribbon Pakoda', 'AK-VAR-01', '1905', 'WEIGHT', 'AVAILABLE', 5.00),
  ('b3333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'Thinai Adhirasam', 'AK-THI-01', '1905', 'WEIGHT', 'AVAILABLE', 5.00),
  ('b4444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'a2222222-2222-2222-2222-222222222222', 'Spiced Millet Drink', 'AK-DRK-01', '2202', 'VOLUME', 'AVAILABLE', 5.00),
  ('b5555555-5555-5555-5555-555555555555', '11111111-1111-1111-1111-111111111111', 'a3333333-3333-3333-3333-333333333333', 'Millet Butter Cookies', 'AK-COO-01', '1905', 'QUANTITY', 'AVAILABLE', 5.00)
ON CONFLICT (company_id, sku) DO NOTHING;

-- Pricing Profiles:
INSERT INTO product_pricing_profiles (company_id, product_id, measurement_type, selling_mode, per_kg_rate, unit_rate, unit_label) VALUES
  ('11111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'WEIGHT', 'PACK_AND_WEIGHT', 700.00, NULL, NULL),
  ('11111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222', 'WEIGHT', 'PACK_AND_WEIGHT', 600.00, NULL, NULL),
  ('11111111-1111-1111-1111-111111111111', 'b3333333-3333-3333-3333-333333333333', 'WEIGHT', 'WEIGHT_ONLY', 650.00, NULL, NULL),
  ('11111111-1111-1111-1111-111111111111', 'b4444444-4444-4444-4444-444444444444', 'VOLUME', 'EXPLICIT_SIZES', NULL, NULL, 'Bottle'),
  ('11111111-1111-1111-1111-111111111111', 'b5555555-5555-5555-5555-555555555555', 'QUANTITY', 'UNIT_RATE', NULL, 15.00, 'Piece')
ON CONFLICT (company_id, product_id) DO NOTHING;

-- Sales Options (150g pack @ ₹95 for Ragi Laddu; 150g pack @ ₹100 for Varagu Pakoda; 250ml/500ml/1L for Beverage):
INSERT INTO product_sales_options (company_id, product_id, option_code, option_label, measurement_value, price) VALUES
  ('11111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', '150G', '150 g Pack', 150, 95.00),
  ('11111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222', '150G', '150 g Pack', 150, 100.00),
  ('11111111-1111-1111-1111-111111111111', 'b4444444-4444-4444-4444-444444444444', '250ML', '250 ml Glass', 250, 30.00),
  ('11111111-1111-1111-1111-111111111111', 'b4444444-4444-4444-4444-444444444444', '500ML', '500 ml Bottle', 500, 50.00),
  ('11111111-1111-1111-1111-111111111111', 'b4444444-4444-4444-4444-444444444444', '1L', '1 Litre Pack', 1000, 90.00)
ON CONFLICT (company_id, product_id, option_code) DO NOTHING;

-- Customers:
INSERT INTO customers (id, company_id, customer_code, display_name, phone, email, customer_type, status) VALUES
  ('c1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'CUST-001', 'Walk-in Counter Customer', '9840000001', 'counter@akmillets.com', 'RETAIL', 'ACTIVE'),
  ('c2222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'CUST-002', 'Kavitha Sundar', '9876543210', 'kavitha@example.com', 'RETAIL', 'ACTIVE')
ON CONFLICT (company_id, id) DO NOTHING;

-- Vendors:
INSERT INTO vendors (id, company_id, vendor_code, display_name, contact_person, phone, email, payment_terms, status) VALUES
  ('d1111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'VEND-001', 'Coimbatore Millet Organic Farms', 'Murugan K.', '+91 94433 22110', 'supply@coimbatoremillets.in', 'Net 15', 'ACTIVE')
ON CONFLICT (company_id, id) DO NOTHING;

-- Payment Accounts:
INSERT INTO company_payment_accounts (company_id, account_name, account_type, is_default) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Counter Cash Drawer', 'CASH', true),
  ('11111111-1111-1111-1111-111111111111', 'AK Millet Snacks UPI (GPay/PhonePe)', 'UPI', false)
ON CONFLICT (company_id, account_name) DO NOTHING;

-- Tasks:
INSERT INTO tasks (company_id, title, description, priority, status, assigned_to, due_date) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Restock Ragi Laddu 150g packs for evening counter rush', 'Prepare 50 fresh 150g packs for the counter display.', 'HIGH', 'OPEN', '44444444-4444-4444-4444-444444444444', CURRENT_DATE),
  ('11111111-1111-1111-1111-111111111111', 'Review Organic Millet Vendor invoices for monthly audit', 'Reconcile vendor receipts with monthly ledger.', 'MEDIUM', 'OPEN', '33333333-3333-3333-3333-333333333333', CURRENT_DATE + interval '3 days')
ON CONFLICT DO NOTHING;
