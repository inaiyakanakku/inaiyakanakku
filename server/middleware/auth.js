import crypto from 'crypto';
import { getScopedCache } from '../lib/cache.js';

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function createAuthMiddleware(db) {
  return async function authenticate(req, res, next) {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    }

    if (!token) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or malformed Authorization header. Bearer token required.'
        }
      });
    }

    const tokenHash = hashToken(token);

    try {
      // 1. Validate session and active user in PostgreSQL
      const sessionResult = await db.query(
        `SELECT s.id AS session_id, s.user_id, s.active_company_id, s.expires_at,
                u.email_normalized, u.display_name, u.image_url, u.status AS user_status,
                u.date_format, u.time_format
         FROM sessions s
         JOIN users u ON s.user_id = u.id
         WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now();`,
        [tokenHash]
      );

      if (sessionResult.rows.length === 0) {
        return res.status(401).json({
          error: {
            code: 'SESSION_EXPIRED',
            message: 'Session has expired or been revoked. Please sign in again.'
          }
        });
      }

      const session = sessionResult.rows[0];

      if (session.user_status !== 'ACTIVE') {
        return res.status(403).json({
          error: {
            code: 'ACCOUNT_DISABLED',
            message: 'Your user account is disabled. Contact system administrator.'
          }
        });
      }

      req.user = {
        id: session.user_id,
        email: session.email_normalized,
        displayName: session.display_name,
        imageUrl: session.image_url || null,
        status: session.user_status,
        dateFormat: session.date_format || 'DD/MM/YYYY',
        timeFormat: session.time_format || '12h',
      };
      req.sessionId = session.session_id;

      // 2. Resolve Active Company Context
      // Respect X-Company-Id header if provided, otherwise fallback to session.active_company_id
      const requestedCompanyId = req.headers['x-company-id'] || session.active_company_id;

      if (requestedCompanyId) {
        const cache = getScopedCache(db);
        const authCacheKey = `auth:ctx:${session.user_id}:${requestedCompanyId}`;
        const authCtx = await cache.getOrSet(
          authCacheKey,
          60,
          async () => {
            const membershipResult = await db.query(
              `SELECT cm.company_id, cm.status AS membership_status,
                      c.legal_name, c.display_name, c.country_code, c.timezone, c.base_currency, c.status AS company_status
               FROM company_memberships cm
               JOIN companies c ON cm.company_id = c.id
               WHERE cm.user_id = $1 AND cm.company_id = $2;`,
              [session.user_id, requestedCompanyId]
            );

            if (membershipResult.rows.length === 0) {
              return null;
            }
            const m = membershipResult.rows[0];
            if (m.membership_status !== 'ACTIVE' || m.company_status !== 'ACTIVE') {
              return null;
            }

            const [permissionsResult, rolesResult] = await Promise.all([
              db.query(
                `SELECT DISTINCT rp.permission_key
                 FROM user_role_assignments ura
                 JOIN role_permissions rp ON ura.role_id = rp.role_id
                 WHERE ura.company_id = $1 AND ura.user_id = $2;`,
                [m.company_id, session.user_id]
              ),
              db.query(
                `SELECT r.id, r.role_name, r.is_system
                 FROM user_role_assignments ura
                 JOIN roles r ON ura.role_id = r.id
                 WHERE ura.company_id = $1 AND ura.user_id = $2;`,
                [m.company_id, session.user_id]
              ),
            ]);

            return {
              company: {
                id: m.company_id,
                legalName: m.legal_name,
                displayName: m.display_name,
                countryCode: m.country_code,
                timezone: m.timezone,
                baseCurrency: m.base_currency,
              },
              permissions: permissionsResult.rows.map((r) => r.permission_key),
              roles: rolesResult.rows.map((r) => r.role_name),
            };
          },
          { jitterRatio: 0.1 }
        );

        if (authCtx?.company) {
          req.company = authCtx.company;
          req.permissions = new Set(authCtx.permissions || []);
          req.roles = authCtx.roles || [];
          req.isOwner = req.roles.includes('Owner');
        }
      }

      next();
    } catch (err) {
      console.error('[AuthMiddleware] Error verifying authentication:', err);
      return res.status(500).json({
        error: {
          code: 'INTERNAL_AUTH_ERROR',
          message: 'An error occurred while authenticating request.'
        }
      });
    }
  };
}

export function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (!req.company) {
      return res.status(400).json({
        error: {
          code: 'COMPANY_CONTEXT_REQUIRED',
          message: 'This operation requires an active company context. Select or switch company.'
        }
      });
    }

    if (req.isOwner || (req.permissions && req.permissions.has(permissionKey))) {
      return next();
    }

    return res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: `Forbidden: Missing required permission '${permissionKey}'`
      }
    });
  };
}
