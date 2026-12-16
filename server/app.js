import express from 'express';
import crypto from 'crypto';
import { getDbStats } from './db/connection.js';
import { getAppCache } from './lib/cache.js';
import { getCircuitBreakerSnapshot } from './lib/resilience.js';
import { getPdfWorkerPoolStats } from './services/pdfWorkerPool.js';
import { getOutboxWorkerStats } from './services/outboxService.js';
import { createAuthMiddleware, requirePermission } from './middleware/auth.js';
import {
  blockSensitiveStaticPaths,
  createCorsMiddleware,
  createRateLimiter,
  securityHeaders,
} from './middleware/security.js';
import { createAuthRouter } from './routes/auth.js';
import { createMeRouter } from './routes/me.js';
import { createCompaniesRouter } from './routes/companies.js';
import { createModulesRouter } from './routes/modules.js';
import { createAuditRouter } from './routes/audit.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createCustomersRouter } from './routes/customers.js';
import { createVendorsRouter } from './routes/vendors.js';
import { createProductsRouter } from './routes/products.js';
import { createTasksRouter } from './routes/tasks.js';
import { createCustomModulesRouter } from './routes/customModules.js';
import { createCustomRecordsRouter } from './routes/customRecords.js';
import { createTemplatesRouter } from './routes/templates.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createSignaturesRouter } from './routes/signatures.js';
import { createInvoicesRouter } from './routes/invoices.js';
import { createPaymentsRouter } from './routes/payments.js';
import { createAccountsRouter } from './routes/accounts.js';
import { createOrdersRouter } from './routes/orders.js';
import { createQuotationsRouter } from './routes/quotations.js';
import { createCreditNotesRouter } from './routes/credit_notes.js';
import { createExpensesRouter } from './routes/expenses.js';
import { createPurchaseBillsRouter } from './routes/purchaseBills.js';
import { createInventoryRouter } from './routes/inventory.js';
import { createCommunicationsRouter, createNotificationsRouter } from './routes/communications.js';
import { createWorkflowsRouter } from './routes/workflows.js';
import { createFormsRouter } from './routes/forms.js';
import { createReportsRouter } from './routes/reports.js';
import { createDataManagementRouter } from './routes/data_management.js';
import { createLayoutsRouter } from './routes/layouts.js';
import { createSalesPersonsRouter } from './routes/sales_persons.js';
import { createSavedViewsRouter } from './routes/saved_views.js';
import { createCustomizationTransfersRouter } from './routes/customizationTransfers.js';
import { createBillingRouter } from './routes/billing.js';
import { createCronInternalRouter, createSchedulerRouter } from './routes/scheduler.js';
import { createPublicPortalRouter } from './routes/publicPortal.js';

