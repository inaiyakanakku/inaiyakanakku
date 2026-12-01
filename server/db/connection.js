import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { AsyncLocalStorage } from 'async_hooks';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Automatically load local .env if present
const envPath = path.resolve(__dirname, '../../.env');
if (typeof process.loadEnvFile === 'function' && fs.existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore if already loaded or inaccessible
  }
}

const txStorage = new AsyncLocalStorage();
let dbInstance = null;

export async function getDb(customDataDir = null) {
  if (dbInstance) {
    return dbInstance;
  }

  const connectionString =
    process.env.DATABASE_URL ||
    process.env.DATABASE_URL_POOLED ||
    process.env.kanakkupro_DATABASE_URL ||
    process.env.kanakkupro_DATABASE_URL_POOLED ||
    process.env.POSTGRES_URL ||
    process.env.kanakkupro_POSTGRES_URL ||
    process.env.PRISMA_DATABASE_URL ||
    process.env.kanakkupro_PRISMA_DATABASE_URL;

  // Remote PostgreSQL client (Prisma Postgres, Vercel Postgres, Neon, Supabase)
  if (connectionString && !customDataDir) {
    console.log('[Database] Connecting to configured remote PostgreSQL database...');
    const strictSsl = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';
    const pool = new Pool({
      connectionString,
      ssl: process.env.PGSSL_CA
        ? { rejectUnauthorized: true, ca: process.env.PGSSL_CA }
        : { rejectUnauthorized: strictSsl },
    });

    // Safely attach database pool for Vercel Serverless environment if available
    try {
      const { attachDatabasePool } = await import('@vercel/functions');
      if (typeof attachDatabasePool === 'function') {
        attachDatabasePool(pool);
      }
    } catch {
      // Outside Vercel Functions runtime
    }

    dbInstance = {
      isRemote: true,
      pool,
      async query(text, params) {
        const txClient = txStorage.getStore();
        if (txClient) return txClient.query(text, params);
        return pool.query(text, params);
      },
      async exec(text) {
        const trimmed = (text || '').trim();
        const upper = trimmed.toUpperCase();

        if (upper.startsWith('BEGIN')) {
          const client = await pool.connect();
          try {
            await client.query(trimmed);
            txStorage.enterWith(client);
            return;
          } catch (err) {
            client.release();
            throw err;
          }
        }

        const txClient = txStorage.getStore();
        if (upper.startsWith('COMMIT') || upper.startsWith('ROLLBACK')) {
          if (txClient) {
            try {
              await txClient.query(trimmed);
            } finally {
              txClient.release();
              txStorage.enterWith(null);
            }
          }
          return;
        }

        if (txClient) return txClient.query(text);
        return pool.query(text);
      },
      connect: () => pool.connect(),
      async close() {
        await pool.end();
        dbInstance = null;
      },
    };

    return dbInstance;
  }

  // Fallback to local PGlite (data/postgres or custom directory)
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
