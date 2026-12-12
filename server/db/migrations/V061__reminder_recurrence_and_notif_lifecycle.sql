-- V061: Recurring Reminders (Daily/Weekly/Monthly/Yearly) & 7-Day Notification Retention

ALTER TABLE record_reminders
  ADD COLUMN IF NOT EXISTS recurrence_rule text NOT NULL DEFAULT 'NONE';

ALTER TABLE record_reminders
  DROP CONSTRAINT IF EXISTS record_reminders_recurrence_rule_check;

ALTER TABLE record_reminders
  ADD CONSTRAINT record_reminders_recurrence_rule_check
  CHECK (recurrence_rule IN ('NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'));

ALTER TABLE record_reminders
  ADD COLUMN IF NOT EXISTS occurrence_count integer NOT NULL DEFAULT 0;

ALTER TABLE in_app_notifications
  ADD COLUMN IF NOT EXISTS notified_at timestamptz;

UPDATE in_app_notifications
SET notified_at = COALESCE(created_at, now())
WHERE notified_at IS NULL;

ALTER TABLE in_app_notifications
  ALTER COLUMN notified_at SET DEFAULT now();

ALTER TABLE in_app_notifications
  ALTER COLUMN notified_at SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_notified_at
  ON in_app_notifications(notified_at ASC);
