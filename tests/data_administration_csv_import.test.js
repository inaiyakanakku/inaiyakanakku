import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';
import * as XLSX from 'xlsx';
import {
  parseCsvText,
  parseSpreadsheetBuffer,
  buildSampleXlsxForModule,
  autoMapCsvColumns,
  SYSTEM_IMPORT_FIELDS,
  buildCustomModuleImportFields,
} from '../src/lib/csvImport.ts';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111';

async function request(appInstance, method, url, { body, headers = {} } = {}) {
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
  };

  let statusCode = 200;
  const responseHeaders = {};

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      send(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
      end(data) { resolve({ status: statusCode, headers: responseHeaders, body: data }); },
    };

    try {
      appInstance.handle(req, res, (err) => {
        if (err) reject(err);
        else resolve({ status: 404, headers: responseHeaders, body: null });
      });
    } catch (e) {
      reject(e);
    }
  });
}

describe('Data Administration: CSV Parsing, Auto Field Mapping, Multi-Module Import, Export & Audit Log', () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.waitReady;
    await runMigrations(db);
    app = createApp(db);

    const login = await request(app, 'POST', '/api/v1/auth/login', {
      body: { email: 'admin@akmillets.com', password: 'Password123!' },
    });
    ownerToken = login.body.data.token;
  });

  afterAll(async () => {
    if (db) await db.close();
  });

  it('parses CSV with quoted commas and auto-maps headers including billing/shipping address parts, synonyms and custom fields', () => {
    const csv = `\uFEFF"Customer Name","Mobile","GST Number","Address","City","State","Pin Code","Country","Shipping City","Shipping State","Shipping Pin","Shipping Country"\n"Green Foods, Pvt Ltd","9876543210","33AABCG1234F1Z5","Chennai, TN","Chennai","Tamil Nadu","600002","India","Coimbatore","Tamil Nadu","641001","India"\n`;
    const parsed = parseCsvText(csv);
    expect(parsed.headers).toHaveLength(12);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]['Customer Name']).toBe('Green Foods, Pvt Ltd');

    const custMapping = autoMapCsvColumns(parsed.headers, SYSTEM_IMPORT_FIELDS.CUSTOMERS);
    expect(custMapping.displayName).toBe('Customer Name');
    expect(custMapping.phone).toBe('Mobile');
    expect(custMapping.gstin).toBe('GST Number');
    expect(custMapping.billingAddress).toBe('Address');
    expect(custMapping.billingCity).toBe('City');
    expect(custMapping.billingState).toBe('State');
    expect(custMapping.billingPincode).toBe('Pin Code');
    expect(custMapping.billingCountry).toBe('Country');
    expect(custMapping.shippingCity).toBe('Shipping City');
    expect(custMapping.shippingState).toBe('Shipping State');
    expect(custMapping.shippingPincode).toBe('Shipping Pin');
    expect(custMapping.shippingCountry).toBe('Shipping Country');
    // Unmapped system auto-populated fields stay undefined so defaults apply
    expect(custMapping.customerCode).toBeUndefined();

    // Custom module metadata fields mark required fields & AUTO_NUMBER fields cleanly
    const customSpecs = buildCustomModuleImportFields([
      { api_name: 'ref_no', label: 'Reference No', field_type: 'AUTO_NUMBER', is_required: true },
      { api_name: 'client_title', label: 'Client Title', field_type: 'SINGLE_LINE', is_required: true },
      { api_name: 'notes', label: 'Notes', field_type: 'MULTI_LINE', is_required: false },
    ]);
    expect(customSpecs[0].required).toBe(false);
    expect(customSpecs[0].autoPopulated).toBe(true);
    expect(customSpecs[1].required).toBe(true);
    const customMapping = autoMapCsvColumns(['Client Title', 'Notes'], customSpecs);
    expect(customMapping.client_title).toBe('Client Title');
    expect(customMapping.notes).toBe('Notes');
  });

  it('parses XLSX workbooks (including multi-sheet workbooks) and auto-maps columns', async () => {
    const sampleBytes = await buildSampleXlsxForModule('CUSTOMERS', SYSTEM_IMPORT_FIELDS.CUSTOMERS, 'Customers');
    const parsedSample = await parseSpreadsheetBuffer(sampleBytes);
    expect(parsedSample.rows).toHaveLength(1);
    expect(parsedSample.rows[0]['Customer / Trade Name']).toBe('Green Valley Organics');

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Product Name', 'Selling Price'],
        ['Little Millet 500g', '85'],
      ]),
      'Products'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['Account Code', 'Account Name', 'Opening Balance'],
        ['1200', 'Axis Operating Bank', '95000'],
      ]),
      'Accounts'
    );
    const multiOut = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const sheet2 = await parseSpreadsheetBuffer(new Uint8Array(multiOut), 'Accounts');
    expect(sheet2.sheetNames).toEqual(['Products', 'Accounts']);
    expect(sheet2.activeSheet).toBe('Accounts');
    expect(sheet2.rows[0]['Account Name']).toBe('Axis Operating Bank');
    const accMap = autoMapCsvColumns(sheet2.headers, SYSTEM_IMPORT_FIELDS.ACCOUNTS);
    expect(accMap.accountCode).toBe('Account Code');
    expect(accMap.accountName).toBe('Account Name');
    expect(accMap.balance).toBe('Opening Balance');
  });

  it('validates dry-run, imports mapped CSV rows into system & custom modules, exports CSV, and logs audit events', async () => {
    const authHeaders = { Authorization: `Bearer ${ownerToken}` };

    // 1. Dry-run catches invalid mandatory field on CUSTOMERS
    const badDryRun = await request(app, 'POST', '/api/v1/data/import/dry-run', {
      headers: authHeaders,
      body: {
        targetEntity: 'CUSTOMERS',
        fileName: 'customers.csv',
        rows: [{ phone: '9876543210' }],
      },
    });
    expect(badDryRun.status).toBe(200);
    expect(badDryRun.body.data.isValid).toBe(false);
    expect(badDryRun.body.data.errors[0].field).toBe('displayName');

    // 2. Import CUSTOMERS (with granular billing/shipping address fields) & EXPENSES & ACCOUNTS
    const custImport = await request(app, 'POST', '/api/v1/data/import/execute', {
      headers: authHeaders,
      body: {
        targetEntity: 'CUSTOMERS',
        fileName: 'customers.csv',
        rows: [
          {
            displayName: 'CSV Imported Mart',
            phone: '9876500001',
            gstin: '33AABCC1234F1Z5',
            billingAddressLine1: '10 MG Road',
            billingCity: 'Bengaluru',
            billingState: 'Karnataka',
            billingPincode: '560001',
            billingCountry: 'India',
            shippingCity: 'Mysuru',
            shippingState: 'Karnataka',
            shippingPincode: '570001',
            shippingCountry: 'India',
          },
        ],
      },
    });
    expect(custImport.status).toBe(201);
    expect(custImport.body.data.successCount).toBe(1);

    const expImport = await request(app, 'POST', '/api/v1/data/import/execute', {
      headers: authHeaders,
      body: {
        targetEntity: 'EXPENSES',
        fileName: 'expenses.csv',
        rows: [{ categoryName: 'Office Supplies', amount: '1250', vendorName: 'Staples' }],
      },
    });
    expect(expImport.status).toBe(201);
    expect(expImport.body.data.successCount).toBe(1);

    const accImport = await request(app, 'POST', '/api/v1/data/import/execute', {
      headers: authHeaders,
      body: {
        targetEntity: 'ACCOUNTS',
        fileName: 'accounts.csv',
        rows: [{ accountCode: '1099', accountName: 'ICICI Settlement', accountType: 'ASSET', balance: '50000' }],
      },
    });
    expect(accImport.status).toBe(201);
    expect(accImport.body.data.successCount).toBe(1);

    // 3. Export CUSTOMERS_CSV in CSV and XLSX formats
    const expRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'CUSTOMERS_CSV', format: 'CSV' },
    });
    expect(expRes.status).toBe(201);
    expect(expRes.body.data.payload).toContain('CSV Imported Mart');

    const xlsxExpRes = await request(app, 'POST', '/api/v1/data/export', {
      headers: authHeaders,
      body: { exportType: 'CUSTOMERS_CSV', format: 'XLSX' },
    });
    expect(xlsxExpRes.status).toBe(201);
    expect(xlsxExpRes.body.data.format).toBe('XLSX');
    expect(xlsxExpRes.body.data.encoding).toBe('base64');
    const parsedXlsxExport = await parseSpreadsheetBuffer(
      new Uint8Array(Buffer.from(xlsxExpRes.body.data.payload, 'base64'))
    );
    const exportedCust = parsedXlsxExport.rows.find((r) => r['Customer Name'] === 'CSV Imported Mart');
    expect(exportedCust).toBeDefined();
    expect(exportedCust['Billing City']).toBe('Bengaluru');
    expect(exportedCust['Billing Pin']).toBe('560001');
    expect(exportedCust['Billing Country']).toBe('India');
    expect(exportedCust['Shipping City']).toBe('Mysuru');
    expect(exportedCust['Shipping Pin']).toBe('570001');

    // 4. Custom module batch import via mapped rows
    const modRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: authHeaders,
      body: { apiName: 'import_assets', labelSingular: 'Asset', labelPlural: 'Assets' },
    });
    expect(modRes.status).toBe(201);
    await request(app, 'POST', '/api/v1/custom-modules/import_assets/fields', {
      headers: authHeaders,
      body: { apiName: 'asset_name', label: 'Asset Name', fieldType: 'SINGLE_LINE', isRequired: true },
    });

    const customImp = await request(app, 'POST', '/api/v1/modules/import_assets/import-jobs', {
      headers: authHeaders,
      body: { rows: [{ asset_name: 'Thermal Printer 80mm' }], dryRun: false },
    });
    expect(customImp.status).toBe(200);
    expect(customImp.body.data.importedRows).toBe(1);

    // 5. Verify Audit Trail captured DATA_IMPORT and DATA_EXPORT events
    const auditRes = await request(app, 'GET', '/api/v1/audit-events?limit=25', {
      headers: authHeaders,
    });
    expect(auditRes.status).toBe(200);
    const actions = (auditRes.body.data || []).map((e) => e.action);
    expect(actions).toContain('DATA_IMPORT');
    expect(actions).toContain('DATA_EXPORT');
  });
});
