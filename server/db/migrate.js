import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDb } from './connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations(db) {
  const database = db || (await getDb());

  // 1. Ensure migrations tracking table exists
  await database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      name text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const appliedResult = await database.query(`SELECT version FROM schema_migrations;`);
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

    // Run each migration within a transaction
    await database.exec('BEGIN;');
    try {
      await database.exec(sql);
      await database.query(
        `INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, now()) ON CONFLICT (version) DO NOTHING;`,
        [version, file]
      );
      await database.exec('COMMIT;');
      console.log(`[Migrations] Successfully applied ${file}`);
      appliedCount++;
    } catch (err) {
      await database.exec('ROLLBACK;');
      console.error(`[Migrations] Failed to apply ${file}:`, err);
      throw err;
    }
  }

  console.log(`[Migrations] Finished. ${appliedCount} new migrations applied.`);
  return appliedCount;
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
