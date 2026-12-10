-- V055: Plan-based daily outbound email limits (Free: 50/day, Growth: 1,000/day, Enterprise: 2,000/day)

ALTER TABLE saas_plans
  ADD COLUMN IF NOT EXISTS max_emails_per_day integer;

UPDATE saas_plans
SET
  max_emails_per_day = CASE id
    WHEN 'starter' THEN 50
    WHEN 'growth' THEN 1000
    WHEN 'enterprise' THEN 2000
    ELSE COALESCE(max_emails_per_day, 50)
  END,
  features_json = CASE
    WHEN NOT (features_json::text ILIKE '%emails / day%') THEN
      features_json || to_jsonb(ARRAY[
        CASE id
          WHEN 'starter' THEN 'Up to 50 outbound emails / day'
          WHEN 'growth' THEN 'Up to 1,000 outbound emails / day'
          WHEN 'enterprise' THEN 'Up to 2,000 outbound emails / day'
          ELSE 'Up to 50 outbound emails / day'
        END
      ])
    ELSE features_json
  END
WHERE id IN ('starter', 'growth', 'enterprise');
