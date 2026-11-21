import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import { parseCSV } from '../src/lib/utils';
import { parseCsvToRows } from '../server/routes/customRecords.js';

let db: any;
let app: any;
let ownerToken: string;

async function request(app: any, method: string, url: string, { body, headers = {} }: any = {}) {
  const req: any = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...headers },
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  const responseHeaders: Record<string, string> = {};
  let responseData: any = null;

  return new Promise<any>((resolve, reject) => {
    const res = {
      setHeader(k: string, v: string) { responseHeaders[k.toLowerCase()] = v; },
      status(code: number) { statusCode = code; return this; },
      json(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data: any) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err: any) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Custom Records CSV Export and Import Suite', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' }
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  describe('RFC-4180 CSV Parsers (Client & Server)', () => {
    it('parseCSV handles quotes, commas, escapes and trims properly', () => {
      const csv = '"Serial Number","Equipment Type","Notes"\r\n"EQ-999","ROASTER","High-temp, 300C ""certified"""\r\n"EQ-888","DEHULLER","Standard"';
      const parsed = parseCSV(csv);
      expect(parsed.length).toBe(2);
      expect(parsed[0]['Serial Number']).toBe('EQ-999');
      expect(parsed[0]['Equipment Type']).toBe('ROASTER');
      expect(parsed[0]['Notes']).toBe('High-temp, 300C "certified"');
      expect(parsed[1]['Serial Number']).toBe('EQ-888');
    });

    it('parseCsvToRows (server-side) handles BOM and CRLF', () => {
      const csv = '\uFEFF"serial_number","equipment_type","purchase_cost"\r\n"EQ-777","SCALE","45000"';
      const parsed = parseCsvToRows(csv);
      expect(parsed.length).toBe(1);
      expect(parsed[0].serial_number).toBe('EQ-777');
      expect(parsed[0].equipment_type).toBe('SCALE');
      expect(parsed[0].purchase_cost).toBe('45000');
    });
  });

  describe('Module Sample CSV Template Endpoint', () => {
    it('GET /api/v1/modules/:moduleApiName/template returns a downloadable CSV with active field headers', async () => {
      const res = await request(app, 'GET', '/api/v1/modules/equipment_tracker/template', {
        headers: { authorization: `Bearer ${ownerToken}` }
      });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('equipment_tracker_sample_template.csv');

      // Check content contains expected headers
      const csvBody = String(res.body);
      expect(csvBody).toContain('Serial Number');
      expect(csvBody).toContain('Equipment Type');
      expect(csvBody).toContain('Capital Asset Value');

      // Verify the returned template parses cleanly into 1 sample row
      const parsed = parseCSV(csvBody);
      expect(parsed.length).toBe(1);
    });
  });

  describe('Module Records CSV Export Endpoint', () => {
    it('GET /api/v1/modules/:moduleApiName/export?format=csv returns CSV with metadata and record values', async () => {
      const res = await request(app, 'GET', '/api/v1/modules/equipment_tracker/export?format=csv', {
        headers: { authorization: `Bearer ${ownerToken}` }
      });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toContain('equipment_tracker_export_');

      const csvBody = String(res.body);
      expect(csvBody).toContain('Record Number');
      expect(csvBody).toContain('Status');
      expect(csvBody).toContain('Serial Number');

      // Seed data has EQ-0001, EQ-0002, EQ-0003
      expect(csvBody).toContain('EQ-0001');
      expect(csvBody).toContain('ROASTER');

      const parsed = parseCSV(csvBody);
      expect(parsed.length).toBeGreaterThanOrEqual(3);
    });

    it('GET /api/v1/modules/:moduleApiName/export (default) continues to return JSON', async () => {
      const res = await request(app, 'GET', '/api/v1/modules/equipment_tracker/export', {
        headers: { authorization: `Bearer ${ownerToken}` }
      });

      expect(res.status).toBe(200);
      expect(res.body.exportMeta.moduleApiName).toBe('equipment_tracker');
      expect(Array.isArray(res.body.records)).toBe(true);
    });
  });

  describe('Batch Import Engine via CSV (Dry-Run & Live)', () => {
    it('Imports records via CSV string in dry-run mode and catches schema violations', async () => {
      const csvData = [
        '"Serial Number","Equipment Type","Purchase Cost"',
        '"CSV-IMPORT-1","ROASTER","140000"',
        '"CSV-IMPORT-2","DEHULLER","95000"',
        '"","SCALE","25000"' // Row 3: Missing required Serial Number
      ].join('\r\n');

      const res = await request(app, 'POST', '/api/v1/modules/equipment_tracker/import-jobs', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: { csv: csvData, dryRun: true }
      });

      expect(res.status).toBe(200);
      expect(res.body.data.dryRun).toBe(true);
      expect(res.body.data.totalRows).toBe(3);
      expect(res.body.data.importedRows).toBe(2);
      expect(res.body.data.failedRows).toBe(1);
      expect(res.body.data.errors.length).toBe(1);
      expect(res.body.data.errors[0].rowNumber).toBe(3);
      expect(res.body.data.errors[0].errors[0].field).toBe('serial_number');
    });

    it('Executes live CSV import, inserts records and assigns sequential auto-numbers', async () => {
      const csvData = [
        '"Serial Number","Equipment Type","Purchase Cost"',
        '"CSV-LIVE-101","ROASTER","185000"',
        '"CSV-LIVE-102","DEHULLER","75000"'
      ].join('\r\n');

      const res = await request(app, 'POST', '/api/v1/modules/equipment_tracker/import-jobs', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: { csv: csvData, dryRun: false }
      });

      expect(res.status).toBe(200);
      expect(res.body.data.dryRun).toBe(false);
      expect(res.body.data.totalRows).toBe(2);
      expect(res.body.data.importedRows).toBe(2);
      expect(res.body.data.failedRows).toBe(0);

      // Verify the records exist in the database and have auto-numbers
      const verifyRes = await request(app, 'GET', '/api/v1/modules/equipment_tracker/records?search=CSV-LIVE-101', {
        headers: { authorization: `Bearer ${ownerToken}` }
      });

      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.length).toBe(1);
      expect(verifyRes.body.data[0].record_number).toMatch(/^EQ-\d{4}$/);
      expect(verifyRes.body.data[0].data.serial_number).toBe('CSV-LIVE-101');
      expect(verifyRes.body.data[0].data.purchase_cost).toBe(185000);
    });

    it('Matches CSV headers flexibly (by label, api_name, or case-insensitive)', async () => {
      const csvData = [
        '"SERIAL_NUMBER","equipment_type","PURCHASE COST"',
        '"CSV-FLEX-01","ROASTER","210000"'
      ].join('\r\n');

      const res = await request(app, 'POST', '/api/v1/modules/equipment_tracker/import-jobs', {
        headers: { authorization: `Bearer ${ownerToken}` },
        body: { csv: csvData, dryRun: false }
      });

      expect(res.status).toBe(200);
      expect(res.body.data.importedRows).toBe(1);
      expect(res.body.data.failedRows).toBe(0);

      const verifyRes = await request(app, 'GET', '/api/v1/modules/equipment_tracker/records?search=CSV-FLEX-01', {
        headers: { authorization: `Bearer ${ownerToken}` }
      });
      expect(verifyRes.body.data[0].data.serial_number).toBe('CSV-FLEX-01');
      expect(verifyRes.body.data[0].data.purchase_cost).toBe(210000);
    });
  });
});
