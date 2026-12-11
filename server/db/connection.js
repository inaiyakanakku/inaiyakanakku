import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { AsyncLocalStorage } from 'async_hooks';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Automatically load local .env if present (skip under Vitest / test runs so tests stay isolated)
const isTestEnv = process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
const envPath = path.resolve(__dirname, '../../.env');
if (!isTestEnv && typeof process.loadEnvFile === 'function' && fs.existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore if already loaded or inaccessible
  }
}

const txStorage = new AsyncLocalStorage();
const pgliteLockMap = new WeakMap();
let dbInstance = null;

export function buildPoolConfig(connectionString) {
  const strictSsl = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';
  let useSsl = true;
  if (connectionString) {
    try {
      const parsed = new URL(connectionString);
      const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
      const host = (parsed.hostname || '').toLowerCase();
      const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
      if (sslMode === 'disable' || (isLoopback && !sslMode)) {
        useSsl = false;
      }
    } catch {
      // Preserve TLS by default if URL parsing fails
    }
  }
  return {
    connectionString,
    max: Math.max(2, Number(process.env.DB_POOL_MAX) || 20),
    min: Math.max(0, Number(process.env.DB_POOL_MIN) || 2),
    idleTimeoutMillis: Math.max(1000, Number(process.env.DB_POOL_IDLE_TIMEOUT_MS) || 30_000),
    connectionTimeoutMillis: Math.max(1000, Number(process.env.DB_POOL_CONN_TIMEOUT_MS) || 5_000),
    statement_timeout: Math.max(1000, Number(process.env.DB_STATEMENT_TIMEOUT_MS) || 30_000),
    query_timeout: Math.max(1000, Number(process.env.DB_QUERY_TIMEOUT_MS) || 30_000),
    ssl: !useSsl
      ? false
      : process.env.PGSSL_CA
      ? { rejectUnauthorized: true, ca: process.env.PGSSL_CA }
      : { rejectUnauthorized: strictSsl },
  };
}

/**
 * Executes `fn` inside an atomic database transaction (`BEGIN` -> `COMMIT` / `ROLLBACK`).
 * - PostgreSQL Pool: acquires a dedicated client stored in AsyncLocalStorage so any helper receiving `db`
 *   transparently participates in the transaction.
 * - PGlite: serializes concurrent transactions per instance so tests and single-node dev never collide.
 */
