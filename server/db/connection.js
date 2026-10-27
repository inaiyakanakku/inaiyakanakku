import { PGlite } from '@electric-sql/pglite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbInstance = null;

export async function getDb(customDataDir = null) {
  if (dbInstance) {
    return dbInstance;
  }

  const dataDir = customDataDir || process.env.DATA_DIR || path.resolve(__dirname, '../../data/postgres');
  
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  dbInstance = new PGlite(dataDir);
  await dbInstance.waitReady;
  return dbInstance;
}

export async function closeDb() {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
}
