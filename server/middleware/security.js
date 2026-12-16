/**
 * Platform Security Middleware:
 * - HTTP security response headers (XSS, framing, MIME sniffing, HSTS, Referrer, CSP)
 * - Strict CORS allowlist
 * - Fixed-window in-memory rate limiting
 * - Sensitive path & dotfile blocker
 */

const BLOCKED_PATH_PATTERNS = [
  /^\/\.env(?:\.|$)/i,
  /^\/\.git(?:\/|$)/i,
  /^\/(?:gemini\.md|md\/|server\/|tests\/|prisma\/|scripts\/|scratch\/)/i,
  /\.(?:sql|pem|key|crt|p12|env|bak|log)$/i,
];

export function blockSensitiveStaticPaths(req, res, next) {
  const path = String(req.path || req.url || '').split('?')[0];
  if (BLOCKED_PATH_PATTERNS.some((re) => re.test(path))) {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found.',
      },
    });
  }
  return next();
}

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(self "https://sdk.cashfree.com" "https://api.cashfree.com" "https://sandbox.cashfree.com")'
  );

  if (!req.path?.startsWith('/api/v1/documents')) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self' https://sdk.cashfree.com; frame-src 'self' https://sdk.cashfree.com https://api.cashfree.com https://sandbox.cashfree.com; font-src 'self' data:; connect-src 'self' https://sdk.cashfree.com https://api.cashfree.com https://sandbox.cashfree.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://api.cashfree.com https://sandbox.cashfree.com;"
    );
  } else {
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'self';");
  }

  const isHttps =
    Boolean(req.socket?.encrypted || req.connection?.encrypted) ||
    req.headers?.['x-forwarded-proto'] === 'https' ||
    process.env.NODE_ENV === 'production';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  return next();
}

function normalizeOrigin(raw) {
  return String(raw || '').trim().replace(/\/+$/, '').toLowerCase();
}

export function buildCorsOptions() {
  const envOrigins = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => normalizeOrigin(o))
    .filter(Boolean);

  for (const hostVar of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (hostVar) {
      const cleanHost = String(hostVar).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
      if (cleanHost) envOrigins.push(normalizeOrigin(`https://${cleanHost}`));
    }
  }
  if (process.env.APP_URL) {
    envOrigins.push(normalizeOrigin(process.env.APP_URL));
  }

  const allowedExtensionIds = String(process.env.CORS_ALLOWED_EXTENSION_IDS || '')
    .split(',')
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);

  const devAllowedPrefixes = [
    'http://localhost:',
    'http://127.0.0.1:',
    'https://localhost:',
    'https://127.0.0.1:',
  ];

  const isProd = process.env.NODE_ENV === 'production';

  return {
    envOrigins: Array.from(new Set(envOrigins)),
    allowedExtensionIds: Array.from(new Set(allowedExtensionIds)),
    devAllowedPrefixes,
    isProd,
    isOriginAllowed(origin, req = null) {
      if (!origin) return true;

      const normalizedOrigin = normalizeOrigin(origin);
      if (envOrigins.includes(normalizedOrigin)) return true;

      // Allow Chromium extension side-panel companion requests (web pages cannot spoof chrome-extension:// Origin)
      const extMatch = normalizedOrigin.match(/^chrome-extension:\/\/([a-p]{32})$/);
      if (extMatch) {
        if (allowedExtensionIds.length > 0) {
          return allowedExtensionIds.includes(extMatch[1]);
        }
        return true;
      }

      let originUrl;
      try {
        originUrl = new URL(origin);
      } catch {
        return false;
      }
      if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
        return false;
      }

      const originHost = originUrl.host.toLowerCase();
      const originHostname = originUrl.hostname.toLowerCase();

      // Always allow true same-origin browser requests (e.g. POST/PATCH/DELETE on own domain or Vercel host)
      const candidateHosts = [
        req?.headers?.['x-forwarded-host'],
        req?.headers?.host,
      ]
        .filter((h) => typeof h === 'string' && h.trim())
        .map((h) => h.split(',')[0].trim().toLowerCase());

      if (candidateHosts.includes(originHost)) {
        return true;
      }

      // Allow localhost / 127.0.0.1 in non-prod OR when targeting a local backend (e.g. Vite preview proxy)
      const isLoopbackOrigin = originHostname === 'localhost' || originHostname === '127.0.0.1';
      const isLoopbackTarget = candidateHosts.some(
        (h) => h.startsWith('localhost:') || h === 'localhost' || h.startsWith('127.0.0.1:') || h === '127.0.0.1'
      );
      if (isLoopbackOrigin && (!isProd || isLoopbackTarget)) {
        return true;
      }

      return false;
    },
  };
}

export function createCorsMiddleware() {
  const { isOriginAllowed } = buildCorsOptions();

  return function corsMiddleware(req, res, next) {
    const origin = req.headers?.origin;
    if (!origin) {
      return next();
    }

    if (!isOriginAllowed(origin, req)) {
      return res.status(403).json({
        error: {
          code: 'CORS_NOT_ALLOWED',
          message: 'CORS policy: Origin not allowed.',
        },
      });
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Company-Id, X-Request-Id, X-Gateway-Signature, Idempotency-Key'
    );
    res.setHeader('Access-Control-Max-Age', '600');

    if (req.method === 'OPTIONS') {
      return res.status(204).send('');
    }
    return next();
  };
}

export function createRateLimiter({
  windowMs = 60_000,
  max = 100,
  keyPrefix = 'rl',
  message = 'Too many requests. Please slow down and try again shortly.',
} = {}) {
  const buckets = new Map();

  return function rateLimitMiddleware(req, res, next) {
    const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
    if (isTestEnv && req.headers?.['x-enforce-rate-limit'] !== '1') {
      return next();
    }

    const now = Date.now();
    // Periodically prune expired buckets to keep memory bounded
    if (buckets.size > 5000) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) buckets.delete(k);
      }
    }

    const ip =
      (typeof req.headers?.['x-forwarded-for'] === 'string' &&
        req.headers['x-forwarded-for'].split(',')[0].trim()) ||
      req.socket?.remoteAddress ||
      req.connection?.remoteAddress ||
      (req.connection ? req.ip : null) ||
      'unknown';
    const tenantOrIp = req.company?.id ? `tenant:${req.company.id}:${ip}` : `ip:${ip}`;
    const key = `${keyPrefix}:${tenantOrIp}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - 1)));
      return next();
    }

    existing.count += 1;
    const remaining = Math.max(0, max - existing.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (existing.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message,
          retryAfterSeconds: retryAfterSec,
        },
      });
    }

    return next();
  };
}
