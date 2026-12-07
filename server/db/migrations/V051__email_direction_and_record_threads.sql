-- V051: Email Direction (Sent/Received), CC/Reply Threading & Record Correlation Indexes

ALTER TABLE message_dispatches DROP CONSTRAINT IF EXISTS message_dispatches_status_check;
ALTER TABLE message_dispatches
  ADD CONSTRAINT message_dispatches_status_check
  CHECK (status IN (
    'QUEUED', 'SENT', 'DELIVERED', 'OPENED', 'CLICKED', 'READ',
    'RECEIVED', 'SOFT_BOUNCED', 'HARD_BOUNCED', 'BOUNCED', 'FAILED'
  ));

ALTER TABLE message_dispatches
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'OUTBOUND';

ALTER TABLE message_dispatches DROP CONSTRAINT IF EXISTS message_dispatches_direction_check;
ALTER TABLE message_dispatches
  ADD CONSTRAINT message_dispatches_direction_check
  CHECK (direction IN ('OUTBOUND', 'INBOUND'));

ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS sender_email text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS sender_name text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES customers(id) ON DELETE SET NULL;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS cc_emails text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS bcc_emails text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS in_reply_to text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS received_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_dispatches_source_lookup
  ON message_dispatches(company_id, source_type, source_id, created_at DESC)
  WHERE source_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dispatches_customer_lookup
  ON message_dispatches(company_id, customer_id, created_at DESC)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dispatches_company_direction
  ON message_dispatches(company_id, channel, direction, created_at DESC);

ALTER TABLE email_tracking_events DROP CONSTRAINT IF EXISTS email_tracking_events_event_type_check;
ALTER TABLE email_tracking_events
  ADD CONSTRAINT email_tracking_events_event_type_check
  CHECK (event_type IN (
    'QUEUED', 'SENT', 'DELIVERED', 'OPENED', 'CLICKED', 'RECEIVED',
    'SOFT_BOUNCED', 'HARD_BOUNCED', 'FAILED', 'COMPLAINED', 'UNSUBSCRIBED'
  ));