export function createApp(db, options = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  let draining = Boolean(options.isDraining);

  app.setDraining = (flag) => {
    draining = Boolean(flag);
  };
  app.isDraining = () => Boolean(draining || (typeof options.isDrainingFn === 'function' && options.isDrainingFn()));

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers, sensitive path blocking, strict CORS, and bounded body parsing
  app.use(blockSensitiveStaticPaths);
  app.use(securityHeaders);
  app.use(createCorsMiddleware());
  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        if (Buffer.isBuffer(buf)) {
          req.rawBody = buf.toString('utf8');
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Rate limiters (automatically bypassed under Vitest/test unless explicitly enforced)
  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 25,
    keyPrefix: 'auth',
    message: 'Too many authentication attempts. Please wait before trying again.',
  });
  const publicFormRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    keyPrefix: 'public-form',
    message: 'Too many form submissions from this IP. Please try again later.',
  });
  const apiRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 300,
    keyPrefix: 'api',
    message: 'Rate limit exceeded. Please slow down API requests.',
  });

  app.use('/api/v1/auth/login', authRateLimiter);
  app.use('/api/v1/auth/register', authRateLimiter);
  app.use('/api/v1/forms/public', publicFormRateLimiter);
  app.use('/api/v1', apiRateLimiter);

  // Handle CORS & body parser errors cleanly as structured JSON
  app.use((err, req, res, next) => {
    if (err && typeof err.message === 'string' && err.message.startsWith('CORS policy:')) {
      return res.status(403).json({
        error: {
          code: 'CORS_FORBIDDEN',
          message: 'Origin not permitted by CORS policy.',
        },
      });
    }
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      return res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'The request payload is too large. Embedded images must be compressed before saving.',
        },
      });
    }
    next(err);
  });

  // Correlation ID, Request Tracking & Edge Cache-Control Guards
  app.use((req, res, next) => {
    req.id = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('X-Request-Id', req.id);
    if (req.path.startsWith('/api')) {
      res.setHeader('Vary', 'Authorization, Accept-Encoding');
      res.setHeader('Cache-Control', 'private, no-store');
    }
    next();
  });

  // Load-balancer & Kubernetes Readiness Probe (returns 503 while draining or DB offline)
  app.get(['/api/v1/ready', '/readyz'], async (req, res) => {
    if (app.isDraining()) {
      return res.status(503).json({
        status: 'draining',
        ready: false,
        draining: true,
        timestamp: new Date().toISOString(),
      });
    }

    try {
      const dbCheck = await db.query('SELECT 1 AS alive;');
      const isAlive = dbCheck.rows.length > 0 && dbCheck.rows[0].alive === 1;
      if (!isAlive) {
        return res.status(503).json({
          status: 'not_ready',
          ready: false,
          timestamp: new Date().toISOString(),
        });
      }

      if (isProd) {
        return res.status(200).json({
          status: 'ready',
          ready: true,
          draining: false,
          timestamp: new Date().toISOString(),
        });
      }

      return res.status(200).json({
        status: 'ready',
        ready: true,
        draining: false,
        timestamp: new Date().toISOString(),
        database: getDbStats(db),
        cache: getAppCache().getStats(),
        circuitBreakers: getCircuitBreakerSnapshot(),
        pdfWorkerPool: getPdfWorkerPoolStats(),
        outboxWorker: getOutboxWorkerStats(),
      });
    } catch (err) {
      return res.status(503).json({
        status: 'not_ready',
        ready: false,
        error: {
          code: 'DATABASE_DISCONNECTED',
          message: 'Database readiness probe failed.',
        },
      });
    }
  });

  const authenticate = createAuthMiddleware(db);

  // Platform Baseline: Health and Version endpoints (internal details hidden in production)
  app.get('/api/v1/health', async (req, res) => {
    try {
      const dbCheck = await db.query('SELECT 1 AS alive;');
      const isAlive = dbCheck.rows.length > 0 && dbCheck.rows[0].alive === 1;

      if (isProd) {
        return res.status(200).json({
          status: isAlive ? 'healthy' : 'degraded',
          timestamp: new Date().toISOString(),
        });
      }

      return res.status(200).json({
        status: isAlive ? 'healthy' : 'degraded',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        database: {
          engine: 'PostgreSQL 16 (PGlite WASM System of Record)',
          status: 'connected',
        },
      });
    } catch (err) {
      return res.status(503).json({
        status: 'unhealthy',
        error: {
          code: 'DATABASE_DISCONNECTED',
          message: 'Service temporarily unavailable.',
        },
      });
    }
  });

  const requireDocsAccessInProd = (req, res, next) => {
    if (!isProd) return next();
    if (process.env.ENABLE_API_DOCS !== 'true') {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint does not exist.' } });
    }
    return authenticate(req, res, () => requirePermission('company:manage')(req, res, next));
  };

  app.get('/api/v1/version', requireDocsAccessInProd, (req, res) => {
    res.status(200).json({
      name: 'Billing & Business Management Platform API',
      version: '1.0.0-phase1',
      phase: 'Phase 1 — Platform Skeleton, PostgreSQL & REST API Foundation',
      supportedApiVersions: ['v1'],
    });
  });

  // OpenAPI Specification endpoint (gated in production)
  app.get('/api/v1/openapi.json', requireDocsAccessInProd, (req, res) => {
    res.status(200).json({
      openapi: '3.0.3',
      info: {
        title: 'Billing & Business Management Platform API',
        version: '1.0.0',
        description: 'Multi-tenant REST API with strict company isolation, RBAC, and audit logging.',
      },
      servers: [{ url: '/api/v1' }],
      paths: {
        '/health': { get: { summary: 'Health check and PostgreSQL probe' } },
        '/version': { get: { summary: 'API version and deployment details' } },
        '/auth/login': { post: { summary: 'Authenticate user and initiate company session' } },
        '/auth/register': { post: { summary: 'Register new administrator and initial tenant company' } },
        '/auth/logout': { post: { summary: 'Revoke current session' } },
        '/auth/refresh': { post: { summary: 'Extend session expiration' } },
        '/me': { get: { summary: 'Current authenticated user profile and permissions' } },
        '/me/companies': { get: { summary: 'List companies user has membership in' } },
        '/me/active-company': { post: { summary: 'Switch active company tenant context' } },
        '/companies/{companyId}': { get: { summary: 'Get company profile with tenant verification' } },
        '/companies/{companyId}/permissions': { get: { summary: 'Get assigned permissions and roles' } },
        '/modules': { get: { summary: 'List active system and custom modules' } },
        '/audit-events': { get: { summary: 'Query company audit logs with pagination' } },
        '/customers': { get: { summary: 'List and manage customer records' } },
        '/vendors': { get: { summary: 'List and manage vendor records' } },
        '/products': { get: { summary: 'Catalog, pricing engine, and category management' } },
        '/tasks': { get: { summary: 'Task tracking and collaboration' } },
        '/custom-modules': { get: { summary: 'Custom module and dynamic field builder engine' } },
      },
    });
  });

  // API Routers
  app.use('/api/v1/public/portal', publicFormRateLimiter, createPublicPortalRouter(db));
  app.use('/api/v1/auth', createAuthRouter(db, authenticate, { fetchImpl: options.authFetchImpl }));
  app.use('/api/v1/me', createMeRouter(db, authenticate));
  app.use('/api/v1/companies', createCompaniesRouter(db, authenticate));
  app.use('/api/v1/modules', createModulesRouter(db, authenticate));
  app.use('/api/v1/audit-events', createAuditRouter(db, authenticate));
  app.use('/api/v1/dashboard', createDashboardRouter(db, authenticate));

  const customersRouter = createCustomersRouter(db, authenticate);
  app.use('/api/v1/customers', customersRouter);
  app.use('/api/v1/customer', customersRouter);

  const vendorsRouter = createVendorsRouter(db, authenticate);
  app.use('/api/v1/vendors', vendorsRouter);
  app.use('/api/v1/vendor', vendorsRouter);

  const productsRouter = createProductsRouter(db, authenticate);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/product', productsRouter);

  const tasksRouter = createTasksRouter(db, authenticate);
  app.use('/api/v1/tasks', tasksRouter);
  app.use('/api/v1/task', tasksRouter);

  const customModulesRouter = createCustomModulesRouter(db, authenticate);
  app.use('/api/v1/custom-modules', customModulesRouter);
  app.use('/api/v1/custom-module', customModulesRouter);

  const customRecordsRouter = createCustomRecordsRouter(db, authenticate);
  app.use('/api/v1/custom-modules', customRecordsRouter);
  app.use('/api/v1/modules', customRecordsRouter);
  app.use('/api/v1/custom-records', customRecordsRouter);
  app.use('/api/v1/custom-record', customRecordsRouter);
  app.use('/api/v1/records', customRecordsRouter);
  app.use('/api/v1/record', customRecordsRouter);

  const templatesRouter = createTemplatesRouter(db, authenticate);
  app.use('/api/v1/templates', templatesRouter);
  app.use('/api/v1/template', templatesRouter);

  app.use('/api/v1/documents', createDocumentsRouter(db, authenticate));
  app.use('/api/v1/signatures', createSignaturesRouter(db, authenticate));

  const invoicesRouter = createInvoicesRouter(db, authenticate);
  app.use('/api/v1/invoices', invoicesRouter);
  app.use('/api/v1/invoice', invoicesRouter);

  const paymentsRouter = createPaymentsRouter(db, authenticate);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/payment', paymentsRouter);

  const accountsRouter = createAccountsRouter(db, authenticate);
  app.use('/api/v1/accounts', accountsRouter);
  app.use('/api/v1/account', accountsRouter);

  const ordersRouter = createOrdersRouter(db, authenticate);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/order', ordersRouter);

  const quotationsRouter = createQuotationsRouter(db, authenticate);
  app.use('/api/v1/quotations', quotationsRouter);
  app.use('/api/v1/quotation', quotationsRouter);

  const creditNotesRouter = createCreditNotesRouter(db, authenticate);
  app.use('/api/v1/credit-notes', creditNotesRouter);
  app.use('/api/v1/credit-note', creditNotesRouter);

  const expensesRouter = createExpensesRouter(db, authenticate);
  app.use('/api/v1/expenses', expensesRouter);
  app.use('/api/v1/expense', expensesRouter);

  const purchaseBillsRouter = createPurchaseBillsRouter(db, authenticate);
  app.use('/api/v1/purchase-bills', purchaseBillsRouter);
  app.use('/api/v1/purchase-bill', purchaseBillsRouter);

  app.use('/api/v1/inventory', createInventoryRouter(db, authenticate));
  app.use('/api/v1/communications', createCommunicationsRouter(db, authenticate));
  app.use('/api/v1/notifications', createNotificationsRouter(db, authenticate));

  const workflowsRouter = createWorkflowsRouter(db, authenticate);
  app.use('/api/v1/workflows', workflowsRouter);
  app.use('/api/v1/workflow', workflowsRouter);
  app.use('/api/v1/forms', createFormsRouter(db, authenticate));
  app.use('/api/v1/reports', createReportsRouter(db, authenticate));
  app.use('/api/v1/data', createDataManagementRouter(db, authenticate));
  app.use('/api/v1/operations', createDataManagementRouter(db, authenticate));
  app.use('/api/v1/layouts', createLayoutsRouter(db, authenticate));
  app.use('/api/v1/sales-persons', createSalesPersonsRouter(db, authenticate));
  app.use('/api/v1/saved-views', createSavedViewsRouter(db, authenticate));
  app.use('/api/v1/customization-transfers', createCustomizationTransfersRouter(db, authenticate));
  app.use('/api/v1/billing', createBillingRouter(db, authenticate));
  app.use('/api/v1/internal/cron', createCronInternalRouter(db, authenticate));
  app.use('/api/v1/scheduler', createSchedulerRouter(db, authenticate));

  // 404 Handler for undefined API routes
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Endpoint ${req.method} ${req.originalUrl} does not exist.`,
      },
    });
  });

  // Standardized Error Handler (Never leak SQL stacks or internal messages in production)
  app.use((err, req, res, next) => {
    console.error(`[UnhandledError] Request ID ${req.id}:`, err);
    const status = err.status || 500;
    const safeMessage =
      isProd && status >= 500
        ? 'An unexpected internal error occurred.'
        : err.message || 'An unexpected error occurred.';
    res.status(status).json({
      error: {
        code: err.code || 'INTERNAL_SERVER_ERROR',
        message: safeMessage,
        requestId: req.id,
      },
    });
  });

  return app;
}
