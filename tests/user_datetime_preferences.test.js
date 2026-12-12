import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from '../server/app.js';
import { runMigrations } from '../server/db/migrate.js';
import {
  DEFAULT_USER_DATE_FORMAT,
  DEFAULT_USER_TIME_FORMAT,
  formatAppDate,
  formatAppTime,
  formatAppDateTime,
  parseAppDateInput,
  setUserDateTimePreferences,
  resetUserDateTimePreferences,
} from '../src/lib/dateTimeFormat';

let db;
let app;
let ownerToken;

async function request(targetApp, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = { 'content-type': 'application/json' };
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
    socket: { remoteAddress: '127.0.0.1' },
    connection: { remoteAddress: '127.0.0.1' },
  };

  let statusCode = 200;
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) {
        responseHeaders[k.toLowerCase()] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      send(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
      end(data) {
        resolve({ status: statusCode, headers: responseHeaders, body: data });
      },
    };

    targetApp.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('User Date & Time Preferences (API + Formatting Helpers)', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    expect(login.status).toBe(200);
    expect(login.body.data.user.dateFormat).toBe('DD/MM/YYYY');
    expect(login.body.data.user.timeFormat).toBe('12h');
    ownerToken = login.body.data.token;
  });

  beforeEach(() => {
    resetUserDateTimePreferences();
  });

  it('1. Persists personal dateFormat and timeFormat via PATCH /api/v1/auth/profile and GET /api/v1/me', async () => {
    const patchRes = await request(app, 'PATCH', '/api/v1/auth/profile', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        name: 'Sundar R',
        dateFormat: 'MM/DD/YYYY',
        timeFormat: '24h',
      },
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.dateFormat).toBe('MM/DD/YYYY');
    expect(patchRes.body.data.timeFormat).toBe('24h');

    const meRes = await request(app, 'GET', '/api/v1/me', {
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.dateFormat).toBe('MM/DD/YYYY');
    expect(meRes.body.data.user.timeFormat).toBe('24h');
  });

  it('2. Supports PATCH /api/v1/me and rejects invalid date/time formats with 400', async () => {
    const okRes = await request(app, 'PATCH', '/api/v1/me', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        dateFormat: 'DD MMM YYYY',
        timeFormat: '12h',
      },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.dateFormat).toBe('DD MMM YYYY');
    expect(okRes.body.data.timeFormat).toBe('12h');

    const badDate = await request(app, 'PATCH', '/api/v1/auth/profile', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { dateFormat: 'YYYY/DD/MM' },
    });
    expect(badDate.status).toBe(400);

    const badTime = await request(app, 'PATCH', '/api/v1/me', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { timeFormat: '48h' },
    });
    expect(badTime.status).toBe(400);
  });

  it('3. Formats dates across all 5 supported user date formats cleanly', () => {
    expect(DEFAULT_USER_DATE_FORMAT).toBe('DD/MM/YYYY');
    expect(DEFAULT_USER_TIME_FORMAT).toBe('12h');

    const sample = '2026-12-09';
    expect(formatAppDate(sample, 'DD/MM/YYYY')).toBe('09/12/2026');
    expect(formatAppDate(sample, 'MM/DD/YYYY')).toBe('12/09/2026');
    expect(formatAppDate(sample, 'YYYY-MM-DD')).toBe('2026-12-09');
    expect(formatAppDate(sample, 'DD-MM-YYYY')).toBe('09-12-2026');
    expect(formatAppDate(sample, 'DD MMM YYYY')).toBe('09 Dec 2026');

    setUserDateTimePreferences({ dateFormat: 'MM/DD/YYYY', timeFormat: '24h' });
    expect(formatAppDate(sample)).toBe('12/09/2026');
    resetUserDateTimePreferences();
    expect(formatAppDate(sample)).toBe('09/12/2026');
  });

  it('4. Formats 12h vs 24h times (with optional seconds) and combined date-time stamps', () => {
    const localDt = new Date(2026, 11, 9, 15, 5, 9); // Dec 9, 2026 15:05:09 local
    const midnightDt = new Date(2026, 11, 9, 0, 7, 0); // Dec 9, 2026 00:07:00 local

    expect(formatAppTime(localDt, { timeFormat: '12h' })).toBe('03:05 PM');
    expect(formatAppTime(localDt, { timeFormat: '24h' })).toBe('15:05');
    expect(formatAppTime(localDt, { timeFormat: '12h', includeSeconds: true })).toBe('03:05:09 PM');
    expect(formatAppTime(localDt, { timeFormat: '24h', includeSeconds: true })).toBe('15:05:09');

    expect(formatAppTime(midnightDt, { timeFormat: '12h' })).toBe('12:07 AM');
    expect(formatAppTime(midnightDt, { timeFormat: '24h' })).toBe('00:07');

    expect(formatAppDateTime(localDt, { dateFormat: 'YYYY-MM-DD', timeFormat: '24h' })).toBe('2026-12-09, 15:05');
    expect(formatAppDateTime(localDt, { dateFormat: 'DD MMM YYYY', timeFormat: '12h' })).toBe('09 Dec 2026, 03:05 PM');
  });

  it('5. Parses pure YYYY-MM-DD strings in local time without UTC day-shift', () => {
    const parsed = parseAppDateInput('2026-12-09');
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(11);
    expect(parsed?.getDate()).toBe(9);
    expect(parseAppDateInput('')).toBeNull();
    expect(parseAppDateInput(null)).toBeNull();
  });
});
