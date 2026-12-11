import { getDb, closeDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { ensureMonthlyPartitions } from './services/partitionManager.js';
import { startOutboxWorker, stopOutboxWorker } from './services/outboxService.js';
import {
  startScheduledBackgroundWorker,
  stopScheduledBackgroundWorker,
} from './services/schedulerService.js';
import { closePdfWorkerPool } from './services/pdfWorkerPool.js';
import { createApp } from './app.js';

const PORT = process.env.PORT || 3000;

async function bootstrap() {
  console.log('[Bootstrap] Initializing PostgreSQL Database...');
  const db = await getDb();

  console.log('[Bootstrap] Verifying and applying migrations...');
  await runMigrations(db);

  console.log('[Bootstrap] Ensuring upcoming monthly table partitions...');
  await ensureMonthlyPartitions(db, 3);

  const app = createApp(db);

  if (process.env.DISABLE_OUTBOX_WORKER !== 'true') {
    startOutboxWorker(db);
  }
  if (process.env.DISABLE_SCHEDULED_WORKER !== 'true') {
    startScheduledBackgroundWorker(db);
  }

  const server = app.listen(PORT, () => {
    console.log(`[Server] REST API listening on http://localhost:${PORT}`);
    console.log(`[Server] Health check: http://localhost:${PORT}/api/v1/health`);
    console.log(`[Server] Readiness check: http://localhost:${PORT}/api/v1/ready`);
    console.log(`[Server] OpenAPI specs: http://localhost:${PORT}/api/v1/openapi.json`);
  });

  let isShuttingDown = false;
  const shutdown = async (signal = 'SIGTERM') => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n[Server] Graceful shutdown initiated (${signal}) — marking readiness draining...`);
    app.setDraining(true);

    const forceTimer = setTimeout(() => {
      console.error('[Server] Forced connection drain after 10s timeout.');
      server.closeAllConnections?.();
      process.exit(1);
    }, 10000);
    if (typeof forceTimer.unref === 'function') {
      forceTimer.unref();
    }

    server.close(async () => {
      console.log('[Server] HTTP server stopped accepting new connections.');
      await stopScheduledBackgroundWorker();
      await stopOutboxWorker();
      await closePdfWorkerPool();
      await closeDb();
      clearTimeout(forceTimer);
      console.log('[Server] Outbox worker, PDF pool, and database closed cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  process.on('unhandledRejection', (reason, promise) => {
    console.error('[Server] Unhandled Promise Rejection:', reason);
  });

  process.on('uncaughtException', (err) => {
    console.error('[Server] Uncaught Exception:', err);
  });
}

bootstrap().catch((err) => {
  console.error('[Bootstrap] Fatal startup error:', err);
  process.exit(1);
});
