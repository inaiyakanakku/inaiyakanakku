-- Phase 1: Seed Initial System Metadata, Permissions Catalog, Roles and Initial Tenant

-- 1. Permissions Catalog
INSERT INTO permissions (permission_key, module, description) VALUES
  ('company:view', 'company', 'View company profile and settings'),
  ('company:manage', 'company', 'Manage company profile, settings and preferences'),
  ('users:view', 'users', 'View users and memberships'),
  ('users:manage', 'users', 'Invite, deactivate and manage user memberships'),
  ('roles:manage', 'roles', 'Manage roles and role permission assignments'),
  ('audit:view', 'audit', 'View security and compliance audit logs'),
  ('modules:view', 'modules', 'View module catalog and custom modules'),
  ('customers:view', 'customers', 'View customer records'),
  ('customers:manage', 'customers', 'Create and edit customers'),
  ('vendors:view', 'vendors', 'View vendor records'),
  ('vendors:manage', 'vendors', 'Create and edit vendors'),
  ('products:view', 'products', 'View catalog products and pricing'),
  ('products:manage', 'products', 'Create and edit products and pricing profiles'),
  ('invoices:view', 'invoices', 'View quotations and invoices'),
  ('invoices:issue', 'invoices', 'Create and issue sales invoices'),
  ('invoices:cancel', 'invoices', 'Cancel issued invoices'),
  ('payments:view', 'payments', 'View payment ledger and receipts'),
  ('payments:record', 'payments', 'Record settlements, allocations and refunds'),
  ('tasks:view', 'tasks', 'View assigned and company tasks'),
  ('tasks:manage', 'tasks', 'Create, assign and complete tasks'),
  ('workflows:manage', 'workflows', 'Configure and trigger automated workflows'),
  ('reports:view', 'reports', 'View financial, sales and operational reports')
ON CONFLICT (permission_key) DO NOTHING;

-- 2. System Default Roles (where company_id IS NULL)
INSERT INTO roles (id, company_id, role_name, description, is_system) VALUES
  ('00000000-0000-0000-0000-000000000001', NULL, 'Owner', 'Full control over company settings, users, billing and all operations', true),
  ('00000000-0000-0000-0000-000000000002', NULL, 'Administrator', 'Manage company operations, users, modules and reports', true),
  ('00000000-0000-0000-0000-000000000003', NULL, 'Billing', 'Issue invoices, record payments, and manage customers', true),
  ('00000000-0000-0000-0000-000000000004', NULL, 'Accountant', 'View financial records, ledgers, tax breakdowns and reports', true),
  ('00000000-0000-0000-0000-000000000005', NULL, 'Sales', 'Manage customers, view products and create draft quotations/invoices', true),
  ('00000000-0000-0000-0000-000000000006', NULL, 'Operations', 'Maintain inventory, tasks, vendors and catalog items', true),
  ('00000000-0000-0000-0000-000000000007', NULL, 'Read-only', 'View-only access to company records without mutation permissions', true)
ON CONFLICT (role_name) WHERE company_id IS NULL DO NOTHING;

-- 3. Assign all permissions to Owner and Administrator roles
INSERT INTO role_permissions (role_id, permission_key)
SELECT '00000000-0000-0000-0000-000000000001', permission_key FROM permissions
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_key)
SELECT '00000000-0000-0000-0000-000000000002', permission_key FROM permissions
WHERE permission_key NOT IN ('company:manage')
ON CONFLICT DO NOTHING;

-- 4. Assign Billing role permissions
INSERT INTO role_permissions (role_id, permission_key) VALUES
  ('00000000-0000-0000-0000-000000000003', 'customers:view'),
  ('00000000-0000-0000-0000-000000000003', 'customers:manage'),
  ('00000000-0000-0000-0000-000000000003', 'products:view'),
  ('00000000-0000-0000-0000-000000000003', 'invoices:view'),
  ('00000000-0000-0000-0000-000000000003', 'invoices:issue'),
  ('00000000-0000-0000-0000-000000000003', 'payments:view'),
  ('00000000-0000-0000-0000-000000000003', 'payments:record'),
  ('00000000-0000-0000-0000-000000000003', 'reports:view')
