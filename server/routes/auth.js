import express from 'express';
import bcrypt from 'bcryptjs';
import { generateToken, hashToken } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';

export function createAuthRouter(db, authenticate) {
  const router = express.Router();

  // POST /api/v1/auth/login
  router.post('/login', async (req, res) => {
    const { email, password } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Both email and password are required.'
        }
      });
    }

    const emailNormalized = email.trim().toLowerCase();
    if (emailNormalized.length > 254 || password.length > 256) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid credential input length.'
        }
      });
    }

    try {
      const userResult = await db.query(
        `SELECT * FROM users WHERE email_normalized = $1;`,
        [emailNormalized]
      );

      if (userResult.rows.length === 0) {
        return res.status(401).json({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password.'
          }
        });
      }

      const user = userResult.rows[0];

      if (user.status !== 'ACTIVE') {
        return res.status(403).json({
          error: {
            code: 'ACCOUNT_DISABLED',
            message: 'This account has been disabled. Please contact support.'
          }
        });
      }

      // Strictly verify password against bcrypt hash
      let passwordMatches = false;
      try {
        passwordMatches = await bcrypt.compare(password, user.password_hash);
      } catch (e) {
        passwordMatches = false;
      }

      if (!passwordMatches) {
        return res.status(401).json({
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password.'
          }
        });
      }

      // Load all authorized companies for this user
      const companiesResult = await db.query(
        `SELECT c.id, c.legal_name, c.display_name, c.country_code, c.timezone, c.base_currency, c.status,
                r.role_name
         FROM company_memberships cm
         JOIN companies c ON cm.company_id = c.id
         LEFT JOIN user_role_assignments ura ON ura.company_id = c.id AND ura.user_id = cm.user_id
         LEFT JOIN roles r ON ura.role_id = r.id
         WHERE cm.user_id = $1 AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE'
         ORDER BY c.created_at ASC;`,
        [user.id]
      );

      const companies = companiesResult.rows;
      const defaultCompany = companies.length > 0 ? companies[0] : null;

      // Generate session token and store sha256 hash in PostgreSQL
      const rawToken = generateToken();
      const tokenHash = hashToken(rawToken);

      const sessionResult = await db.query(
        `INSERT INTO sessions 
          (user_id, token_hash, active_company_id, expires_at, ip_address, user_agent, created_at)
         VALUES 
          ($1, $2, $3, now() + interval '7 days', $4, $5, now())
         RETURNING id, expires_at;`,
        [
          user.id,
          tokenHash,
          defaultCompany ? defaultCompany.id : null,
          req.ip || '127.0.0.1',
          req.headers['user-agent'] || 'unknown'
        ]
      );

      const session = sessionResult.rows[0];

      // Audit log the sign-in
      await recordAudit(db, {
        companyId: defaultCompany ? defaultCompany.id : null,
        actorUserId: user.id,
        action: 'AUTH_LOGIN',
        targetType: 'user',
        targetId: user.id,
        details: { email: user.email_normalized, companyId: defaultCompany?.id },
        ipAddress: req.ip
      });

      return res.status(200).json({
        data: {
          token: rawToken,
          expiresAt: session.expires_at,
          user: {
            id: user.id,
            email: user.email_normalized,
            displayName: user.display_name,
            imageUrl: user.image_url || null,
            status: user.status
          },
          activeCompany: defaultCompany ? {
            id: defaultCompany.id,
            legalName: defaultCompany.legal_name,
            displayName: defaultCompany.display_name,
            countryCode: defaultCompany.country_code,
            timezone: defaultCompany.timezone,
            baseCurrency: defaultCompany.base_currency,
            role: defaultCompany.role_name
          } : null,
          companies: companies.map(c => ({
            id: c.id,
            displayName: c.display_name,
            legalName: c.legal_name,
            baseCurrency: c.base_currency,
            role: c.role_name
          }))
        }
      });
    } catch (err) {
      console.error('[AuthRoute] Login error:', err);
      return res.status(500).json({
        error: {
          code: 'LOGIN_FAILED',
          message: 'An internal error occurred during login.'
        }
      });
    }
  });

  // POST /api/v1/auth/register
  router.post('/register', async (req, res) => {
    const { email, password, displayName, companyName, countryCode = 'IN', baseCurrency = 'INR' } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof displayName !== 'string' ||
      typeof companyName !== 'string' ||
      !email.trim() ||
      !password ||
      !displayName.trim() ||
      !companyName.trim()
    ) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Email, password, your name, and company name are required.'
        }
      });
    }

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please provide a valid email address.'
        }
      });
    }

    if (password.length < 8 || password.length > 256) {
      return res.status(400).json({
        error: {
          code: 'WEAK_PASSWORD',
          message: 'Password must be between 8 and 256 characters long.'
        }
      });
    }

    const emailNormalized = email.trim().toLowerCase();

    try {
      // Check existing user
      const existingUser = await db.query(
        `SELECT id FROM users WHERE email_normalized = $1;`,
        [emailNormalized]
      );

      if (existingUser.rows.length > 0) {
        return res.status(409).json({
          error: {
            code: 'EMAIL_ALREADY_EXISTS',
            message: 'An account with this email already exists. Please sign in instead.'
          }
        });
      }

      // Hash password with cost factor 12
      const passwordHash = await bcrypt.hash(password, 12);

      // Perform transaction to create User + Company + Membership + Owner Role + Session
      await db.exec('BEGIN;');

      // 1. Insert User
      const userResult = await db.query(
        `INSERT INTO users (email_normalized, display_name, password_hash, status)
         VALUES ($1, $2, $3, 'ACTIVE')
         RETURNING id, email_normalized, display_name, status, created_at;`,
        [emailNormalized, displayName.trim(), passwordHash]
      );
      const newUser = userResult.rows[0];

      // 2. Insert Company
      const companyResult = await db.query(
        `INSERT INTO companies (legal_name, display_name, country_code, timezone, base_currency, status)
         VALUES ($1, $2, $3, 'Asia/Kolkata', $4, 'ACTIVE')
         RETURNING *;`,
        [companyName.trim(), companyName.trim(), countryCode.toUpperCase(), baseCurrency.toUpperCase()]
      );
      const newCompany = companyResult.rows[0];

      // 3. Insert Company Membership
      await db.query(
        `INSERT INTO company_memberships (company_id, user_id, status)
         VALUES ($1, $2, 'ACTIVE');`,
        [newCompany.id, newUser.id]
      );

      // 4. Assign Owner Role (00000000-0000-0000-0000-000000000001 is the system Owner role)
      await db.query(
        `INSERT INTO user_role_assignments (company_id, user_id, role_id)
         VALUES ($1, $2, '00000000-0000-0000-0000-000000000001');`,
        [newCompany.id, newUser.id]
      );

      // 5. Create Session
      const rawToken = generateToken();
      const tokenHash = hashToken(rawToken);

      const sessionResult = await db.query(
        `INSERT INTO sessions 
          (user_id, token_hash, active_company_id, expires_at, ip_address, user_agent, created_at)
         VALUES 
          ($1, $2, $3, now() + interval '7 days', $4, $5, now())
         RETURNING id, expires_at;`,
        [
          newUser.id,
          tokenHash,
          newCompany.id,
          req.ip || '127.0.0.1',
          req.headers['user-agent'] || 'unknown'
        ]
      );
      const session = sessionResult.rows[0];

      await db.exec('COMMIT;');

      // 6. Record Audit
      await recordAudit(db, {
        companyId: newCompany.id,
        actorUserId: newUser.id,
        action: 'AUTH_REGISTER',
        targetType: 'company',
        targetId: newCompany.id,
        details: { companyName: newCompany.display_name, email: newUser.email_normalized },
        ipAddress: req.ip
      });

      return res.status(201).json({
        data: {
          token: rawToken,
          expiresAt: session.expires_at,
          user: {
            id: newUser.id,
            email: newUser.email_normalized,
            displayName: newUser.display_name,
            imageUrl: newUser.image_url || null,
            status: newUser.status
          },
          activeCompany: {
            id: newCompany.id,
            legalName: newCompany.legal_name,
            displayName: newCompany.display_name,
            countryCode: newCompany.country_code,
            timezone: newCompany.timezone,
            baseCurrency: newCompany.base_currency,
            role: 'Owner'
          },
          companies: [{
            id: newCompany.id,
            displayName: newCompany.display_name,
            legalName: newCompany.legal_name,
            baseCurrency: newCompany.base_currency,
            role: 'Owner'
          }]
        }
      });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[AuthRoute] Registration error:', err);
      return res.status(500).json({
        error: {
          code: 'REGISTRATION_FAILED',
          message: 'An internal error occurred during registration.'
        }
      });
    }
  });

  // POST /api/v1/auth/logout
  router.post('/logout', authenticate, async (req, res) => {
    try {
      await db.query(
        `UPDATE sessions SET revoked_at = now() WHERE id = $1;`,
        [req.sessionId]
      );

      await recordAudit(db, {
        companyId: req.company?.id,
        actorUserId: req.user.id,
        action: 'AUTH_LOGOUT',
        targetType: 'session',
        targetId: req.sessionId,
        ipAddress: req.ip
      });

      return res.status(200).json({
        data: {
          success: true,
          message: 'Signed out successfully.'
        }
      });
    } catch (err) {
      console.error('[AuthRoute] Logout error:', err);
      return res.status(500).json({
        error: {
          code: 'LOGOUT_FAILED',
          message: 'Failed to revoke session.'
        }
      });
    }
  });

  // POST /api/v1/auth/refresh
  router.post('/refresh', authenticate, async (req, res) => {
    try {
      const result = await db.query(
        `UPDATE sessions 
         SET expires_at = now() + interval '7 days'
         WHERE id = $1 AND revoked_at IS NULL
         RETURNING expires_at;`,
        [req.sessionId]
      );

      return res.status(200).json({
        data: {
          success: true,
          expiresAt: result.rows[0].expires_at
        }
      });
    } catch (err) {
      console.error('[AuthRoute] Refresh error:', err);
      return res.status(500).json({
        error: {
          code: 'REFRESH_FAILED',
          message: 'Failed to refresh session.'
        }
      });
    }
  });

  // PATCH /api/v1/auth/profile (Update authenticated user's display name and profile image)
  router.patch('/profile', authenticate, async (req, res) => {
    const { displayName, imageUrl, image_url } = req.body || {};
    const hasImageUpdate = imageUrl !== undefined || image_url !== undefined;
    const targetImageUrl = imageUrl !== undefined ? imageUrl : image_url;

    if (!displayName && !hasImageUpdate) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'At least displayName or imageUrl must be provided.' }
      });
    }

    try {
      const result = await db.query(
        `UPDATE users
         SET display_name = CASE WHEN $1::boolean THEN $2 ELSE display_name END,
             image_url = CASE WHEN $3::boolean THEN $4 ELSE image_url END,
             updated_at = now()
         WHERE id = $5
         RETURNING id, email_normalized, display_name, image_url, status;`,
        [
          Boolean(displayName && displayName.trim().length >= 2),
          displayName ? displayName.trim() : null,
          hasImageUpdate,
          targetImageUrl || null,
          req.user.id
        ]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      }

      const updatedUser = result.rows[0];

      return res.status(200).json({
        data: {
          id: updatedUser.id,
          email: updatedUser.email_normalized,
          displayName: updatedUser.display_name,
          imageUrl: updatedUser.image_url,
          status: updatedUser.status
        }
      });
    } catch (err) {
      console.error('[AuthRoute] Update profile error:', err);
      return res.status(500).json({
        error: { code: 'UPDATE_FAILED', message: 'Failed to update user profile.' }
      });
    }
  });

  return router;
}
