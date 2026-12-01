import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import crypto from 'crypto';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { clearOidcCaches } from '../server/services/oidcService.js';

let db;
let app;
let privateKey;
let publicJwk;
const ISSUER = 'https://sso.example.local/realms/billing';
const CLIENT_ID = 'billing-web-app';
const CLIENT_SECRET = 'oidc-test-secret';

const savedEnv = {
  OIDC_ISSUER_URL: process.env.OIDC_ISSUER_URL,
  OIDC_CLIENT_ID: process.env.OIDC_CLIENT_ID,
  OIDC_CLIENT_SECRET: process.env.OIDC_CLIENT_SECRET,
  OIDC_PROVIDER_NAME: process.env.OIDC_PROVIDER_NAME,
  OIDC_REQUIRE_MFA: process.env.OIDC_REQUIRE_MFA,
  OIDC_REQUIRE_EMAIL_VERIFIED: process.env.OIDC_REQUIRE_EMAIL_VERIFIED,
  OIDC_AUTO_PROVISION: process.env.OIDC_AUTO_PROVISION,
};

let nextIdTokenClaimsOverride = null;
let lastTokenRequestBody = null;

function signJwtRs256(payload, kid = 'test-key-1') {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${header}.${body}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey).toString('base64url');
  return `${signingInput}.${sig}`;
}

