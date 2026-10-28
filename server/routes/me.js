import express from 'express';
import { recordAudit } from '../middleware/audit.js';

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
    const targetImageUrl = imageUrl !== undefined ? imageUrl : image_url;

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

  return router;
}
