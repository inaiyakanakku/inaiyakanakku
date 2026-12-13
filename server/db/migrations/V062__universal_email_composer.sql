-- V062: Universal Email Compose Component — context-aware templates, drafts, attachments metadata & scheduled sends

-- 1. Context scoping on communication_templates
ALTER TABLE communication_templates
  ADD COLUMN IF NOT EXISTS module_api_name text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

UPDATE communication_templates
SET module_api_name = 'invoices'
WHERE template_key IN ('INVOICE_DISPATCH_EMAIL', 'OVERDUE_PAYMENT_REMINDER')
  AND module_api_name = 'general';

UPDATE communication_templates
SET module_api_name = 'payments'
WHERE template_key = 'PAYMENT_RECEIPT_WHATSAPP'
  AND module_api_name = 'general';

CREATE INDEX IF NOT EXISTS idx_comm_templates_company_module
  ON communication_templates(company_id, channel, module_api_name);

-- 2. Extend message_dispatches for multi-recipient, R2 attachment metadata, scheduled_at, & template snapshot audit
ALTER TABLE message_dispatches
  ADD COLUMN IF NOT EXISTS to_emails text,
  ADD COLUMN IF NOT EXISTS scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS attachments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS template_id text,
  ADD COLUMN IF NOT EXISTS template_source text,
  ADD COLUMN IF NOT EXISTS resolved_snapshot jsonb DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS draft_id uuid DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_dispatches_scheduled_queue
  ON message_dispatches(company_id, status, scheduled_at)
  WHERE status = 'QUEUED';

-- 3. Persistent email drafts table (metadata + sanitized HTML + R2 attachment URLs; zero binary blobs)
CREATE TABLE IF NOT EXISTS email_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  from_email text,
  to_emails jsonb NOT NULL DEFAULT '[]'::jsonb,
  cc_emails jsonb NOT NULL DEFAULT '[]'::jsonb,
  bcc_emails jsonb NOT NULL DEFAULT '[]'::jsonb,
  subject text NOT NULL DEFAULT '',
  body_html text NOT NULL DEFAULT '',
  body_text text NOT NULL DEFAULT '',
  source_type text,
  source_id text,
  module_api_name text,
  record_label text,
  template_id text,
  template_key text,
  template_source text,
  in_reply_to text,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  scheduled_at timestamptz,
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SCHEDULED', 'SENT', 'DISCARDED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_drafts_company_user_status
  ON email_drafts(company_id, user_id, status, updated_at DESC);

-- 4. Seed the Invoice Follow-up demonstration template on existing companies
INSERT INTO communication_templates (
  company_id, template_key, channel, module_api_name, name, description, subject, body_content, variables, is_system
)
SELECT
  c.id,
  'INVOICE_FOLLOW_UP',
  'EMAIL',
  'invoices',
  'Invoice Follow-up',
  'Friendly payment reminder with Invoice & Customer merge fields and View Invoice & Pay button.',
  'Friendly Reminder: Invoice ${Invoice.invoice_number} – Payment Due',
  '<p>Dear ${Customer.customer_name},</p><p>We hope you are doing well.</p><p>This is a friendly reminder that invoice <strong>${Invoice.invoice_number}</strong>, amounting to <strong>${Invoice.total_amount}</strong>, is due on <strong>${Invoice.due_date}</strong>.</p><p>You can review the invoice and complete your payment using the link below.</p><p style="margin:20px 0;"><a href="${Invoice.payment_url}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-weight:600;font-size:14px;padding:10px 20px;border-radius:8px;text-decoration:none;">View Invoice &amp; Pay</a></p><p>If you have already completed the payment, please disregard this reminder.</p><p>If you have any questions or need assistance, feel free to contact us.</p><p>Thank you for your business!</p><p>Best regards,<br/><strong>${Company.company_name}</strong><br/>${Company.email}<br/>${Company.phone}</p>',
  '["Customer.customer_name","Invoice.invoice_number","Invoice.total_amount","Invoice.due_date","Invoice.payment_url","Company.company_name","Company.email","Company.phone"]'::jsonb,
  true
FROM companies c
ON CONFLICT (company_id, template_key) DO UPDATE
SET module_api_name = COALESCE(NULLIF(communication_templates.module_api_name, 'general'), 'invoices');