async function request(appInstance, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = { 'content-type': 'application/json', host: 'localhost:5174' };
  for (const [k, v] of Object.entries(headers)) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: normalizedHeaders,
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  const responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      getHeader(k) { return responseHeaders[k.toLowerCase()]; },
      removeHeader(k) { delete responseHeaders[k.toLowerCase()]; },
      status(code) { statusCode = code; return this; },
      redirect(codeOrUrl, maybeUrl) {
        if (typeof codeOrUrl === 'number') {
          statusCode = codeOrUrl;
          responseHeaders.location = maybeUrl;
        } else {
          statusCode = 302;
          responseHeaders.location = codeOrUrl;
        }
        resolve({ status: statusCode, headers: responseHeaders, body: null });
      },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    appInstance.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Generic Self-Hosted OIDC + PKCE Hybrid SSO', () => {
  beforeAll(async () => {
    const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    privateKey = pair.privateKey;
    publicJwk = {
      ...pair.publicKey.export({ format: 'jwk' }),
      kid: 'test-key-1',
      use: 'sig',
      alg: 'RS256',
    };

    process.env.OIDC_ISSUER_URL = ISSUER;
    process.env.OIDC_CLIENT_ID = CLIENT_ID;
    process.env.OIDC_CLIENT_SECRET = CLIENT_SECRET;
    process.env.OIDC_PROVIDER_NAME = 'Keycloak SSO';
    process.env.OIDC_REQUIRE_MFA = 'false';
    process.env.OIDC_REQUIRE_EMAIL_VERIFIED = 'true';
    process.env.OIDC_AUTO_PROVISION = 'true';

    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);

    const mockFetch = async (url, init = {}) => {
      const target = String(url);
      if (target === `${ISSUER}/.well-known/openid-configuration`) {
        return new Response(
          JSON.stringify({
            issuer: ISSUER,
            authorization_endpoint: `${ISSUER}/protocol/openid-connect/auth`,
            token_endpoint: `${ISSUER}/protocol/openid-connect/token`,
            jwks_uri: `${ISSUER}/protocol/openid-connect/certs`,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target === `${ISSUER}/protocol/openid-connect/certs`) {
        return new Response(
          JSON.stringify({ keys: [publicJwk] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (target === `${ISSUER}/protocol/openid-connect/token`) {
        const params = new URLSearchParams(String(init?.body || ''));
        lastTokenRequestBody = Object.fromEntries(params.entries());
        const now = Math.floor(Date.now() / 1000);
        const claims = {
          iss: ISSUER,
          aud: CLIENT_ID,
          exp: now + 300,
          iat: now,
          sub: 'ext-user-001',
          email: 'sso.user@example.com',
          email_verified: true,
          name: 'SSO Example User',
          ...(nextIdTokenClaimsOverride || {}),
        };
        return new Response(
          JSON.stringify({
            access_token: 'mock-access-token',
            token_type: 'Bearer',
            id_token: signJwtRs256(claims),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not Found', { status: 404 });
    };

    app = createApp(db, { authFetchImpl: mockFetch });
  });

  afterEach(() => {
    nextIdTokenClaimsOverride = null;
    lastTokenRequestBody = null;
    process.env.OIDC_REQUIRE_MFA = 'false';
    process.env.OIDC_REQUIRE_EMAIL_VERIFIED = 'true';
    process.env.OIDC_AUTO_PROVISION = 'true';
  });

  afterAll(async () => {
    clearOidcCaches();
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (db) await db.close();
  });

  it('exposes public OIDC config and preserves hybrid password login', async () => {
    const cfgRes = await request(app, 'GET', '/api/v1/auth/oidc/config');
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.data.enabled).toBe(true);
    expect(cfgRes.body.data.providerName).toBe('Keycloak SSO');
    expect(cfgRes.body.data.issuerHost).toBe('sso.example.local');
    expect(cfgRes.body.data.redirectUri).toContain('/api/v1/auth/oidc/callback');

    // Local password login continues to work alongside SSO
    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.token).toBeTruthy();
  });

  it('completes OIDC Authorization Code + PKCE S256 flow, auto-provisions isolated tenant, and blocks state/code replay', async () => {
    const startRes = await request(app, 'GET', '/api/v1/auth/oidc/login');
    expect(startRes.status).toBe(302);
    const authUrl = new URL(startRes.headers.location);
    expect(authUrl.searchParams.get('response_type')).toBe('code');
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authUrl.searchParams.get('code_challenge')).toBeTruthy();

    const state = authUrl.searchParams.get('state');
    const nonce = authUrl.searchParams.get('nonce');
    expect(state).toBeTruthy();
    expect(nonce).toBeTruthy();

    nextIdTokenClaimsOverride = {
      sub: 'kc-sub-new-user',
      email: 'new.sso.director@akmillets.com',
      email_verified: true,
      name: 'New SSO Director',
      org_name: 'SSO Director Foods',
      nonce,
      amr: ['pwd', 'otp'],
    };

    const cbRes = await request(app, 'GET', `/api/v1/auth/oidc/callback?code=auth-code-123&state=${encodeURIComponent(state)}`);
    expect(cbRes.status).toBe(302);
    const cbLocation = new URL(cbRes.headers.location, 'http://localhost:5174');
    const ssoCode = cbLocation.searchParams.get('sso_code');
    expect(ssoCode).toBeTruthy();
    expect(lastTokenRequestBody.code_verifier).toBeTruthy();
    expect(lastTokenRequestBody.client_secret).toBe(CLIENT_SECRET);

    // Replay of the same OIDC callback state must fail
    const replayCb = await request(app, 'GET', `/api/v1/auth/oidc/callback?code=auth-code-123&state=${encodeURIComponent(state)}`);
    expect(replayCb.status).toBe(302);
    expect(replayCb.headers.location).toContain('sso_error=invalid_or_expired_state');

    // Exchange one-time code for real Bearer session token
    const exRes = await request(app, 'POST', '/api/v1/auth/oidc/exchange', {
      body: { code: ssoCode },
    });
    expect(exRes.status).toBe(200);
    expect(exRes.body.data.token).toBeTruthy();
    expect(exRes.body.data.user.email).toBe('new.sso.director@akmillets.com');
    expect(exRes.body.data.activeCompany.displayName).toBe('SSO Director Foods');
    // Tenant isolation: must NOT gain access to existing AK Millet or Zenith companies
    expect(exRes.body.data.companies.length).toBe(1);

    // Replay of the one-time exchange code must be rejected
    const replayEx = await request(app, 'POST', '/api/v1/auth/oidc/exchange', {
      body: { code: ssoCode },
    });
    expect(replayEx.status).toBe(401);
  });

  it('links existing verified account preserving existing RBAC role, and rejects unverified emails or missing MFA when required', async () => {
    // 1. Unverified email claim rejected
    const start1 = await request(app, 'GET', '/api/v1/auth/oidc/login');
    const url1 = new URL(start1.headers.location);
    nextIdTokenClaimsOverride = {
      sub: 'unverified-sub',
      email: 'staff@akmillets.com',
      email_verified: false,
      nonce: url1.searchParams.get('nonce'),
    };
    const cb1 = await request(app, 'GET', `/api/v1/auth/oidc/callback?code=c1&state=${encodeURIComponent(url1.searchParams.get('state'))}`);
    expect(cb1.headers.location).toContain('sso_error=email_not_verified');

    // 2. Enforce MFA claim when OIDC_REQUIRE_MFA=true
    process.env.OIDC_REQUIRE_MFA = 'true';
    const start2 = await request(app, 'GET', '/api/v1/auth/oidc/login');
    const url2 = new URL(start2.headers.location);
    nextIdTokenClaimsOverride = {
      sub: 'no-mfa-sub',
      email: 'staff@akmillets.com',
      email_verified: true,
      nonce: url2.searchParams.get('nonce'),
      amr: ['pwd'],
    };
    const cb2 = await request(app, 'GET', `/api/v1/auth/oidc/callback?code=c2&state=${encodeURIComponent(url2.searchParams.get('state'))}`);
    expect(cb2.headers.location).toContain('sso_error=mfa_required');

    // 3. Verified email + MFA links to existing staff@akmillets.com preserving 'Billing' role
    const start3 = await request(app, 'GET', '/api/v1/auth/oidc/login');
    const url3 = new URL(start3.headers.location);
    nextIdTokenClaimsOverride = {
      sub: 'verified-staff-sub',
      email: 'staff@akmillets.com',
      email_verified: true,
      nonce: url3.searchParams.get('nonce'),
      amr: ['pwd', 'totp'],
    };
    const cb3 = await request(app, 'GET', `/api/v1/auth/oidc/callback?code=c3&state=${encodeURIComponent(url3.searchParams.get('state'))}`);
    const ssoCode3 = new URL(cb3.headers.location, 'http://localhost:5174').searchParams.get('sso_code');
    const ex3 = await request(app, 'POST', '/api/v1/auth/oidc/exchange', { body: { code: ssoCode3 } });
    expect(ex3.status).toBe(200);
    expect(ex3.body.data.user.email).toBe('staff@akmillets.com');
    expect(ex3.body.data.activeCompany.role).toBe('Billing');
  });
});
