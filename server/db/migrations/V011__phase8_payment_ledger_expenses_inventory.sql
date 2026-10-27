-- V011: Phase 8 — Payment Ledger, Allocations, Refunds, Expenses, and Stock Movements

-- 1. Enhance payments table
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS receiving_account_id uuid,
  ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'MANUAL' CHECK (source_type IN ('MANUAL', 'GATEWAY')),
  ADD COLUMN IF NOT EXISTS gateway_provider text,
  ADD COLUMN IF NOT EXISTS gateway_order_id text,
  ADD COLUMN IF NOT EXISTS gateway_payment_id text,
  ADD COLUMN IF NOT EXISTS unallocated_amount numeric(15,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS created_by_user_id uuid,
  ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_payments_idempotency ON payments(company_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_payments_gateway ON payments(company_id, gateway_payment_id);

-- 2. Payment Allocations (supports multi-invoice split and partial payments)
CREATE TABLE IF NOT EXISTS payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  invoice_number text NOT NULL,
  allocated_amount numeric(15,2) NOT NULL CHECK (allocated_amount > 0),
  allocated_at timestamptz NOT NULL DEFAULT now(),
  notes text,
  UNIQUE(payment_id, invoice_id)
);

CREATE INDEX IF NOT EXISTS idx_allocations_payment ON payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_allocations_invoice ON payment_allocations(invoice_id);

-- 3. Payment Refunds & Reversals (preserves original payment and audit trail)
CREATE TABLE IF NOT EXISTS payment_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  refund_number text NOT NULL,
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  amount numeric(15,2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL,
  refund_date date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED')),
  reference_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, refund_number)
);

CREATE INDEX IF NOT EXISTS idx_refunds_payment ON payment_refunds(payment_id);

-- 4. Expense Categories
CREATE TABLE IF NOT EXISTS expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  is_tax_deductible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

-- 5. Expenses
CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  expense_number text NOT NULL,
  category_id uuid REFERENCES expense_categories(id) ON DELETE SET NULL,
  category_name text NOT NULL,
  vendor_id uuid REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name text,
  amount numeric(15,2) NOT NULL CHECK (amount > 0),
  tax_amount numeric(15,2) NOT NULL DEFAULT 0.00,
  total_amount numeric(15,2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'BANK_TRANSFER' CHECK (payment_method IN ('CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER')),
  payment_account_id uuid,
  payment_account_name text,
  reference_number text,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  receipt_url text,
  notes text,
  status text NOT NULL DEFAULT 'PAID' CHECK (status IN ('DRAFT', 'PAID', 'CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, expense_number)
);

CREATE INDEX IF NOT EXISTS idx_expenses_company_date ON expenses(company_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(company_id, category_id);

-- 6. Stock Movements (traceable inventory ledger)
CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  movement_number text NOT NULL,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  product_name text NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('OPENING_STOCK', 'PURCHASE_RECEIPT', 'SALES_ISSUE', 'ADJUSTMENT', 'RETURN')),
  quantity numeric(12,2) NOT NULL,
  unit_cost numeric(15,2) DEFAULT 0.00,
  reference_type text,
  reference_id text,
  notes text,
  created_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, movement_number)
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(company_id, product_id, created_at DESC);

-- 7. Seed Initial Data for AK Millet Snacks
DO $$
DECLARE
  v_akm_id uuid := '11111111-1111-1111-1111-111111111111';
  v_rent_cat_id uuid;
  v_raw_cat_id uuid;
  v_millet_prod_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM companies WHERE id = v_akm_id) THEN
    -- Seed expense categories
    INSERT INTO expense_categories (company_id, name, description, is_tax_deductible)
    VALUES
      (v_akm_id, 'Rent & Facility', 'Factory shed and office rental', true),
      (v_akm_id, 'Raw Materials & Grains', 'Organic millets, spices and oil procurement', true),
      (v_akm_id, 'Packaging & Logistics', 'Corrugated boxes, pouches and freight transport', true),
      (v_akm_id, 'Utilities & Electricity', 'Factory 3-phase power and water charges', true),
      (v_akm_id, 'Marketing & Branding', 'Trade show exhibitions and packaging designs', true)
    ON CONFLICT (company_id, name) DO NOTHING;

    -- Seed an initial expense
    SELECT id INTO v_rent_cat_id FROM expense_categories WHERE company_id = v_akm_id AND name = 'Rent & Facility' LIMIT 1;
    IF v_rent_cat_id IS NOT NULL THEN
      INSERT INTO expenses (
        company_id, expense_number, category_id, category_name, vendor_name,
        amount, tax_amount, total_amount, payment_method, reference_number,
        expense_date, notes, status
      ) VALUES (
        v_akm_id, 'EXP-202610-0001', v_rent_cat_id, 'Rent & Facility', 'Madurai Industrial Estates',
        25000.00, 4500.00, 29500.00, 'BANK_TRANSFER', 'NEFT-MIE-OCT26',
        CURRENT_DATE, 'Monthly factory lease for Phase 2 processing unit', 'PAID'
      ) ON CONFLICT (company_id, expense_number) DO NOTHING;
    END IF;

    -- Seed initial stock movement for Foxtail Millet Snack Pack
    SELECT id INTO v_millet_prod_id FROM products WHERE company_id = v_akm_id LIMIT 1;
    IF v_millet_prod_id IS NOT NULL THEN
      INSERT INTO stock_movements (
        company_id, movement_number, product_id, product_name,
        movement_type, quantity, unit_cost, reference_type, notes
      ) VALUES (
        v_akm_id, 'STK-202610-0001', v_millet_prod_id, 'Organic Foxtail Millet Snacks (200g)',
        'OPENING_STOCK', 500.00, 75.00, 'OPENING_BALANCE', 'Initial verified warehouse physical stock count'
      ) ON CONFLICT (company_id, movement_number) DO NOTHING;
    END IF;
  END IF;
END $$;
