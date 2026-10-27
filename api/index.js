import { getDb } from '../server/db/connection.js';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let appHandler = null;

export default async function handler(req, res) {
  if (!appHandler) {
    if (!process.env.DATA_DIR) {
      process.env.DATA_DIR = '/tmp/postgres';
    }
    const db = await getDb();
    await runMigrations(db);
    appHandler = createApp(db);
  }
  return appHandler(req, res);
}
