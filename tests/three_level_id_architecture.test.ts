import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { getDb } from '../server/db/connection.js';
import { runMigrations } from '../server/db/migrate.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  parsePublicIdentifier,
  buildRecordLookup,
  serializeRecord,
  INITIAL_ORG_RECORD_ID,
  MAX_ORG_RECORD_ID
} from '../server/services/idAllocator.js';

describe('Standardized Three-Level Database ID Architecture', () => {
  let db: any;
  const companyA = '11111111-1111-1111-1111-111111111111';
  const companyB = '22222222-2222-2222-2222-222222222222';

  beforeAll(async () => {
    db = await getDb();
    await runMigrations(db);

    // Ensure companyB exists for multi-tenant isolation tests
    await db.query(`
      INSERT INTO companies (id, legal_name, display_name, country_code, base_currency)
      VALUES ($1, 'Company B Ltd', 'Company B', 'IN', 'INR')
      ON CONFLICT (id) DO NOTHING;
    `, [companyB]);
  });

  beforeEach(async () => {
    await db.query(`
      DELETE FROM organization_id_counters 
      WHERE entity_code LIKE '%test%' 
         OR entity_code LIKE '%_module%' 
         OR entity_code LIKE 'isolation_%'
         OR entity_code IN ('fleet_vehicles', 'service_tickets')
    `);
  });

  // 1. Concurrency Test
  it('1. Concurrency: Concurrent allocation produces zero duplicate org_record_id values', async () => {
    const concurrentRequests = 15;
    const promises = Array.from({ length: concurrentRequests }).map(() =>
      allocateOrgRecordId(companyA, 'concurrency_test_entity', db)
    );

    const results = await Promise.all(promises);

    expect(results).toHaveLength(concurrentRequests);
    const uniqueSet = new Set(results);
    expect(uniqueSet.size).toBe(concurrentRequests);

    // Verify all IDs are consecutive numbers
    const sorted = results.map(BigInt).sort((a, b) => (a < b ? -1 : 1));
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i] - sorted[i - 1]).toBe(1n);
    }
  });

  // 2. Range Validation
  it('2. Range Validation: Generated org_record_id values are within 12 to 30 digits', async () => {
    const allocated = await allocateOrgRecordId(companyA, 'range_test_entity', db);
    const val = BigInt(allocated);

    expect(allocated.length).toBeGreaterThanOrEqual(12);
    expect(allocated.length).toBeLessThanOrEqual(30);
    expect(val).toBeGreaterThanOrEqual(BigInt(INITIAL_ORG_RECORD_ID));
    expect(val).toBeLessThanOrEqual(BigInt(MAX_ORG_RECORD_ID));
    expect(/^\d{12,30}$/.test(allocated)).toBe(true);
  });

  // 3. Cross-Module Isolation
  it('3. Cross-Module Isolation: Module A and Module B in the same company start independently at 100000000000', async () => {
    const modAId1 = await allocateOrgRecordId(companyA, 'sales_orders_module', db);
    const modBId1 = await allocateOrgRecordId(companyA, 'purchase_orders_module', db);

    expect(modAId1).toBe(INITIAL_ORG_RECORD_ID);
    expect(modBId1).toBe(INITIAL_ORG_RECORD_ID);

    const modAId2 = await allocateOrgRecordId(companyA, 'sales_orders_module', db);
    expect(modAId2).toBe('100000000001');

    // Module B counter was untouched by Module A allocation
    const modBId2 = await allocateOrgRecordId(companyA, 'purchase_orders_module', db);
    expect(modBId2).toBe('100000000001');
  });

  // 4. Cross-Organization Isolation
  it('4. Cross-Organization Isolation: Org 1 and Org 2 both start at 100000000000 for the same module', async () => {
    const org1Customer = await allocateOrgRecordId(companyA, 'isolation_test_customers', db);
    const org2Customer = await allocateOrgRecordId(companyB, 'isolation_test_customers', db);

    expect(org1Customer).toBe(INITIAL_ORG_RECORD_ID);
    expect(org2Customer).toBe(INITIAL_ORG_RECORD_ID);

    const org1CustomerNext = await allocateOrgRecordId(companyA, 'isolation_test_customers', db);
    expect(org1CustomerNext).toBe('100000000001');

    // Org 2 counter is completely isolated from Org 1
    const org2CustomerNext = await allocateOrgRecordId(companyB, 'isolation_test_customers', db);
    expect(org2CustomerNext).toBe('100000000001');
  });

  // 5. Dual Lookup Verification
  it('5. Dual Lookup: Resolves records via either public_id (UUIDv7) or org_record_id (12-30 digits)', async () => {
    // Insert a test customer
    const insertRes = await db.query(`
      INSERT INTO customers (
        company_id, display_name, customer_type
      ) VALUES ($1, 'Dual Lookup Test Customer', 'RETAIL')
      RETURNING *;
    `, [companyA]);

    const created = insertRes.rows[0];
    expect(created.public_id).toBeDefined();
    expect(created.org_record_id).toBeDefined();

    // 5a. Lookup by public_id
    const pubLookup = buildRecordLookup(created.public_id, 'c', 1);
    expect(pubLookup.isValid).toBe(true);

    const resByPub = await db.query(
      `SELECT * FROM customers c WHERE ${pubLookup.clause} AND c.company_id = $2;`,
      [pubLookup.param, companyA]
    );
    expect(resByPub.rows).toHaveLength(1);
    expect(resByPub.rows[0].id).toBe(created.id);

    // 5b. Lookup by org_record_id
    const orgLookup = buildRecordLookup(String(created.org_record_id), 'c', 1);
    expect(orgLookup.isValid).toBe(true);

    const resByOrg = await db.query(
      `SELECT * FROM customers c WHERE ${orgLookup.clause} AND c.company_id = $2;`,
      [orgLookup.param, companyA]
    );
    expect(resByOrg.rows).toHaveLength(1);
    expect(resByOrg.rows[0].id).toBe(created.id);
  });

  // 6. Public API Security: Reject Internal BIGINT IDs
  it('6. Public API Security: Strictly forbids lookups by internal database BIGINT IDs', () => {
    // 1-to-11 digit integer (internal database IDs)
    const smallIntLookup = parsePublicIdentifier('42');
    expect(smallIntLookup.isValid).toBe(false);
    expect(smallIntLookup.type).toBe('INTERNAL_BIGINT');
    expect(smallIntLookup.error).toContain('strictly forbidden');

    const builderResult = buildRecordLookup('12345');
    expect(builderResult.isValid).toBe(false);
    expect(builderResult.status).toBe(400);

    // Non-numeric malformed string
    const invalidLookup = parsePublicIdentifier('DROP TABLE customers');
    expect(invalidLookup.isValid).toBe(false);
  });

  // 7. Custom Module & Custom Records Isolation
  it('7. Custom Module Isolation: Multiple custom modules in the same organization maintain independent counters', async () => {
    // Create two custom modules for companyA
    const mod1Res = await db.query(`
      INSERT INTO custom_modules (
        company_id, api_name, label_singular, label_plural, created_by, updated_by
      ) VALUES ($1, 'fleet_vehicles', 'Vehicle', 'Vehicles', '33333333-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333')
      ON CONFLICT (company_id, api_name) DO UPDATE SET updated_at = now()
      RETURNING id, api_name;
    `, [companyA]);
    const module1 = mod1Res.rows[0];

    const mod2Res = await db.query(`
      INSERT INTO custom_modules (
        company_id, api_name, label_singular, label_plural, created_by, updated_by
      ) VALUES ($1, 'service_tickets', 'Ticket', 'Tickets', '33333333-3333-3333-3333-333333333333', '33333333-3333-3333-3333-333333333333')
      ON CONFLICT (company_id, api_name) DO UPDATE SET updated_at = now()
      RETURNING id, api_name;
    `, [companyA]);
    const module2 = mod2Res.rows[0];

    // Allocate first record for fleet_vehicles
    const rec1Module1 = await allocateOrgRecordId(companyA, module1.api_name, db);
    expect(rec1Module1).toBe(INITIAL_ORG_RECORD_ID);

    // Allocate first record for service_tickets
    const rec1Module2 = await allocateOrgRecordId(companyA, module2.api_name, db);
    expect(rec1Module2).toBe(INITIAL_ORG_RECORD_ID);

    // Allocate second record for fleet_vehicles
    const rec2Module1 = await allocateOrgRecordId(companyA, module1.api_name, db);
    expect(rec2Module1).toBe('100000000001');

    // Verify service_tickets counter was not advanced
    const rec2Module2 = await allocateOrgRecordId(companyA, module2.api_name, db);
    expect(rec2Module2).toBe('100000000001');
  });

  // 8. Custom Records Table Constraint & Insertion
  it('8. Custom Records: Enforces UNIQUE(company_id, module_id, org_record_id)', async () => {
    const modRes = await db.query(`
      SELECT id, api_name FROM custom_modules WHERE company_id = $1 LIMIT 1;
    `, [companyA]);
    const module = modRes.rows[0];

    // Insert record 1
    const rec1 = await db.query(`
      INSERT INTO custom_records (company_id, module_id, data)
      VALUES ($1, $2, '{"name": "Alpha"}')
      RETURNING internal_id, public_id, org_record_id;
    `, [companyA, module.id]);

    expect(rec1.rows[0].internal_id).toBeDefined();
    expect(rec1.rows[0].public_id).toBeDefined();
    expect(rec1.rows[0].org_record_id).toBeDefined();

    // Attempt to insert duplicate org_record_id for the same company and module
    let duplicateError: any = null;
    try {
      await db.query(`
        INSERT INTO custom_records (company_id, module_id, org_record_id, data)
        VALUES ($1, $2, $3, '{"name": "Duplicate"}');
      `, [companyA, module.id, rec1.rows[0].org_record_id]);
    } catch (err: any) {
      duplicateError = err;
    }

    expect(duplicateError).not.toBeNull();
    expect(duplicateError.message).toContain('unique');
  });

  // 9. JSON String Serialization (IEEE-754 Safe)
  it('9. Serialization: Always serializes org_record_id as string and never exposes internal_id', () => {
    const rawDbRow = {
      internal_id: 998877,
      id: 'c1111111-1111-1111-1111-111111111111',
      public_id: '01a1d970-1111-77da-9d87-7b9f4dcbd349',
      org_record_id: 100000000005n, // BigInt from DB driver
      name: 'Test Customer',
      email: 'test@example.com'
    };

    const serialized = serializeRecord(rawDbRow);

    // Must strip internal_id
    expect(serialized.internal_id).toBeUndefined();

    // Must map id to public_id
    expect(serialized.id).toBe('01a1d970-1111-77da-9d87-7b9f4dcbd349');
    expect(serialized.public_id).toBe('01a1d970-1111-77da-9d87-7b9f4dcbd349');

    // Must serialize org_record_id as a string
    expect(typeof serialized.org_record_id).toBe('string');
    expect(serialized.org_record_id).toBe('100000000005');

    // record_number defaults to org_record_id
    expect(serialized.record_number).toBe('100000000005');
  });
});
