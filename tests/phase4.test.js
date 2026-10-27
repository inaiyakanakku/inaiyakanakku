import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { runMigrations } from '../server/db/migrate.js';
import { createApp } from '../server/app.js';

let db;
let app;
let ownerToken;
const companyId = '11111111-1111-1111-1111-111111111111'; // AK Millet Snacks
const equipmentModuleId = 'e1111111-1111-1111-1111-111111111111';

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

describe('Phase 4 — Module Builder v1 & Dynamic Custom Fields', () => {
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

  // 1. Module Definition & Validation
  it('1. Modules: Creates custom module with valid API name', async () => {
    const res = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'recipe_batches',
        labelSingular: 'Recipe Batch',
        labelPlural: 'Recipe Batches',
        description: 'Millet preparation batches, baking temperature logs, and roasting lots',
        icon: 'CookingPot',
        hasAutoNumber: true,
        autoNumberPrefix: 'BATCH-'
      }
    });

    expect(res.status).toBe(201);
    expect(res.body.data.api_name).toBe('recipe_batches');
    expect(res.body.data.label_singular).toBe('Recipe Batch');
    expect(res.body.data.version).toBe(1);
    expect(res.body.data.auto_number_prefix).toBe('BATCH-');
  });

  it('2. Modules: Rejects invalid API name formats and reserved words', async () => {
    // Uppercase or special characters
    const invalidFormat = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'Recipe-Bad-1',
        labelSingular: 'Bad',
        labelPlural: 'Bads'
      }
    });
    expect(invalidFormat.status).toBe(400);
    expect(invalidFormat.body.error.code).toBe('INVALID_API_NAME');

    // Reserved keyword
    const reservedWord = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'invoices',
        labelSingular: 'Invoice',
        labelPlural: 'Invoices'
      }
    });
    expect(reservedWord.status).toBe(400);
    expect(reservedWord.body.error.code).toBe('RESERVED_API_NAME');

    // Duplicate API name in same company
    const dupRes = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'recipe_batches',
        labelSingular: 'Duplicate Batch',
        labelPlural: 'Duplicate Batches'
      }
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_API_NAME');
  });

  it('3. Modules: Lists custom modules and fetches seeded equipment tracker', async () => {
    const listRes = await request(app, 'GET', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(2);

    const getRes = await request(app, 'GET', '/api/v1/custom-modules/equipment_tracker', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.api_name).toBe('equipment_tracker');
    expect(getRes.body.data.fields).toBeDefined();
    expect(getRes.body.data.fields.length).toBeGreaterThanOrEqual(5);

    // Verify picklist options on equipment_type field
    const typeField = getRes.body.data.fields.find(f => f.api_name === 'equipment_type');
    expect(typeField).toBeDefined();
    expect(typeField.options.length).toBeGreaterThanOrEqual(5);
  });

  // 2. Field Builder
  it('4. Field Builder: Adds supported field types to custom module and increments version', async () => {
    // Add text field
    const textRes = await request(app, 'POST', '/api/v1/custom-modules/recipe_batches/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'flour_grade',
        label: 'Millet Flour Grade',
        fieldType: 'TEXT',
        isRequired: true,
        helpText: 'Sieve mesh size or organic grain milling standard'
      }
    });
    expect(textRes.status).toBe(201);
    expect(textRes.body.data.api_name).toBe('flour_grade');
    expect(textRes.body.data.field_type).toBe('TEXT');

    // Add picklist field with options
    const picklistRes = await request(app, 'POST', '/api/v1/custom-modules/recipe_batches/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'roast_level',
        label: 'Roasting Temperature Level',
        fieldType: 'PICKLIST',
        options: [
          { label: 'Light Roast (140°C)', value: 'LIGHT', isDefault: true },
          { label: 'Medium Roast (165°C)', value: 'MEDIUM', isDefault: false },
          { label: 'Dark Crisp (185°C)', value: 'DARK', isDefault: false }
        ]
      }
    });
    expect(picklistRes.status).toBe(201);
    expect(picklistRes.body.data.field_type).toBe('PICKLIST');
    expect(picklistRes.body.data.options.length).toBe(3);

    // Add currency field
    const currRes = await request(app, 'POST', '/api/v1/custom-modules/recipe_batches/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'batch_labor_cost',
        label: 'Batch Labor Cost',
        fieldType: 'CURRENCY',
        minValue: 0
      }
    });
    expect(currRes.status).toBe(201);

    // Verify module version was incremented
    const modRes = await request(app, 'GET', '/api/v1/custom-modules/recipe_batches', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(modRes.body.data.version).toBeGreaterThan(1);
  });

  it('5. Field Builder: Rejects reserved field names, invalid field types, and duplicates', async () => {
    // Reserved system field name
    const resField = await request(app, 'POST', '/api/v1/custom-modules/recipe_batches/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'company_id',
        label: 'Company Identifier',
        fieldType: 'TEXT'
      }
    });
    expect(resField.status).toBe(400);
    expect(resField.body.error.code).toBe('RESERVED_FIELD_NAME');

    // Invalid field type
    const invType = await request(app, 'POST', '/api/v1/custom-modules/recipe_batches/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'script_code',
        label: 'Executable Code',
        fieldType: 'PYTHON_SCRIPT' // Unsafe / unsupported
      }
    });
    expect(invType.status).toBe(400);
    expect(invType.body.error.code).toBe('INVALID_FIELD_TYPE');

    // Duplicate field name
    const dupField = await request(app, 'POST', '/api/v1/custom-modules/recipe_batches/fields', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'flour_grade',
        label: 'Duplicate Flour Grade',
        fieldType: 'TEXT'
      }
    });
    expect(dupField.status).toBe(409);
    expect(dupField.body.error.code).toBe('DUPLICATE_FIELD_NAME');
  });

  // 3. Metadata Contract
  it('6. Metadata Contract: Returns clean form generation schema', async () => {
    const metaRes = await request(app, 'GET', '/api/v1/custom-modules/equipment_tracker/metadata', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });

    expect(metaRes.status).toBe(200);
    expect(metaRes.body.data.module.apiName).toBe('equipment_tracker');
    expect(metaRes.body.data.fields.length).toBeGreaterThanOrEqual(5);

    const serialField = metaRes.body.data.fields.find(f => f.api_name === 'serial_number');
    expect(serialField.is_required).toBe(true);
    expect(serialField.is_unique).toBe(true);
  });

  // 4. Field Lifecycle & Deprecation
  it('7. Field Lifecycle: Updates field metadata and deprecates field', async () => {
    const mod = await request(app, 'GET', '/api/v1/custom-modules/recipe_batches', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const laborField = mod.body.data.fields.find(f => f.api_name === 'batch_labor_cost');

    // Update field
    const patchRes = await request(app, 'PATCH', `/api/v1/custom-modules/recipe_batches/fields/${laborField.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        label: 'Labor & Packaging Cost (INR)',
        helpText: 'Updated labor rates from factory timesheets'
      }
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.label).toBe('Labor & Packaging Cost (INR)');

    // Deprecate field
    const depRes = await request(app, 'DELETE', `/api/v1/custom-modules/recipe_batches/fields/${laborField.id}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(depRes.status).toBe(200);
    expect(depRes.body.data.status).toBe('DEPRECATED');
  });

  // 5. Safe Deletion & Record Protection
  it('8. Safe Deletion: Prevents deleting custom module when records exist, permits when empty', async () => {
    // Insert dummy record into custom_records for equipment_tracker
    await db.query(
      `INSERT INTO custom_records (company_id, module_id, record_number, data)
       VALUES ($1, $2, 'EQ-0001', '{"serial_number": "SN-9988"}'::jsonb);`,
      [companyId, equipmentModuleId]
    );

    // Attempt to delete module with records
    const blockedDelete = await request(app, 'DELETE', `/api/v1/custom-modules/${equipmentModuleId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(blockedDelete.status).toBe(400);
    expect(blockedDelete.body.error.code).toBe('MODULE_HAS_RECORDS');

    // Create a temporary empty module and delete it
    const tempMod = await request(app, 'POST', '/api/v1/custom-modules', {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: {
        apiName: 'temp_empty_module',
        labelSingular: 'Temp Empty',
        labelPlural: 'Temp Empties'
      }
    });
    expect(tempMod.status).toBe(201);
    const tempId = tempMod.body.data.id;

    const allowedDelete = await request(app, 'DELETE', `/api/v1/custom-modules/${tempId}`, {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    expect(allowedDelete.status).toBe(200);
    expect(allowedDelete.body.data.success).toBe(true);
  });

  // 6. Type Compatibility Preview
  it('9. Migration Preview: Accurately reports safe widening vs incompatible conversions', async () => {
    const mod = await request(app, 'GET', '/api/v1/custom-modules/recipe_batches', {
      headers: { authorization: `Bearer ${ownerToken}` }
    });
    const flourField = mod.body.data.fields.find(f => f.api_name === 'flour_grade');

    // TEXT -> LONG_TEXT is SAFE_WIDENING
    const wideRes = await request(app, 'POST', `/api/v1/custom-modules/recipe_batches/fields/${flourField.id}/preview-migration`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { targetType: 'LONG_TEXT' }
    });
    expect(wideRes.status).toBe(200);
    expect(wideRes.body.data.isCompatible).toBe(true);
    expect(wideRes.body.data.strategy).toBe('SAFE_WIDENING');

    // TEXT -> DATE requires data repair plan (incompatible)
    const incompRes = await request(app, 'POST', `/api/v1/custom-modules/recipe_batches/fields/${flourField.id}/preview-migration`, {
      headers: { authorization: `Bearer ${ownerToken}` },
      body: { targetType: 'DATE' }
    });
    expect(incompRes.status).toBe(200);
    expect(incompRes.body.data.isCompatible).toBe(false);
    expect(incompRes.body.data.strategy).toBe('CONVERSION_REQUIRES_DATA_REPAIR_PLAN');
  });
});
