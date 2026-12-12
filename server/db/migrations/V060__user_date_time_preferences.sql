-- V060: Personal User Date & Time Format Preferences
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS date_format text NOT NULL DEFAULT 'DD/MM/YYYY'
    CHECK (date_format IN ('DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD-MM-YYYY', 'DD MMM YYYY')),
  ADD COLUMN IF NOT EXISTS time_format text NOT NULL DEFAULT '12h'
    CHECK (time_format IN ('12h', '24h'));
