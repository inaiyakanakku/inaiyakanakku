-- V013__phase10_reporting_gst_and_operations.sql
-- Phase 10: Reconciled Reporting, GST Outputs, Data Imports/Exports, and Production Operations

-- 1. Report Definitions
CREATE TABLE IF NOT EXISTS report_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    report_key VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL DEFAULT 'SALES' CHECK (category IN ('SALES', 'COLLECTIONS', 'TAX_GST', 'INVENTORY', 'OPERATIONS', 'CUSTOM')),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_system BOOLEAN NOT NULL DEFAULT false,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT report_definitions_company_key_unique UNIQUE (company_id, report_key)
);

CREATE INDEX IF NOT EXISTS idx_report_definitions_company ON report_definitions(company_id, category);

-- 2. Report Execution Runs
CREATE TABLE IF NOT EXISTS report_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    report_definition_id UUID REFERENCES report_definitions(id) ON DELETE SET NULL,
    report_key VARCHAR(100) NOT NULL,
    run_number VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'FAILED', 'RUNNING')),
    filters_applied JSONB NOT NULL DEFAULT '{}'::jsonb,
    summary_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    row_count INTEGER NOT NULL DEFAULT 0,
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_report_runs_company ON report_runs(company_id, generated_at DESC);

-- 3. Data Import Jobs (with Dry-run support)
CREATE TABLE IF NOT EXISTS import_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    job_number VARCHAR(100) NOT NULL,
    target_entity VARCHAR(50) NOT NULL CHECK (target_entity IN ('CUSTOMERS', 'PRODUCTS', 'VENDORS', 'INVOICES')),
    file_name VARCHAR(255) NOT NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    processed_rows INTEGER NOT NULL DEFAULT 0,
    success_rows INTEGER NOT NULL DEFAULT 0,
    error_rows INTEGER NOT NULL DEFAULT 0,
    dry_run BOOLEAN NOT NULL DEFAULT false,
    status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'ROLLED_BACK')),
    errors JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_company ON import_jobs(company_id, created_at DESC);

-- 4. Data Export Jobs
CREATE TABLE IF NOT EXISTS export_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    job_number VARCHAR(100) NOT NULL,
    export_type VARCHAR(100) NOT NULL,
    filters JSONB NOT NULL DEFAULT '{}'::jsonb,
    format VARCHAR(20) NOT NULL DEFAULT 'JSON' CHECK (format IN ('JSON', 'CSV', 'EXCEL')),
    status VARCHAR(50) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
    download_url TEXT,
    row_count INTEGER NOT NULL DEFAULT 0,
    file_data TEXT,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_export_jobs_company ON export_jobs(company_id, created_at DESC);

-- 5. System Backup & Integrity Logs
CREATE TABLE IF NOT EXISTS system_backup_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    backup_number VARCHAR(100) NOT NULL,
    backup_type VARCHAR(50) NOT NULL DEFAULT 'MANUAL' CHECK (backup_type IN ('MANUAL', 'AUTOMATED', 'SCHEDULED')),
    status VARCHAR(50) NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAILED')),
    table_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
    integrity_hash VARCHAR(100) NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_backup_logs_company ON system_backup_logs(company_id, created_at DESC);

-- Seed System Report Definitions for all companies
INSERT INTO report_definitions (company_id, report_key, name, description, category, config, is_system)
SELECT 
    c.id,
    'SALES_REGISTER_DETAILED',
    'Detailed Sales Register',
    'Comprehensive invoice sales audit excluding cancelled bills, with rate-wise CGST/SGST/IGST breakdown and customer details.',
    'SALES',
    '{"groupBy": "day", "includeCancelled": false, "showTaxes": true}'::jsonb,
    true
FROM companies c
ON CONFLICT (company_id, report_key) DO NOTHING;

INSERT INTO report_definitions (company_id, report_key, name, description, category, config, is_system)
SELECT 
    c.id,
    'GST_GSTR1_SUMMARY',
    'GSTR-1 Monthly Return Summary',
    'B2B (with GSTIN) vs B2C taxable invoices, credit notes, and tax rate buckets ready for GST return reconciliation.',
    'TAX_GST',
    '{"b2bThreshold": 0, "splitTaxRates": true}'::jsonb,
    true
FROM companies c
ON CONFLICT (company_id, report_key) DO NOTHING;

INSERT INTO report_definitions (company_id, report_key, name, description, category, config, is_system)
SELECT 
    c.id,
    'GST_HSN_SUMMARY',
    'HSN/SAC Code Summary',
    'Itemized summary by HSN/SAC code with total quantity, unit of measurement, taxable value, and tax distribution.',
    'TAX_GST',
    '{"groupBy": "hsn_code"}'::jsonb,
    true
FROM companies c
ON CONFLICT (company_id, report_key) DO NOTHING;

INSERT INTO report_definitions (company_id, report_key, name, description, category, config, is_system)
SELECT 
    c.id,
    'COLLECTIONS_RECONCILIATION',
    'Collections & Bank Reconciliation',
    'Cash inflows by payment method and bank account, reconciled against invoice settlements and unallocated customer credits.',
    'COLLECTIONS',
    '{"includeUnallocated": true}'::jsonb,
    true
FROM companies c
ON CONFLICT (company_id, report_key) DO NOTHING;

INSERT INTO report_definitions (company_id, report_key, name, description, category, config, is_system)
SELECT 
    c.id,
    'INVENTORY_VALUATION',
    'Inventory Valuation & Reorder Status',
    'Current on-hand stock valuation, moving stock audit, and low-stock reorder warnings across all product lines.',
    'INVENTORY',
    '{"lowStockThreshold": 20}'::jsonb,
    true
FROM companies c
ON CONFLICT (company_id, report_key) DO NOTHING;
