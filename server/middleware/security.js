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
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

  if (!req.path?.startsWith('/api/v1/documents')) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self';"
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

export function buildCorsOptions() {
  const envOrigins = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (process.env.VERCEL_URL) {
    envOrigins.push(`https://${process.env.VERCEL_URL.replace(/^https?:\/\//i, '')}`);
  }
  if (process.env.APP_URL) {
    envOrigins.push(process.env.APP_URL.trim());
  }

  const devAllowedPrefixes = [
    'http://localhost:',
    'http://127.0.0.1:',
    'https://localhost:',
    'https://127.0.0.1:',
  ];

  const isProd = process.env.NODE_ENV === 'production';

  return {
    envOrigins,
    devAllowedPrefixes,
    isProd,
    isOriginAllowed(origin) {
      if (!origin) return true;
      if (envOrigins.includes(origin)) return true;
      if (!isProd && devAllowedPrefixes.some((p) => origin.startsWith(p))) return true;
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

    if (!isOriginAllowed(origin)) {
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
      'Content-Type, Authorization, X-Company-Id, X-Request-Id, X-Gateway-Signature'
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
    const key = `${keyPrefix}:${ip}`;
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
