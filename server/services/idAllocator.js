import { v7 as uuidv7 } from 'uuid';

export const INITIAL_ORG_RECORD_ID = '100000000000';
export const MAX_ORG_RECORD_ID = '999999999999999999999999999999';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORG_RECORD_ID_REGEX = /^\d{12,30}$/;
const INTERNAL_BIGINT_REGEX = /^\d{1,11}$/;

/**
 * Centralized, atomic, and concurrency-safe ID allocation service.
 * Allocates a unique, sequential NUMERIC(30,0) org_record_id (12 to 30 digits)
 * independently scoped per organization and entity code.
 *
 * @param {string} companyId - Tenant UUID
 * @param {string} entityCode - Module code (e.g., 'customers', 'invoices', custom module api_name)
 * @param {object} dbOrClient - PostgreSQL pool or client
 * @returns {Promise<string>} - The allocated org_record_id as a string
 */
export async function allocateOrgRecordId(companyId, entityCode, dbOrClient) {
  if (!companyId || !entityCode) {
    throw new Error('companyId and entityCode are strictly required for org_record_id allocation.');
  }

  const query = `
    INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
    VALUES ($1, $2, 100000000000, now(), now())
    ON CONFLICT (company_id, entity_code)
    DO UPDATE SET
      last_value = CASE
        WHEN organization_id_counters.last_value < 100000000000 THEN 100000000000
        ELSE organization_id_counters.last_value + 1
      END,
      updated_at = now()
    RETURNING last_value;
  `;

  const res = await dbOrClient.query(query, [companyId, String(entityCode).trim()]);
  const allocated = String(res.rows[0].last_value);

  // Validate bounds (12 to 30 digits)
  const val = BigInt(allocated);
  if (val < 100000000000n) {
    throw new Error(`Allocated org_record_id ${allocated} is below minimum 12-digit boundary.`);
  }
  if (val > 999999999999999999999999999999n) {
    throw new Error(`Allocation limit reached: org_record_id cannot exceed 30 digits for entity ${entityCode}.`);
  }

  return allocated;
}

/**
 * Generates an RFC 9562 UUIDv7 public identifier.
 * UUIDv7 provides millisecond timestamp ordering followed by cryptographically random bits.
 *
 * @returns {string} - UUIDv7 string
 */
export function generatePublicId() {
  return uuidv7();
}

/**
 * Validates and classifies an identifier received from public REST APIs.
 *
 * @param {string} identifier - String passed in URL parameter
 * @returns {{ type: 'UUID'|'ORG_RECORD_ID'|'INTERNAL_BIGINT'|'INVALID', value: string, isValid: boolean, error?: string }}
 */
export function parsePublicIdentifier(identifier) {
  if (!identifier || typeof identifier !== 'string') {
    return {
      type: 'INVALID',
      value: identifier,
      isValid: false,
      error: 'Record identifier is missing or invalid.'
    };
  }

  const trimmed = identifier.trim();

  if (UUID_REGEX.test(trimmed)) {
    return {
      type: 'UUID',
      value: trimmed.toLowerCase(),
      isValid: true
    };
  }

  if (ORG_RECORD_ID_REGEX.test(trimmed)) {
    return {
      type: 'ORG_RECORD_ID',
      value: trimmed,
      isValid: true
    };
  }

  if (INTERNAL_BIGINT_REGEX.test(trimmed)) {
    return {
      type: 'INTERNAL_BIGINT',
      value: trimmed,
      isValid: false,
      error: 'Lookups by internal database ID are strictly forbidden on public APIs.'
    };
  }

  return {
    type: 'INVALID',
    value: trimmed,
    isValid: false,
    error: 'Invalid record identifier format. Expected UUIDv7 or 12-30 digit organization record ID.'
  };
}

/**
 * Builds a parameterized SQL WHERE clause snippet for dual lookup.
 * Rejects internal BIGINT lookups.
 *
 * @param {string} identifier - Raw parameter from request URL
 * @param {string} [tableAlias] - Optional SQL table alias (e.g. 'c' for 'c.public_id')
 * @param {number} [paramIndex=1] - Parameter placeholder index ($1, $2, etc.)
 * @returns {{ isValid: boolean, clause?: string, param?: string, error?: string, status?: number }}
 */
export function buildRecordLookup(identifier, tableAlias = '', paramIndex = 1) {
  const parsed = parsePublicIdentifier(identifier);

  if (!parsed.isValid) {
    return {
      isValid: false,
      error: parsed.error,
      status: parsed.type === 'INTERNAL_BIGINT' ? 400 : 404
    };
  }

  const prefix = tableAlias ? `${tableAlias}.` : '';

  if (parsed.type === 'UUID') {
    return {
      isValid: true,
      clause: `(${prefix}public_id = $${paramIndex} OR ${prefix}id = $${paramIndex})`,
      param: parsed.value
    };
  }

  if (parsed.type === 'ORG_RECORD_ID') {
    return {
      isValid: true,
      clause: `${prefix}org_record_id = $${paramIndex}::numeric`,
      param: parsed.value
    };
  }

  return {
    isValid: false,
    error: 'Unrecognized identifier format.',
    status: 400
  };
}

/**
 * Sanitizes and serializes a record for public JSON API responses:
 * 1. Strips internal database BIGINT IDs (`internal_id`).
 * 2. Emits `public_id` (UUIDv7).
 * 3. Keeps `id` mapped to `public_id` so existing frontend clients continue working.
 * 4. Serializes `org_record_id` as a string to protect against IEEE-754 precision loss.
 * 5. Serializes `record_number` as string.
 *
 * @param {object|array} data - Record object or array of record objects
 * @returns {object|array} - Serialized data
 */
export function serializeRecord(data) {
  if (!data) return data;

  if (Array.isArray(data)) {
    return data.map(serializeRecord);
  }

  if (typeof data !== 'object') {
    return data;
  }

  const copy = { ...data };

  // Never expose internal database identity
  delete copy.internal_id;

  // Ensure public_id is present and id is mapped to public_id
  const pubId = copy.public_id || copy.id;
  if (pubId) {
    copy.id = pubId;
    copy.public_id = pubId;
  }

  // Ensure org_record_id is serialized as a string
  if (copy.org_record_id != null) {
    copy.org_record_id = String(copy.org_record_id);
    if (!copy.record_number) {
      copy.record_number = copy.org_record_id;
    }
  }

  return copy;
}
