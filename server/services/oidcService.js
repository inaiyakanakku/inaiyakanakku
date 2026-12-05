import crypto from 'crypto';
import { CircuitBreaker, fetchWithTimeout, retryWithJitter } from '../lib/resilience.js';

const discoveryCache = new Map();
const jwksCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const oidcBreaker = new CircuitBreaker('oidc-idp', {
  failureThreshold: 4,
  cooldownMs: 30000,
  halfOpenMaxProbes: 1,
  isFailure: (err) => !err?.status || err.status >= 500 || err.name === 'AbortError',
});

const JWT_ALG_TO_NODE_DIGEST = {
  RS256: { digest: 'RSA-SHA256', padding: undefined },
  RS384: { digest: 'RSA-SHA384', padding: undefined },
  RS512: { digest: 'RSA-SHA512', padding: undefined },
  PS256: { digest: 'RSA-SHA256', padding: crypto.constants.RSA_PKCS1_PSS_PADDING },
  PS384: { digest: 'RSA-SHA384', padding: crypto.constants.RSA_PKCS1_PSS_PADDING },
  PS512: { digest: 'RSA-SHA512', padding: crypto.constants.RSA_PKCS1_PSS_PADDING },
  ES256: { digest: 'SHA256', dsaEncoding: 'ieee-p1363' },
  ES384: { digest: 'SHA384', dsaEncoding: 'ieee-p1363' },
  ES512: { digest: 'SHA512', dsaEncoding: 'ieee-p1363' },
};

export function getOidcConfig(env = process.env) {
  const issuerUrl = String(env.OIDC_ISSUER_URL || '').trim().replace(/\/+$/, '');
  const clientId = String(env.OIDC_CLIENT_ID || '').trim();
  const clientSecret = String(env.OIDC_CLIENT_SECRET || '').trim();
  const providerName = String(env.OIDC_PROVIDER_NAME || 'SSO Identity Provider').trim();
  const scopes = String(env.OIDC_SCOPES || 'openid profile email').trim();
  const explicitRedirectUri = String(env.OIDC_REDIRECT_URI || '').trim();
  const autoProvision = String(env.OIDC_AUTO_PROVISION ?? 'true').trim().toLowerCase() !== 'false';
  const requireEmailVerified = String(env.OIDC_REQUIRE_EMAIL_VERIFIED ?? 'true').trim().toLowerCase() !== 'false';
  const requireMfa = String(env.OIDC_REQUIRE_MFA ?? 'false').trim().toLowerCase() === 'true';

  const enabled = Boolean(issuerUrl && clientId);
  let issuerHost = null;
  if (issuerUrl) {
    try {
      issuerHost = new URL(issuerUrl).host;
    } catch {
      issuerHost = null;
    }
  }

  return {
    enabled: Boolean(enabled && issuerHost),
    issuerUrl,
    issuerHost,
    clientId,
    clientSecret,
    providerName,
    scopes,
    explicitRedirectUri,
    autoProvision,
    requireEmailVerified,
    requireMfa,
  };
}

export function getGoogleOidcConfig(env = process.env) {
  const clientId = String(env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || '').trim();
  const explicitRedirectUri = String(env.GOOGLE_REDIRECT_URI || '').trim();

  if (clientId) {
    return {
      enabled: Boolean(clientId && clientSecret),
      issuerUrl: 'https://accounts.google.com',
      issuerHost: 'accounts.google.com',
      clientId,
      clientSecret,
      providerName: 'Google',
      scopes: 'openid profile email',
      explicitRedirectUri,
      autoProvision: String(env.GOOGLE_AUTO_PROVISION ?? env.OIDC_AUTO_PROVISION ?? 'true').trim().toLowerCase() !== 'false',
      requireEmailVerified: true,
      requireMfa: false,
    };
  }

  const generic = getOidcConfig(env);
  if (generic.enabled && /accounts\.google\.com/i.test(generic.issuerHost || '')) {
    return {
      ...generic,
      providerName: 'Google',
    };
  }

  return {
    enabled: false,
    issuerUrl: 'https://accounts.google.com',
    issuerHost: 'accounts.google.com',
    clientId: '',
    clientSecret: '',
    providerName: 'Google',
    scopes: 'openid profile email',
    explicitRedirectUri,
    autoProvision: true,
    requireEmailVerified: true,
    requireMfa: false,
  };
}

