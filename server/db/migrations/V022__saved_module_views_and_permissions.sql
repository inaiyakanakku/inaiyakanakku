-- V022: Saved Module Views & RBAC Visibility Permissions
-- Enables dynamic view creation per module based on field criteria.
-- Views support visibility permissions: 'PUBLIC', 'ADMIN_ONLY', 'SPECIFIC_ROLES', 'PRIVATE'
-- Sensitive and high-level records are restricted to Administrator access alone.

CREATE TABLE IF NOT EXISTS saved_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  entity_type text NOT NULL, -- 'INVOICES', 'QUOTATIONS', 'ORDERS', 'PAYMENTS', 'CUSTOMERS', 'PRODUCTS', 'EXPENSES', 'DELIVERY_CHALLANS'
  name text NOT NULL,
  description text,
  criteria jsonb NOT NULL DEFAULT '{"match":"AND","conditions":[]}'::jsonb,
  visible_columns jsonb,
  sort_field text,
  sort_direction text DEFAULT 'desc',
  visibility text NOT NULL DEFAULT 'PUBLIC' CHECK (visibility IN ('PUBLIC', 'ADMIN_ONLY', 'SPECIFIC_ROLES', 'PRIVATE')),
  allowed_roles jsonb DEFAULT '[]'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_saved_views_company_entity ON saved_views(company_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_saved_views_visibility ON saved_views(company_id, visibility);

-- Seed Initial Default and Admin-Only High-Level Views for the Primary Tenant
INSERT INTO saved_views (company_id, entity_type, name, description, criteria, visibility, is_default)
VALUES
  -- INVOICES
  (
    '11111111-1111-1111-1111-111111111111',
    'INVOICES',
    'All Invoices',
    'Default standard view showing all issued and draft invoices',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'INVOICES',
    'High-Value Deals (> ₹10,000)',
    'Executive view for high-value sales contracts. Visible to Administrators alone.',
    '{"match":"AND","conditions":[{"field":"total","operator":"greater_than","value":10000}]}'::jsonb,
    'ADMIN_ONLY',
    false
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'INVOICES',
    'Pending & Overdue',
    'Invoices requiring payment collection',
    '{"match":"OR","conditions":[{"field":"status","operator":"equals","value":"unpaid"},{"field":"status","operator":"equals","value":"overdue"},{"field":"status","operator":"equals","value":"partially_paid"}]}'::jsonb,
    'PUBLIC',
    false
  ),

  -- QUOTATIONS
  (
    '11111111-1111-1111-1111-111111111111',
    'QUOTATIONS',
    'All Quotations',
    'Standard view of all sales quotations and proposals',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'QUOTATIONS',
    'High-Value Proposals (> ₹25,000)',
    'Executive deals pipeline. Restricted to Administrator access alone.',
    '{"match":"AND","conditions":[{"field":"total","operator":"greater_than","value":25000}]}'::jsonb,
    'ADMIN_ONLY',
    false
  ),

  -- ORDERS
  (
    '11111111-1111-1111-1111-111111111111',
    'ORDERS',
    'All Orders',
    'Standard view of all purchase orders',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'ORDERS',
    'High-Volume Orders (> ₹20,000)',
    'Major inventory orders. Viewable by Admin alone.',
    '{"match":"AND","conditions":[{"field":"total","operator":"greater_than","value":20000}]}'::jsonb,
    'ADMIN_ONLY',
    false
  ),

  -- EXPENSES
  (
    '11111111-1111-1111-1111-111111111111',
    'EXPENSES',
    'All Expenses',
    'Complete operational expense ledger',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'EXPENSES',
    'Executive Outlays (> ₹10,000)',
    'High-level company expenditure. Confidential to Admin alone.',
    '{"match":"AND","conditions":[{"field":"amount","operator":"greater_than","value":10000}]}'::jsonb,
    'ADMIN_ONLY',
    false
  ),

  -- PAYMENTS
  (
    '11111111-1111-1111-1111-111111111111',
    'PAYMENTS',
    'All Payments',
    'Standard receipt and disbursement ledger',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  ),
  (
    '11111111-1111-1111-1111-111111111111',
    'PAYMENTS',
    'Large Settlements (> ₹15,000)',
    'Audited settlements restricted to Admin alone',
    '{"match":"AND","conditions":[{"field":"amount","operator":"greater_than","value":15000}]}'::jsonb,
    'ADMIN_ONLY',
    false
  ),

  -- CUSTOMERS
  (
    '11111111-1111-1111-1111-111111111111',
    'CUSTOMERS',
    'All Customers',
    'Complete client directory',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  ),

  -- PRODUCTS
  (
    '11111111-1111-1111-1111-111111111111',
    'PRODUCTS',
    'All Products',
    'Full inventory item and catalog list',
    '{"match":"AND","conditions":[]}'::jsonb,
    'PUBLIC',
    true
  )
ON CONFLICT DO NOTHING;
