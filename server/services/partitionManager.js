/**
 * Partition Lifecycle Manager
 *
 * Automatically ensures monthly PostgreSQL range partitions exist for append-only
 * high-volume tables (audit_events, stock_movements, workflow_executions) ahead
 * of write timestamps so inserts never spill permanently into DEFAULT partitions.
 */

export const PARTITIONED_TABLES = [
  { table: 'audit_events', column: 'occurred_at' },
  { table: 'stock_movements', column: 'created_at' },
  { table: 'workflow_executions', column: 'executed_at' },
];

function formatMonthBounds(year, monthIndex0) {
  const start = new Date(Date.UTC(year, monthIndex0, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIndex0 + 1, 1, 0, 0, 0));
  const yyyy = start.getUTCFullYear();
  const mm = String(start.getUTCMonth() + 1).padStart(2, '0');
  return {
    suffix: `${yyyy}_${mm}`,
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
  };
}

/**
 * Ensures monthly partitions exist from the current UTC month through `monthsAhead`
 * months into the future. Safe and idempotent on both PostgreSQL 16+ and PGlite.
 */
export async function ensureMonthlyPartitions(db, monthsAhead = 3, baseDate = new Date()) {
  if (!db) return { created: [], skipped: true };

  const created = [];
  const startYear = baseDate.getUTCFullYear();
  const startMonth = baseDate.getUTCMonth();

  for (const spec of PARTITIONED_TABLES) {
    const checkRes = await db.query(
      `SELECT EXISTS (
         SELECT 1
         FROM pg_partitioned_table pt
         JOIN pg_class c ON c.oid = pt.partrelid
         WHERE c.relname = $1
       ) AS is_partitioned`,
      [spec.table]
    );
    if (!checkRes.rows[0]?.is_partitioned) {
      continue;
    }

    for (let offset = 0; offset <= Math.max(0, monthsAhead); offset += 1) {
      const { suffix, fromIso, toIso } = formatMonthBounds(startYear, startMonth + offset);
      const partitionName = `${spec.table}_${suffix}`;
      // Use quoted identifiers safely derived from whitelist + numeric UTC month suffix
      await db.query(
        `CREATE TABLE IF NOT EXISTS "${partitionName}" PARTITION OF "${spec.table}"
         FOR VALUES FROM ('${fromIso}') TO ('${toIso}')`
      );
      created.push(partitionName);
    }
  }

  return { created, skipped: false };
}

/**
 * Returns partition metadata & child partition counts for readiness/ops diagnostics.
 */
export async function getPartitionSummary(db) {
  if (!db) return [];
  const res = await db.query(
    `SELECT parent.relname AS parent_table,
            COUNT(i.inhrelid)::int AS partition_count,
            ARRAY_AGG(child.relname ORDER BY child.relname) AS partitions
     FROM pg_partitioned_table pt
     JOIN pg_class parent ON parent.oid = pt.partrelid
     LEFT JOIN pg_inherits i ON i.inhparent = parent.oid
     LEFT JOIN pg_class child ON child.oid = i.inhrelid
     WHERE parent.relname = ANY($1::text[])
     GROUP BY parent.relname
     ORDER BY parent.relname`,
    [PARTITIONED_TABLES.map((p) => p.table)]
  );
  return res.rows;
}
