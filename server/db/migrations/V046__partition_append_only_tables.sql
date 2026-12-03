-- Phase: Declarative Monthly Range Partitioning for Append-Only History Tables
-- Converts high-write append-only tables without incoming single-column FKs
-- (audit_events, stock_movements, workflow_executions) into monthly partitions,
-- and adds BRIN + tenant/time composite indexes on message_dispatches & in_app_notifications.

-- 1. audit_events (partition key: occurred_at)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'audit_events'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_partitioned_table pt
    JOIN pg_class c ON c.oid = pt.partrelid
    WHERE c.relname = 'audit_events'
  ) THEN
    ALTER TABLE audit_events RENAME TO audit_events_legacy;

    CREATE TABLE audit_events (
      LIKE audit_events_legacy INCLUDING DEFAULTS INCLUDING CONSTRAINTS
    ) PARTITION BY RANGE (occurred_at);

    ALTER TABLE audit_events ADD PRIMARY KEY (id, occurred_at);

    CREATE TABLE IF NOT EXISTS audit_events_default PARTITION OF audit_events DEFAULT;
    CREATE TABLE IF NOT EXISTS audit_events_2026_11 PARTITION OF audit_events
      FOR VALUES FROM ('2026-11-01 00:00:00+00') TO ('2026-12-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS audit_events_2026_12 PARTITION OF audit_events
      FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS audit_events_2027_01 PARTITION OF audit_events
      FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2027-02-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS audit_events_2027_02 PARTITION OF audit_events
      FOR VALUES FROM ('2027-02-01 00:00:00+00') TO ('2027-03-01 00:00:00+00');

    INSERT INTO audit_events SELECT * FROM audit_events_legacy;
    DROP TABLE audit_events_legacy;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_audit_events_company_occurred
  ON audit_events (company_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_target
  ON audit_events (company_id, target_type, target_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_occurred_brin
  ON audit_events USING BRIN (occurred_at);

-- 2. stock_movements (partition key: created_at)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'stock_movements'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_partitioned_table pt
    JOIN pg_class c ON c.oid = pt.partrelid
    WHERE c.relname = 'stock_movements'
  ) THEN
    ALTER TABLE stock_movements RENAME TO stock_movements_legacy;

    CREATE TABLE stock_movements (
      LIKE stock_movements_legacy INCLUDING DEFAULTS INCLUDING CONSTRAINTS
    ) PARTITION BY RANGE (created_at);

    ALTER TABLE stock_movements ADD PRIMARY KEY (id, created_at);

    CREATE TABLE IF NOT EXISTS stock_movements_default PARTITION OF stock_movements DEFAULT;
    CREATE TABLE IF NOT EXISTS stock_movements_2026_11 PARTITION OF stock_movements
      FOR VALUES FROM ('2026-11-01 00:00:00+00') TO ('2026-12-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS stock_movements_2026_12 PARTITION OF stock_movements
      FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS stock_movements_2027_01 PARTITION OF stock_movements
      FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2027-02-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS stock_movements_2027_02 PARTITION OF stock_movements
      FOR VALUES FROM ('2027-02-01 00:00:00+00') TO ('2027-03-01 00:00:00+00');

    INSERT INTO stock_movements SELECT * FROM stock_movements_legacy;
    DROP TABLE stock_movements_legacy;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_movements_company_num_part
  ON stock_movements (company_id, movement_number, created_at);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product
  ON stock_movements (company_id, product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_deleted_at
  ON stock_movements (company_id, deleted_at)
  WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stock_movements_created_brin
  ON stock_movements USING BRIN (created_at);

-- 3. workflow_executions (partition key: executed_at)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'workflow_executions'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_partitioned_table pt
    JOIN pg_class c ON c.oid = pt.partrelid
    WHERE c.relname = 'workflow_executions'
  ) THEN
    ALTER TABLE workflow_executions RENAME TO workflow_executions_legacy;

    CREATE TABLE workflow_executions (
      LIKE workflow_executions_legacy INCLUDING DEFAULTS INCLUDING CONSTRAINTS
    ) PARTITION BY RANGE (executed_at);

    ALTER TABLE workflow_executions ADD PRIMARY KEY (id, executed_at);

    CREATE TABLE IF NOT EXISTS workflow_executions_default PARTITION OF workflow_executions DEFAULT;
    CREATE TABLE IF NOT EXISTS workflow_executions_2026_11 PARTITION OF workflow_executions
      FOR VALUES FROM ('2026-11-01 00:00:00+00') TO ('2026-12-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS workflow_executions_2026_12 PARTITION OF workflow_executions
      FOR VALUES FROM ('2026-12-01 00:00:00+00') TO ('2027-01-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS workflow_executions_2027_01 PARTITION OF workflow_executions
      FOR VALUES FROM ('2027-01-01 00:00:00+00') TO ('2027-02-01 00:00:00+00');
    CREATE TABLE IF NOT EXISTS workflow_executions_2027_02 PARTITION OF workflow_executions
      FOR VALUES FROM ('2027-02-01 00:00:00+00') TO ('2027-03-01 00:00:00+00');

    INSERT INTO workflow_executions SELECT * FROM workflow_executions_legacy;
    DROP TABLE workflow_executions_legacy;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workflow_executions_company_num_part
  ON workflow_executions (company_id, execution_number, executed_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_workflow_executions_dedup_part
  ON workflow_executions (company_id, deduplication_key, executed_at)
  WHERE deduplication_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_workflow_executions_workflow
  ON workflow_executions (company_id, workflow_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_workflow_executions_executed_brin
  ON workflow_executions USING BRIN (executed_at);

-- 4. Time-series BRIN + tenant composite indexes on tables kept unpartitioned due to FK refs
CREATE INDEX IF NOT EXISTS idx_message_dispatches_company_created
  ON message_dispatches (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_message_dispatches_created_brin
  ON message_dispatches USING BRIN (created_at);
CREATE INDEX IF NOT EXISTS idx_in_app_notifications_created_brin
  ON in_app_notifications USING BRIN (created_at);
