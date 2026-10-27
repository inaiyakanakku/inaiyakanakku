-- V012: Phase 9 — Communications Framework, In-App Notifications, Workflow Automation Engine & Public Forms

-- 1. Communication Templates (Pre-configured Email & WhatsApp Templates)
CREATE TABLE IF NOT EXISTS communication_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  template_key text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('EMAIL', 'WHATSAPP', 'IN_APP')),
  name text NOT NULL,
  subject text,
  body_content text NOT NULL,
  variables jsonb DEFAULT '[]'::jsonb,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, template_key)
);

-- 2. Message Dispatches (Traceable log of all outbound Email, WhatsApp, and In-App messages)
CREATE TABLE IF NOT EXISTS message_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dispatch_number text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('EMAIL', 'WHATSAPP', 'IN_APP')),
  recipient text NOT NULL,
  recipient_name text,
  subject text,
  body_text text NOT NULL,
  template_key text,
  source_type text, -- e.g. 'INVOICE', 'QUOTATION', 'PAYMENT', 'WORKFLOW'
  source_id text,
  status text NOT NULL DEFAULT 'DELIVERED' CHECK (status IN ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED')),
  provider_message_id text,
  idempotency_key text,
  error_details text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, dispatch_number)
);

CREATE INDEX IF NOT EXISTS idx_dispatches_company_date ON message_dispatches(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispatches_idempotency ON message_dispatches(company_id, idempotency_key);

-- 3. In-App Notifications
CREATE TABLE IF NOT EXISTS in_app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  category text NOT NULL DEFAULT 'SYSTEM' CHECK (category IN ('SYSTEM', 'INVOICE', 'PAYMENT', 'TASK', 'WORKFLOW')),
  link_url text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON in_app_notifications(company_id, user_id, is_read);

-- 4. Workflow Definitions (Event-Driven & Scheduled Automations)
CREATE TABLE IF NOT EXISTS workflow_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  trigger_type text NOT NULL CHECK (trigger_type IN ('RECORD_CREATED', 'STATUS_CHANGED', 'SCHEDULED', 'FORM_SUBMITTED')),
  trigger_module text, -- e.g. 'invoices', 'payments', 'customers', 'orders', 'tasks'
  schedule_cron text,  -- e.g. '0 9 * * *' for daily 9am
  conditions jsonb DEFAULT '[]'::jsonb, -- Array of { field, operator, value }
  actions jsonb NOT NULL DEFAULT '[]'::jsonb,    -- Array of { actionType, config }
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

CREATE INDEX IF NOT EXISTS idx_workflows_company_active ON workflow_definitions(company_id, is_active);

-- 5. Workflow Executions (Audit and runtime execution tracking)
CREATE TABLE IF NOT EXISTS workflow_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  workflow_id uuid NOT NULL REFERENCES workflow_definitions(id) ON DELETE CASCADE,
  execution_number text NOT NULL,
  trigger_event text NOT NULL,
  source_record_id text,
  source_record_summary text,
  status text NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED')),
  deduplication_key text,
  actions_executed jsonb DEFAULT '[]'::jsonb,
  error_message text,
  executed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, execution_number)
);

CREATE INDEX IF NOT EXISTS idx_workflow_executions ON workflow_executions(company_id, workflow_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_workflow_dedup ON workflow_executions(company_id, deduplication_key);

-- 6. Public Forms (Public Customer Inquiries / Lead Intake)
CREATE TABLE IF NOT EXISTS public_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  form_key text NOT NULL,
  title text NOT NULL,
  description text,
  target_module text NOT NULL DEFAULT 'customers',
  fields_schema jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  submissions_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, form_key)
);

-- 7. Seed Initial Templates & Workflow for AK Millet Snacks
DO $$
DECLARE
  v_akm_id uuid := '11111111-1111-1111-1111-111111111111';
BEGIN
  IF EXISTS (SELECT 1 FROM companies WHERE id = v_akm_id) THEN
    -- Seed default communication templates
    INSERT INTO communication_templates (company_id, template_key, channel, name, subject, body_content, variables, is_system)
    VALUES
      (v_akm_id, 'INVOICE_DISPATCH_EMAIL', 'EMAIL', 'Sales Invoice Dispatch',
       'Invoice #{{invoice_number}} from AK Millet Snacks',
       '<p>Dear {{customer_name}},</p><p>Please find attached your invoice <strong>{{invoice_number}}</strong> for ₹{{grand_total}}.</p><p>Thank you for choosing AK Millet Snacks!</p>',
       '["customer_name", "invoice_number", "grand_total", "due_date"]'::jsonb, true),
      
      (v_akm_id, 'PAYMENT_RECEIPT_WHATSAPP', 'WHATSAPP', 'Payment Receipt Notification',
       NULL,
       'Namaste {{customer_name}}, we have received your payment of ₹{{amount}} (Receipt: {{payment_number}}). Thank you! - AK Millet Snacks',
       '["customer_name", "amount", "payment_number", "payment_method"]'::jsonb, true),

      (v_akm_id, 'OVERDUE_PAYMENT_REMINDER', 'EMAIL', 'Payment Reminder',
       'Reminder: Invoice #{{invoice_number}} is due for payment',
       '<p>Dear {{customer_name}},</p><p>This is a friendly reminder that invoice <strong>{{invoice_number}}</strong> with an outstanding balance of ₹{{balance_due}} was due on {{due_date}}.</p>',
       '["customer_name", "invoice_number", "balance_due", "due_date"]'::jsonb, true)
    ON CONFLICT (company_id, template_key) DO NOTHING;

    -- Seed an initial event-driven workflow:
    -- "High-Value Invoice Follow-up": When an invoice with grand_total > 5000 is created, auto-create a verification Task
    INSERT INTO workflow_definitions (
      company_id, name, description, trigger_type, trigger_module,
      conditions, actions, is_active, version
    ) VALUES (
      v_akm_id,
      'High-Value Invoice Follow-up',
      'Automatically creates a task for warehouse follow-up whenever a sales invoice exceeds ₹5,000.',
      'RECORD_CREATED',
      'invoices',
      '[{"field": "grand_total", "operator": "greater_than", "value": 5000}]'::jsonb,
      '[{"actionType": "CREATE_TASK", "config": {"title": "Verify High-Value Shipment for {{invoice_number}}", "priority": "HIGH", "dueInDays": 2}}, {"actionType": "SEND_NOTIFICATION", "config": {"title": "High Value Invoice Issued", "category": "INVOICE"}}]'::jsonb,
      true,
      1
    ) ON CONFLICT (company_id, name) DO NOTHING;

    -- Seed public lead intake form
    INSERT INTO public_forms (
      company_id, form_key, title, description, target_module, fields_schema, is_active
    ) VALUES (
      v_akm_id,
      'b2b-distributor-inquiry',
      'B2B Wholesale & Distributor Inquiry',
      'Apply to become a regional distributor or retail partner for AK Millet Snacks.',
      'customers',
      '[{"name": "displayName", "label": "Business / Store Name", "type": "text", "required": true}, {"name": "phone", "label": "Phone Number", "type": "phone", "required": true}, {"name": "email", "label": "Email Address", "type": "email", "required": false}, {"name": "notes", "label": "Expected Monthly Volume (kg)", "type": "textarea", "required": false}]'::jsonb,
      true
    ) ON CONFLICT (company_id, form_key) DO NOTHING;
  END IF;
END $$;
