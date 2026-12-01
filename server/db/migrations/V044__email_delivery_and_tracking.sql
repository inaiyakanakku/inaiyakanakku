-- V044: Real Email Delivery, Open/Click Tracking, and Hard/Soft Bounce Analytics

-- 1. Expand message_dispatches status check to include OPENED, CLICKED, SOFT_BOUNCED, HARD_BOUNCED, BOUNCED
ALTER TABLE message_dispatches DROP CONSTRAINT IF EXISTS message_dispatches_status_check;
ALTER TABLE message_dispatches
  ADD CONSTRAINT message_dispatches_status_check
  CHECK (status IN (
    'QUEUED', 'SENT', 'DELIVERED', 'OPENED', 'CLICKED', 'READ',
    'SOFT_BOUNCED', 'HARD_BOUNCED', 'BOUNCED', 'FAILED'
  ));

-- 2. Add delivery, engagement, and bounce tracking columns to message_dispatches
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS from_email text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS body_html text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS tracking_token text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS open_count integer NOT NULL DEFAULT 0;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS click_count integer NOT NULL DEFAULT 0;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS sent_at timestamptz;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS delivered_at timestamptz;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS first_opened_at timestamptz;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS last_opened_at timestamptz;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS first_clicked_at timestamptz;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS last_clicked_at timestamptz;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS last_clicked_url text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS bounce_type text CHECK (bounce_type IS NULL OR bounce_type IN ('SOFT', 'HARD'));
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS bounce_reason text;
ALTER TABLE message_dispatches ADD COLUMN IF NOT EXISTS bounced_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_dispatches_tracking_token
  ON message_dispatches(tracking_token)
  WHERE tracking_token IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dispatches_provider_msg_id
  ON message_dispatches(provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_dispatches_company_status
  ON message_dispatches(company_id, status);

-- 3. Granular per-event log for Opens, Clicks, Bounces, Delivery & Failures
CREATE TABLE IF NOT EXISTS email_tracking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  dispatch_id uuid NOT NULL REFERENCES message_dispatches(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN (
    'QUEUED', 'SENT', 'DELIVERED', 'OPENED', 'CLICKED',
    'SOFT_BOUNCED', 'HARD_BOUNCED', 'FAILED', 'COMPLAINED', 'UNSUBSCRIBED'
  )),
  provider text,
  target_url text,
  bounce_type text CHECK (bounce_type IS NULL OR bounce_type IN ('SOFT', 'HARD')),
  reason text,
  ip_address text,
  user_agent text,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_events_dispatch
  ON email_tracking_events(dispatch_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_events_company_type
  ON email_tracking_events(company_id, event_type, occurred_at DESC);
