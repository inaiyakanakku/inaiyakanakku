import express from 'express';

export function createSavedViewsRouter(db, authenticate) {
  const router = express.Router();

  router.use(authenticate);

  function isUserAdmin(req) {
    if (req.isOwner) return true;
    const roles = (req.roles || []).map(r => String(r).toLowerCase());
    return (
      roles.some(r => ['owner', 'admin', 'administrator'].includes(r)) ||
      (req.permissions && req.permissions.has('roles:manage'))
    );
  }

  function userCanAccessView(row, req) {
    const isAdmin = isUserAdmin(req);
    const visibility = (row.visibility || 'PUBLIC').toUpperCase();

    if (visibility === 'PUBLIC') {
      return true;
    }

    if (visibility === 'ADMIN_ONLY') {
      return isAdmin;
    }

    if (visibility === 'SPECIFIC_ROLES') {
      if (isAdmin) return true;
      const allowedRoles = Array.isArray(row.allowed_roles)
        ? row.allowed_roles.map(r => String(r).toLowerCase())
        : [];
      const userRoles = (req.roles || []).map(r => String(r).toLowerCase());
      return userRoles.some(r => allowedRoles.includes(r));
    }

    if (visibility === 'PRIVATE') {
      if (isAdmin) return true;
      return row.created_by && req.user && String(row.created_by) === String(req.user.id);
    }

    return true;
  }

  // 1. GET /api/v1/saved-views - List views for company, filtered by entity_type and RBAC permissions
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { entityType } = req.query;

      let query = `
        SELECT id, company_id, entity_type, name, description, criteria,
               visible_columns, sort_field, sort_direction, visibility,
               allowed_roles, is_default, created_by, created_at, updated_at
        FROM saved_views
        WHERE company_id = $1
      `;
      const params = [companyId];

      if (entityType) {
        query += ` AND entity_type = $2`;
        params.push(String(entityType).toUpperCase());
      }

      query += ` ORDER BY is_default DESC, name ASC;`;

      const result = await db.query(query, params);
      const accessibleViews = result.rows.filter(row => userCanAccessView(row, req));

      return res.status(200).json({
        success: true,
        data: accessibleViews,
        meta: {
          total: accessibleViews.length,
          isAdmin: isUserAdmin(req),
        },
      });
    } catch (err) {
      console.error('[SavedViews] Fetch error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'FETCH_VIEWS_ERROR', message: err.message },
      });
    }
  });

  // 2. GET /api/v1/saved-views/:id - Retrieve single view with RBAC check
  router.get('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const result = await db.query(
        `SELECT * FROM saved_views WHERE id = $1 AND company_id = $2;`,
        [id, companyId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'View not found.' },
        });
      }

      const view = result.rows[0];
      if (!userCanAccessView(view, req)) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN_ADMIN_ONLY',
            message: 'You do not have permission to access this view. Restricted to Administrator access alone.',
          },
        });
      }

      return res.status(200).json({ success: true, data: view });
    } catch (err) {
      console.error('[SavedViews] Get by id error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'GET_VIEW_ERROR', message: err.message },
      });
    }
  });

  // 3. POST /api/v1/saved-views - Create a new saved view
  router.post('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const isAdmin = isUserAdmin(req);

      const {
        entityType,
        name,
        description = '',
        criteria = { match: 'AND', conditions: [] },
        visibleColumns = null,
        sortField = null,
        sortDirection = 'desc',
        visibility = 'PUBLIC',
        allowedRoles = [],
        isDefault = false,
      } = req.body;

      if (!entityType || !name || !String(name).trim()) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'entityType and name are required.' },
        });
      }

      const normalizedVisibility = String(visibility).toUpperCase();
      const validVisibilities = ['PUBLIC', 'ADMIN_ONLY', 'SPECIFIC_ROLES', 'PRIVATE'];
      if (!validVisibilities.includes(normalizedVisibility)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_VISIBILITY',
            message: `Visibility must be one of: ${validVisibilities.join(', ')}`,
          },
        });
      }

      // Restrict ADMIN_ONLY visibility to admin users only
      if (normalizedVisibility === 'ADMIN_ONLY' && !isAdmin) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN_ADMIN_ONLY',
            message: 'Only administrators can create or publish Admin-Only views.',
          },
        });
      }

      const upperEntity = String(entityType).toUpperCase();

      // If set as default by admin, clear previous default
      if (isDefault && isAdmin) {
        await db.query(
          `UPDATE saved_views SET is_default = false WHERE company_id = $1 AND entity_type = $2;`,
          [companyId, upperEntity]
        );
      }

      const insertResult = await db.query(
        `INSERT INTO saved_views (
          company_id, entity_type, name, description, criteria,
          visible_columns, sort_field, sort_direction, visibility,
          allowed_roles, is_default, created_by
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12
        ) RETURNING *;`,
        [
          companyId,
          upperEntity,
          String(name).trim(),
          description,
          JSON.stringify(criteria || { match: 'AND', conditions: [] }),
          visibleColumns ? JSON.stringify(visibleColumns) : null,
          sortField,
          sortDirection,
          normalizedVisibility,
          JSON.stringify(allowedRoles || []),
          Boolean(isDefault && isAdmin),
          userId,
        ]
      );

      return res.status(201).json({
        success: true,
        data: insertResult.rows[0],
      });
    } catch (err) {
      console.error('[SavedViews] Create error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'CREATE_VIEW_ERROR', message: err.message },
      });
    }
  });

  // 4. PUT /api/v1/saved-views/:id - Update existing saved view
  router.put('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const isAdmin = isUserAdmin(req);
      const { id } = req.params;

      const existing = await db.query(
        `SELECT * FROM saved_views WHERE id = $1 AND company_id = $2;`,
        [id, companyId]
      );

      if (existing.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'View not found.' },
        });
      }

      const currentView = existing.rows[0];

      // Ownership and admin access checks
      const isCreator = currentView.created_by && String(currentView.created_by) === String(userId);
      if (!isAdmin && !isCreator) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'You do not have permission to modify this view.',
          },
        });
      }

      const {
        name,
        description,
        criteria,
        visibleColumns,
        sortField,
        sortDirection,
        visibility,
        allowedRoles,
        isDefault,
      } = req.body;

      let newVisibility = currentView.visibility;
      if (visibility !== undefined) {
        const norm = String(visibility).toUpperCase();
        if (norm === 'ADMIN_ONLY' && !isAdmin) {
          return res.status(403).json({
            success: false,
            error: {
              code: 'FORBIDDEN_ADMIN_ONLY',
              message: 'Only administrators can set a view to Admin-Only.',
            },
          });
        }
        newVisibility = norm;
      }

      // If current view was ADMIN_ONLY and non-admin attempts to edit
      if (currentView.visibility === 'ADMIN_ONLY' && !isAdmin) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN_ADMIN_ONLY',
            message: 'Only administrators can modify Admin-Only views.',
          },
        });
      }

      const updatedName = name !== undefined ? String(name).trim() : currentView.name;
      const updatedDesc = description !== undefined ? description : currentView.description;
      const updatedCriteria = criteria !== undefined ? criteria : currentView.criteria;
      const updatedVisibleCols = visibleColumns !== undefined ? visibleColumns : currentView.visible_columns;
      const updatedSortField = sortField !== undefined ? sortField : currentView.sort_field;
      const updatedSortDir = sortDirection !== undefined ? sortDirection : currentView.sort_direction;
      const updatedAllowedRoles = allowedRoles !== undefined ? allowedRoles : currentView.allowed_roles;
      const updatedIsDefault = Boolean(isDefault !== undefined ? isDefault : currentView.is_default);

      if (updatedIsDefault && isAdmin && !currentView.is_default) {
        await db.query(
          `UPDATE saved_views SET is_default = false WHERE company_id = $1 AND entity_type = $2;`,
          [companyId, currentView.entity_type]
        );
      }

      const updateResult = await db.query(
        `UPDATE saved_views
         SET name = $1,
             description = $2,
             criteria = $3,
             visible_columns = $4,
             sort_field = $5,
             sort_direction = $6,
             visibility = $7,
             allowed_roles = $8,
             is_default = $9,
             updated_at = now()
         WHERE id = $10 AND company_id = $11
         RETURNING *;`,
        [
          updatedName,
          updatedDesc,
          JSON.stringify(updatedCriteria),
          updatedVisibleCols ? JSON.stringify(updatedVisibleCols) : null,
          updatedSortField,
          updatedSortDir,
          newVisibility,
          JSON.stringify(updatedAllowedRoles),
          isAdmin ? updatedIsDefault : currentView.is_default,
          id,
          companyId,
        ]
      );

      return res.status(200).json({
        success: true,
        data: updateResult.rows[0],
      });
    } catch (err) {
      console.error('[SavedViews] Update error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_VIEW_ERROR', message: err.message },
      });
    }
  });

  // 5. DELETE /api/v1/saved-views/:id - Delete saved view
  router.delete('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const isAdmin = isUserAdmin(req);
      const { id } = req.params;

      const existing = await db.query(
        `SELECT * FROM saved_views WHERE id = $1 AND company_id = $2;`,
        [id, companyId]
      );

      if (existing.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'View not found.' },
        });
      }

      const currentView = existing.rows[0];

      // Cannot delete system seed default views if created_by is null
      if (currentView.is_default && currentView.created_by === null) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'SYSTEM_VIEW_PROTECTED',
            message: 'Default system views cannot be deleted.',
          },
        });
      }

      const isCreator = currentView.created_by && String(currentView.created_by) === String(userId);
      if (!isAdmin && !isCreator) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'You do not have permission to delete this view.',
          },
        });
      }

      await db.query(`DELETE FROM saved_views WHERE id = $1 AND company_id = $2;`, [id, companyId]);

      return res.status(200).json({
        success: true,
        message: 'View deleted successfully.',
      });
    } catch (err) {
      console.error('[SavedViews] Delete error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'DELETE_VIEW_ERROR', message: err.message },
      });
    }
  });

  return router;
}
