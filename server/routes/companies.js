import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { getScopedCache } from '../lib/cache.js';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { validateGSTIN } from '../lib/gst.js';
import { validateUpiId } from '../lib/upiHelper.js';
import { checkPlanQuota } from '../services/subscriptionService.js';
import { resolveAssetUrlForStorage, deleteManagedR2Asset } from '../services/objectStorage.js';
import { migrateDatabaseAssetsToR2 } from '../services/r2MigrationService.js';

export function createCompaniesRouter(db, authenticate) {
  const router = express.Router();
  const cache = getScopedCache(db);

  // Middleware to ensure caller has membership in the target company
  async function ensureCompanyAccess(req, res, next) {
    const { companyId } = req.params;
    if (!companyId) return res.status(400).json({ error: { code: 'INVALID_PARAM', message: 'companyId is required' } });

    // Allow if caller's active company is this company
    if (req.company?.id === companyId) {
      return next();
    }

    // Otherwise check membership table
    const check = await db.query(
      `SELECT cm.status, r.role_name
       FROM company_memberships cm
       LEFT JOIN user_role_assignments ura ON ura.company_id = cm.company_id AND ura.user_id = cm.user_id
       LEFT JOIN roles r ON ura.role_id = r.id
       WHERE cm.company_id = $1 AND cm.user_id = $2 AND cm.status = 'ACTIVE';`,
      [companyId, req.user.id]
    );

    if (check.rows.length === 0) {
      return res.status(403).json({
        error: {
          code: 'CROSS_TENANT_ACCESS_DENIED',
          message: 'You are not authorized to view or manage records for this company.'
        }
      });
    }

    next();
  }

  // 1. GET /api/v1/companies/:companyId (Company Core)
  router.get('/:companyId', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT id, legal_name, display_name, country_code, timezone, base_currency, status, created_at, updated_at
         FROM companies WHERE id = $1;`,
        [req.params.companyId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Company not found.' } });
      }

      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      console.error('[CompaniesRoute] Get company error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch company.' } });
    }
  });

  // 2. PATCH /api/v1/companies/:companyId (Update Company Core)
  router.patch('/:companyId', authenticate, ensureCompanyAccess, requirePermission('company:manage'), async (req, res) => {
    const { legalName, displayName, countryCode, timezone, baseCurrency } = req.body || {};

    try {
      const result = await db.query(
        `UPDATE companies
         SET legal_name = COALESCE($1, legal_name),
             display_name = COALESCE($2, display_name),
             country_code = COALESCE($3, country_code),
             timezone = COALESCE($4, timezone),
             base_currency = COALESCE($5, base_currency),
             updated_at = now()
         WHERE id = $6
         RETURNING *;`,
        [legalName, displayName, countryCode, timezone, baseCurrency, req.params.companyId]
      );

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'COMPANY_CORE_UPDATE',
        targetType: 'company',
        targetId: req.params.companyId,
        details: { legalName, displayName, timezone, baseCurrency },
        ipAddress: req.ip
      });

      await cache.del(`company:profile:${req.params.companyId}`);
      await cache.delByPrefix('auth:ctx:');
      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      console.error('[CompaniesRoute] Update company error:', err);
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update company.' } });
    }
  });

  // 2b. DELETE /api/v1/companies/:companyId (Permanently Delete Organization with Last-Org & Permission Guards)
  router.delete('/:companyId', authenticate, async (req, res) => {
    const { companyId } = req.params;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!companyId || !uuidRegex.test(companyId)) {
      return res.status(400).json({ error: { code: 'INVALID_PARAM', message: 'Valid companyId UUID is required.' } });
    }

    try {
      // 1. Fetch all active organizations the caller belongs to
      const userCompaniesRes = await db.query(
        `SELECT c.id, c.legal_name, c.display_name, c.country_code, c.timezone, c.base_currency, c.status,
                r.role_name
         FROM company_memberships cm
         JOIN companies c ON cm.company_id = c.id
         LEFT JOIN user_role_assignments ura ON ura.company_id = c.id AND ura.user_id = cm.user_id
         LEFT JOIN roles r ON ura.role_id = r.id
         WHERE cm.user_id = $1 AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE'
         ORDER BY c.created_at ASC;`,
        [req.user.id]
      );

      const userCompanies = userCompaniesRes.rows;
      const targetCompany = userCompanies.find((c) => c.id === companyId);

      if (!targetCompany) {
        return res.status(403).json({
          error: {
            code: 'CROSS_TENANT_ACCESS_DENIED',
            message: 'Organization not found or you do not have access to delete it.',
          },
        });
      }

      // 2. Verify caller holds Owner/Admin role or company:manage permission on THAT target organization
      const targetPermRes = await db.query(
        `SELECT DISTINCT rp.permission_key, r.role_name
         FROM user_role_assignments ura
         JOIN roles r ON ura.role_id = r.id
         LEFT JOIN role_permissions rp ON rp.role_id = r.id
         WHERE ura.company_id = $1 AND ura.user_id = $2;`,
        [companyId, req.user.id]
      );
      const hasManagePermission = targetPermRes.rows.some(
        (row) =>
          row.permission_key === 'company:manage' ||
          ['owner', 'admin'].includes(String(row.role_name || '').trim().toLowerCase())
      );
      if (!hasManagePermission) {
        return res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Only an Owner or Admin with company management permission can delete this organization.',
          },
        });
      }

      // 3. Guard against deleting the user's only remaining organization
      const remainingCompanies = userCompanies.filter((c) => c.id !== companyId);
      if (remainingCompanies.length === 0) {
        return res.status(400).json({
          error: {
            code: 'LAST_ORGANIZATION_CANNOT_DELETE',
            message: 'You cannot delete your only remaining organization.',
          },
        });
      }

      const wasActiveCompany = req.company?.id === companyId;
      const nextActiveRow = wasActiveCompany
        ? remainingCompanies[0]
        : remainingCompanies.find((c) => c.id === req.company?.id) || remainingCompanies[0];

      await db.exec('BEGIN;');
      try {
        // Re-point any active sessions using the deleted company to the fallback remaining org
        await db.query(
          `UPDATE sessions SET active_company_id = $1 WHERE user_id = $2 AND active_company_id = $3;`,
          [nextActiveRow.id, req.user.id, companyId]
        );

        // Clear products before company cascade so product_categories (ON DELETE RESTRICT) cannot block cascade
        await db.query(`DELETE FROM products WHERE company_id = $1;`, [companyId]);
        await db.query(`DELETE FROM product_categories WHERE company_id = $1;`, [companyId]);

        const delRes = await db.query(
          `DELETE FROM companies WHERE id = $1 RETURNING id, legal_name, display_name;`,
          [companyId]
        );

        if (delRes.rows.length === 0) {
          await db.exec('ROLLBACK;');
          return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Organization not found.' } });
        }

        await db.exec('COMMIT;');
      } catch (txErr) {
        await db.exec('ROLLBACK;').catch(() => {});
        throw txErr;
      }

      await recordAudit(db, {
        companyId: nextActiveRow.id,
        actorUserId: req.user.id,
        action: 'COMPANY_DELETE',
        targetType: 'company',
        targetId: companyId,
        details: {
          deletedCompanyId: companyId,
          deletedDisplayName: targetCompany.display_name,
          deletedLegalName: targetCompany.legal_name,
        },
        ipAddress: req.ip,
      });

      const nextPermRes = await db.query(
        `SELECT DISTINCT rp.permission_key
         FROM user_role_assignments ura
         JOIN role_permissions rp ON ura.role_id = rp.role_id
         WHERE ura.company_id = $1 AND ura.user_id = $2;`,
        [nextActiveRow.id, req.user.id]
      );

      const mappedRemaining = remainingCompanies.map((c) => ({
        id: c.id,
        legalName: c.legal_name,
        displayName: c.display_name,
        countryCode: c.country_code,
        timezone: c.timezone,
        baseCurrency: c.base_currency,
        role: c.role_name,
        isActive: nextActiveRow.id === c.id,
      }));

      const nextActiveCompany = {
        id: nextActiveRow.id,
        legalName: nextActiveRow.legal_name,
        displayName: nextActiveRow.display_name,
        countryCode: nextActiveRow.country_code,
        timezone: nextActiveRow.timezone,
        baseCurrency: nextActiveRow.base_currency,
        role: nextActiveRow.role_name,
      };

      return res.status(200).json({
        success: true,
        data: {
          deletedCompanyId: companyId,
          deletedCompanyName: targetCompany.display_name,
          switchedCompany: wasActiveCompany,
          activeCompany: nextActiveCompany,
          companies: mappedRemaining,
          permissions: nextPermRes.rows.map((r) => r.permission_key),
        },
        message: `Deleted organization "${targetCompany.display_name}".`,
      });
    } catch (err) {
      console.error('[CompaniesRoute] Delete company error:', err);
      return res.status(500).json({
        error: { code: 'DELETE_ERROR', message: 'Failed to delete organization.' },
      });
    }
  });

  // 3. GET /api/v1/companies/:companyId/profile (Extended profile & address)
  router.get('/:companyId/profile', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const profile = await cache.getOrSet(
        `company:profile:${req.params.companyId}`,
        180,
        async () => {
          const result = await db.query(
            `SELECT cp.*, c.legal_name, c.display_name, c.base_currency, c.timezone, c.country_code
             FROM companies c
             LEFT JOIN company_profiles cp ON c.id = cp.company_id
             WHERE c.id = $1;`,
            [req.params.companyId]
          );
          return result.rows[0] || null;
        },
        { jitterRatio: 0.1 }
      );

      if (!profile) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Company not found.' } });
      }

      return res.status(200).json({ data: profile });
    } catch (err) {
      console.error('[CompaniesRoute] Get profile error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch company profile.' } });
    }
  });

  // 4. PUT /api/v1/companies/:companyId/profile (Upsert profile)
  router.put('/:companyId/profile', authenticate, ensureCompanyAccess, requirePermission('company:manage'), async (req, res) => {
    const {
      addressLine1,
      addressLine2,
      city,
      stateRegion,
      postalCode,
      contactPhone,
      contactEmail,
      website,
      logoFileId,
      financialYearStartMonth = 4
    } = req.body || {};

    try {
      const result = await db.query(
        `INSERT INTO company_profiles (
          company_id, address_line1, address_line2, city, state_region, postal_code,
          contact_phone, contact_email, website, logo_file_id, financial_year_start_month, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
        ON CONFLICT (company_id) DO UPDATE SET
          address_line1 = EXCLUDED.address_line1,
          address_line2 = EXCLUDED.address_line2,
          city = EXCLUDED.city,
          state_region = EXCLUDED.state_region,
          postal_code = EXCLUDED.postal_code,
          contact_phone = EXCLUDED.contact_phone,
          contact_email = EXCLUDED.contact_email,
          website = EXCLUDED.website,
          logo_file_id = EXCLUDED.logo_file_id,
          financial_year_start_month = EXCLUDED.financial_year_start_month,
          updated_at = now()
        RETURNING *;`,
        [
          req.params.companyId,
          addressLine1,
          addressLine2,
          city,
          stateRegion,
          postalCode,
          contactPhone,
          contactEmail,
          website,
          logoFileId,
          financialYearStartMonth
        ]
      );

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'COMPANY_PROFILE_UPDATE',
        targetType: 'company_profile',
        targetId: req.params.companyId,
        details: { city, stateRegion, postalCode },
        ipAddress: req.ip
      });

      await cache.del(`company:profile:${req.params.companyId}`);
      await cache.delByPrefix('auth:ctx:');
      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      console.error('[CompaniesRoute] Update profile error:', err);
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update company profile.' } });
    }
  });

  // 4a. GET /api/v1/companies/:companyId/logo
  router.get('/:companyId/logo', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const profile = await db.query(
        `SELECT logo_file_id FROM company_profiles WHERE company_id = $1;`,
        [req.params.companyId]
      );
      const settings = await db.query(
        `SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'company_logo_settings';`,
        [req.params.companyId]
      );
      const logoUrl = profile.rows[0]?.logo_file_id || null;
      const logoSettings = settings.rows[0]?.setting_value || null;
      return res.status(200).json({ data: { logoUrl, logoSettings } });
    } catch (err) {
      console.error('[CompaniesRoute] Get logo error:', err);
      return res.status(500).json({ error: { code: 'LOGO_FETCH_ERROR', message: 'Failed to fetch company logo.' } });
    }
  });

  // 4b. PUT/POST /api/v1/companies/:companyId/logo (Save company logo & editing metadata)
  const handleUpdateLogo = async (req, res) => {
    const { logoData, logoSettings } = req.body || {};
    try {
      if (!logoData || typeof logoData !== 'string' || !logoData.trim()) {
        return res.status(400).json({ error: { code: 'VALIDATION_FAILED', message: 'Valid logo image data is required.' } });
      }

      const prevLogoRes = await db.query(
        `SELECT logo_file_id FROM company_profiles WHERE company_id = $1;`,
        [req.params.companyId]
      );
      const prevLogoUrl = prevLogoRes.rows[0]?.logo_file_id || null;

      const resolvedLogo = await resolveAssetUrlForStorage(logoData, {
        companyId: req.params.companyId,
        folder: 'logos',
      });
      const finalLogoUrl = resolvedLogo.url;

      const result = await db.query(
        `INSERT INTO company_profiles (company_id, logo_file_id, updated_at)
         VALUES ($1, $2, now())
         ON CONFLICT (company_id) DO UPDATE SET
           logo_file_id = EXCLUDED.logo_file_id,
           updated_at = now()
         RETURNING *;`,
        [req.params.companyId, finalLogoUrl]
      );

      if (prevLogoUrl && prevLogoUrl !== finalLogoUrl) {
        deleteManagedR2Asset(prevLogoUrl).catch(() => {});
      }

      if (logoSettings) {
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'company_logo_settings', $2, 'JSON', now())
           ON CONFLICT (company_id, setting_key) DO UPDATE SET
             setting_value = EXCLUDED.setting_value,
             updated_at = now();`,
          [req.params.companyId, JSON.stringify(logoSettings)]
        );
      }

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'COMPANY_LOGO_UPDATE',
        targetType: 'company_profile',
        targetId: req.params.companyId,
        details: { hasLogo: true, storage: resolvedLogo.storage },
        ipAddress: req.ip
      });

      return res.status(200).json({
        data: {
          logoUrl: finalLogoUrl,
          logoFileId: finalLogoUrl,
          updatedAt: result.rows[0]?.updated_at,
          settings: logoSettings || null
        }
      });
    } catch (err) {
      console.error('[CompaniesRoute] Update logo error:', err);
      return res.status(500).json({ error: { code: 'LOGO_UPDATE_ERROR', message: 'Failed to update company logo.' } });
    }
  };

  router.put('/:companyId/logo', authenticate, ensureCompanyAccess, requirePermission('company:manage'), handleUpdateLogo);
  router.post('/:companyId/logo', authenticate, ensureCompanyAccess, requirePermission('company:manage'), handleUpdateLogo);

  // 4c. DELETE /api/v1/companies/:companyId/logo (Remove company logo)
  router.delete('/:companyId/logo', authenticate, ensureCompanyAccess, requirePermission('company:manage'), async (req, res) => {
    try {
      const prevLogoRes = await db.query(
        `SELECT logo_file_id FROM company_profiles WHERE company_id = $1;`,
        [req.params.companyId]
      );
      const prevLogoUrl = prevLogoRes.rows[0]?.logo_file_id || null;

      await db.query(
        `UPDATE company_profiles SET logo_file_id = NULL, updated_at = now() WHERE company_id = $1;`,
        [req.params.companyId]
      );

      if (prevLogoUrl) {
        deleteManagedR2Asset(prevLogoUrl).catch(() => {});
      }

      await db.query(
        `DELETE FROM company_settings WHERE company_id = $1 AND setting_key = 'company_logo_settings';`,
        [req.params.companyId]
      );

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'COMPANY_LOGO_DELETE',
        targetType: 'company_profile',
        targetId: req.params.companyId,
        details: { hasLogo: false },
        ipAddress: req.ip
      });

      return res.status(200).json({ data: { success: true, message: 'Company logo removed.' } });
    } catch (err) {
      console.error('[CompaniesRoute] Delete logo error:', err);
      return res.status(500).json({ error: { code: 'LOGO_DELETE_ERROR', message: 'Failed to delete company logo.' } });
    }
  });

  // 5. GET /api/v1/companies/:companyId/gst-profile
  router.get('/:companyId/gst-profile', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT * FROM company_gst_profiles WHERE company_id = $1;`,
        [req.params.companyId]
      );

      return res.status(200).json({ data: result.rows[0] || null });
    } catch (err) {
      console.error('[CompaniesRoute] Get GST profile error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch GST profile.' } });
    }
  });

  // 6. PUT /api/v1/companies/:companyId/gst-profile (Validate & Upsert GST profile)
  router.put('/:companyId/gst-profile', authenticate, ensureCompanyAccess, requirePermission('company:manage'), async (req, res) => {
    const { legalName, tradeName, gstin, registrationType = 'REGULAR', isComposition = false } = req.body || {};

    const isUnregistered = registrationType === 'UNREGISTERED';

    if (!legalName) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Legal business name is required.' }
      });
    }

    let cleanGstin = null;
    let stateCode = '33';
    let stateName = 'Tamil Nadu';

    if (!isUnregistered) {
      if (!gstin) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'GSTIN is required for registered taxpayers.' }
        });
      }

      // Validate GSTIN syntax and extract state code
      const gstCheck = validateGSTIN(gstin);
      if (!gstCheck.valid) {
        return res.status(400).json({
          error: { code: 'INVALID_GSTIN_FORMAT', message: gstCheck.error }
        });
      }
      cleanGstin = gstCheck.gstin;
      stateCode = gstCheck.stateCode;
      stateName = gstCheck.stateName;
    } else if (gstin && gstin.trim().length === 15) {
      const gstCheck = validateGSTIN(gstin);
      if (gstCheck.valid) {
        cleanGstin = gstCheck.gstin;
        stateCode = gstCheck.stateCode;
        stateName = gstCheck.stateName;
      }
    }

    try {
      const result = await db.query(
        `INSERT INTO company_gst_profiles (
          company_id, legal_name, trade_name, gstin, registration_type,
          state_code, state_name, verification_status, is_composition, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'FORMAT_VALID', $8, now())
        ON CONFLICT (company_id) DO UPDATE SET
          legal_name = EXCLUDED.legal_name,
          trade_name = EXCLUDED.trade_name,
          gstin = EXCLUDED.gstin,
          registration_type = EXCLUDED.registration_type,
          state_code = EXCLUDED.state_code,
          state_name = EXCLUDED.state_name,
          verification_status = 'FORMAT_VALID',
          is_composition = EXCLUDED.is_composition,
          updated_at = now()
        RETURNING *;`,
        [
          req.params.companyId,
          legalName.trim(),
          tradeName ? tradeName.trim() : legalName.trim(),
          cleanGstin,
          registrationType,
          stateCode,
          stateName,
          !!isComposition
        ]
      );

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'GST_PROFILE_UPDATE',
        targetType: 'company_gst_profile',
        targetId: req.params.companyId,
        details: { gstin: cleanGstin, stateCode, registrationType },
        ipAddress: req.ip
      });

      await cache.del(`company:profile:${req.params.companyId}`);
      await cache.delByPrefix('auth:ctx:');
      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      console.error('[CompaniesRoute] Update GST profile error:', err);
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update GST profile.' } });
    }
  });

  // 7. GET /api/v1/companies/:companyId/sequences
  router.get('/:companyId/sequences', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT * FROM document_sequences WHERE company_id = $1 ORDER BY document_type ASC;`,
        [req.params.companyId]
      );

      const enriched = result.rows.map((row) => ({
        ...row,
        last_number: Math.max(0, Number(row.next_number || 1) - 1),
      }));

      return res.status(200).json({ data: enriched });
    } catch (err) {
      console.error('[CompaniesRoute] Get sequences error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch document sequences.' } });
    }
  });

  // 8. PUT /api/v1/companies/:companyId/sequences (Upsert sequence configuration)
  router.put('/:companyId/sequences', authenticate, ensureCompanyAccess, requirePermission('company:manage'), async (req, res) => {
    const body = req.body || {};
    const { documentType, prefix, paddingWidth, nextNumber, lastNumber, lastBillNumber } = body;

    if (!documentType) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'documentType is required.' }
      });
    }

    const normalizedType = String(documentType).trim().toUpperCase();
    const allowedTypes = new Set(['INVOICE', 'QUOTATION', 'ORDER', 'RECEIPT', 'CREDIT_NOTE']);
    if (!allowedTypes.has(normalizedType)) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: `Unsupported documentType "${documentType}". Expected one of: INVOICE, QUOTATION, ORDER, RECEIPT, CREDIT_NOTE.` }
      });
    }

    const hasLastNumber =
      (lastNumber !== undefined && lastNumber !== null && lastNumber !== '') ||
      (lastBillNumber !== undefined && lastBillNumber !== null && lastBillNumber !== '');
    const hasNextNumber = nextNumber !== undefined && nextNumber !== null && nextNumber !== '';

    let safeNextNumber;
    if (hasLastNumber && !hasNextNumber) {
      const rawLast = lastNumber ?? lastBillNumber;
      const parsedLast = Number.parseInt(String(rawLast), 10);
      if (!Number.isFinite(parsedLast) || parsedLast < 0 || !/^-?\d+$/.test(String(rawLast).trim())) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'lastNumber must be a non-negative integer (0 or greater).' }
        });
      }
      safeNextNumber = parsedLast + 1;
    } else if (hasNextNumber) {
      const parsedNext = Number.parseInt(String(nextNumber), 10);
      if (!Number.isFinite(parsedNext) || parsedNext < 1 || !/^-?\d+$/.test(String(nextNumber).trim())) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'nextNumber must be a positive integer (1 or greater).' }
        });
      }
      safeNextNumber = parsedNext;
    } else {
      safeNextNumber = 1;
    }

    try {
      const existingRes = await db.query(
        `SELECT prefix, padding_width FROM document_sequences WHERE company_id = $1 AND document_type = $2 AND period_key = 'ALL_TIME' LIMIT 1;`,
        [req.params.companyId, normalizedType]
      );
      const existingSeq = existingRes.rows[0] || null;

      let resolvedPrefix;
      if (prefix !== undefined && prefix !== null) {
        if (!String(prefix).trim()) {
          return res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'prefix cannot be empty.' }
          });
        }
        // Trim only leading spaces so intentional separator trailing spaces (e.g. "AKMS - ") are preserved.
        resolvedPrefix = String(prefix).replace(/^\s+/, '');
      } else if (existingSeq?.prefix) {
        resolvedPrefix = existingSeq.prefix;
      } else {
        const defaultPrefixes = {
          INVOICE: 'INV-',
          QUOTATION: 'QUO-',
          ORDER: 'ORD-',
          RECEIPT: 'PAY-',
          CREDIT_NOTE: 'CN-',
        };
        resolvedPrefix = defaultPrefixes[normalizedType] || 'DOC-';
      }

      const fallbackWidth = existingSeq?.padding_width ?? 4;
      const safePaddingWidth = Math.max(1, Math.min(18, parseInt(paddingWidth ?? fallbackWidth, 10) || 4));

      const result = await db.query(
        `INSERT INTO document_sequences (
          company_id, document_type, prefix, padding_width, next_number, period_key, active, updated_at
        ) VALUES ($1, $2, $3, $4, $5, 'ALL_TIME', true, now())
        ON CONFLICT (company_id, document_type, period_key) DO UPDATE SET
          prefix = EXCLUDED.prefix,
          padding_width = EXCLUDED.padding_width,
          next_number = EXCLUDED.next_number,
          active = true,
          updated_at = now()
        RETURNING *;`,
        [req.params.companyId, normalizedType, resolvedPrefix, safePaddingWidth, safeNextNumber]
      );

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'DOCUMENT_SEQUENCE_UPDATE',
        targetType: 'document_sequence',
        targetId: result.rows[0].id,
        details: {
          documentType: normalizedType,
          prefix: resolvedPrefix,
          paddingWidth: safePaddingWidth,
          nextNumber: safeNextNumber,
          lastNumber: Math.max(0, safeNextNumber - 1),
        },
        ipAddress: req.ip
      });

      const savedRow = result.rows[0];
      return res.status(200).json({
        data: {
          ...savedRow,
          last_number: Math.max(0, Number(savedRow.next_number || 1) - 1),
        },
      });
    } catch (err) {
      console.error('[CompaniesRoute] Update sequence error:', err);
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update document sequence.' } });
    }
  });

  // 9. GET /api/v1/companies/:companyId/users (List company users & roles)
  router.get('/:companyId/users', authenticate, ensureCompanyAccess, requirePermission('users:view'), async (req, res) => {
    try {
      const result = await db.query(
        `SELECT u.id, u.email_normalized, u.display_name, u.image_url, u.status AS user_status,
                cm.status AS membership_status, cm.joined_at,
                r.id AS role_id, r.role_name, r.is_system
         FROM company_memberships cm
         JOIN users u ON cm.user_id = u.id
         LEFT JOIN user_role_assignments ura ON ura.company_id = cm.company_id AND ura.user_id = u.id
         LEFT JOIN roles r ON ura.role_id = r.id
         WHERE cm.company_id = $1
         ORDER BY cm.joined_at ASC;`,
        [req.params.companyId]
      );

      return res.status(200).json({
        data: result.rows.map(r => ({
          id: r.id,
          email: r.email_normalized,
          displayName: r.display_name,
          imageUrl: r.image_url || null,
          userStatus: r.user_status,
          membershipStatus: r.membership_status,
          joinedAt: r.joined_at,
          role: {
            id: r.role_id,
            name: r.role_name || 'Member',
            isSystem: r.is_system
          }
        }))
      });
    } catch (err) {
      console.error('[CompaniesRoute] List users error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list company users.' } });
    }
  });

  // 10. POST /api/v1/companies/:companyId/users (Invite/Add User to Company)
  router.post('/:companyId/users', authenticate, ensureCompanyAccess, requirePermission('users:manage'), async (req, res) => {
    const { email, displayName, roleId, imageUrl, image_url } = req.body || {};
    const targetImage = imageUrl !== undefined ? imageUrl : image_url || null;

    if (!email || !displayName || !roleId) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'email, displayName, and roleId are required.' }
      });
    }

    const emailNormalized = email.trim().toLowerCase();

    const quota = await checkPlanQuota(db, req.params.companyId, req.user?.id || null, 'team_users');
    if (!quota.allowed) {
      return res.status(402).json({
        error: {
          code: quota.code,
          message: quota.message,
          upgradeRequired: true,
          limit: quota.limit,
          current: quota.current,
          planId: quota.planId,
        },
      });
    }

    try {
      await db.exec('BEGIN;');

      // Verify requested role exists and belongs either to system presets or this company
      const roleCheck = await db.query(
        `SELECT id FROM roles WHERE id = $1 AND (company_id IS NULL OR company_id = $2) LIMIT 1;`,
        [roleId, req.params.companyId]
      );
      if (roleCheck.rows.length === 0) {
        await db.exec('ROLLBACK;');
        return res.status(400).json({
          error: { code: 'INVALID_ROLE', message: 'Specified role does not belong to this company.' }
        });
      }

      // 1. Find or create user
      let user = null;
      const existingUser = await db.query(`SELECT id, email_normalized, display_name, image_url FROM users WHERE email_normalized = $1;`, [emailNormalized]);

      if (existingUser.rows.length > 0) {
        user = existingUser.rows[0];
        if (targetImage) {
          await db.query(`UPDATE users SET image_url = $1 WHERE id = $2;`, [targetImage, user.id]);
          user.image_url = targetImage;
        }
      } else {
        const randomTempPassword = crypto.randomBytes(24).toString('base64url');
        const tempHash = await bcrypt.hash(randomTempPassword, 12);
        const newUser = await db.query(
          `INSERT INTO users (email_normalized, display_name, password_hash, image_url, status)
           VALUES ($1, $2, $3, $4, 'ACTIVE')
           RETURNING id, email_normalized, display_name, image_url;`,
          [emailNormalized, displayName.trim(), tempHash, targetImage]
        );
        user = newUser.rows[0];
      }

      // 2. Check if already a member
      const existingMembership = await db.query(
        `SELECT id, status FROM company_memberships WHERE company_id = $1 AND user_id = $2;`,
        [req.params.companyId, user.id]
      );

      if (existingMembership.rows.length > 0 && existingMembership.rows[0].status === 'ACTIVE') {
        await db.exec('ROLLBACK;');
        return res.status(409).json({
          error: { code: 'ALREADY_MEMBER', message: 'User is already an active member of this company.' }
        });
      }

      // 3. Upsert membership
      await db.query(
        `INSERT INTO company_memberships (company_id, user_id, status, joined_at)
         VALUES ($1, $2, 'ACTIVE', now())
         ON CONFLICT (company_id, user_id) DO UPDATE SET status = 'ACTIVE', joined_at = now();`,
        [req.params.companyId, user.id]
      );

      // 4. Assign role
      await db.query(
        `INSERT INTO user_role_assignments (company_id, user_id, role_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (company_id, user_id, role_id) DO NOTHING;`,
        [req.params.companyId, user.id, roleId]
      );

      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'USER_INVITE',
        targetType: 'user',
        targetId: user.id,
        details: { email: user.email_normalized, roleId },
        ipAddress: req.ip
      });

      return res.status(201).json({
        data: {
          id: user.id,
          email: user.email_normalized,
          displayName: user.display_name,
          imageUrl: user.image_url || null,
          membershipStatus: 'ACTIVE',
          roleId
        }
      });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[CompaniesRoute] Invite user error:', err);
      return res.status(500).json({ error: { code: 'INVITE_ERROR', message: 'Failed to invite user.' } });
    }
  });

  // 11. PATCH /api/v1/companies/:companyId/users/:userId (Update Role or Status with Lockout Prevention)
  router.patch('/:companyId/users/:userId', authenticate, ensureCompanyAccess, requirePermission('users:manage'), async (req, res) => {
    const { companyId, userId } = req.params;
    const { roleId, status, imageUrl, image_url, displayName } = req.body || {};

    try {
      // Security Check: Lockout Prevention
      // Check if user is an Owner
      const ownerCheck = await db.query(
        `SELECT ura.id FROM user_role_assignments ura
         JOIN roles r ON ura.role_id = r.id
         WHERE ura.company_id = $1 AND ura.user_id = $2 AND r.role_name = 'Owner';`,
        [companyId, userId]
      );

      const isTargetOwner = ownerCheck.rows.length > 0;

      if (isTargetOwner && (status === 'SUSPENDED' || (roleId && roleId !== '00000000-0000-0000-0000-000000000001'))) {
        // Count total active owners in this company
        const totalOwners = await db.query(
          `SELECT COUNT(DISTINCT ura.user_id) AS total
           FROM user_role_assignments ura
           JOIN roles r ON ura.role_id = r.id
           JOIN company_memberships cm ON cm.company_id = ura.company_id AND cm.user_id = ura.user_id
           WHERE ura.company_id = $1 AND r.role_name = 'Owner' AND cm.status = 'ACTIVE';`,
          [companyId]
        );

        if (parseInt(totalOwners.rows[0].total, 10) <= 1) {
          return res.status(400).json({
            error: {
              code: 'OWNER_LOCKOUT_PREVENTED',
              message: 'Cannot demote or deactivate the last remaining Owner of the company.'
            }
          });
        }
      }

      await db.exec('BEGIN;');

      // Update membership status if supplied
      if (status) {
        await db.query(
          `UPDATE company_memberships SET status = $1, updated_at = now() WHERE company_id = $2 AND user_id = $3;`,
          [status, companyId, userId]
        );

        // If suspended, invalidate all active sessions for this company
        if (status === 'SUSPENDED') {
          await db.query(
            `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND active_company_id = $2;`,
            [userId, companyId]
          );
        }
      }

      // Update role if supplied
      if (roleId) {
        await db.query(`DELETE FROM user_role_assignments WHERE company_id = $1 AND user_id = $2;`, [companyId, userId]);
        await db.query(
          `INSERT INTO user_role_assignments (company_id, user_id, role_id) VALUES ($1, $2, $3);`,
          [companyId, userId, roleId]
        );
      }

      // Update user details if supplied
      if (imageUrl !== undefined || image_url !== undefined) {
        const targetImage = imageUrl !== undefined ? imageUrl : image_url;
        await db.query(`UPDATE users SET image_url = $1, updated_at = now() WHERE id = $2;`, [targetImage || null, userId]);
      }
      if (displayName && displayName.trim().length >= 2) {
        await db.query(`UPDATE users SET display_name = $1, updated_at = now() WHERE id = $2;`, [displayName.trim(), userId]);
      }

      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'USER_MEMBERSHIP_UPDATE',
        targetType: 'company_membership',
        targetId: userId,
        details: { status, roleId },
        ipAddress: req.ip
      });

      await cache.del(`auth:ctx:${userId}:${companyId}`);
      return res.status(200).json({ data: { success: true, userId, status, roleId } });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[CompaniesRoute] Update user error:', err);
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update user membership.' } });
    }
  });

  // 12. DELETE /api/v1/companies/:companyId/users/:userId (Remove member with Lockout Prevention)
  router.delete('/:companyId/users/:userId', authenticate, ensureCompanyAccess, requirePermission('users:manage'), async (req, res) => {
    const { companyId, userId } = req.params;

    try {
      // Check if target is an Owner
      const ownerCheck = await db.query(
        `SELECT ura.id FROM user_role_assignments ura
         JOIN roles r ON ura.role_id = r.id
         WHERE ura.company_id = $1 AND ura.user_id = $2 AND r.role_name = 'Owner';`,
        [companyId, userId]
      );

      if (ownerCheck.rows.length > 0) {
        const totalOwners = await db.query(
          `SELECT COUNT(DISTINCT ura.user_id) AS total
           FROM user_role_assignments ura
           JOIN roles r ON ura.role_id = r.id
           JOIN company_memberships cm ON cm.company_id = ura.company_id AND cm.user_id = ura.user_id
           WHERE ura.company_id = $1 AND r.role_name = 'Owner' AND cm.status = 'ACTIVE';`,
          [companyId]
        );

        if (parseInt(totalOwners.rows[0].total, 10) <= 1) {
          return res.status(400).json({
            error: {
              code: 'OWNER_LOCKOUT_PREVENTED',
              message: 'Cannot remove the last remaining Owner of the company.'
            }
          });
        }
      }

      await db.exec('BEGIN;');
      // Soft-delete membership
      await db.query(
        `UPDATE company_memberships SET status = 'REMOVED', updated_at = now() WHERE company_id = $1 AND user_id = $2;`,
        [companyId, userId]
      );
      // Invalidate active sessions
      await db.query(
        `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND active_company_id = $2;`,
        [userId, companyId]
      );
      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'USER_REMOVE',
        targetType: 'user',
        targetId: userId,
        ipAddress: req.ip
      });

      await cache.del(`auth:ctx:${userId}:${companyId}`);
      return res.status(200).json({ data: { success: true, message: 'Member access removed successfully.' } });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[CompaniesRoute] Remove user error:', err);
      return res.status(500).json({ error: { code: 'REMOVE_ERROR', message: 'Failed to remove member.' } });
    }
  });

  // 13. GET /api/v1/companies/:companyId/roles (List roles available in company)
  router.get('/:companyId/roles', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT id, role_name, description, is_system, company_id
         FROM roles
         WHERE company_id = $1 OR company_id IS NULL
         ORDER BY is_system DESC, role_name ASC;`,
        [req.params.companyId]
      );

      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[CompaniesRoute] List roles error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch roles.' } });
    }
  });

  // 14. POST /api/v1/companies/:companyId/roles (Create Custom Role)
  router.post('/:companyId/roles', authenticate, ensureCompanyAccess, requirePermission('roles:manage'), async (req, res) => {
    const { roleName, description, permissionKeys = [] } = req.body || {};

    if (!roleName || typeof roleName !== 'string') {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'roleName is required.' } });
    }

    try {
      await db.exec('BEGIN;');
      const roleResult = await db.query(
        `INSERT INTO roles (company_id, role_name, description, is_system)
         VALUES ($1, $2, $3, false)
         RETURNING *;`,
        [req.params.companyId, roleName.trim(), description]
      );

      const newRole = roleResult.rows[0];

      if (permissionKeys.length > 0) {
        for (const key of permissionKeys) {
          await db.query(
            `INSERT INTO role_permissions (role_id, permission_key) VALUES ($1, $2) ON CONFLICT DO NOTHING;`,
            [newRole.id, key]
          );
        }
      }

      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: 'ROLE_CREATE',
        targetType: 'role',
        targetId: newRole.id,
        details: { roleName: newRole.role_name, permissionsCount: permissionKeys.length },
        ipAddress: req.ip
      });

      return res.status(201).json({ data: newRole });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[CompaniesRoute] Create role error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create custom role.' } });
    }
  });

  const DEFAULT_PAYMENT_METHODS = [
    {
      id: 'bank',
      name: 'Bank',
      type: 'BANK',
      enabled: true,
      is_default: true,
      details: 'Direct bank transfer / NEFT / RTGS',
      bank_name: 'HDFC Bank',
      account_number: '50200012345678',
      ifsc_code: 'HDFC0001234',
      branch: 'Anna Nagar',
      account_holder: 'Karunakaran Srinivasan',
      account_type: 'Current Account',
      gpay_number: '9025978855',
      upi_id: '9841788855@upi',
    },
    { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: true, is_default: false, details: 'Cash on counter / delivery' },
    { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: 'Instant UPI / QR Code payment', upi_id: '9841788855@upi' },
  ];

  const DEFAULT_GST_COMPLIANCE_CONFIG = {
    enabled: true,
    filingFrequency: 'MONTHLY',
    defaultExportFormat: 'GSTN_JSON',
    includeB2B: true,
    includeB2C: true,
    includeCreditNotes: true,
    includeHsnSummary: true,
    includeEInvoiceJson: true,
    includeEWaybillJson: true,
    caEmail: '',
  };

  const FIXED_NON_FORM_MODULE_KEYS = new Set([
    'overview',
    'reports',
    'workflows',
    'communications',
  ]);

  const DEFAULT_MODULE_NAVIGATION_CONFIG = {
    order: [
      'customers',
      'products',
      'invoices',
      'quotations',
      'payments',
      'expenses',
      'inventory',
      'accounts',
      'orders',
    ],
    hidden: [],
  };

  const normalizeModuleNavConfig = (raw) => {
    const baseOrder = [...DEFAULT_MODULE_NAVIGATION_CONFIG.order];
    const incomingOrder = Array.isArray(raw?.order)
      ? Array.from(
          new Set(
            raw.order
              .map((k) => String(k || '').trim())
              .filter((k) => Boolean(k) && !FIXED_NON_FORM_MODULE_KEYS.has(k) && (baseOrder.includes(k) || k.startsWith('custom:')))
          )
        )
      : [];
    const mergedOrder = [
      ...incomingOrder,
      ...baseOrder.filter((k) => !incomingOrder.includes(k)),
    ];
    const incomingHidden = Array.isArray(raw?.hidden)
      ? Array.from(
          new Set(
            raw.hidden
              .map((k) => String(k || '').trim())
              .filter((k) => Boolean(k) && baseOrder.includes(k))
          )
        )
      : [];
    return {
      order: mergedOrder,
      hidden: incomingHidden,
    };
  };

  const buildCompanySettingsPayload = (rows, fallbackMode = 'EMPTY') => {
    const settings = {
      default_customer_mode: fallbackMode,
      payment_methods: DEFAULT_PAYMENT_METHODS,
      pos_billing_enabled: true,
      gst_compliance_config: { ...DEFAULT_GST_COMPLIANCE_CONFIG },
      module_navigation_config: normalizeModuleNavConfig(null),
    };
    rows.forEach((r) => {
      let val = r.setting_value;
      if (typeof val === 'string') {
        try { val = JSON.parse(val); } catch (_) {}
      }
      if (val && typeof val === 'object' && !Array.isArray(val) && val.value !== undefined) {
        val = val.value;
      }
      if (r.setting_key === 'pos_billing_enabled') {
        val = typeof val === 'boolean' ? val : !['false', '0', 'no'].includes(String(val).trim().toLowerCase());
      } else if (r.setting_key === 'gst_compliance_config' && val && typeof val === 'object') {
        val = { ...DEFAULT_GST_COMPLIANCE_CONFIG, ...val };
      } else if (r.setting_key === 'module_navigation_config' && val && typeof val === 'object') {
        val = normalizeModuleNavConfig(val);
      }
      settings[r.setting_key] = val;
    });
    if (!Array.isArray(settings.payment_methods) || settings.payment_methods.length === 0) {
      settings.payment_methods = DEFAULT_PAYMENT_METHODS;
    }
    return settings;
  };

  // 15. GET /api/v1/companies/:companyId/settings (Company Settings & Billing Preferences)
  router.get('/:companyId/settings', authenticate, ensureCompanyAccess, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT setting_key, setting_value, value_type FROM company_settings WHERE company_id = $1;`,
        [req.params.companyId]
      );
      return res.status(200).json({ data: buildCompanySettingsPayload(result.rows) });
    } catch (err) {
      console.error('[CompaniesRoute] Get settings error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch company settings.' } });
    }
  });

  // 16. PUT /api/v1/companies/:companyId/settings (Update Company Settings)
  const handleUpdateSettings = async (req, res) => {
    const {
      default_customer_mode,
      defaultCustomerMode,
      invoice_filename_formula,
      invoiceFilenameFormula,
      invoice_filename_date_format,
      invoiceFilenameDateFormat,
      payment_methods,
      paymentMethods,
      pos_billing_enabled,
      posBillingEnabled,
      gst_compliance_config,
      gstComplianceConfig,
      module_navigation_config,
      moduleNavigationConfig,
    } = req.body || {};
    const mode = (default_customer_mode || defaultCustomerMode || '').toUpperCase();

    if (mode && !['EMPTY', 'COUNTER_LOGIN'].includes(mode)) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'default_customer_mode must be EMPTY or COUNTER_LOGIN.' },
      });
    }

    const rawComplianceCfg = gst_compliance_config !== undefined ? gst_compliance_config : gstComplianceConfig;
    if (rawComplianceCfg !== undefined && rawComplianceCfg !== null) {
      const freq = String(rawComplianceCfg.filingFrequency || DEFAULT_GST_COMPLIANCE_CONFIG.filingFrequency).toUpperCase();
      const fmt = String(rawComplianceCfg.defaultExportFormat || DEFAULT_GST_COMPLIANCE_CONFIG.defaultExportFormat).toUpperCase();
      if (!['MONTHLY', 'QUARTERLY'].includes(freq)) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'filingFrequency must be MONTHLY or QUARTERLY.' },
        });
      }
      if (!['GSTN_JSON', 'CSV'].includes(fmt)) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'defaultExportFormat must be GSTN_JSON or CSV.' },
        });
      }
    }

    try {
      if (mode) {
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'default_customer_mode', $2, 'JSON', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify({ value: mode })]
        );
      }

      const formulaVal = invoice_filename_formula !== undefined ? invoice_filename_formula : invoiceFilenameFormula;
      if (formulaVal !== undefined) {
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'invoice_filename_formula', $2, 'STRING', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify({ value: String(formulaVal).trim() })]
        );
      }

      const dateFormatVal = invoice_filename_date_format !== undefined ? invoice_filename_date_format : invoiceFilenameDateFormat;
      if (dateFormatVal !== undefined) {
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'invoice_filename_date_format', $2, 'STRING', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify({ value: String(dateFormatVal).trim() })]
        );
      }

      const payMethodsVal = payment_methods !== undefined ? payment_methods : paymentMethods;
      if (payMethodsVal !== undefined && Array.isArray(payMethodsVal)) {
        for (const method of payMethodsVal) {
          if (method && typeof method.upi_id === 'string' && method.upi_id.trim()) {
            const vRes = validateUpiId(method.upi_id.trim());
            if (!vRes.isValid) {
              return res.status(400).json({
                error: {
                  code: 'INVALID_UPI_ID',
                  message: `Invalid UPI ID for "${method.name || 'Payment Method'}": ${vRes.message}`,
                },
              });
            }
          }
        }

        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'payment_methods', $2, 'JSON', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify(payMethodsVal)]
        );
      }

      const posEnabledVal = pos_billing_enabled !== undefined ? pos_billing_enabled : posBillingEnabled;
      if (posEnabledVal !== undefined) {
        const normalizedPos = typeof posEnabledVal === 'boolean'
          ? posEnabledVal
          : !['false', '0', 'no'].includes(String(posEnabledVal).trim().toLowerCase());
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'pos_billing_enabled', $2, 'BOOLEAN', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify({ value: normalizedPos })]
        );
      }

      if (rawComplianceCfg !== undefined && rawComplianceCfg !== null) {
        const sanitizedCfg = {
          enabled: rawComplianceCfg.enabled !== false,
          filingFrequency: String(rawComplianceCfg.filingFrequency || DEFAULT_GST_COMPLIANCE_CONFIG.filingFrequency).toUpperCase(),
          defaultExportFormat: String(rawComplianceCfg.defaultExportFormat || DEFAULT_GST_COMPLIANCE_CONFIG.defaultExportFormat).toUpperCase(),
          includeB2B: rawComplianceCfg.includeB2B !== false,
          includeB2C: rawComplianceCfg.includeB2C !== false,
          includeCreditNotes: rawComplianceCfg.includeCreditNotes !== false,
          includeHsnSummary: rawComplianceCfg.includeHsnSummary !== false,
          includeEInvoiceJson: rawComplianceCfg.includeEInvoiceJson !== false,
          includeEWaybillJson: rawComplianceCfg.includeEWaybillJson !== false,
          caEmail: String(rawComplianceCfg.caEmail || '').trim(),
        };
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'gst_compliance_config', $2, 'JSON', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify(sanitizedCfg)]
        );
      }

      const rawModNavCfg = module_navigation_config !== undefined ? module_navigation_config : moduleNavigationConfig;
      if (rawModNavCfg !== undefined && rawModNavCfg !== null) {
        if (typeof rawModNavCfg !== 'object' || Array.isArray(rawModNavCfg)) {
          return res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'module_navigation_config must be an object with order and hidden arrays.' },
          });
        }
        const normalizedNav = normalizeModuleNavConfig(rawModNavCfg);
        await db.query(
          `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
           VALUES ($1, 'module_navigation_config', $2, 'JSON', now())
           ON CONFLICT (company_id, setting_key)
           DO UPDATE SET setting_value = $2, updated_at = now();`,
          [req.params.companyId, JSON.stringify(normalizedNav)]
        );
      }

      const updatedResult = await db.query(
        `SELECT setting_key, setting_value FROM company_settings WHERE company_id = $1;`,
        [req.params.companyId]
      );
      const settings = buildCompanySettingsPayload(updatedResult.rows, mode || 'EMPTY');

      return res.status(200).json({ success: true, data: settings, message: 'Settings updated successfully.' });
    } catch (err) {
      console.error('[CompaniesRoute] Update settings error:', err);
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update company settings.' } });
    }
  };

  router.put('/:companyId/settings', authenticate, ensureCompanyAccess, requirePermission('company:manage'), handleUpdateSettings);
  router.patch('/:companyId/settings', authenticate, ensureCompanyAccess, requirePermission('company:manage'), handleUpdateSettings);

  // 14. POST /api/v1/companies/:companyId/storage/migrate-r2 - Offload existing inline assets to Cloudflare R2
  router.post('/:companyId/storage/migrate-r2', authenticate, ensureCompanyAccess, requirePermission('company:manage'), async (req, res) => {
    try {
      const { dryRun = false, limit = 50 } = req.body || {};
      const parsedLimit = Math.max(0, Math.min(500, Number(limit) || 50));
      const report = await migrateDatabaseAssetsToR2(db, {
        companyId: req.params.companyId,
        dryRun: Boolean(dryRun),
        limit: parsedLimit,
      });
      await recordAudit(db, {
        companyId: req.params.companyId,
        actorUserId: req.user.id,
        action: dryRun ? 'STORAGE_R2_MIGRATION_DRY_RUN' : 'STORAGE_R2_MIGRATION',
        targetType: 'company',
        targetId: req.params.companyId,
        details: { migrated: report.migrated, remaining: report.remaining, bytesOffloaded: report.bytesOffloaded },
        ipAddress: req.ip,
      });
      return res.status(200).json({ data: report });
    } catch (err) {
      if (err.code === 'R2_NOT_CONFIGURED') {
        return res.status(400).json({ error: { code: err.code, message: err.message } });
      }
      console.error('[CompaniesRoute] R2 migration error:', err);
      return res.status(500).json({ error: { code: 'R2_MIGRATION_ERROR', message: 'Failed to migrate company assets to R2.' } });
    }
  });

  return router;
}
