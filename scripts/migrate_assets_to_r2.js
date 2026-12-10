import { getDb, closeDb } from '../server/db/connection.js';
import { runMigrations } from '../server/db/migrate.js';
import { migrateDatabaseAssetsToR2 } from '../server/services/r2MigrationService.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const companyIdx = args.indexOf('--company');
const companyId = companyIdx >= 0 ? args[companyIdx + 1] : null;

async function main() {
  const db = await getDb();
  try {
    await runMigrations(db);
    const report = await migrateDatabaseAssetsToR2(db, { companyId, dryRun, limit: 0 });
    console.log('\n[R2 Migration Report]');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await closeDb();
  }
}

main().catch((err) => {
  console.error('[R2 Migration Failed]', err.message);
  process.exit(1);
});
