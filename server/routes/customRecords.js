import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { allocateOrgRecordId, generatePublicId, buildRecordLookup, serializeRecord } from '../services/idAllocator.js';
import { validateEmailInput, validatePhoneInput, validateUrlInput } from '../lib/fieldValidation.js';

/**
 * Parse an RFC-4180 compliant CSV string into an array of row objects.
 */
export function parseCsvToRows(csvText) {
  if (!csvText || typeof csvText !== 'string' || !csvText.trim()) return [];
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++; // skip escaped quote
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((f) => f.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((f) => f.length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1);

  return dataRows.map((row) => {
    const obj = {};
    headers.forEach((header, idx) => {
      if (header) {
        obj[header] = row[idx] !== undefined ? row[idx] : '';
      }
    });
    return obj;
  });
}

export function createCustomRecordsRouter(db, authenticate) {
  const router = express.Router({ mergeParams: true });

  // Helper to resolve module
  async function resolveModule(companyId, moduleApiName) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(moduleApiName);
    const query = isUuid
      ? `SELECT * FROM custom_modules WHERE id = $1 AND company_id = $2;`
      : `SELECT * FROM custom_modules WHERE api_name = $1 AND company_id = $2;`;
    const res = await db.query(query, [moduleApiName, companyId]);
    return res.rows[0] || null;
  }

  // Helper to fetch module fields with options
  async function fetchModuleFields(moduleId) {
    const res = await db.query(
      `SELECT cf.*,
              COALESCE(
                json_agg(
                  json_build_object('label', cfo.label, 'value', cfo.value)
                  ORDER BY cfo.display_order ASC
                ) FILTER (WHERE cfo.id IS NOT NULL), '[]'
              ) AS options
       FROM custom_fields cf
       LEFT JOIN custom_field_options cfo ON cf.id = cfo.field_id AND cfo.is_active = true
       WHERE cf.module_id = $1 AND cf.status = 'ACTIVE'
       GROUP BY cf.id
       ORDER BY cf.display_order ASC;`,
      [moduleId]
    );
    return res.rows;
  }

  // Validate a single record data payload against field definitions
  async function validateRecordData(companyId, moduleId, fields, data, existingRecordId = null) {
    const errors = [];
    const sanitizedData = {};

    function extractValue(field) {
      if (!data || typeof data !== 'object') return undefined;
      if (data[field.api_name] !== undefined) return data[field.api_name];
      if (data[field.label] !== undefined) return data[field.label];
      // Case-insensitive / slug-normalized matching
      const targetApi = String(field.api_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const targetLabel = String(field.label || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const matchKey = Object.keys(data).find((k) => {
        const cleanK = String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return cleanK === targetApi || cleanK === targetLabel;
      });
      return matchKey ? data[matchKey] : undefined;
    }

    for (const field of fields) {
      const val = extractValue(field);

      // AUTO_NUMBER fields are populated automatically on creation when omitted
      if (field.field_type === 'AUTO_NUMBER') {
        if (val !== undefined && val !== null && val !== '') {
          sanitizedData[field.api_name] = String(val).trim();
        }
        continue;
      }

      // 1. Required Check
      if (field.is_required && (val === undefined || val === null || val === '')) {
        errors.push({ field: field.api_name, message: `Field '${field.label}' is required.` });
        continue;
      }

      if (val === undefined || val === null || val === '') {
        continue;
      }

      // 2. Type and constraint checks
      if (field.field_type === 'TEXT' || field.field_type === 'LONG_TEXT' || field.field_type === 'EMAIL' || field.field_type === 'PHONE' || field.field_type === 'URL') {
        const strVal = String(val).trim();
        if (field.min_length && strVal.length < field.min_length) {
          errors.push({ field: field.api_name, message: `'${field.label}' must be at least ${field.min_length} characters.` });
        }
        if (field.max_length && strVal.length > field.max_length) {
          errors.push({ field: field.api_name, message: `'${field.label}' cannot exceed ${field.max_length} characters.` });
        }
        if (field.field_type === 'EMAIL') {
          const emailCheck = validateEmailInput(strVal);
          if (!emailCheck.valid) {
            errors.push({ field: field.api_name, code: 'INVALID_EMAIL', message: `'${field.label}': ${emailCheck.error}` });
          }
        } else if (field.field_type === 'PHONE') {
          const phoneCheck = validatePhoneInput(strVal);
          if (!phoneCheck.valid) {
            errors.push({ field: field.api_name, code: 'INVALID_PHONE', message: `'${field.label}': ${phoneCheck.error}` });
          }
        } else if (field.field_type === 'URL') {
          const urlCheck = validateUrlInput(strVal);
          if (!urlCheck.valid) {
            errors.push({ field: field.api_name, code: 'INVALID_URL', message: `'${field.label}': ${urlCheck.error}` });
          }
        }
        sanitizedData[field.api_name] = field.field_type === 'EMAIL' ? strVal.toLowerCase() : strVal;
      } else if (field.field_type === 'NUMBER') {
        const num = parseInt(val, 10);
        if (isNaN(num)) {
          errors.push({ field: field.api_name, message: `'${field.label}' must be a valid integer.` });
        } else {
          if (field.min_value !== null && num < Number(field.min_value)) {
            errors.push({ field: field.api_name, message: `'${field.label}' must be at least ${field.min_value}.` });
          }
          if (field.max_value !== null && num > Number(field.max_value)) {
            errors.push({ field: field.api_name, message: `'${field.label}' cannot exceed ${field.max_value}.` });
          }
          sanitizedData[field.api_name] = num;
        }
      } else if (field.field_type === 'DECIMAL' || field.field_type === 'CURRENCY') {
        const num = parseFloat(val);
        if (isNaN(num)) {
          errors.push({ field: field.api_name, message: `'${field.label}' must be a valid number.` });
        } else {
          if (field.min_value !== null && num < Number(field.min_value)) {
            errors.push({ field: field.api_name, message: `'${field.label}' must be at least ${field.min_value}.` });
          }
          if (field.max_value !== null && num > Number(field.max_value)) {
            errors.push({ field: field.api_name, message: `'${field.label}' cannot exceed ${field.max_value}.` });
          }
          sanitizedData[field.api_name] = Math.round(num * 100) / 100;
        }
      } else if (field.field_type === 'BOOLEAN') {
        if (typeof val === 'string') {
          const lower = val.trim().toLowerCase();
          sanitizedData[field.api_name] = lower === 'true' || lower === '1' || lower === 'yes' || lower === 'y';
        } else {
          sanitizedData[field.api_name] = Boolean(val);
        }
      } else if (field.field_type === 'DATE') {
        const dateStr = String(val).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          errors.push({ field: field.api_name, message: `'${field.label}' must be in YYYY-MM-DD format.` });
        } else {
          sanitizedData[field.api_name] = dateStr;
        }
      } else if (field.field_type === 'PICKLIST') {
        const strVal = String(val).trim();
        const validValues = (field.options || []).map((o) => o.value);
        if (validValues.length > 0 && !validValues.includes(strVal)) {
          const matchedByLabel = (field.options || []).find(
            (o) => o.label && o.label.toLowerCase() === strVal.toLowerCase()
          );
          if (matchedByLabel) {
            sanitizedData[field.api_name] = matchedByLabel.value;
          } else {
            errors.push({
              field: field.api_name,
              message: `Value '${val}' is not valid for '${field.label}'. Expected one of: ${validValues.join(', ')}.`
            });
          }
        } else {
          sanitizedData[field.api_name] = strVal;
        }
      } else if (field.field_type === 'LOOKUP') {
        const targetModule = field.lookup_target_module;
        if (targetModule) {
          // Check target record existence in the same company
          let table = 'custom_records';
          let checkQuery = '';
          if (targetModule === 'customers') {
            checkQuery = `SELECT id FROM customers WHERE id = $1 AND company_id = $2;`;
          } else if (targetModule === 'vendors') {
            checkQuery = `SELECT id FROM vendors WHERE id = $1 AND company_id = $2;`;
          } else if (targetModule === 'products') {
            checkQuery = `SELECT id FROM products WHERE id = $1 AND company_id = $2;`;
          } else {
            // Another custom module
            checkQuery = `SELECT cr.id FROM custom_records cr
                          JOIN custom_modules cm ON cr.module_id = cm.id
                          WHERE cr.id = $1 AND cr.company_id = $2 AND (cm.api_name = $3 OR cm.id::text = $3);`;
          }

          const params = [val, companyId];
          if (!['customers', 'vendors', 'products'].includes(targetModule)) {
            params.push(targetModule);
          }

          try {
            const checkRes = await db.query(checkQuery, params);
            if (checkRes.rows.length === 0) {
              errors.push({
                field: field.api_name,
                message: `Referenced record in '${targetModule}' does not exist or belongs to another company.`
              });
            } else {
              sanitizedData[field.api_name] = val;
            }
          } catch (e) {
            errors.push({ field: field.api_name, message: `Invalid lookup UUID format.` });
          }
        } else {
          sanitizedData[field.api_name] = val;
        }
      } else {
        sanitizedData[field.api_name] = val;
      }

      // 3. Unique check
      if (field.is_unique && sanitizedData[field.api_name] !== undefined) {
        let uniqueQuery = `
          SELECT id FROM custom_records
          WHERE module_id = $1 AND company_id = $2 AND status != 'ARCHIVED'
            AND data->>$3 = $4
        `;
        const uniqueParams = [moduleId, companyId, field.api_name, String(sanitizedData[field.api_name])];

        if (existingRecordId) {
          uniqueQuery += ` AND id != $5;`;
          uniqueParams.push(existingRecordId);
        } else {
          uniqueQuery += `;`;
        }

        const uniqueRes = await db.query(uniqueQuery, uniqueParams);
        if (uniqueRes.rows.length > 0) {
          errors.push({
            field: field.api_name,
            code: 'DUPLICATE_VALUE',
            message: `Value '${sanitizedData[field.api_name]}' for unique field '${field.label}' already exists in another record.`
          });
        }
      }
    }

    return { isValid: errors.length === 0, errors, sanitizedData };
  }

  // 1. GET /api/v1/modules/:moduleApiName/records
  const handleListRecords = async (req, res) => {
    const { moduleApiName } = req.params;
    const { search, status = 'ACTIVE', limit = 50, offset = 0 } = req.query;
    const companyId = req.company.id;

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Module not found.' } });

      let query = `
        SELECT cr.id, cr.record_number, cr.data, cr.status, cr.owner_id,
               cr.created_by, cr.created_at, cr.updated_at,
               u.display_name AS creator_name,
               owner.display_name AS owner_name,
               COUNT(cc.id) AS comment_count
        FROM custom_records cr
        LEFT JOIN users u ON cr.created_by = u.id
        LEFT JOIN users owner ON cr.owner_id = owner.id
        LEFT JOIN custom_record_comments cc ON cr.id = cc.record_id
        WHERE cr.company_id = $1 AND cr.module_id = $2 AND cr.deleted_at IS NULL AND cr.status != 'ARCHIVED'
      `;
      const params = [companyId, module.id];
      let pIdx = 3;

      if (status && status !== 'ALL' && status !== 'ARCHIVED') {
        query += ` AND cr.status = $${pIdx++}`;
        params.push(status);
      }

      if (search && search.trim()) {
        query += ` AND (cr.record_number ILIKE $${pIdx} OR cr.data::text ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` GROUP BY cr.id, u.display_name, owner.display_name ORDER BY cr.created_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++};`;
      params.push(parseInt(limit, 10), parseInt(offset, 10));

      const result = await db.query(query, params);

      // Total count query
      const activeStatusFilter = status && status !== 'ALL' && status !== 'ARCHIVED';
      const countRes = await db.query(
        `SELECT COUNT(id) AS total FROM custom_records WHERE company_id = $1 AND module_id = $2 AND deleted_at IS NULL AND status != 'ARCHIVED' ${activeStatusFilter ? 'AND status = $3' : ''};`,
        activeStatusFilter ? [companyId, module.id, status] : [companyId, module.id]
      );

      return res.status(200).json({
        data: serializeRecord(result.rows),
        module: { id: module.id, apiName: module.api_name, label: module.label_singular },
        pagination: {
          total: parseInt(countRes.rows[0].total, 10),
          limit: parseInt(limit, 10),
          offset: parseInt(offset, 10)
        }
      });
    } catch (err) {
      console.error('[CustomRecords] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list records.' } });
    }
  };

  // 2. POST /api/v1/modules/:moduleApiName/records
  const handleCreateRecord = async (req, res) => {
    const { moduleApiName } = req.params;
    const { data = {}, ownerId } = req.body || {};
    const companyId = req.company.id;

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Module not found.' } });

      const fields = await fetchModuleFields(module.id);
      const validation = await validateRecordData(companyId, module.id, fields, data);

      if (!validation.isValid) {
        return res.status(400).json({
          error: {
            code: validation.errors[0]?.code || 'VALIDATION_ERROR',
            message: validation.errors[0]?.message || 'Validation failed',
            details: validation.errors
          }
        });
      }

      // Allocate unique 12-30 digit org_record_id and UUIDv7 public_id
      const orgRecordId = await allocateOrgRecordId(companyId, module.api_name, db);
      const publicId = generatePublicId();

      // Generate sequential auto_number if enabled (or module has AUTO_NUMBER fields), else default to orgRecordId
      const autoNumberFields = fields.filter((f) => f.field_type === 'AUTO_NUMBER');
      let recordNumber = null;
      if (module.has_auto_number || autoNumberFields.length > 0) {
        const seqRes = await db.query(
          `UPDATE custom_modules
           SET auto_number_next = auto_number_next + 1
           WHERE id = $1
           RETURNING auto_number_prefix, auto_number_width, (auto_number_next - 1) AS assigned_num;`,
          [module.id]
        );
        const { auto_number_prefix, auto_number_width, assigned_num } = seqRes.rows[0];
        const prefix = auto_number_prefix || 'REC-';
        const width = auto_number_width || 4;
        const generatedSeq = `${prefix}${String(assigned_num).padStart(width, '0')}`;
        recordNumber = module.has_auto_number ? generatedSeq : orgRecordId;

        for (const af of autoNumberFields) {
          if (validation.sanitizedData[af.api_name] === undefined || validation.sanitizedData[af.api_name] === '') {
            validation.sanitizedData[af.api_name] = generatedSeq;
          }
        }
      } else {
        recordNumber = orgRecordId;
      }

      const insertRes = await db.query(
        `INSERT INTO custom_records (
          company_id, module_id, record_number, data, owner_id, created_by,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *;`,
        [companyId, module.id, recordNumber, JSON.stringify(validation.sanitizedData), ownerId || req.user.id, req.user.id, publicId, orgRecordId]
      );

      const record = insertRes.rows[0];

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'CUSTOM_RECORD_CREATE',
        targetType: module.api_name,
        targetId: record.id,
        details: { recordNumber: record.record_number, orgRecordId: record.org_record_id },
        ipAddress: req.ip
      });

      return res.status(201).json({ data: serializeRecord(record) });
    } catch (err) {
      console.error('[CustomRecords] Create error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create record.' } });
    }
  };

  // 3. GET /api/v1/modules/:moduleApiName/records/:recordId (dual lookup)
  const handleGetRecord = async (req, res) => {
    const { moduleApiName, recordId } = req.params;
    const companyId = req.company.id;

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const lookup = buildRecordLookup(recordId, 'cr', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const recRes = await db.query(
        `SELECT cr.*, u.display_name AS creator_name, owner.display_name AS owner_name
         FROM custom_records cr
         LEFT JOIN users u ON cr.created_by = u.id
         LEFT JOIN users owner ON cr.owner_id = owner.id
         WHERE ${lookup.clause} AND cr.module_id = $2 AND cr.company_id = $3 AND cr.deleted_at IS NULL;`,
        [lookup.param, module.id, companyId]
      );

      if (recRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Record not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(recRes.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'FETCH_ERROR' } });
    }
  };

  // 4. PATCH /api/v1/modules/:moduleApiName/records/:recordId (dual lookup)
  const handleUpdateRecord = async (req, res) => {
    const { moduleApiName, recordId } = req.params;
    const { data = {}, ownerId } = req.body || {};
    const companyId = req.company.id;

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const lookup = buildRecordLookup(recordId, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const currentRes = await db.query(
        `SELECT * FROM custom_records WHERE ${lookup.clause} AND module_id = $2 AND company_id = $3 AND deleted_at IS NULL;`,
        [lookup.param, module.id, companyId]
      );
      if (currentRes.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const currentRecord = currentRes.rows[0];
      const mergedData = { ...currentRecord.data, ...data };

      const fields = await fetchModuleFields(module.id);
      const validation = await validateRecordData(companyId, module.id, fields, mergedData, currentRecord.id);

      if (!validation.isValid) {
        return res.status(400).json({
          error: {
            code: validation.errors[0]?.code || 'VALIDATION_ERROR',
            message: validation.errors[0]?.message,
            details: validation.errors
          }
        });
      }

      const updateRes = await db.query(
        `UPDATE custom_records
         SET data = $1, owner_id = COALESCE($2, owner_id), updated_at = now()
         WHERE id = $3 AND company_id = $4
         RETURNING *;`,
        [JSON.stringify(validation.sanitizedData), ownerId || null, currentRecord.id, companyId]
      );

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'CUSTOM_RECORD_UPDATE',
        targetType: module.api_name,
        targetId: currentRecord.id,
        details: { changes: data },
        ipAddress: req.ip
      });

      return res.status(200).json({ data: serializeRecord(updateRes.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR' } });
    }
  };

  // 5. POST /api/v1/modules/:moduleApiName/records/:recordId/archive (dual lookup)
  const handleArchive = async (req, res) => {
    const { moduleApiName, recordId } = req.params;
    const companyId = req.company.id;
    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const lookup = buildRecordLookup(recordId, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE custom_records SET status = 'ARCHIVED', deleted_at = now(), deleted_by_user_id = $4, updated_at = now()
         WHERE ${lookup.clause} AND module_id = $2 AND company_id = $3 AND deleted_at IS NULL
         RETURNING id, record_number, status, public_id;`,
        [lookup.param, module.id, companyId, req.user?.id || null]
      );

      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'CUSTOM_RECORD_ARCHIVE',
        targetType: module.api_name,
        targetId: result.rows[0].id,
        ipAddress: req.ip
      });

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (e) {
      return res.status(500).json({ error: { code: 'ARCHIVE_ERROR' } });
    }
  };

  const handleRestore = async (req, res) => {
    const { moduleApiName, recordId } = req.params;
    const companyId = req.company.id;
    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const lookup = buildRecordLookup(recordId, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE custom_records SET status = 'ACTIVE', deleted_at = NULL, deleted_by_user_id = NULL, updated_at = now()
         WHERE ${lookup.clause} AND module_id = $2 AND company_id = $3
         RETURNING id, record_number, status, public_id;`,
        [lookup.param, module.id, companyId]
      );

      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (e) {
      return res.status(500).json({ error: { code: 'RESTORE_ERROR' } });
    }
  };

  // Wire up module record routes: /:moduleApiName/records...
  router.get('/:moduleApiName/records', authenticate, handleListRecords);
  router.post('/:moduleApiName/records/bulk-delete', authenticate, async (req, res) => {
    const { moduleApiName } = req.params;
    const companyId = req.company.id;
    const ids = req.body?.recordIds || req.body?.ids || [];
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
    }
    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
      let deletedCount = 0;
      for (const rawId of ids) {
        const lookup = buildRecordLookup(String(rawId || ''), '', 1);
        if (!lookup.isValid) continue;
        const r = await db.query(
          `UPDATE custom_records SET status = 'ARCHIVED', deleted_at = now(), deleted_by_user_id = $4, updated_at = now()
            WHERE ${lookup.clause} AND module_id = $2 AND company_id = $3 AND deleted_at IS NULL
            RETURNING id;`,
          [lookup.param, module.id, companyId, req.user?.id || null]
        );
        deletedCount += r.rows.length;
      }
      return res.status(200).json({ data: { deletedCount } });
    } catch (e) {
      return res.status(500).json({ error: { code: 'BULK_DELETE_ERROR', message: 'Failed to delete selected records.' } });
    }
  });
  router.post('/:moduleApiName/records', authenticate, handleCreateRecord);
  router.post('/:moduleApiName/records/create', authenticate, handleCreateRecord);
  router.get('/:moduleApiName/records/:recordId', authenticate, handleGetRecord);
  router.get('/:moduleApiName/records/:recordId/edit', authenticate, handleGetRecord);
  router.patch('/:moduleApiName/records/:recordId', authenticate, handleUpdateRecord);
  router.put('/:moduleApiName/records/:recordId', authenticate, handleUpdateRecord);
  router.post('/:moduleApiName/records/:recordId/edit', authenticate, handleUpdateRecord);
  router.patch('/:moduleApiName/records/:recordId/edit', authenticate, handleUpdateRecord);
  router.put('/:moduleApiName/records/:recordId/edit', authenticate, handleUpdateRecord);
  router.delete('/:moduleApiName/records/:recordId', authenticate, handleArchive);
  router.delete('/:moduleApiName/records/:recordId/delete', authenticate, handleArchive);
  router.post('/:moduleApiName/records/:recordId/delete', authenticate, handleArchive);
  router.post('/:moduleApiName/records/:recordId/archive', authenticate, handleArchive);
  router.post('/:moduleApiName/records/:recordId/restore', authenticate, handleRestore);

  // Wire up direct routes: /:moduleApiName... (when mounted at /api/v1/records or /api/v1/custom-records)
  router.get('/:moduleApiName', authenticate, handleListRecords);
  router.post('/:moduleApiName', authenticate, handleCreateRecord);
  router.post('/:moduleApiName/create', authenticate, handleCreateRecord);
  router.get('/:moduleApiName/:recordId', authenticate, (req, res, next) => {
    if (['export', 'template', 'import-jobs', 'records', 'create'].includes(req.params.recordId)) {
      return next();
    }
    return handleGetRecord(req, res, next);
  });
  router.get('/:moduleApiName/:recordId/edit', authenticate, handleGetRecord);
  router.patch('/:moduleApiName/:recordId', authenticate, (req, res, next) => {
    if (['export', 'template', 'import-jobs', 'records'].includes(req.params.recordId)) {
      return next();
    }
    return handleUpdateRecord(req, res, next);
  });
  router.put('/:moduleApiName/:recordId', authenticate, (req, res, next) => {
    if (['export', 'template', 'import-jobs', 'records'].includes(req.params.recordId)) {
      return next();
    }
    return handleUpdateRecord(req, res, next);
  });
  router.post('/:moduleApiName/:recordId/edit', authenticate, handleUpdateRecord);
  router.patch('/:moduleApiName/:recordId/edit', authenticate, handleUpdateRecord);
  router.put('/:moduleApiName/:recordId/edit', authenticate, handleUpdateRecord);
  router.delete('/:moduleApiName/:recordId', authenticate, (req, res, next) => {
    if (['export', 'template', 'import-jobs', 'records'].includes(req.params.recordId)) {
      return next();
    }
    return handleArchive(req, res, next);
  });
  router.delete('/:moduleApiName/:recordId/delete', authenticate, handleArchive);
  router.post('/:moduleApiName/:recordId/delete', authenticate, handleArchive);

  // 7. GET & POST /api/v1/modules/:moduleApiName/records/:recordId/comments
  router.get('/:moduleApiName/records/:recordId/comments', authenticate, async (req, res) => {
    const { recordId } = req.params;
    try {
      const result = await db.query(
        `SELECT cc.*, u.display_name AS author_name, u.email_normalized AS author_email
         FROM custom_record_comments cc
         LEFT JOIN users u ON cc.author_id = u.id
         WHERE cc.record_id = $1 AND cc.company_id = $2
         ORDER BY cc.created_at ASC;`,
        [recordId, req.company.id]
      );
      return res.status(200).json({ data: result.rows });
    } catch (e) {
      return res.status(500).json({ error: { code: 'FETCH_ERROR' } });
    }
  });

  router.post('/:moduleApiName/records/:recordId/comments', authenticate, async (req, res) => {
    const { recordId } = req.params;
    const { commentText } = req.body || {};
    if (!commentText || !commentText.trim()) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Comment text is required.' } });
    }

    try {
      const result = await db.query(
        `INSERT INTO custom_record_comments (company_id, record_id, author_id, comment_text)
         VALUES ($1, $2, $3, $4)
         RETURNING *;`,
        [req.company.id, recordId, req.user.id, commentText.trim()]
      );

      return res.status(201).json({
        data: {
          ...result.rows[0],
          author_name: req.user.displayName,
          author_email: req.user.email
        }
      });
    } catch (e) {
      return res.status(500).json({ error: { code: 'COMMENT_ERROR' } });
    }
  });

  // 8. POST /api/v1/modules/:moduleApiName/import-jobs (Batch Import Engine)
  router.post('/:moduleApiName/import-jobs', authenticate, requirePermission('modules:manage'), async (req, res) => {
    const { moduleApiName } = req.params;
    let { rows = [], csv, dryRun = false } = req.body || {};
    const companyId = req.company.id;

    if (typeof csv === 'string' && csv.trim()) {
      rows = parseCsvToRows(csv);
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'No valid rows found in import data (provide rows array or csv string).' } });
    }

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const fields = await fetchModuleFields(module.id);
      const rowResults = [];
      let importedCount = 0;
      let failedCount = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const validation = await validateRecordData(companyId, module.id, fields, row);

        if (!validation.isValid) {
          failedCount++;
          rowResults.push({
            rowNumber: i + 1,
            success: false,
            errors: validation.errors
          });
        } else {
          if (!dryRun) {
            // Generate auto-number if enabled
            let recordNumber = null;
            if (module.has_auto_number) {
              const seqRes = await db.query(
                `UPDATE custom_modules
                 SET auto_number_next = auto_number_next + 1
                 WHERE id = $1
                 RETURNING auto_number_prefix, auto_number_width, (auto_number_next - 1) AS assigned_num;`,
                [module.id]
              );
              const { auto_number_prefix, auto_number_width, assigned_num } = seqRes.rows[0];
              const prefix = auto_number_prefix || 'REC-';
              const width = auto_number_width || 4;
              recordNumber = `${prefix}${String(assigned_num).padStart(width, '0')}`;
            }

            await db.query(
              `INSERT INTO custom_records (company_id, module_id, record_number, data, created_by)
               VALUES ($1, $2, $3, $4, $5);`,
              [companyId, module.id, recordNumber, JSON.stringify(validation.sanitizedData), req.user.id]
            );
          }

          importedCount++;
          rowResults.push({
            rowNumber: i + 1,
            success: true
          });
        }
      }

      // Record job in custom_import_jobs
      const jobRes = await db.query(
        `INSERT INTO custom_import_jobs (
          company_id, module_id, status, dry_run, total_rows, imported_rows, failed_rows, errors, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *;`,
        [
          companyId,
          module.id,
          failedCount > 0 && importedCount === 0 ? 'FAILED' : 'COMPLETED',
          dryRun,
          rows.length,
          importedCount,
          failedCount,
          JSON.stringify(rowResults.filter((r) => !r.success)),
          req.user.id
        ]
      );

      return res.status(200).json({
        data: {
          jobId: jobRes.rows[0].id,
          dryRun,
          totalRows: rows.length,
          importedRows: importedCount,
          failedRows: failedCount,
          errors: rowResults.filter((r) => !r.success),
          status: jobRes.rows[0].status
        }
      });
    } catch (err) {
      console.error('[CustomRecords] Import error:', err);
      return res.status(500).json({ error: { code: 'IMPORT_ERROR', message: 'Failed to process import.' } });
    }
  });

  // 9. GET /api/v1/modules/:moduleApiName/export (JSON or CSV Data Export)
  router.get('/:moduleApiName/export', authenticate, async (req, res) => {
    const { moduleApiName } = req.params;
    const format = String(req.query.format || 'json').toLowerCase();
    const companyId = req.company.id;

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const fields = await fetchModuleFields(module.id);

      const recordsRes = await db.query(
        `SELECT cr.id, cr.record_number, cr.data, cr.status, cr.created_at, cr.updated_at
         FROM custom_records cr
         WHERE cr.module_id = $1 AND cr.company_id = $2 AND cr.deleted_at IS NULL AND cr.status != 'ARCHIVED'
         ORDER BY cr.created_at ASC;`,
        [module.id, companyId]
      );

      if (format === 'csv') {
        const headers = ['Record Number', 'Status', ...fields.map((f) => f.label || f.api_name), 'Created At', 'Updated At'];
        const escapeVal = (val) => {
          if (val === null || val === undefined) return '""';
          const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
          return `"${str.replace(/"/g, '""')}"`;
        };

        const csvLines = [
          headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
          ...recordsRes.rows.map((row) => {
            const rowData = row.data || {};
            const lineValues = [
              escapeVal(row.record_number || row.id),
              escapeVal(row.status),
              ...fields.map((f) => escapeVal(rowData[f.api_name] !== undefined ? rowData[f.api_name] : '')),
              escapeVal(row.created_at),
              escapeVal(row.updated_at)
            ];
            return lineValues.join(',');
          })
        ];

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${module.api_name}_export_${new Date().toISOString().slice(0, 10)}.csv"`
        );
        return res.status(200).send(csvLines.join('\r\n'));
      }

      return res.status(200).json({
        exportMeta: {
          moduleApiName: module.api_name,
          moduleLabel: module.label_singular,
          exportedAt: new Date().toISOString(),
          recordCount: recordsRes.rows.length
        },
        records: recordsRes.rows
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'EXPORT_ERROR' } });
    }
  });

  // 10. GET /api/v1/modules/:moduleApiName/template (Sample CSV Template)
  router.get('/:moduleApiName/template', authenticate, async (req, res) => {
    const { moduleApiName } = req.params;
    const companyId = req.company.id;

    try {
      const module = await resolveModule(companyId, moduleApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const fields = await fetchModuleFields(module.id);
      const headers = fields.map((f) => f.label || f.api_name);

      const sampleValues = fields.map((f) => {
        if (f.field_type === 'NUMBER') return '100';
        if (f.field_type === 'DECIMAL' || f.field_type === 'CURRENCY') return '99.50';
        if (f.field_type === 'BOOLEAN') return 'true';
        if (f.field_type === 'DATE') return '2026-01-15';
        if (f.field_type === 'EMAIL') return 'sample@example.com';
        if (f.field_type === 'PHONE') return '+1234567890';
        if (f.field_type === 'URL') return 'https://example.com';
        if (f.field_type === 'PICKLIST' && f.options && f.options.length > 0) return f.options[0].value;
        return `Sample ${f.label}`;
      });

      const escapeVal = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.map(escapeVal).join(','),
        sampleValues.map(escapeVal).join(',')
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${module.api_name}_sample_template.csv"`
      );
      return res.status(200).send(csvLines.join('\r\n'));
    } catch (err) {
      return res.status(500).json({ error: { code: 'TEMPLATE_ERROR' } });
    }
  });

  return router;
}
