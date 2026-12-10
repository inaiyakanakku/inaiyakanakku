import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { allocateOrgRecordId, generatePublicId, buildRecordLookup, serializeRecord } from '../services/idAllocator.js';
import { checkPlanQuota } from '../services/subscriptionService.js';
import { syncUsageThresholdNotifications } from '../services/notificationService.js';

const RESERVED_WORDS = new Set([
  'select', 'from', 'where', 'delete', 'update', 'insert', 'table', 'drop', 'alter',
  'id', 'company_id', 'created_at', 'updated_at', 'status', 'auth', 'user', 'users',
  'companies', 'invoices', 'bills', 'payments', 'custom_modules', 'custom_fields',
  'modules', 'audit', 'dashboard', 'system', 'admin', 'root'
]);

const RESERVED_FIELD_NAMES = new Set([
  'id', 'company_id', 'module_id', 'created_at', 'updated_at', 'created_by',
  'owner_id', 'status', 'data', 'record_number', 'version'
]);

const API_NAME_REGEX = /^[a-z][a-z0-9_]{1,49}$/;

const VALID_FIELD_TYPES = new Set([
  'TEXT', 'LONG_TEXT', 'NUMBER', 'DECIMAL', 'CURRENCY',
  'DATE', 'DATETIME', 'BOOLEAN', 'PICKLIST', 'MULTI_SELECT',
  'EMAIL', 'PHONE', 'URL', 'AUTO_NUMBER', 'LOOKUP'
]);

