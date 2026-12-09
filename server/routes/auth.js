import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { generateToken, hashToken } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { sendEmail, resolveAppBaseUrl, escapeHtml } from '../services/emailService.js';
import { resolveAssetUrlForStorage } from '../services/objectStorage.js';
import {
  getOidcConfig,
  getGoogleOidcConfig,
  resolveRedirectUri,
  generatePkceVerifier,
  computePkceChallenge,
  generateRandomState,
  fetchDiscoveryDocument,
  exchangeCodeForTokens,
  verifyIdToken,
} from '../services/oidcService.js';

function sendRedirect(res, location) {
  if (typeof res.redirect === 'function') {
    return res.redirect(302, location);
  }
  res.setHeader('Location', location);
  return res.status(302).end();
}

function sanitizeRelativeRedirect(raw) {
  const s = String(raw || '/').trim();
  if (/^inaiyakanakku:\/\/[a-z0-9_/-]*$/i.test(s)) {
    return s;
  }
  if (/^https:\/\/[a-p]{32}\.chromiumapp\.org(?:\/[a-z0-9_/-]*)?$/i.test(s)) {
    return s;
  }
  if (/^\/(?!\/|\\)/.test(s) && !s.includes('://')) {
    return s;
  }
  return '/';
}

function appendQueryParam(pathStr, key, value) {
  const [beforeHash, hashPart] = String(pathStr || '/').split('#');
  const sep = beforeHash.includes('?') ? '&' : '?';
  const next = `${beforeHash}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
  return hashPart !== undefined ? `${next}#${hashPart}` : next;
}

async function issueUserSession(db, user, req) {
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
      req.headers['user-agent'] || 'unknown',
    ]
  );

  return {
    token: rawToken,
    expiresAt: sessionResult.rows[0].expires_at,
    sessionId: sessionResult.rows[0].id,
    user: {
      id: user.id,
      email: user.email_normalized,
      displayName: user.display_name,
      imageUrl: user.image_url || null,
      status: user.status,
    },
    activeCompany: defaultCompany
      ? {
          id: defaultCompany.id,
          legalName: defaultCompany.legal_name,
          displayName: defaultCompany.display_name,
          countryCode: defaultCompany.country_code,
          timezone: defaultCompany.timezone,
          baseCurrency: defaultCompany.base_currency,
          role: defaultCompany.role_name,
        }
      : null,
    companies: companies.map((c) => ({
      id: c.id,
      displayName: c.display_name,
      legalName: c.legal_name,
      baseCurrency: c.base_currency,
      role: c.role_name,
    })),
  };
}

