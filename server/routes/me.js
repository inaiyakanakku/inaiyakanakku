import express from 'express';
import { recordAudit } from '../middleware/audit.js';
import { resolveAssetUrlForStorage } from '../services/objectStorage.js';

export function createMeRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/me
  router.get('/', authenticate, async (req, res) => {
    return res.status(200).json({
      data: {
        user: req.user,
        activeCompany: req.company || null,
        roles: req.roles || [],
        permissions: Array.from(req.permissions || []),
        isOwner: !!req.isOwner
      }
    });
  });

  // GET /api/v1/me/companies
  router.get('/companies', authenticate, async (req, res) => {
    try {
      const result = await db.query(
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

      return res.status(200).json({
        data: result.rows.map(c => ({
          id: c.id,
          legalName: c.legal_name,
          displayName: c.display_name,
          countryCode: c.country_code,
          timezone: c.timezone,
          baseCurrency: c.base_currency,
          role: c.role_name,
          isActive: req.company && req.company.id === c.id
        }))
      });
    } catch (err) {
      console.error('[MeRoute] Error listing user companies:', err);
      return res.status(500).json({
        error: {
          code: 'COMPANIES_FETCH_FAILED',
          message: 'Failed to retrieve company list.'
        }
      });
    }
  });

  // POST /api/v1/me/active-company
  router.post('/active-company', authenticate, async (req, res) => {
    const { companyId } = req.body || {};

    if (!companyId) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'companyId is required.'
        }
      });
    }

    try {
      // Validate user is a member of this company
      const membership = await db.query(
        `SELECT cm.company_id, c.legal_name, c.display_name, c.country_code, c.timezone, c.base_currency,
                r.role_name
         FROM company_memberships cm
         JOIN companies c ON cm.company_id = c.id
         LEFT JOIN user_role_assignments ura ON ura.company_id = c.id AND ura.user_id = cm.user_id
         LEFT JOIN roles r ON ura.role_id = r.id
         WHERE cm.user_id = $1 AND cm.company_id = $2 AND cm.status = 'ACTIVE' AND c.status = 'ACTIVE';`,
        [req.user.id, companyId]
      );

      if (membership.rows.length === 0) {
        return res.status(403).json({
          error: {
            code: 'TENANT_ACCESS_DENIED',
            message: 'You do not have active membership in the requested company.'
          }
        });
      }

      const selected = membership.rows[0];

      // Update session's active_company_id in PostgreSQL
      await db.query(
        `UPDATE sessions SET active_company_id = $1 WHERE id = $2;`,
        [selected.company_id, req.sessionId]
      );

      // Load permissions for new active company
      const permissionsResult = await db.query(
        `SELECT DISTINCT rp.permission_key
         FROM user_role_assignments ura
         JOIN role_permissions rp ON ura.role_id = rp.role_id
         WHERE ura.company_id = $1 AND ura.user_id = $2;`,
        [selected.company_id, req.user.id]
      );

      await recordAudit(db, {
        companyId: selected.company_id,
        actorUserId: req.user.id,
        action: 'COMPANY_SWITCH',
        targetType: 'company',
        targetId: selected.company_id,
        details: { companyName: selected.display_name },
        ipAddress: req.ip
      });

      return res.status(200).json({
        data: {
          activeCompany: {
            id: selected.company_id,
            legalName: selected.legal_name,
            displayName: selected.display_name,
            countryCode: selected.country_code,
            timezone: selected.timezone,
            baseCurrency: selected.base_currency,
            role: selected.role_name
          },
          permissions: permissionsResult.rows.map(r => r.permission_key)
        }
      });
    } catch (err) {
      console.error('[MeRoute] Error switching company:', err);
      return res.status(500).json({
        error: {
          code: 'COMPANY_SWITCH_FAILED',
          message: 'Failed to switch active company context.'
        }
      });
    }
  });

  // PATCH /api/v1/me (and PATCH /api/v1/me/profile)
  const handleUpdateProfile = async (req, res) => {
    const { displayName, imageUrl, image_url } = req.body || {};
    const hasImageUpdate = imageUrl !== undefined || image_url !== undefined;
    const resolvedAvatar = hasImageUpdate
      ? await resolveAssetUrlForStorage(imageUrl !== undefined ? imageUrl : image_url, {
          companyId: req.company?.id || req.user.id,
          folder: 'avatars',
        })
      : { url: undefined };
    const targetImageUrl = resolvedAvatar.url;

    if (!displayName && !hasImageUpdate) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'At least displayName or imageUrl must be provided.' }
      });
    }

    try {
      const result = await db.query(
        `UPDATE users
         SET display_name = CASE WHEN $1::boolean THEN $2 ELSE display_name END,
             image_url = CASE WHEN $3::boolean THEN $4 ELSE image_url END,
             updated_at = now()
         WHERE id = $5
         RETURNING id, email_normalized, display_name, image_url, status;`,
        [
          Boolean(displayName && displayName.trim().length >= 2),
          displayName ? displayName.trim() : null,
          hasImageUpdate,
          targetImageUrl || null,
          req.user.id
        ]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found.' } });
      }

      const updatedUser = result.rows[0];

      return res.status(200).json({
        data: {
          id: updatedUser.id,
          email: updatedUser.email_normalized,
          displayName: updatedUser.display_name,
          imageUrl: updatedUser.image_url,
          status: updatedUser.status
        }
      });
    } catch (err) {
      console.error('[MeRoute] Update profile error:', err);
      return res.status(500).json({
        error: { code: 'UPDATE_FAILED', message: 'Failed to update user profile.' }
      });
    }
  };

  router.patch('/', authenticate, handleUpdateProfile);
  router.patch('/profile', authenticate, handleUpdateProfile);

  // GET /api/v1/me/delete-preview - Summary of data loss before permanent account deletion
  router.get('/delete-preview', authenticate, async (req, res) => {
    try {
      const userId = req.user.id;
      const membershipsRes = await db.query(
        `SELECT c.id, c.display_name, c.legal_name,
                (SELECT COUNT(*)::int FROM company_memberships cm2
                 WHERE cm2.company_id = c.id AND cm2.user_id <> $1 AND cm2.status = 'ACTIVE') AS other_members_count
         FROM company_memberships cm
         JOIN companies c ON c.id = cm.company_id
         WHERE cm.user_id = $1 AND cm.status = 'ACTIVE';`,
        [userId]
      );

      const companiesToDelete = membershipsRes.rows.filter((r) => Number(r.other_members_count) === 0);
      const sharedCompanies = membershipsRes.rows.filter((r) => Number(r.other_members_count) > 0);
      const deleteIds = companiesToDelete.map((c) => c.id);

      const counts = {
        invoicesCount: 0,
        customersCount: 0,
        productsCount: 0,
        paymentsCount: 0,
        ordersCount: 0,
        expensesCount: 0,
        templatesCount: 0,
      };

      if (deleteIds.length > 0) {
        const countQueries = [
          ['invoicesCount', `SELECT COUNT(*)::int AS cnt FROM invoices WHERE company_id = ANY($1::uuid[])`],
          ['customersCount', `SELECT COUNT(*)::int AS cnt FROM customers WHERE company_id = ANY($1::uuid[])`],
          ['productsCount', `SELECT COUNT(*)::int AS cnt FROM products WHERE company_id = ANY($1::uuid[])`],
          ['paymentsCount', `SELECT COUNT(*)::int AS cnt FROM payments WHERE company_id = ANY($1::uuid[])`],
          ['ordersCount', `SELECT COUNT(*)::int AS cnt FROM orders WHERE company_id = ANY($1::uuid[])`],
          ['expensesCount', `SELECT COUNT(*)::int AS cnt FROM expenses WHERE company_id = ANY($1::uuid[])`],
          ['templatesCount', `SELECT COUNT(*)::int AS cnt FROM document_templates WHERE company_id = ANY($1::uuid[])`],
        ];
        for (const [key, sql] of countQueries) {
          try {
            const q = await db.query(sql, [deleteIds]);
            counts[key] = Number(q.rows[0]?.cnt || 0);
          } catch {
            counts[key] = 0;
          }
        }
      }

      return res.status(200).json({
        data: {
          email: req.user.email,
          displayName: req.user.displayName,
          companiesToDelete: companiesToDelete.map((c) => ({ id: c.id, name: c.display_name || c.legal_name })),
          sharedCompanies: sharedCompanies.map((c) => ({ id: c.id, name: c.display_name || c.legal_name })),
          ...counts,
        },
      });
    } catch (err) {
      console.error('[MeRoute] Delete preview error:', err);
      return res.status(500).json({
        error: { code: 'DELETE_PREVIEW_ERROR', message: 'Failed to load account deletion summary.' },
      });
    }
  });

  // DELETE /api/v1/me - Permanently delete user account and sole-owned organization data
  router.delete('/', authenticate, async (req, res) => {
    const confirmText = String(req.body?.confirmText || '').trim().toUpperCase();
    if (confirmText !== 'DELETE') {
      return res.status(400).json({
        error: { code: 'CONFIRMATION_REQUIRED', message: 'Please type DELETE to confirm permanent account deletion.' },
      });
    }

    const userId = req.user.id;
    try {
      const membershipsRes = await db.query(
        `SELECT cm.company_id,
                (SELECT COUNT(*)::int FROM company_memberships cm2
                 WHERE cm2.company_id = cm.company_id AND cm2.user_id <> $1 AND cm2.status = 'ACTIVE') AS other_members_count
         FROM company_memberships cm
         WHERE cm.user_id = $1;`,
        [userId]
      );

      const soleCompanyIds = membershipsRes.rows
        .filter((r) => Number(r.other_members_count) === 0)
        .map((r) => r.company_id);

      await db.query('BEGIN');
      try {
        await db.query(`DELETE FROM sessions WHERE user_id = $1;`, [userId]);
        await db.query(`DELETE FROM password_reset_tokens WHERE user_id = $1;`, [userId]).catch(() => {});
        await db.query(`DELETE FROM company_memberships WHERE user_id = $1;`, [userId]);
        if (soleCompanyIds.length > 0) {
          await db.query(`DELETE FROM companies WHERE id = ANY($1::uuid[]);`, [soleCompanyIds]);
        }
        await db.query(`DELETE FROM users WHERE id = $1;`, [userId]);
        await db.query('COMMIT');
      } catch (txErr) {
        await db.query('ROLLBACK').catch(() => {});
        throw txErr;
      }

      return res.status(200).json({
        data: {
          deleted: true,
          email: req.user.email,
          deletedCompaniesCount: soleCompanyIds.length,
        },
      });
    } catch (err) {
      console.error('[MeRoute] Account delete error:', err);
      return res.status(500).json({
        error: { code: 'ACCOUNT_DELETE_FAILED', message: 'Failed to permanently delete account.' },
      });
    }
  });

  return router;
}
