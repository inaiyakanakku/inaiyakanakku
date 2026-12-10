-- V057: Usage Threshold Notifications (80/90/95/100%) & Custom Record Reminders

ALTER TABLE in_app_notifications
  DROP CONSTRAINT IF EXISTS in_app_notifications_category_check;

ALTER TABLE in_app_notifications
  ADD CONSTRAINT in_app_notifications_category_check
  CHECK (category IN ('SYSTEM', 'INVOICE', 'PAYMENT', 'TASK', 'WORKFLOW', 'REMINDER', 'USAGE_ALERT'));

ALTER TABLE in_app_notifications ADD COLUMN IF NOT EXISTS event_key text;
ALTER TABLE in_app_notifications ADD COLUMN IF NOT EXISTS action_url text;
ALTER TABLE in_app_notifications ADD COLUMN IF NOT EXISTS source_type text;
ALTER TABLE in_app_notifications ADD COLUMN IF NOT EXISTS source_id text;
ALTER TABLE in_app_notifications ADD COLUMN IF NOT EXISTS reminder_id uuid;
ALTER TABLE in_app_notifications ADD COLUMN IF NOT EXISTS metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_company_event_key
  ON in_app_notifications(company_id, event_key)
  WHERE event_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS record_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  source_type text NOT NULL DEFAULT 'GENERAL',
  source_id text,
  module_id text,
  record_label text,
  title text NOT NULL,
  message_template text NOT NULL,
  rendered_message text NOT NULL,
  remind_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'TRIGGERED', 'COMPLETED', 'DISMISSED')),
  notified_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_record_reminders_company_source
  ON record_reminders(company_id, source_type, source_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_record_reminders_company_due
  ON record_reminders(company_id, status, remind_at ASC);