export function resolveRedirectUri(req, config = getOidcConfig(), callbackPath = '/api/v1/auth/oidc/callback') {
  if (config.explicitRedirectUri) return config.explicitRedirectUri;
  const appUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return `${appUrl}${callbackPath}`;
  }
  const protoHeader = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
  const hostHeader = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'localhost:5174').split(',')[0].trim();
  const proto = protoHeader || (hostHeader.startsWith('localhost') || hostHeader.startsWith('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${hostHeader}${callbackPath}`;
}

export function generatePkceVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

export function computePkceChallenge(verifier) {
  return crypto.createHash('sha256').update(String(verifier)).digest('base64url');
}

export function generateRandomState() {
  return crypto.randomBytes(24).toString('base64url');
}

function decodeBase64UrlJson(segment) {
  const jsonStr = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(jsonStr);
}

export async function fetchDiscoveryDocument(issuerUrl, fetchImpl = fetch) {
  const normalized = String(issuerUrl || '').trim().replace(/\/+$/, '');
  const now = Date.now();
  const cached = discoveryCache.get(normalized);
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.doc;
  }

  const discoveryUrl = `${normalized}/.well-known/openid-configuration`;
  const res = await oidcBreaker.exec(() =>
    retryWithJitter(
      async () => {
        const r = await fetchWithTimeout(discoveryUrl, { headers: { Accept: 'application/json' } }, 8000, fetchImpl);
        if (r.status >= 500) {
          throw Object.assign(new Error(`OIDC discovery HTTP ${r.status}`), { status: r.status });
        }
        return r;
      },
      { maxRetries: 2, baseDelayMs: 150, maxDelayMs: 1000 }
    )
  );
  if (!res.ok) {
    throw new Error(`OIDC discovery request failed (${res.status}) for ${discoveryUrl}`);
  }
  const doc = await res.json();
  if (!doc || !doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri) {
    throw new Error('OIDC discovery metadata is missing required endpoints (authorization_endpoint, token_endpoint, jwks_uri).');
  }
  discoveryCache.set(normalized, { doc, fetchedAt: now });
  return doc;
}