export function createAuthRouter(db, authenticate, options = {}) {
  const router = express.Router();
  const fetchImpl = options.fetchImpl || fetch;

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

      // Load authorized companies and issue server-tracked SHA-256 session
      const sessionPayload = await issueUserSession(db, user, req);

      // Audit log the sign-in
      await recordAudit(db, {
        companyId: sessionPayload.activeCompany ? sessionPayload.activeCompany.id : null,
        actorUserId: user.id,
        action: 'AUTH_LOGIN',
        targetType: 'user',
        targetId: user.id,
        details: { email: user.email_normalized, companyId: sessionPayload.activeCompany?.id },
        ipAddress: req.ip,
      });

      return res.status(200).json({
        data: {
          token: sessionPayload.token,
          expiresAt: sessionPayload.expiresAt,
          user: sessionPayload.user,
          activeCompany: sessionPayload.activeCompany,
          companies: sessionPayload.companies,
        },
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
    const resolvedAvatar = hasImageUpdate
      ? await resolveAssetUrlForStorage(imageUrl !== undefined ? imageUrl : image_url, {
          companyId: req.company?.id || req.user.id,
          folder: 'avatars',
        })
      : { url: undefined };
    const targetImageUrl = resolvedAvatar.url;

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

  // =========================================================================
  // GENERIC OIDC / OAUTH 2.1 + PKCE HYBRID SSO ENDPOINTS
  // =========================================================================

  // GET /api/v1/auth/oidc/config — Non-secret provider status for login button & admin UI
  router.get('/oidc/config', (req, res) => {
    const config = getOidcConfig();
    const googleConfig = getGoogleOidcConfig();
    return res.status(200).json({
      data: {
        enabled: config.enabled,
        providerName: config.providerName,
        issuerHost: config.enabled ? config.issuerHost : null,
        requireMfa: config.requireMfa,
        autoProvision: config.autoProvision,
        redirectUri: resolveRedirectUri(req, config),
        googleEnabled: googleConfig.enabled,
        googleRedirectUri: resolveRedirectUri(req, googleConfig, '/api/v1/auth/google/callback'),
      },
    });
  });

  async function handleOidcLogin(req, res, config, callbackPath) {
    try {
      const discovery = await fetchDiscoveryDocument(config.issuerUrl, fetchImpl);
      const state = generateRandomState();
      const nonce = generateRandomState();
      const codeVerifier = generatePkceVerifier();
      const codeChallenge = computePkceChallenge(codeVerifier);
      const redirectUri = resolveRedirectUri(req, config, callbackPath);
      const redirectAfter = sanitizeRelativeRedirect(req.query?.redirect_after);

      await db.query(
        `INSERT INTO oidc_auth_states (state, code_verifier, nonce, redirect_after, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '10 minutes');`,
        [state, codeVerifier, nonce, redirectAfter]
      );

      const authUrl = new URL(discovery.authorization_endpoint);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('client_id', config.clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('scope', config.scopes);
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      if (/accounts\.google\.com/i.test(config.issuerHost || '')) {
        authUrl.searchParams.set('prompt', 'select_account');
      }

      return sendRedirect(res, authUrl.toString());
    } catch (err) {
      console.error('[OIDC Login] Initiation failed:', err.message);
      return sendRedirect(res, appendQueryParam('/', 'sso_error', 'oidc_unavailable'));
    }
  }

  async function handleOidcCallback(req, res, config, callbackPath) {
    if (req.query?.error) {
      return sendRedirect(res, appendQueryParam('/', 'sso_error', String(req.query.error)));
    }

    const code = typeof req.query?.code === 'string' ? req.query.code : '';
    const state = typeof req.query?.state === 'string' ? req.query.state : '';
    if (!code || !state) {
      return sendRedirect(res, appendQueryParam('/', 'sso_error', 'missing_code_or_state'));
    }

    try {
      // Atomically consume PKCE/CSRF state (prevents replay)
      const stateRes = await db.query(
        `UPDATE oidc_auth_states
         SET used_at = now()
         WHERE state = $1 AND used_at IS NULL AND expires_at > now()
         RETURNING code_verifier, nonce, redirect_after;`,
        [state]
      );

      if (stateRes.rows.length === 0) {
        return sendRedirect(res, appendQueryParam('/', 'sso_error', 'invalid_or_expired_state'));
      }

      const { code_verifier: codeVerifier, nonce, redirect_after: redirectAfter } = stateRes.rows[0];
      const discovery = await fetchDiscoveryDocument(config.issuerUrl, fetchImpl);
      const redirectUri = resolveRedirectUri(req, config, callbackPath);

      const tokens = await exchangeCodeForTokens({
        tokenEndpoint: discovery.token_endpoint,
        code,
        codeVerifier,
        redirectUri,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        fetchImpl,
      });

      const claims = await verifyIdToken(tokens.id_token, {
        expectedIssuer: discovery.issuer || config.issuerUrl,
        expectedClientId: config.clientId,
        expectedNonce: nonce,
        jwksUri: discovery.jwks_uri,
        requireMfa: config.requireMfa,
        fetchImpl,
      });

      const providerIssuer = String(claims.iss).trim().replace(/\/+$/, '');
      const externalSubject = String(claims.sub).trim();
      const rawEmail = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
      const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
      const displayNameClaim = String(
        claims.name ||
        claims.preferred_username ||
        (rawEmail ? rawEmail.split('@')[0] : 'SSO User')
      ).trim();
      const amrClaims = Array.isArray(claims.amr) ? claims.amr : [];

      let user = null;

      // 1. Lookup explicit identity binding first
      const identityRes = await db.query(
        `SELECT u.*
         FROM user_identities ui
         JOIN users u ON ui.user_id = u.id
         WHERE ui.provider_issuer = $1 AND ui.external_subject = $2;`,
        [providerIssuer, externalSubject]
      );

      if (identityRes.rows.length > 0) {
        user = identityRes.rows[0];
      } else {
        // 2. Match existing local user ONLY when email is verified (or requirement disabled explicitly)
        if (!rawEmail) {
          return sendRedirect(res, appendQueryParam('/', 'sso_error', 'email_claim_required'));
        }
        if (config.requireEmailVerified && !emailVerified) {
          return sendRedirect(res, appendQueryParam('/', 'sso_error', 'email_not_verified'));
        }

        const existingUserRes = await db.query(
          `SELECT * FROM users WHERE email_normalized = $1;`,
          [rawEmail]
        );

        if (existingUserRes.rows.length > 0) {
          user = existingUserRes.rows[0];
          if (user.status !== 'ACTIVE') {
            return sendRedirect(res, appendQueryParam('/', 'sso_error', 'account_disabled'));
          }
          await db.query(
            `INSERT INTO user_identities (user_id, provider_issuer, external_subject, email_normalized, amr_claims)
             VALUES ($1, $2, $3, $4, $5::jsonb)
             ON CONFLICT (provider_issuer, external_subject) DO NOTHING;`,
            [user.id, providerIssuer, externalSubject, rawEmail, JSON.stringify(amrClaims)]
          );
        } else {
          // 3. Auto-provision new user + dedicated isolated workspace if enabled
          if (!config.autoProvision) {
            return sendRedirect(res, appendQueryParam('/', 'sso_error', 'user_not_provisioned'));
          }

          const safeDisplayName = displayNameClaim.length >= 2 ? displayNameClaim : `${displayNameClaim || 'SSO'} User`;
          const orgNameClaim = String(claims.org_name || claims.organization || `${safeDisplayName}'s Workspace`).trim();
          const nonLoginSentinel = `!oidc_only_${crypto.randomBytes(32).toString('hex')}`;

          await db.exec('BEGIN;');
          try {
            const newUserRes = await db.query(
              `INSERT INTO users (email_normalized, display_name, password_hash, status)
               VALUES ($1, $2, $3, 'ACTIVE')
               RETURNING *;`,
              [rawEmail, safeDisplayName, nonLoginSentinel]
            );
            user = newUserRes.rows[0];

            const newCompRes = await db.query(
              `INSERT INTO companies (legal_name, display_name, country_code, timezone, base_currency, status)
               VALUES ($1, $2, 'IN', 'Asia/Kolkata', 'INR', 'ACTIVE')
               RETURNING id;`,
              [orgNameClaim, orgNameClaim]
            );
            const newCompanyId = newCompRes.rows[0].id;

            await db.query(
              `INSERT INTO company_memberships (company_id, user_id, status)
               VALUES ($1, $2, 'ACTIVE');`,
              [newCompanyId, user.id]
            );
            await db.query(
              `INSERT INTO user_role_assignments (company_id, user_id, role_id)
               VALUES ($1, $2, '00000000-0000-0000-0000-000000000001');`,
              [newCompanyId, user.id]
            );
            await db.query(
              `INSERT INTO user_identities (user_id, provider_issuer, external_subject, email_normalized, amr_claims)
               VALUES ($1, $2, $3, $4, $5::jsonb);`,
              [user.id, providerIssuer, externalSubject, rawEmail, JSON.stringify(amrClaims)]
            );
            await db.exec('COMMIT;');
          } catch (txErr) {
            await db.exec('ROLLBACK;');
            throw txErr;
          }
        }
      }

      if (!user || user.status !== 'ACTIVE') {
        return sendRedirect(res, appendQueryParam('/', 'sso_error', 'account_disabled'));
      }

      await db.query(
        `UPDATE user_identities
         SET last_login_at = now(), amr_claims = $1::jsonb, email_normalized = COALESCE($2, email_normalized)
         WHERE provider_issuer = $3 AND external_subject = $4;`,
        [JSON.stringify(amrClaims), rawEmail || null, providerIssuer, externalSubject]
      );

      // Issue 60-second single-use exchange code (never pass Bearer session tokens in URL)
      const oneTimeCode = generateToken();
      const oneTimeCodeHash = hashToken(oneTimeCode);
      await db.query(
        `INSERT INTO oidc_exchange_codes (code_hash, user_id, provider_issuer, amr_claims, expires_at)
         VALUES ($1, $2, $3, $4::jsonb, now() + interval '60 seconds');`,
        [oneTimeCodeHash, user.id, providerIssuer, JSON.stringify(amrClaims)]
      );

      return sendRedirect(res, appendQueryParam(redirectAfter || '/', 'sso_code', oneTimeCode));
    } catch (err) {
      console.error('[OIDC Callback] Verification failed:', err.message);
      const safeReason = err.message.includes('MFA') ? 'mfa_required' : 'oidc_verification_failed';
      return sendRedirect(res, appendQueryParam('/', 'sso_error', safeReason));
    }
  }

  // GET /api/v1/auth/oidc/login — Initiates Authorization Code + PKCE (S256) flow
  router.get('/oidc/login', async (req, res) => {
    const config = getOidcConfig();
    if (!config.enabled) {
      return res.status(404).json({
        error: {
          code: 'OIDC_NOT_CONFIGURED',
          message: 'External OIDC SSO is not configured. Set OIDC_ISSUER_URL and OIDC_CLIENT_ID.',
        },
      });
    }
    return handleOidcLogin(req, res, config, '/api/v1/auth/oidc/callback');
  });

  // GET /api/v1/auth/oidc/callback — Validates state, exchanges code+PKCE, verifies JWKS ID token
  router.get('/oidc/callback', async (req, res) => {
    const config = getOidcConfig();
    if (!config.enabled) {
      return sendRedirect(res, appendQueryParam('/', 'sso_error', 'oidc_not_configured'));
    }
    return handleOidcCallback(req, res, config, '/api/v1/auth/oidc/callback');
  });

  // GET /api/v1/auth/google/login — Initiates Google OAuth / OIDC + PKCE Sign-In
  router.get('/google/login', async (req, res) => {
    const config = getGoogleOidcConfig();
    if (!config.enabled) {
      return sendRedirect(res, appendQueryParam('/', 'sso_error', 'google_not_configured'));
    }
    return handleOidcLogin(req, res, config, '/api/v1/auth/google/callback');
  });

  // GET /api/v1/auth/google/callback — Validates Google state, exchanges code+PKCE, verifies JWKS ID token
  router.get('/google/callback', async (req, res) => {
    const config = getGoogleOidcConfig();
    if (!config.enabled) {
      return sendRedirect(res, appendQueryParam('/', 'sso_error', 'google_not_configured'));
    }
    return handleOidcCallback(req, res, config, '/api/v1/auth/google/callback');
  });

  // POST /api/v1/auth/oidc/exchange — Exchanges one-time sso_code for Bearer session token
  router.post('/oidc/exchange', async (req, res) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!rawCode) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Missing SSO exchange code.' },
      });
    }

    try {
      const codeHash = hashToken(rawCode);
      const consumedRes = await db.query(
        `UPDATE oidc_exchange_codes
         SET used_at = now()
         WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()
         RETURNING user_id, provider_issuer, amr_claims;`,
        [codeHash]
      );

      if (consumedRes.rows.length === 0) {
        return res.status(401).json({
          error: { code: 'INVALID_SSO_CODE', message: 'SSO exchange code is invalid or expired. Please sign in again.' },
        });
      }

      const { user_id: userId, provider_issuer: providerIssuer, amr_claims: amrClaims } = consumedRes.rows[0];
      const userRes = await db.query(`SELECT * FROM users WHERE id = $1;`, [userId]);
      if (userRes.rows.length === 0 || userRes.rows[0].status !== 'ACTIVE') {
        return res.status(403).json({
          error: { code: 'ACCOUNT_DISABLED', message: 'Your user account is disabled. Contact administrator.' },
        });
      }

      const user = userRes.rows[0];
      const sessionPayload = await issueUserSession(db, user, req);

      let needsOnboarding = false;
      if (sessionPayload.activeCompany?.id) {
        const profRes = await db.query(
          `SELECT contact_phone, city, address_line1 FROM company_profiles WHERE company_id = $1;`,
          [sessionPayload.activeCompany.id]
        );
        const prof = profRes.rows[0];
        const hasPlaceholderName = /'s Workspace$/i.test(sessionPayload.activeCompany.displayName || '');
        needsOnboarding = !prof || (hasPlaceholderName && !prof.contact_phone && !prof.city && !prof.address_line1);
      }

      await recordAudit(db, {
        companyId: sessionPayload.activeCompany ? sessionPayload.activeCompany.id : null,
        actorUserId: user.id,
        action: 'AUTH_OIDC_LOGIN',
        targetType: 'user',
        targetId: user.id,
        details: {
          email: user.email_normalized,
          providerIssuer,
          amr: amrClaims,
          companyId: sessionPayload.activeCompany?.id || null,
          needsOnboarding,
        },
        ipAddress: req.ip,
      });

      return res.status(200).json({
        data: {
          token: sessionPayload.token,
          expiresAt: sessionPayload.expiresAt,
          user: sessionPayload.user,
          activeCompany: sessionPayload.activeCompany,
          companies: sessionPayload.companies,
          needsOnboarding,
          authMethod: 'oidc',
        },
      });
    } catch (err) {
      console.error('[OIDC Exchange] Error issuing session:', err);
      return res.status(500).json({
        error: { code: 'OIDC_EXCHANGE_FAILED', message: 'Failed to complete SSO login.' },
      });
    }
  });

  // POST /api/v1/auth/forgot-password
  router.post('/forgot-password', async (req, res) => {
    const rawEmail = req.body?.email;
    if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Please enter your email address.' },
      });
    }

    const emailNormalized = rawEmail.trim().toLowerCase();
    if (emailNormalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized)) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Please enter a valid email address.' },
      });
    }

    try {
      const userRes = await db.query(
        `SELECT id, email_normalized, display_name, status FROM users WHERE email_normalized = $1;`,
        [emailNormalized]
      );

      if (userRes.rows.length > 0 && userRes.rows[0].status === 'ACTIVE') {
        const user = userRes.rows[0];
        const rawResetToken = generateToken();
        const resetTokenHash = hashToken(rawResetToken);

        await db.query(
          `UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL;`,
          [user.id]
        );
        await db.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
           VALUES ($1, $2, now() + interval '30 minutes');`,
          [user.id, resetTokenHash]
        );

        const baseUrl = resolveAppBaseUrl(req);
        const resetUrl = `${baseUrl}/#/reset-password?token=${encodeURIComponent(rawResetToken)}`;
        const safeName = escapeHtml(user.display_name || user.email_normalized);
        const safeUrl = escapeHtml(resetUrl);

        const html = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="margin: 0 0 12px; color: #047857; font-size: 20px;">Reset your Inaiya Kanakku password</h2>
            <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6; color: #334155;">
              Hi ${safeName},<br/><br/>
              We received a request to reset the password for your Inaiya Kanakku account (<strong>${escapeHtml(user.email_normalized)}</strong>).
            </p>
            <div style="margin: 24px 0;">
              <a href="${safeUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
                Reset Password
              </a>
            </div>
            <p style="margin: 0 0 12px; font-size: 12px; line-height: 1.6; color: #64748b;">
              This link expires in 30 minutes. If the button doesn't work, copy and paste this URL into your browser:<br/>
              <a href="${safeUrl}" style="color: #047857; word-break: break-all;">${safeUrl}</a>
            </p>
            <p style="margin: 16px 0 0; font-size: 12px; color: #94a3b8;">
              If you didn't request this, you can safely ignore this email.
            </p>
          </div>
        `;
        const text = `Reset your Inaiya Kanakku password\n\nHi ${user.display_name || user.email_normalized},\n\nOpen this link to reset your password (expires in 30 minutes):\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`;

        const mailResult = await sendEmail(db, {
          companyId: null,
          to: user.email_normalized,
          toName: user.display_name || '',
          subject: 'Reset your Inaiya Kanakku password',
          html,
          text,
          baseUrl,
        });

        if (!mailResult?.sent) {
          console.error('[Forgot Password] Failed to send reset email:', mailResult?.error || mailResult?.reason);
          return res.status(502).json({
            error: {
              code: 'EMAIL_DELIVERY_FAILED',
              message: mailResult?.error || mailResult?.reason || 'Unable to send reset email right now. Please check email delivery configuration.',
            },
          });
        }
      }

      return res.status(200).json({
        data: {
          message: 'If an account exists for that email, a password reset link has been sent.',
        },
      });
    } catch (err) {
      console.error('[Forgot Password] Error:', err);
      return res.status(500).json({
        error: { code: 'FORGOT_PASSWORD_ERROR', message: 'Failed to process password reset request.' },
      });
    }
  });

  // POST /api/v1/auth/reset-password
  router.post('/reset-password', async (req, res) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawToken || !newPassword) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Reset token and new password are required.' },
      });
    }
    if (newPassword.length < 6 || newPassword.length > 256) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Password must be between 6 and 256 characters.' },
      });
    }

    try {
      const tokenHash = hashToken(rawToken);
      const tokenRes = await db.query(
        `SELECT prt.id, prt.user_id, prt.expires_at, prt.used_at, u.email_normalized
         FROM password_reset_tokens prt
         JOIN users u ON u.id = prt.user_id
         WHERE prt.token_hash = $1;`,
        [tokenHash]
      );

      if (tokenRes.rows.length === 0) {
        return res.status(400).json({
          error: { code: 'INVALID_RESET_TOKEN', message: 'Invalid or expired password reset link.' },
        });
      }

      const row = tokenRes.rows[0];
      if (row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
        return res.status(400).json({
          error: { code: 'EXPIRED_RESET_TOKEN', message: 'This password reset link has expired. Please request a new one.' },
        });
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      await db.query(
        `UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2;`,
        [passwordHash, row.user_id]
      );
      await db.query(
        `UPDATE password_reset_tokens SET used_at = now() WHERE id = $1;`,
        [row.id]
      );
      await db.query(
        `DELETE FROM sessions WHERE user_id = $1;`,
        [row.user_id]
      );

      return res.status(200).json({
        data: {
          message: 'Password updated successfully. You can now sign in with your new password.',
          email: row.email_normalized,
        },
      });
    } catch (err) {
      console.error('[Reset Password] Error:', err);
      return res.status(500).json({
        error: { code: 'RESET_PASSWORD_ERROR', message: 'Failed to reset password.' },
      });
    }
  });

  return router;
}
