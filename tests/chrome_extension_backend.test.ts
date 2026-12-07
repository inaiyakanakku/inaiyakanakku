import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { buildCorsOptions } from '../server/middleware/security.js';

const VALID_EXT_ID = 'abcdefghijklmnopabcdefghijklmnop';
const OTHER_EXT_ID = 'ponmlkjihgfedcbaponmlkjihgfedcba';

describe('Chrome Extension MV3 Backend & Manifest Verification', () => {
  const prevAllowedExtIds = process.env.CORS_ALLOWED_EXTENSION_IDS;
  const prevGoogleClientId = process.env.GOOGLE_CLIENT_ID;
  const prevGoogleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  afterEach(() => {
    if (prevAllowedExtIds === undefined) delete process.env.CORS_ALLOWED_EXTENSION_IDS;
    else process.env.CORS_ALLOWED_EXTENSION_IDS = prevAllowedExtIds;

    if (prevGoogleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevGoogleClientId;

    if (prevGoogleClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = prevGoogleClientSecret;
  });

  it('allows valid Chromium extension origins in CORS and blocks spoofed/malformed origins', () => {
    delete process.env.CORS_ALLOWED_EXTENSION_IDS;
    const cors = buildCorsOptions();

    expect(cors.isOriginAllowed(`chrome-extension://${VALID_EXT_ID}`)).toBe(true);
    expect(cors.isOriginAllowed('chrome-extension://not-a-valid-32-char-id')).toBe(false);
    expect(cors.isOriginAllowed(`chrome-extension://${VALID_EXT_ID.toUpperCase()}`)).toBe(true);
    expect(cors.isOriginAllowed('https://evil.example.com')).toBe(false);
  });

  it('enforces CORS_ALLOWED_EXTENSION_IDS allowlist when explicitly configured', () => {
    process.env.CORS_ALLOWED_EXTENSION_IDS = VALID_EXT_ID;
    const cors = buildCorsOptions();

    expect(cors.isOriginAllowed(`chrome-extension://${VALID_EXT_ID}`)).toBe(true);
    expect(cors.isOriginAllowed(`chrome-extension://${OTHER_EXT_ID}`)).toBe(false);
  });

  describe('OAuth chromiumapp.org redirect support', () => {
    let pglite: PGlite;
    let db: any;
    let app: any;

    beforeEach(async () => {
      pglite = new PGlite();
      db = {
        query: (sql: string, params?: any[]) => pglite.query(sql, params),
        exec: (sql: string) => pglite.exec(sql),
      };
      await runMigrations(db);
      process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
      process.env.GOOGLE_CLIENT_SECRET = 'test-google-secret';

      app = createApp(db, {
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            issuer: 'https://accounts.google.com',
            authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
            token_endpoint: 'https://oauth2.googleapis.com/token',
            jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
          }),
        }),
      });
    });

    it('preserves valid .chromiumapp.org redirect_after while rejecting arbitrary external URLs', async () => {
      const extRedirect = `https://${VALID_EXT_ID}.chromiumapp.org/auth`;

      const invokeLogin = (redirectAfter: string) =>
        new Promise<{ status: number; location: string }>((resolve) => {
          const req: any = {
            method: 'GET',
            url: `/api/v1/auth/google/login?redirect_after=${encodeURIComponent(redirectAfter)}`,
            originalUrl: `/api/v1/auth/google/login?redirect_after=${encodeURIComponent(redirectAfter)}`,
            path: '/api/v1/auth/google/login',
            headers: { host: 'localhost:3000' },
            query: { redirect_after: redirectAfter },
            ip: '127.0.0.1',
            socket: { remoteAddress: '127.0.0.1' },
          };
          let status = 200;
          const headers: Record<string, string> = {};
          const res: any = {
            setHeader(k: string, v: string) {
              headers[k.toLowerCase()] = v;
            },
            status(code: number) {
              status = code;
              return this;
            },
            redirect(codeOrUrl: number | string, maybeUrl?: string) {
              if (typeof codeOrUrl === 'number') {
                status = codeOrUrl;
                resolve({ status, location: String(maybeUrl || '') });
              } else {
                status = 302;
                resolve({ status, location: String(codeOrUrl) });
              }
            },
            json() {
              resolve({ status, location: headers.location || '' });
            },
            send() {
              resolve({ status, location: headers.location || '' });
            },
          };
          app(req, res, () => resolve({ status: 404, location: '' }));
        });

      const okRes = await invokeLogin(extRedirect);
      expect(okRes.status).toBe(302);
      expect(okRes.location).toContain('https://accounts.google.com/o/oauth2/v2/auth');

      const badRes = await invokeLogin('https://evil.example/steal');
      expect(badRes.status).toBe(302);

      const statesRes = await db.query(
        `SELECT redirect_after FROM oidc_auth_states ORDER BY created_at ASC;`
      );
      expect(statesRes.rows).toHaveLength(2);
      expect(statesRes.rows[0].redirect_after).toBe(extRedirect);
      expect(statesRes.rows[1].redirect_after).toBe('/');
    });
  });

  it('complies with Manifest V3 and Chrome Web Store structural requirements', () => {
    const extRoot = path.resolve(process.cwd(), 'extension');
    const manifestPath = path.join(extRoot, 'public', 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.side_panel?.default_path).toBe('sidepanel/sidepanel.html');
    expect(manifest.action?.default_popup).toBeUndefined();
    expect(manifest.description.length).toBeLessThanOrEqual(132);
    expect(manifest.sandbox?.pages).toContain('sandbox/preview.html');
    expect(manifest.permissions).not.toContain('tabs');
    expect(manifest.host_permissions).not.toContain('<all_urls>');

    for (const size of ['16', '48', '128']) {
      const rel = manifest.icons?.[size];
      expect(rel).toBeTruthy();
      const iconFile = path.join(extRoot, 'public', rel);
      expect(fs.existsSync(iconFile)).toBe(true);
      expect(fs.statSync(iconFile).size).toBeGreaterThan(100);
    }

    const swSource = fs.readFileSync(
      path.join(extRoot, 'src', 'background', 'service-worker.ts'),
      'utf8'
    );
    expect(swSource).toContain('openPanelOnActionClick');
    expect(swSource).not.toContain('openPanelOnActionIconClick');
    expect(swSource).not.toContain('eval(');
    expect(swSource).not.toContain('new Function');

    const storeDoc = fs.readFileSync(path.join(extRoot, 'CHROMEWEBSTORE.md'), 'utf8');
    expect(storeDoc).toContain(manifest.name);
    expect(storeDoc).toContain('Permissions Justification');
  });
});