export function createCustomModulesRouter(db, authenticate) {
  const router = express.Router();

  // Helper to resolve module by ID (UUID, numeric org_record_id, internal_id) or API name
  async function resolveModule(companyId, idOrApiName) {
    if (!idOrApiName) return null;
    const str = String(idOrApiName).trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
    const isNumeric = /^\d+$/.test(str);
    if (isUuid) {
      const res = await db.query(
        `SELECT * FROM custom_modules WHERE (id = $1 OR public_id = $1) AND company_id = $2;`,
        [str, companyId]
      );
      return res.rows[0] || null;
    } else if (isNumeric && str.length >= 12 && str.length <= 30) {
      const res = await db.query(
        `SELECT * FROM custom_modules WHERE org_record_id = $1 AND company_id = $2;`,
        [str, companyId]
      );
      return res.rows[0] || null;
    } else if (isNumeric) {
      const res = await db.query(
        `SELECT * FROM custom_modules WHERE (internal_id = $1 OR org_record_id = $1 OR api_name = $2) AND company_id = $3;`,
        [str, str, companyId]
      );
      return res.rows[0] || null;
    } else {
      const res = await db.query(
        `SELECT * FROM custom_modules WHERE api_name = $1 AND company_id = $2;`,
        [str, companyId]
      );
      return res.rows[0] || null;
    }
  }

  // 1. GET /api/v1/custom-modules
  router.get('/', authenticate, async (req, res) => {
    const { status = 'ACTIVE' } = req.query;
    const companyId = req.company.id;

    try {
      let query = `
        SELECT cm.*,
               COUNT(DISTINCT cf.id) AS field_count,
               COUNT(DISTINCT cr.id) AS record_count,
               COALESCE(u_upd.display_name, u_cr.display_name, 'Admin') AS last_modified_by,
               COALESCE(u_cr.display_name, 'Admin') AS creator_name
        FROM custom_modules cm
        LEFT JOIN custom_fields cf ON cm.id = cf.module_id AND cf.status != 'ARCHIVED'
        LEFT JOIN custom_records cr ON cm.id = cr.module_id AND cr.status != 'ARCHIVED' AND cr.deleted_at IS NULL
        LEFT JOIN users u_cr ON u_cr.id = cm.created_by
        LEFT JOIN users u_upd ON u_upd.id = cm.updated_by
        WHERE cm.company_id = $1
      `;
      const params = [companyId];

      if (status !== 'ALL') {
        query += ` AND cm.status = $2`;
        params.push(status);
      } else {
        query += ` AND cm.status != 'ARCHIVED'`;
      }

      query += ` GROUP BY cm.id, u_upd.display_name, u_cr.display_name ORDER BY cm.label_singular ASC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[CustomModules] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list custom modules.' } });
    }
  });

  // 2. POST /api/v1/custom-modules
  const handleCreateModule = async (req, res) => {
    const body = req.body || {};
    const apiName = body.apiName ?? body.api_name;
    const labelSingular = body.labelSingular ?? body.label_singular;
    const labelPlural = body.labelPlural ?? body.label_plural;
    const {
      description,
      icon = 'Layers',
      hasAutoNumber = false,
      autoNumberPrefix,
      hasOwner = true,
      hasTimeline = true,
      hasAttachments = true
    } = body;
    const companyId = req.company.id;

    if (!apiName || !labelSingular || !labelPlural) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'apiName, labelSingular, and labelPlural are required.' }
      });
    }

    const cleanApiName = apiName.trim().toLowerCase();

    // Check regex format
    if (!API_NAME_REGEX.test(cleanApiName)) {
      return res.status(400).json({
        error: {
          code: 'INVALID_API_NAME',
          message: 'apiName must start with a lowercase letter, contain only lowercase letters, numbers, and underscores, and be between 2 and 50 characters.'
        }
      });
    }

    // Check reserved words
    if (RESERVED_WORDS.has(cleanApiName)) {
      return res.status(400).json({
        error: { code: 'RESERVED_API_NAME', message: `'${cleanApiName}' is a reserved platform keyword and cannot be used as an API name.` }
      });
    }

    try {
      const quota = await checkPlanQuota(db, companyId, req.user?.id || null, 'custom_modules');
      if (!quota.allowed) {
        return res.status(402).json({
          error: {
            code: quota.code,
            message: quota.message,
            limit: quota.limit,
            current: quota.current,
            planId: quota.planId,
            planName: quota.planName,
          },
        });
      }

      const orgRecordId = await allocateOrgRecordId(companyId, 'custom_modules', db);
      const publicId = generatePublicId();

      const result = await db.query(
        `INSERT INTO custom_modules (
          company_id, api_name, label_singular, label_plural, description,
          icon, has_owner, has_auto_number, auto_number_prefix, has_timeline,
          has_attachments, created_by, updated_by,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12, $13, $14)
        RETURNING *;`,
        [
          companyId,
          cleanApiName,
          labelSingular.trim(),
          labelPlural.trim(),
          description || null,
          icon,
          hasOwner,
          hasAutoNumber,
          autoNumberPrefix || null,
          hasTimeline,
          hasAttachments,
          req.user.id,
          publicId,
          orgRecordId,
        ]
      );

      const module = result.rows[0];

      // Register dedicated counter row for this new custom module in organization_id_counters
      await db.query(
        `INSERT INTO organization_id_counters (company_id, entity_code, last_value, created_at, updated_at)
         VALUES ($1, $2, 99999999999, now(), now())
         ON CONFLICT (company_id, entity_code) DO NOTHING;`,
        [companyId, cleanApiName]
      );

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'CUSTOM_MODULE_CREATE',
        targetType: 'custom_module',
        targetId: module.id,
        details: { apiName: module.api_name, label: module.label_singular, orgRecordId: module.org_record_id },
        ipAddress: req.ip
      });

      await syncUsageThresholdNotifications(db, { companyId, userId: req.user?.id || null }).catch(() => {});

      return res.status(201).json({ data: serializeRecord(module) });
    } catch (err) {
      if (err.message && err.message.includes('unique')) {
        return res.status(409).json({
          error: { code: 'DUPLICATE_API_NAME', message: `A module with API name '${cleanApiName}' already exists in your company.` }
        });
      }
      console.error('[CustomModules] Create error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create custom module.' } });
    }
  };

  router.post('/', authenticate, requirePermission('modules:manage'), handleCreateModule);
  router.post('/create', authenticate, requirePermission('modules:manage'), handleCreateModule);

  // 3. GET /api/v1/custom-modules/:idOrApiName
  const handleGetModule = async (req, res) => {
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Custom module not found.' } });
      }

      // Fetch fields and their options
      const fieldsRes = await db.query(
        `SELECT cf.*,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'id', cfo.id,
                      'label', cfo.label,
                      'value', cfo.value,
                      'displayOrder', cfo.display_order,
                      'isDefault', cfo.is_default
                    ) ORDER BY cfo.display_order ASC
                  ) FILTER (WHERE cfo.id IS NOT NULL), '[]'
                ) AS options
         FROM custom_fields cf
         LEFT JOIN custom_field_options cfo ON cf.id = cfo.field_id AND cfo.is_active = true
         WHERE cf.module_id = $1 AND cf.status != 'ARCHIVED'
         GROUP BY cf.id
         ORDER BY cf.display_order ASC, cf.created_at ASC;`,
        [module.id]
      );

      return res.status(200).json({
        data: {
          ...module,
          fields: fieldsRes.rows
        }
      });
    } catch (err) {
      console.error('[CustomModules] Get error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch module details.' } });
    }
  };

  router.get('/:idOrApiName', authenticate, handleGetModule);
  router.get('/:idOrApiName/edit', authenticate, handleGetModule);

  // 4. GET /api/v1/custom-modules/:idOrApiName/metadata (Metadata contract for UI renderers)
  router.get('/:idOrApiName/metadata', authenticate, async (req, res) => {
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Custom module not found.' } });
      }

      const fieldsRes = await db.query(
        `SELECT cf.id, cf.api_name, cf.label, cf.field_type, cf.is_required, cf.is_unique,
                cf.default_value, cf.help_text, cf.display_order, cf.min_value, cf.max_value,
                cf.min_length, cf.max_length, cf.regex_pattern, cf.lookup_target_module,
                COALESCE(
                  json_agg(
                    json_build_object('label', cfo.label, 'value', cfo.value, 'isDefault', cfo.is_default)
                    ORDER BY cfo.display_order ASC
                  ) FILTER (WHERE cfo.id IS NOT NULL), '[]'
                ) AS options
         FROM custom_fields cf
         LEFT JOIN custom_field_options cfo ON cf.id = cfo.field_id AND cfo.is_active = true
         WHERE cf.module_id = $1 AND cf.status = 'ACTIVE'
         GROUP BY cf.id
         ORDER BY cf.display_order ASC;`,
        [module.id]
      );

      return res.status(200).json({
        data: {
          module: {
            id: module.id,
            apiName: module.api_name,
            labelSingular: module.label_singular,
            labelPlural: module.label_plural,
            icon: module.icon,
            version: module.version,
            status: module.status,
            hasAutoNumber: module.has_auto_number,
            autoNumberPrefix: module.auto_number_prefix,
            hasTimeline: module.has_timeline,
            hasAttachments: module.has_attachments
          },
          fields: fieldsRes.rows
        }
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'METADATA_ERROR', message: 'Failed to fetch module metadata.' } });
    }
  });

  // 5. PATCH /api/v1/custom-modules/:idOrApiName
  const handleUpdateModule = async (req, res) => {
    const { labelSingular, labelPlural, description, icon, status } = req.body || {};
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const updates = [];
      const params = [module.id, req.company.id];
      let pIdx = 3;

      if (labelSingular) { updates.push(`label_singular = $${pIdx++}`); params.push(labelSingular.trim()); }
      if (labelPlural) { updates.push(`label_plural = $${pIdx++}`); params.push(labelPlural.trim()); }
      if (description !== undefined) { updates.push(`description = $${pIdx++}`); params.push(description); }
      if (icon) { updates.push(`icon = $${pIdx++}`); params.push(icon); }
      if (status && ['ACTIVE', 'INACTIVE', 'ARCHIVED'].includes(status)) {
        updates.push(`status = $${pIdx++}`); params.push(status);
      }

      updates.push(`updated_by = $${pIdx++}`);
      params.push(req.user.id);
      updates.push(`version = version + 1`);
      updates.push(`updated_at = now()`);

      const result = await db.query(
        `UPDATE custom_modules SET ${updates.join(', ')} WHERE id = $1 AND company_id = $2 RETURNING *;`,
        params
      );

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'CUSTOM_MODULE_UPDATE',
        targetType: 'custom_module',
        targetId: module.id,
        details: { updates: req.body },
        ipAddress: req.ip
      });

      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update module.' } });
    }
  };

  router.patch('/:idOrApiName', authenticate, requirePermission('modules:manage'), handleUpdateModule);
  router.put('/:idOrApiName', authenticate, requirePermission('modules:manage'), handleUpdateModule);
  router.post('/:idOrApiName/edit', authenticate, requirePermission('modules:manage'), handleUpdateModule);
  router.patch('/:idOrApiName/edit', authenticate, requirePermission('modules:manage'), handleUpdateModule);
  router.put('/:idOrApiName/edit', authenticate, requirePermission('modules:manage'), handleUpdateModule);

  // 6. DELETE /api/v1/custom-modules/:idOrApiName (Safe Delete or ?force=true Permanent Delete)
  const handleDeleteModule = async (req, res) => {
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const forceDelete = req.query?.force === 'true' || req.body?.force === true;

      if (!forceDelete) {
        // Safe check: Do custom records exist for this module?
        const countRes = await db.query(
          `SELECT COUNT(id) AS cnt FROM custom_records WHERE module_id = $1 AND status != 'ARCHIVED' AND deleted_at IS NULL;`,
          [module.id]
        );
        const recordCount = parseInt(countRes.rows[0].cnt, 10);

        if (recordCount > 0) {
          return res.status(400).json({
            error: {
              code: 'MODULE_HAS_RECORDS',
              message: `Cannot delete module '${module.label_singular}' because it contains ${recordCount} active record(s). Pass ?force=true to permanently delete.`
            }
          });
        }
      }

      await db.query(`DELETE FROM custom_modules WHERE id = $1;`, [module.id]);

      // Clean up custom module key from company_settings.module_navigation_config if present
      const customKey = `custom:${module.api_name}`;
      const navRow = await db.query(
        `SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'module_navigation_config' LIMIT 1;`,
        [req.company.id]
      );
      if (navRow.rows.length > 0 && navRow.rows[0].setting_value && typeof navRow.rows[0].setting_value === 'object') {
        const navVal = navRow.rows[0].setting_value;
        const nextNav = {
          order: Array.isArray(navVal.order) ? navVal.order.filter((k) => k !== customKey) : [],
          hidden: Array.isArray(navVal.hidden) ? navVal.hidden.filter((k) => k !== customKey) : [],
        };
        await db.query(
          `UPDATE company_settings SET setting_value = $1::jsonb, updated_at = NOW() WHERE company_id = $2 AND setting_key = 'module_navigation_config';`,
          [JSON.stringify(nextNav), req.company.id]
        );
      }

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'CUSTOM_MODULE_DELETE',
        targetType: 'custom_module',
        targetId: module.id,
        details: { apiName: module.api_name, forceDelete },
        ipAddress: req.ip
      });

      return res.status(200).json({ data: { success: true, deletedModuleId: module.id, apiName: module.api_name } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'DELETE_ERROR' } });
    }
  };

  router.delete('/:idOrApiName', authenticate, requirePermission('modules:manage'), handleDeleteModule);
  router.delete('/:idOrApiName/delete', authenticate, requirePermission('modules:manage'), handleDeleteModule);
  router.post('/:idOrApiName/delete', authenticate, requirePermission('modules:manage'), handleDeleteModule);

  // 7. POST /api/v1/custom-modules/:idOrApiName/fields (Add Custom Field)
  const handleCreateField = async (req, res) => {
    const {
      apiName,
      label,
      fieldType,
      isRequired = false,
      isUnique = false,
      defaultValue,
      helpText,
      minValue,
      maxValue,
      minLength,
      maxLength,
      lookupTargetModule,
      options = []
    } = req.body || {};

    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Module not found.' } });

      if (!apiName || !label || !fieldType) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'apiName, label, and fieldType are required.' } });
      }

      const cleanApiName = apiName.trim().toLowerCase();

      if (!API_NAME_REGEX.test(cleanApiName)) {
        return res.status(400).json({
          error: {
            code: 'INVALID_FIELD_NAME',
            message: 'apiName must start with a lowercase letter, contain only alphanumeric chars and underscores, 2-50 chars.'
          }
        });
      }

      if (RESERVED_FIELD_NAMES.has(cleanApiName)) {
        return res.status(400).json({
          error: { code: 'RESERVED_FIELD_NAME', message: `'${cleanApiName}' is a reserved system field name.` }
        });
      }

      if (!VALID_FIELD_TYPES.has(fieldType)) {
        return res.status(400).json({
          error: { code: 'INVALID_FIELD_TYPE', message: `fieldType '${fieldType}' is not supported.` }
        });
      }

      // Start transaction for field + options
      await db.exec('BEGIN;');

      // Get next display_order
      const orderRes = await db.query(
        `SELECT COALESCE(MAX(display_order), 0) + 1 AS next_order FROM custom_fields WHERE module_id = $1;`,
        [module.id]
      );
      const displayOrder = orderRes.rows[0].next_order;

      const fieldRes = await db.query(
        `INSERT INTO custom_fields (
          company_id, module_id, api_name, label, field_type, is_required,
          is_unique, default_value, help_text, display_order, min_value,
          max_value, min_length, max_length, lookup_target_module
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *;`,
        [
          req.company.id,
          module.id,
          cleanApiName,
          label.trim(),
          fieldType,
          isRequired,
          isUnique,
          defaultValue || null,
          helpText || null,
          displayOrder,
          minValue !== undefined ? minValue : null,
          maxValue !== undefined ? maxValue : null,
          minLength !== undefined ? minLength : null,
          maxLength !== undefined ? maxLength : null,
          lookupTargetModule || null
        ]
      );

      const field = fieldRes.rows[0];

      // Insert options if PICKLIST or MULTI_SELECT
      const insertedOptions = [];
      if (['PICKLIST', 'MULTI_SELECT'].includes(fieldType) && Array.isArray(options)) {
        for (let i = 0; i < options.length; i++) {
          const opt = options[i];
          const optLabel = typeof opt === 'string' ? opt : opt.label;
          const optVal = typeof opt === 'string' ? opt.toUpperCase().replace(/\s+/g, '_') : (opt.value || opt.label);
          const optDef = typeof opt === 'object' ? !!opt.isDefault : false;

          const optRes = await db.query(
            `INSERT INTO custom_field_options (company_id, field_id, label, value, display_order, is_default)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *;`,
            [req.company.id, field.id, optLabel, optVal, i + 1, optDef]
          );
          insertedOptions.push(optRes.rows[0]);
        }
      }

      // Bump module version
      await db.query(`UPDATE custom_modules SET version = version + 1, updated_at = now() WHERE id = $1;`, [module.id]);

      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'CUSTOM_FIELD_CREATE',
        targetType: 'custom_field',
        targetId: field.id,
        details: { moduleApiName: module.api_name, fieldApiName: field.api_name, fieldType },
        ipAddress: req.ip
      });

      return res.status(201).json({
        data: {
          ...field,
          options: insertedOptions
        }
      });
    } catch (err) {
      await db.exec('ROLLBACK;');
      if (err.message && err.message.includes('unique')) {
        return res.status(409).json({
          error: { code: 'DUPLICATE_FIELD_NAME', message: `Field with API name '${apiName}' already exists in this module.` }
        });
      }
      console.error('[CustomModules] Field create error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create field.' } });
    }
  };

  router.post('/:idOrApiName/fields', authenticate, requirePermission('modules:manage'), handleCreateField);
  router.post('/:idOrApiName/fields/create', authenticate, requirePermission('modules:manage'), handleCreateField);

  // 8. PATCH /api/v1/custom-modules/:idOrApiName/fields/:fieldId
  const handleUpdateField = async (req, res) => {
    const { label, helpText, isRequired, defaultValue, displayOrder, status } = req.body || {};
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const updates = [];
      const params = [req.params.fieldId, module.id, req.company.id];
      let pIdx = 4;

      if (label) { updates.push(`label = $${pIdx++}`); params.push(label.trim()); }
      if (helpText !== undefined) { updates.push(`help_text = $${pIdx++}`); params.push(helpText); }
      if (isRequired !== undefined) { updates.push(`is_required = $${pIdx++}`); params.push(isRequired); }
      if (defaultValue !== undefined) { updates.push(`default_value = $${pIdx++}`); params.push(defaultValue); }
      if (displayOrder !== undefined) { updates.push(`display_order = $${pIdx++}`); params.push(displayOrder); }
      if (status && ['ACTIVE', 'DEPRECATED', 'ARCHIVED'].includes(status)) {
        updates.push(`status = $${pIdx++}`); params.push(status);
      }

      updates.push(`version = version + 1`);
      updates.push(`updated_at = now()`);

      const result = await db.query(
        `UPDATE custom_fields SET ${updates.join(', ')}
         WHERE (id::text = $1 OR api_name = $1) AND module_id = $2 AND company_id = $3
         RETURNING *;`,
        params
      );

      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR' } });
    }
  };

  router.patch('/:idOrApiName/fields/:fieldId', authenticate, requirePermission('modules:manage'), handleUpdateField);
  router.put('/:idOrApiName/fields/:fieldId', authenticate, requirePermission('modules:manage'), handleUpdateField);
  router.post('/:idOrApiName/fields/:fieldId/edit', authenticate, requirePermission('modules:manage'), handleUpdateField);
  router.patch('/:idOrApiName/fields/:fieldId/edit', authenticate, requirePermission('modules:manage'), handleUpdateField);
  router.put('/:idOrApiName/fields/:fieldId/edit', authenticate, requirePermission('modules:manage'), handleUpdateField);

  // 9. DELETE /api/v1/custom-modules/:idOrApiName/fields/:fieldId
  const handleDeleteField = async (req, res) => {
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      // Deprecate field rather than destructive delete
      const result = await db.query(
        `UPDATE custom_fields SET status = 'DEPRECATED', updated_at = now()
         WHERE (id::text = $1 OR api_name = $1) AND module_id = $2 AND company_id = $3
         RETURNING id, api_name, status;`,
        [req.params.fieldId, module.id, req.company.id]
      );

      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'CUSTOM_FIELD_DEPRECATE',
        targetType: 'custom_field',
        targetId: req.params.fieldId,
        details: { moduleApiName: module.api_name },
        ipAddress: req.ip
      });

      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      return res.status(500).json({ error: { code: 'DELETE_ERROR' } });
    }
  };

  router.delete('/:idOrApiName/fields/:fieldId', authenticate, requirePermission('modules:manage'), handleDeleteField);
  router.delete('/:idOrApiName/fields/:fieldId/delete', authenticate, requirePermission('modules:manage'), handleDeleteField);
  router.post('/:idOrApiName/fields/:fieldId/delete', authenticate, requirePermission('modules:manage'), handleDeleteField);

  // 10. POST /api/v1/custom-modules/:idOrApiName/fields/:fieldId/preview-migration
  router.post('/:idOrApiName/fields/:fieldId/preview-migration', authenticate, requirePermission('modules:manage'), async (req, res) => {
    const { targetType } = req.body || {};
    try {
      const module = await resolveModule(req.company.id, req.params.idOrApiName);
      if (!module) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const fieldRes = await db.query(
        `SELECT * FROM custom_fields WHERE id = $1 AND module_id = $2 AND company_id = $3;`,
        [req.params.fieldId, module.id, req.company.id]
      );
      if (fieldRes.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const field = fieldRes.rows[0];
      const currentType = field.field_type;

      // Safe widening rules
      let isCompatible = false;
      let strategy = 'INCOMPATIBLE';

      if (currentType === targetType) {
        isCompatible = true;
        strategy = 'NO_CHANGE_NEEDED';
      } else if (currentType === 'TEXT' && targetType === 'LONG_TEXT') {
        isCompatible = true;
        strategy = 'SAFE_WIDENING';
      } else if (currentType === 'NUMBER' && ['DECIMAL', 'CURRENCY'].includes(targetType)) {
        isCompatible = true;
        strategy = 'SAFE_NUMERIC_EXTENSION';
      } else if (currentType === 'DATE' && targetType === 'DATETIME') {
        isCompatible = true;
        strategy = 'SAFE_TIMESTAMP_PROMOTION';
      } else {
        isCompatible = false;
        strategy = 'CONVERSION_REQUIRES_DATA_REPAIR_PLAN';
      }

      // Check how many custom records exist with this field populated
      const recCount = await db.query(
        `SELECT COUNT(id) AS cnt FROM custom_records WHERE module_id = $1 AND data ? $2;`,
        [module.id, field.api_name]
      );
      const affectedRows = parseInt(recCount.rows[0].cnt, 10);

      return res.status(200).json({
        data: {
          fieldId: field.id,
          apiName: field.api_name,
          currentType,
          targetType,
          isCompatible,
          strategy,
          affectedRows,
          guidance: isCompatible
            ? 'Conversion can proceed without data loss.'
            : 'Direct conversion will cause data loss. Create a replacement field or export data prior to migration.'
        }
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'PREVIEW_ERROR' } });
    }
  });

  return router;
}
