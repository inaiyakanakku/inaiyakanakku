import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(db) {
  const database = db || (await getDb());
  const client = database.pool ? await database.pool.connect() : database;
  const isDedicatedClient = client !== database;

  try {
    const execSql = async (sql) => {
      if (typeof client.exec === 'function') {
        return client.exec(sql);
      }
      return client.query(sql);
    };

    // 1. Ensure migrations tracking table exists
    await execSql(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        name text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
    `);

    const appliedResult = await client.query(`SELECT version FROM schema_migrations;`);
    const appliedVersions = new Set(appliedResult.rows.map(r => r.version));

    // 2. Read migration files
    const migrationsDir = path.resolve(__dirname, './migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    console.log(`[Migrations] Found ${files.length} migration files.`);

    let appliedCount = 0;
    for (const file of files) {
      const version = file.split('__')[0];
      if (appliedVersions.has(version)) {
        continue;
      }

      console.log(`[Migrations] Applying ${file}...`);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      // Run each migration within a transaction on the dedicated connection
      await execSql('BEGIN;');
      try {
        await execSql(sql);
        await client.query(
          `INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, now()) ON CONFLICT (version) DO NOTHING;`,
          [version, file]
        );
        await execSql('COMMIT;');
        console.log(`[Migrations] Successfully applied ${file}`);
        appliedCount++;
      } catch (err) {
        await execSql('ROLLBACK;');
        console.error(`[Migrations] Failed to apply ${file}:`, err);
        throw err;
      }
    }

    console.log(`[Migrations] Finished. ${appliedCount} new migrations applied.`);
    return appliedCount;
  } finally {
    if (isDedicatedClient && typeof client.release === 'function') {
      client.release();
    }
  }
}

// Allow direct CLI execution
if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  runMigrations()
    .then(() => {
      console.log('[Migrations] All migrations completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Migrations] Migration failed:', err);
      process.exit(1);
    });
}
