-- V058: Scheduled Background Execution Log, Workflow Schedule Tracking & Email Reminder Option

CREATE TABLE IF NOT EXISTS scheduled_job_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name text NOT NULL,
  company_id uuid REFERENCES companies(id) ON DELETE CASCADE,
  trigger_source text NOT NULL DEFAULT 'CRON',
  status text NOT NULL DEFAULT 'RUNNING' CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED', 'SKIPPED')),
  summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  duration_ms integer
);

CREATE INDEX IF NOT EXISTS idx_scheduled_job_runs_started
  ON scheduled_job_runs(started_at DESC);

CREATE INDEX IF NOT EXISTS idx_scheduled_job_runs_company
  ON scheduled_job_runs(company_id, started_at DESC);

ALTER TABLE workflow_definitions
  ADD COLUMN IF NOT EXISTS last_scheduled_run_at timestamptz,
  ADD COLUMN IF NOT EXISTS next_scheduled_run_at timestamptz;

ALTER TABLE record_reminders
  ADD COLUMN IF NOT EXISTS notify_email boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notify_email_to text,
  ADD COLUMN IF NOT EXISTS email_dispatched_at timestamptz;
