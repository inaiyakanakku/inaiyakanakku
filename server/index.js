import { getDb, closeDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { createApp } from './app.js';

const PORT = process.env.PORT || 3000;

async function bootstrap() {
  console.log('[Bootstrap] Initializing PostgreSQL Database...');
  const db = await getDb();

  console.log('[Bootstrap] Verifying and applying migrations...');
  await runMigrations(db);

  const app = createApp(db);

  const server = app.listen(PORT, () => {
    console.log(`[Server] REST API listening on http://localhost:${PORT}`);
    console.log(`[Server] Health check: http://localhost:${PORT}/api/v1/health`);
    console.log(`[Server] OpenAPI specs: http://localhost:${PORT}/api/v1/openapi.json`);
  });

  const shutdown = async () => {
    console.log('\n[Server] Graceful shutdown initiated...');
    server.close(async () => {
      console.log('[Server] HTTP server closed.');
      await closeDb();
      console.log('[Server] Database connection closed.');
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
