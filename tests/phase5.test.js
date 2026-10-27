import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks
const eq1Id = '10101010-1010-1010-1010-101010101001';

async function request(app, method, url, { body, headers = {} } = {}) {
  const req = {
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
  let responseHeaders = {};
  let responseData = null;

  return new Promise((resolve, reject) => {
    const res = {
      setHeader(k, v) { responseHeaders[k.toLowerCase()] = v; },
      status(code) { statusCode = code; return this; },
      json(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
      send(data) { responseData = data; resolve({ status: statusCode, headers: responseHeaders, body: responseData }); },
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, headers: responseHeaders, body: { error: 'Not Found' } });
    });
  });
}

describe('Phase 5 — Custom Records, Relationships, Comments and Import Engine', () => {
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

  // 1. List Seeded Custom Records
  it('1. Records: Lists seeded equipment tracker records with auto-numbers', async () => {
    const res = await request(app, 'GET', '/api/v1/modules/equipment_tracker/records', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(3);
    expect(res.body.pagination.total).toBeGreaterThanOrEqual(3);

    const eq1 = res.body.data.find(r => r.record_number === 'EQ-0001');
    expect(eq1).toBeDefined();
    expect(eq1.data.serial_number).toBe('ROAST-2024-001');
    expect(eq1.data.equipment_type).toBe('ROASTER');
    expect(eq1.data.purchase_cost).toBe(245000);
  });

  // 2. Create Record & Auto-Number Generation
  it('2. Records: Creates new record, validates schema, and assigns next sequential auto-number (EQ-0004)', async () => {
    const res = await request(app, 'POST', '/api/v1/modules/equipment_tracker/records', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          serial_number: 'SCALE-2024-004',
          equipment_type: 'SCALE',
          purchase_date: '2024-06-15',
          purchase_cost: 28500,
          notes: 'Precision balance for 150g pack counter weighing'
        }
      }
    });

    expect(res.status).toBe(201);
    expect(res.body.data.record_number).toBe('EQ-0004');
    expect(res.body.data.data.serial_number).toBe('SCALE-2024-004');
    expect(res.body.data.data.equipment_type).toBe('SCALE');
  });

  // 3. Schema & Constraint Validation
  it('3. Validation: Enforces required fields, picklist options, and unique constraints', async () => {
    // Missing required field 'serial_number'
    const missingReq = await request(app, 'POST', '/api/v1/modules/equipment_tracker/records', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          equipment_type: 'ROASTER'
        }
      }
    });
    expect(missingReq.status).toBe(400);
    expect(missingReq.body.error.message).toContain('required');

    // Invalid picklist value
    const badPicklist = await request(app, 'POST', '/api/v1/modules/equipment_tracker/records', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          serial_number: 'VALID-SN-123',
          equipment_type: 'INVALID_MACHINE_TYPE'
        }
      }
    });
    expect(badPicklist.status).toBe(400);
    expect(badPicklist.body.error.message).toContain('Expected one of');

    // Duplicate unique value (ROAST-2024-001 already exists in EQ-0001)
    const duplicateVal = await request(app, 'POST', '/api/v1/modules/equipment_tracker/records', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          serial_number: 'ROAST-2024-001',
          equipment_type: 'ROASTER'
        }
      }
    });
    expect(duplicateVal.status).toBe(400);
    expect(duplicateVal.body.error.code).toBe('DUPLICATE_VALUE');
  });

  // 4. Record Update & Patch
  it('4. Records: Updates fields while protecting unique constraints', async () => {
    const patchRes = await request(app, 'PATCH', `/api/v1/modules/equipment_tracker/records/${eq1Id}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          notes: 'Annual overhaul complete. Temperature sensor replaced.'
        }
      }
    });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.data.notes).toBe('Annual overhaul complete. Temperature sensor replaced.');
    expect(patchRes.body.data.data.serial_number).toBe('ROAST-2024-001'); // Preserved
  });

  // 5. Lookup Relationships & Tenant Boundary
  it('5. Lookups: Validates cross-module lookup and rejects cross-tenant references', async () => {
    // Create a custom module with a LOOKUP field pointing to equipment_tracker
    const modRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'maintenance_logs',
        labelSingular: 'Maintenance Log',
        labelPlural: 'Maintenance Logs'
      }
    });
    expect(modRes.status).toBe(201);

    // Add LOOKUP field
    const fieldRes = await request(app, 'POST', '/api/v1/custom-modules/maintenance_logs/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'assigned_machine',
        label: 'Assigned Machine',
        fieldType: 'LOOKUP',
        isRequired: true,
        lookupTargetModule: 'equipment_tracker'
      }
    });
    expect(fieldRes.status).toBe(201);

    // Rejects invalid/non-existent machine UUID
    const badLookup = await request(app, 'POST', '/api/v1/modules/maintenance_logs/records', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          assigned_machine: '00000000-0000-0000-0000-000000000000'
        }
      }
    });
    expect(badLookup.status).toBe(400);
    expect(badLookup.body.error.message).toContain('does not exist or belongs to another company');

    // Accepts valid reference to EQ-0001
    const goodLookup = await request(app, 'POST', '/api/v1/modules/maintenance_logs/records', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        data: {
          assigned_machine: eq1Id
        }
      }
    });
    expect(goodLookup.status).toBe(201);
    expect(goodLookup.body.data.data.assigned_machine).toBe(eq1Id);
  });

  // 6. Record Archive & Restore Lifecycle
  it('6. Lifecycle: Archives and restores custom records', async () => {
    // Archive
    const archRes = await request(app, 'POST', `/api/v1/modules/equipment_tracker/records/${eq1Id}/archive`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(archRes.status).toBe(200);
    expect(archRes.body.data.status).toBe('ARCHIVED');

    // Excluded from default active listing
    const listRes = await request(app, 'GET', '/api/v1/modules/equipment_tracker/records', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listRes.body.data.some(r => r.id === eq1Id)).toBe(false);

    // Restore
    const restRes = await request(app, 'POST', `/api/v1/modules/equipment_tracker/records/${eq1Id}/restore`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(restRes.status).toBe(200);
    expect(restRes.body.data.status).toBe('ACTIVE');
  });

  // 7. Record Comments & Timeline
  it('7. Comments: Reads seeded timeline comments and posts new comment', async () => {
    const listComms = await request(app, 'GET', `/api/v1/modules/equipment_tracker/records/${eq1Id}/comments`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listComms.status).toBe(200);
    expect(listComms.body.data.length).toBeGreaterThanOrEqual(2);

    const postComm = await request(app, 'POST', `/api/v1/modules/equipment_tracker/records/${eq1Id}/comments`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { commentText: 'Scheduled routine inspection for next Monday.' }
    });
    expect(postComm.status).toBe(201);
    expect(postComm.body.data.comment_text).toBe('Scheduled routine inspection for next Monday.');
    expect(postComm.body.data.author_name).toBeDefined();
  });

  // 8. Batch Import Engine with Dry-Run & Row-by-Row Reporting
  it('8. Import Engine: Reports row-level errors and honors dry-run mode', async () => {
    const rows = [
      { serial_number: 'IMPORT-001', equipment_type: 'ROASTER', purchase_cost: 150000 },
      { serial_number: 'IMPORT-002', equipment_type: 'DEHULLER', purchase_cost: 120000 },
      { serial_number: '', equipment_type: 'SCALE' } // Missing required serial_number!
    ];

    // Dry Run: validates all rows, reports failure for row 3, does NOT commit
    const dryRunRes = await request(app, 'POST', '/api/v1/modules/equipment_tracker/import-jobs', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { rows, dryRun: true }
    });

    expect(dryRunRes.status).toBe(200);
    expect(dryRunRes.body.data.dryRun).toBe(true);
    expect(dryRunRes.body.data.totalRows).toBe(3);
    expect(dryRunRes.body.data.importedRows).toBe(2);
    expect(dryRunRes.body.data.failedRows).toBe(1);
    expect(dryRunRes.body.data.errors.length).toBe(1);
    expect(dryRunRes.body.data.errors[0].rowNumber).toBe(3);

    // Live Run without dryRun: inserts valid rows, reports failed row 3
    const liveRunRes = await request(app, 'POST', '/api/v1/modules/equipment_tracker/import-jobs', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { rows, dryRun: false }
    });

    expect(liveRunRes.status).toBe(200);
    expect(liveRunRes.body.data.importedRows).toBe(2);
    expect(liveRunRes.body.data.failedRows).toBe(1);

    // Verify IMPORT-001 is now in the database
    const verifyRes = await request(app, 'GET', '/api/v1/modules/equipment_tracker/records?search=IMPORT-001', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(verifyRes.body.data.length).toBe(1);
    expect(verifyRes.body.data[0].data.serial_number).toBe('IMPORT-001');
  });

  // 9. Data Export
  it('9. Export: Exports full module records as JSON backup', async () => {
    const expRes = await request(app, 'GET', '/api/v1/modules/equipment_tracker/export', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(expRes.status).toBe(200);
    expect(expRes.body.exportMeta.moduleApiName).toBe('equipment_tracker');
    expect(expRes.body.exportMeta.recordCount).toBeGreaterThanOrEqual(5);
    expect(expRes.body.records).toBeDefined();
  });
});