ON CONFLICT DO NOTHING;

-- 5. Seed Module Registry
INSERT INTO module_registry (module_key, display_name, description, icon, is_system, status, display_order) VALUES
  ('dashboard', 'Dashboard', 'Real-time overview of KPIs, revenue, activity and tasks', 'layout-dashboard', true, 'ACTIVE', 1),
  ('invoices', 'Billing & Invoices', 'Counter billing, sales quotations, and tax invoices', 'receipt', true, 'ACTIVE', 2),
  ('customers', 'Customers', 'Directory of retail and wholesale customers', 'users', true, 'ACTIVE', 3),
  ('products', 'Products & Pricing', 'Catalog, measurement units, price profiles and presets', 'package', true, 'ACTIVE', 4),
  ('payments', 'Payments & Ledger', 'Collections, QR/UPI settlements, bank accounts and receipts', 'credit-card', true, 'ACTIVE', 5),
  ('tasks', 'Tasks & Activities', 'Action items, reminders and scheduled activities', 'check-square', true, 'ACTIVE', 6),
  ('custom_modules', 'Module Builder', 'Administrator custom tables, fields and relationships', 'puzzle', true, 'ACTIVE', 7),
  ('reports', 'Reports & Compliance', 'GST summaries, sales breakdown, aging and tax exports', 'bar-chart-3', true, 'ACTIVE', 8),
  ('settings', 'Company Settings', 'Profile, branding, roles, sequence numbering and preferences', 'settings', true, 'ACTIVE', 9)
ON CONFLICT (module_key) DO NOTHING;

-- 6. Initial Seed Company (AK Millet Snacks demo profile)
INSERT INTO companies (id, legal_name, display_name, country_code, timezone, base_currency, status) VALUES
  ('11111111-1111-1111-1111-111111111111', 'AK Millet Snacks Private Limited', 'AK Millet Snacks', 'IN', 'Asia/Kolkata', 'INR', 'ACTIVE'),
  ('22222222-2222-2222-2222-222222222222', 'Zenith Logistics Enterprises', 'Zenith Logistics', 'IN', 'Asia/Kolkata', 'INR', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 7. Initial Seed User (admin@akmillets.com with password 'Password123!')
-- Password hash generated using bcrypt for 'Password123!'
INSERT INTO users (id, email_normalized, display_name, password_hash, status) VALUES
  ('33333333-3333-3333-3333-333333333333', 'admin@akmillets.com', 'Sundar (Owner)', '$2a$10$7Z25fD1rVb6b3MkWXv2Bge0Q2r8Kk1c7iB3P2uO1cZ3rO1uQ1cZ3r', 'ACTIVE'),
  ('44444444-4444-4444-4444-444444444444', 'staff@akmillets.com', 'Counter Billing Staff', '$2a$10$7Z25fD1rVb6b3MkWXv2Bge0Q2r8Kk1c7iB3P2uO1cZ3rO1uQ1cZ3r', 'ACTIVE'),
  ('55555555-5555-5555-5555-555555555555', 'zenith.admin@zenith.com', 'Zenith Administrator', '$2a$10$7Z25fD1rVb6b3MkWXv2Bge0Q2r8Kk1c7iB3P2uO1cZ3rO1uQ1cZ3r', 'ACTIVE')
ON CONFLICT (email_normalized) DO NOTHING;

-- 8. Company Memberships
INSERT INTO company_memberships (company_id, user_id, status) VALUES
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'ACTIVE'),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', 'ACTIVE'),
  ('22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', 'ACTIVE')
ON CONFLICT (company_id, user_id) DO NOTHING;

-- 9. Role Assignments
INSERT INTO user_role_assignments (company_id, user_id, role_id) VALUES
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000001'),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', '00000000-0000-0000-0000-000000000003'),
  ('22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', '00000000-0000-0000-0000-000000000001')
ON CONFLICT (company_id, user_id, role_id) DO NOTHING;