export async function withTransaction(db, fn) {
  if (!db) throw new Error('Database instance is required for withTransaction.');

  const activeTx = txStorage.getStore();
  if (activeTx && activeTx.db === db) {
    return fn(activeTx.client);
  }

  // PostgreSQL Pool / Remote wrapper
  if (typeof db.connect === 'function' && db.isRemote) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const result = await txStorage.run({ db, client }, () => fn(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  // PGlite (or custom single-connection wrapper)
  const prevLock = pgliteLockMap.get(db) || Promise.resolve();
  let releaseLock;
  const currentLock = new Promise((resolve) => {
    releaseLock = resolve;
  });
  pgliteLockMap.set(db, prevLock.then(() => currentLock, () => currentLock));

  await prevLock;
  try {
    if (typeof db.transaction === 'function') {
      return await db.transaction(async (tx) => {
        return txStorage.run({ db, client: tx }, () => fn(tx));
      });
    }
    await db.query('BEGIN');
    try {
      const result = await txStorage.run({ db, client: db }, () => fn(db));
      await db.query('COMMIT');
      return result;
    } catch (err) {
      await db.query('ROLLBACK').catch(() => {});
      throw err;
    }
  } finally {
    releaseLock();
  }
}

/**
 * Routes read-only queries to a configured Read Replica when available and not inside a write transaction.
 */
export async function queryRead(db, text, params = []) {
  const activeTx = txStorage.getStore();
  if (activeTx && activeTx.db === db) {
    return activeTx.client.query(text, params);
  }
  if (typeof db?.queryRead === 'function') {
    return db.queryRead(text, params);
  }
  return db.query(text, params);
}

export function getDbStats(db = dbInstance) {
  if (!db) return { connected: false, isRemote: false, hasReadReplica: false };
  if (db.isRemote && db.pool) {
    return {
      connected: true,
      isRemote: true,
      hasReadReplica: Boolean(db.readPool),
      primaryPool: {
        totalCount: db.pool.totalCount,
        idleCount: db.pool.idleCount,
        waitingCount: db.pool.waitingCount,
      },
      ...(db.readPool
        ? {
            replicaPool: {
              totalCount: db.readPool.totalCount,
              idleCount: db.readPool.idleCount,
              waitingCount: db.readPool.waitingCount,
            },
          }
        : {}),
    };
  }
  return { connected: true, isRemote: false, engine: 'pglite', hasReadReplica: false };
}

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
    console.log('[Database] Connecting to configured PostgreSQL pool...');
    const pool = new Pool(buildPoolConfig(connectionString));
    pool.on('error', (err) => {
      console.error('[Database] Unexpected primary pool error:', err.message);
    });

    const replicaUrl =
      process.env.READ_REPLICA_DATABASE_URL ||
      process.env.DATABASE_READ_URL ||
      process.env.POSTGRES_READ_URL ||
      null;
    const readPool =
      replicaUrl && replicaUrl !== connectionString
        ? new Pool(buildPoolConfig(replicaUrl))
        : null;
    if (readPool) {
      console.log('[Database] Read-Replica pool configured for analytical queries.');
      readPool.on('error', (err) => {
        console.error('[Database] Read-Replica pool error (will fallback to primary):', err.message);
      });
    }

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
      readPool,
      async query(text, params) {
        const activeTx = txStorage.getStore();
        if (activeTx && activeTx.db === dbInstance) {
          return activeTx.client.query(text, params);
        }
        return pool.query(text, params);
      },
      async queryRead(text, params) {
        const activeTx = txStorage.getStore();
        if (activeTx && activeTx.db === dbInstance) {
          return activeTx.client.query(text, params);
        }
        if (readPool) {
          try {
            return await readPool.query(text, params);
          } catch (replicaErr) {
            console.warn('[Database] Read-replica query failed, failing back to primary:', replicaErr.message);
          }
        }
        return pool.query(text, params);
      },
      withTransaction(fn) {
        return withTransaction(dbInstance, fn);
      },
      async exec(text) {
        const trimmed = (text || '').trim();
        const upper = trimmed.toUpperCase();

        if (upper.startsWith('BEGIN')) {
          const client = await pool.connect();
          try {
            await client.query(trimmed);
            txStorage.enterWith({ db: dbInstance, client });
            return;
          } catch (err) {
            client.release();
            throw err;
          }
        }

        const activeTx = txStorage.getStore();
        if (upper.startsWith('COMMIT') || upper.startsWith('ROLLBACK')) {
          if (activeTx?.client) {
            try {
              await activeTx.client.query(trimmed);
            } finally {
              activeTx.client.release();
              txStorage.enterWith(null);
            }
          }
          return;
        }

        if (activeTx?.client) return activeTx.client.query(text);
        return pool.query(text);
      },
      connect: () => pool.connect(),
      async close() {
        await Promise.all([
          pool.end(),
          readPool ? readPool.end().catch(() => {}) : Promise.resolve(),
        ]);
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

  const pglite = new PGlite(dataDir);
  await pglite.waitReady;

  const originalQuery = pglite.query.bind(pglite);
  pglite.query = (text, params) => {
    const activeTx = txStorage.getStore();
    if (activeTx && activeTx.db === pglite && activeTx.client !== pglite) {
      return activeTx.client.query(text, params);
    }
    return originalQuery(text, params);
  };
  pglite.queryRead = (text, params) => pglite.query(text, params);
  pglite.withTransaction = (fn) => withTransaction(pglite, fn);

  dbInstance = pglite;
  return dbInstance;
}

export async function closeDb() {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
}
