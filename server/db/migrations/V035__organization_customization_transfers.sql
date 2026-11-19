-- Migration V035: Organization Customization Transfers & Cloning
CREATE TABLE IF NOT EXISTS customization_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by_user_id uuid NOT NULL REFERENCES users(id),
  recipient_email text NOT NULL,
  target_company_id uuid REFERENCES companies(id) ON DELETE SET NULL,
  target_company_name text,
  transfer_token text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED')),
  customization_manifest jsonb NOT NULL DEFAULT '{}'::jsonb,
  expires_at timestamp with time zone NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customization_transfers_token ON customization_transfers(transfer_token);
CREATE INDEX IF NOT EXISTS idx_customization_transfers_source ON customization_transfers(source_company_id);
CREATE INDEX IF NOT EXISTS idx_customization_transfers_email ON customization_transfers(recipient_email);
