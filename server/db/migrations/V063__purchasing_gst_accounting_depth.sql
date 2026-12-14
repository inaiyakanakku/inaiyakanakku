-- V063: Purchasing (Multi-Line Purchase Bills & Vendor Payables), Double-Entry General Ledger,
-- Input Tax Credit (GSTR-2B/3B) & GST E-Invoice (IRN / QR) / E-Way Bill Compliance Metadata

-- 1. Extend Chart of Accounts with optional system_role for automatic double-entry posting
ALTER TABLE accounts
  ADD COLUMN IF NOT EXISTS system_role text;

CREATE INDEX IF NOT EXISTS idx_accounts_system_role
  ON accounts(company_id, system_role)
  WHERE system_role IS NOT NULL AND deleted_at IS NULL;

-- 2. Extend invoices with GST E-Invoice (IRN / Ack / QR) and E-Way Bill metadata
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS irn text,
  ADD COLUMN IF NOT EXISTS ack_no text,
  ADD COLUMN IF NOT EXISTS ack_date timestamptz,
  ADD COLUMN IF NOT EXISTS einvoice_qr_data text,
  ADD COLUMN IF NOT EXISTS einvoice_status text NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS eway_bill_no text,
  ADD COLUMN IF NOT EXISTS eway_bill_valid_till date,
  ADD COLUMN IF NOT EXISTS transporter_name text,
  ADD COLUMN IF NOT EXISTS vehicle_no text;

-- 3. Multi-Line Purchase Bills (Vendor Invoices & Stock Inward / Input Tax Credit)
CREATE TABLE IF NOT EXISTS purchase_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  bill_number text NOT NULL,
  vendor_invoice_number text,
  vendor_id uuid REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name text NOT NULL,
  vendor_gstin text,
  bill_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  place_of_supply text,
  status text NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('DRAFT', 'OPEN', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED')),
  is_itc_eligible boolean NOT NULL DEFAULT true,
  reverse_charge boolean NOT NULL DEFAULT false,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
  cgst_total numeric(15,2) NOT NULL DEFAULT 0.00,
  sgst_total numeric(15,2) NOT NULL DEFAULT 0.00,
  igst_total numeric(15,2) NOT NULL DEFAULT 0.00,
  tax_total numeric(15,2) NOT NULL DEFAULT 0.00,
  round_off numeric(10,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(15,2) NOT NULL DEFAULT 0.00,
  amount_paid numeric(15,2) NOT NULL DEFAULT 0.00,
  balance_due numeric(15,2) NOT NULL DEFAULT 0.00,
  stock_synced boolean NOT NULL DEFAULT false,
  attachment_url text,
  notes text,
  created_by_user_id uuid,
  deleted_at timestamptz,
  deleted_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, bill_number)
);

CREATE INDEX IF NOT EXISTS idx_purchase_bills_company_date
  ON purchase_bills(company_id, bill_date DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_bills_vendor
  ON purchase_bills(company_id, vendor_id)
  WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_purchase_bills_status
  ON purchase_bills(company_id, status)
  WHERE deleted_at IS NULL;

-- 4. Vendor Payments & Bill Settlement Allocations
CREATE TABLE IF NOT EXISTS vendor_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  payment_number text NOT NULL,
  vendor_id uuid REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name text NOT NULL,
  payment_account_id uuid REFERENCES accounts(id) ON DELETE SET NULL,
  payment_account_name text,
  amount numeric(15,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'BANK_TRANSFER'
    CHECK (payment_method IN ('CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER')),
  reference_number text,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  status text NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'VOID')),
  created_by_user_id uuid,
  deleted_at timestamptz,
  deleted_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, payment_number)
);

CREATE INDEX IF NOT EXISTS idx_vendor_payments_company_date
  ON vendor_payments(company_id, payment_date DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS vendor_payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  vendor_payment_id uuid NOT NULL REFERENCES vendor_payments(id) ON DELETE CASCADE,
  purchase_bill_id uuid NOT NULL REFERENCES purchase_bills(id) ON DELETE CASCADE,
  allocated_amount numeric(15,2) NOT NULL CHECK (allocated_amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_pay_alloc_bill
  ON vendor_payment_allocations(company_id, purchase_bill_id);

-- 5. Double-Entry General Ledger (Journal Entries & Balanced Debit/Credit Lines)
CREATE TABLE IF NOT EXISTS journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entry_number text NOT NULL,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  source_type text NOT NULL DEFAULT 'MANUAL'
    CHECK (source_type IN ('MANUAL', 'INVOICE', 'PAYMENT', 'PURCHASE_BILL', 'VENDOR_PAYMENT', 'EXPENSE', 'CREDIT_NOTE')),
  source_id text,
  description text NOT NULL DEFAULT '',
  total_debit numeric(15,2) NOT NULL DEFAULT 0.00,
  total_credit numeric(15,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED', 'REVERSED')),
  created_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, entry_number)
);

CREATE INDEX IF NOT EXISTS idx_journal_entries_company_date
  ON journal_entries(company_id, entry_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  journal_entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  account_code text NOT NULL,
  account_name text NOT NULL,
  debit numeric(15,2) NOT NULL DEFAULT 0.00 CHECK (debit >= 0),
  credit numeric(15,2) NOT NULL DEFAULT 0.00 CHECK (credit >= 0),
  memo text
);

CREATE INDEX IF NOT EXISTS idx_journal_lines_entry
  ON journal_lines(journal_entry_id);
CREATE INDEX IF NOT EXISTS idx_journal_lines_account
  ON journal_lines(company_id, account_id);
