import { describe, it, expect, beforeAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import {
  evaluateFilenameFormula,
  formatFormulaDate,
  sanitizeFilename,
  FORMULA_PRESETS,
  DATE_FORMAT_OPTIONS,
} from '../src/lib/filenameFormula.js';

let db;
let app;
let token;
let companyId;

async function request(app, method, url, { body, headers = {} } = {}) {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
  );

  const req = {
    method,
    url,
    originalUrl: url,
    path: url.split('?')[0],
    headers: { 'content-type': 'application/json', ...normalizedHeaders },
    body: body || {},
    query: Object.fromEntries(new URLSearchParams(url.includes('?') ? url.split('?')[1] : '')),
    ip: '127.0.0.1',
  };

  let statusCode = 200;
  let responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      end(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Download File Name Formula Editor & Resolution', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const loginRes = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    token = loginRes.body.data.token;
    companyId = loginRes.body.data.activeCompany.id;
  });

  describe('Formula Engine Unit Tests', () => {
    const sampleContext = {
      invoiceNumber: 'InvoiceNo-105',
      customerName: 'Swayam Organic',
      companyName: 'AK ENTERPRISES',
      issueDate: '2026-10-21T00:00:00.000Z',
      dueDate: '2026-10-21T00:00:00.000Z',
      grandTotal: 744,
      docType: 'Customer',
    };

    it('evaluates default formula: {invoice_number}_{company_name}', () => {
      const result = evaluateFilenameFormula(
        '{invoice_number}_{company_name}',
        sampleContext,
        'DD-MM-YYYY'
      );
      expect(result).toBe('InvoiceNo-105_AK ENTERPRISES');
    });

    it('evaluates user requested formula: Name + Date in defined format (DD-MM-YYYY)', () => {
      const result = evaluateFilenameFormula(
        '{customer_name}_{date}',
        sampleContext,
        'DD-MM-YYYY'
      );
      expect(result).toBe('Swayam Organic_21-10-2026');
    });

    it('evaluates user requested formula: Name + Date with YYYY-MM-DD', () => {
      const result = evaluateFilenameFormula(
        '{customer_name}_{date}',
        sampleContext,
        'YYYY-MM-DD'
      );
      expect(result).toBe('Swayam Organic_2026-10-21');
    });

    it('evaluates user requested formula: Name + Date with DD_MMM_YYYY', () => {
      const result = evaluateFilenameFormula(
        '{customer_name}_{date}',
        sampleContext,
        'DD_MMM_YYYY'
      );
      expect(result).toBe('Swayam Organic_21_Oct_2026');
    });

    it('evaluates composite formula: {customer_name}_{invoice_number}_{date}', () => {
      const result = evaluateFilenameFormula(
        '{customer_name}_{invoice_number}_{date}',
        sampleContext,
        'DD-MM-YYYY'
      );
      expect(result).toBe('Swayam Organic_InvoiceNo-105_21-10-2026');
    });

    it('sanitizes illegal filename characters like slashes, colons, question marks', () => {
      const dirty = sanitizeFilename('Invoice/No:105*?|Swayam <Organic>');
      expect(dirty).toBe('InvoiceNo105Swayam Organic');
    });
  });

  describe('Company Settings API - Formula Configuration', () => {
    it('saves download file name formula and date format via PUT /api/v1/companies/:id/settings', async () => {
      const updateRes = await request(app, 'PUT', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          invoice_filename_formula: '{customer_name}_{date}',
          invoice_filename_date_format: 'DD-MM-YYYY',
        },
      });

      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.invoice_filename_formula).toBe('{customer_name}_{date}');
      expect(updateRes.body.data.invoice_filename_date_format).toBe('DD-MM-YYYY');
    });

    it('retrieves saved download file name formula via GET /api/v1/companies/:id/settings', async () => {
      const getRes = await request(app, 'GET', `/api/v1/companies/${companyId}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(getRes.status).toBe(200);
      expect(getRes.body.data.invoice_filename_formula).toBe('{customer_name}_{date}');
      expect(getRes.body.data.invoice_filename_date_format).toBe('DD-MM-YYYY');
    });
  });

  describe('Document Download with Custom Filename', () => {
    it('sets Content-Disposition with configured custom filename', async () => {
      // 1. Generate a test document
      const genRes = await request(app, 'POST', '/api/v1/documents/generate', {
        headers: { Authorization: `Bearer ${token}` },
        body: {
          moduleApiName: 'invoices',
          documentNumber: 'InvoiceNo-105',
        },
      });

      expect(genRes.status).toBe(201);
      const docId = genRes.body.data.id;

      // 2. Download with custom formula filename
      const customFilename = 'Swayam Organic_21-10-2026';
      const dlRes = await request(app, 'GET', `/api/v1/documents/${docId}/download?filename=${encodeURIComponent(customFilename)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(dlRes.status).toBe(200);
      expect(dlRes.headers['content-disposition']).toBe(
        `attachment; filename="${customFilename}.pdf"`
      );
    });
  });
});