export async function fetchJwksKeys(jwksUri, fetchImpl = fetch, forceRefresh = false) {
  const now = Date.now();
  const cached = jwksCache.get(jwksUri);
  if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.keys;
  }

  const res = await oidcBreaker.exec(() =>
    retryWithJitter(
      async () => {
        const r = await fetchWithTimeout(jwksUri, { headers: { Accept: 'application/json' } }, 8000, fetchImpl);
        if (r.status >= 500) {
          throw Object.assign(new Error(`OIDC JWKS HTTP ${r.status}`), { status: r.status });
        }
        return r;
      },
      { maxRetries: 2, baseDelayMs: 150, maxDelayMs: 1000 }
    )
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch OIDC JWKS (${res.status}) from ${jwksUri}`);
  }
  const body = await res.json();
  const keys = Array.isArray(body?.keys) ? body.keys : [];
  if (keys.length === 0) {
    throw new Error('OIDC JWKS endpoint returned no keys.');
  }
  jwksCache.set(jwksUri, { keys, fetchedAt: now });
  return keys;
}

export function clearOidcCaches() {
  discoveryCache.clear();
  jwksCache.clear();
}

/**
 * Verifies an OIDC ID Token (asymmetric JWK signature + iss/aud/exp/nonce/MFA claims).
 */
export async function verifyIdToken(idToken, {
  expectedIssuer,
  expectedClientId,
  expectedNonce,
  jwksUri,
  requireMfa = false,
  nowSeconds = Math.floor(Date.now() / 1000),
  fetchImpl = fetch,
}) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing ID token.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed ID token JWT.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);

  const algSpec = JWT_ALG_TO_NODE_DIGEST[header?.alg];
  if (!algSpec) {
    throw new Error(`Unsupported or insecure ID token algorithm: ${header?.alg || 'none'}`);
  }

  let keys = await fetchJwksKeys(jwksUri, fetchImpl, false);
  let matchingKey = keys.find((k) => (!header.kid || k.kid === header.kid) && (!k.use || k.use === 'sig'));
  if (!matchingKey) {
    // Key rotation retry once
    keys = await fetchJwksKeys(jwksUri, fetchImpl, true);
    matchingKey = keys.find((k) => (!header.kid || k.kid === header.kid) && (!k.use || k.use === 'sig'));
  }
  if (!matchingKey) {
    throw new Error(`No matching signing key found in JWKS for kid=${header.kid || 'unspecified'}`);
  }

  const publicKey = crypto.createPublicKey({ key: matchingKey, format: 'jwk' });
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signatureBytes = Buffer.from(signatureB64, 'base64url');
  const verifyOpts = {
    key: publicKey,
    ...(algSpec.padding !== undefined ? { padding: algSpec.padding } : {}),
    ...(algSpec.dsaEncoding ? { dsaEncoding: algSpec.dsaEncoding } : {}),
  };

  const signatureValid = crypto.verify(algSpec.digest, signingInput, verifyOpts, signatureBytes);
  if (!signatureValid) {
    throw new Error('ID token signature verification failed.');
  }

  const normPayloadIss = String(payload?.iss || '').trim().replace(/\/+$/, '');
  const normExpectedIss = String(expectedIssuer || '').trim().replace(/\/+$/, '');
  if (!normPayloadIss || normPayloadIss !== normExpectedIss) {
    throw new Error(`ID token issuer mismatch (expected ${normExpectedIss}, got ${normPayloadIss}).`);
  }

  const audList = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
  if (!audList.includes(expectedClientId)) {
    throw new Error('ID token audience does not include configured client ID.');
  }
  if (Array.isArray(payload?.aud) && payload.aud.length > 1 && payload.azp && payload.azp !== expectedClientId) {
    throw new Error('ID token authorized party (azp) mismatch.');
  }

  const skew = 60;
  if (typeof payload?.exp !== 'number' || payload.exp + skew <= nowSeconds) {
    throw new Error('ID token has expired.');
  }
  if (typeof payload?.nbf === 'number' && payload.nbf - skew > nowSeconds) {
    throw new Error('ID token is not yet valid (nbf).');
  }
  if (expectedNonce && payload?.nonce !== expectedNonce) {
    throw new Error('ID token nonce mismatch.');
  }
  if (!payload?.sub || typeof payload.sub !== 'string') {
    throw new Error('ID token missing subject (sub) claim.');
  }

  if (requireMfa) {
    const amr = Array.isArray(payload?.amr) ? payload.amr.map((v) => String(v).toLowerCase()) : [];
    const hasMfa = amr.some((v) => ['mfa', 'otp', 'totp', 'hwk', 'swk', 'webauthn', 'fido'].includes(v));
    if (!hasMfa) {
      throw new Error('MFA authentication is required by policy, but ID token lacks an MFA amr claim.');
    }
  }

  return payload;
}

export async function exchangeCodeForTokens({
  tokenEndpoint,
  code,
  codeVerifier,
  redirectUri,
  clientId,
  clientSecret,
  fetchImpl = fetch,
}) {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier,
  });
  if (clientSecret) {
    body.set('client_secret', clientSecret);
  }

  const res = await oidcBreaker.exec(() =>
    retryWithJitter(
      async () => {
        const r = await fetchWithTimeout(
          tokenEndpoint,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
            },
            body: body.toString(),
          },
          10000,
          fetchImpl
        );
        if (r.status >= 500) {
          throw Object.assign(new Error(`OIDC token exchange HTTP ${r.status}`), { status: r.status });
        }
        return r;
      },
      { maxRetries: 1, baseDelayMs: 150, maxDelayMs: 800 }
    )
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.id_token) {
    const errDetail = json?.error_description || json?.error || `HTTP ${res.status}`;
    throw new Error(`OIDC token exchange failed: ${errDetail}`);
  }
  return json;
}
