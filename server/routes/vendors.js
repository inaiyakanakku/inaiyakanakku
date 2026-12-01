import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';

export function createVendorsRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/vendors
  router.get('/', authenticate, requirePermission('vendors:view'), async (req, res) => {
    const { search, status = 'ACTIVE', limit = 50, offset = 0 } = req.query;
    const companyId = req.company.id;

    try {
      let query = `SELECT * FROM vendors WHERE company_id = $1 AND deleted_at IS NULL AND status != 'ARCHIVED'`;
      const params = [companyId];
      let paramIndex = 2;

      if (status && status !== 'ALL' && status !== 'ARCHIVED') {
        query += ` AND status = $${paramIndex++}`;
        params.push(status);
      }

      if (search) {
        query += ` AND (lower(display_name) LIKE $${paramIndex} OR phone LIKE $${paramIndex} OR vendor_code LIKE $${paramIndex})`;
        params.push(`%${search.trim().toLowerCase()}%`);
        paramIndex++;
      }

      query += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++};`;
      params.push(parseInt(limit, 10), parseInt(offset, 10));

      const result = await db.query(query, params);
      const countRes = await db.query(`SELECT COUNT(*) AS total FROM vendors WHERE company_id = $1 AND deleted_at IS NULL AND status != 'ARCHIVED';`, [companyId]);

      return res.status(200).json({
        data: serializeRecord(result.rows),
        pagination: {
          total: parseInt(countRes.rows[0].total, 10),
          limit: parseInt(limit, 10),
          offset: parseInt(offset, 10),
        },
      });
    } catch (err) {
      console.error('[VendorsRoute] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list vendors.' } });
    }
  });

  // GET /api/v1/vendors/:id
  const handleGetVendor = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT * FROM vendors WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [req.company.id, lookup.param]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'FETCH_ERROR' } });
    }
  };

  router.get('/:id', authenticate, requirePermission('vendors:view'), handleGetVendor);
  router.get('/:id/edit', authenticate, requirePermission('vendors:view'), handleGetVendor);

  // POST /api/v1/vendors
  const handleCreateVendor = async (req, res) => {
    const {
      displayName,
      legalName,
      vendorCode,
      contactPerson,
      phone,
      email,
      address,
      gstin,
      paymentTerms = 'Net 30',
      notes,
    } = req.body || {};

    if (!displayName || displayName.trim().length < 2) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Vendor display name must be at least 2 characters.' },
      });
    }

    const companyId = req.company.id;

    try {
      const publicId = generatePublicId();
      const orgRecordId = await allocateOrgRecordId(companyId, 'vendors', db);

      const result = await db.query(
        `INSERT INTO vendors (
          company_id, vendor_code, display_name, legal_name, contact_person, phone, email,
          address, gstin, payment_terms, notes, created_by, updated_at,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now(), $13, $14)
        RETURNING *;`,
        [
          companyId,
          vendorCode ? vendorCode.trim() : null,
          displayName.trim(),
          legalName ? legalName.trim() : null,
          contactPerson ? contactPerson.trim() : null,
          phone ? phone.trim() : null,
          email ? email.trim().toLowerCase() : null,
          address || null,
          gstin ? gstin.trim().toUpperCase() : null,
          paymentTerms,
          notes || null,
          req.user.id,
          publicId,
          orgRecordId,
        ]
      );

      const vendor = result.rows[0];

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'VENDOR_CREATE',
        targetType: 'vendor',
        targetId: vendor.id,
        details: { displayName: vendor.display_name },
        ipAddress: req.ip,
      });

      return res.status(201).json({ data: serializeRecord(vendor) });
    } catch (err) {
      if (err.message && err.message.includes('unique')) {
        return res.status(409).json({ error: { code: 'DUPLICATE_CODE', message: 'Vendor code already exists.' } });
      }
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create vendor.' } });
    }
  };

  router.post('/', authenticate, requirePermission('vendors:manage'), handleCreateVendor);
  router.post('/create', authenticate, requirePermission('vendors:manage'), handleCreateVendor);

  // PATCH /api/v1/vendors/:id
  const handleUpdateVendor = async (req, res) => {
    const {
      displayName,
      legalName,
      vendorCode,
      contactPerson,
      phone,
      email,
      address,
      gstin,
      paymentTerms,
      notes,
    } = req.body || {};

    try {
      const lookup = buildRecordLookup(req.params.id, 'vendors');
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE vendors
         SET display_name = COALESCE($1, display_name),
             legal_name = COALESCE($2, legal_name),
             vendor_code = COALESCE($3, vendor_code),
             contact_person = COALESCE($4, contact_person),
             phone = COALESCE($5, phone),
             email = COALESCE($6, email),
             address = COALESCE($7, address),
             gstin = COALESCE($8, gstin),
             payment_terms = COALESCE($9, payment_terms),
             notes = COALESCE($10, notes),
             updated_at = now()
         WHERE company_id = $11 AND ${lookup.clause}
         RETURNING *;`,
        [
          displayName ? displayName.trim() : null,
          legalName ? legalName.trim() : null,
          vendorCode ? vendorCode.trim() : null,
          contactPerson,
          phone,
          email,
          address,
          gstin ? gstin.trim().toUpperCase() : null,
          paymentTerms,
          notes,
          req.company.id,
          lookup.param,
        ]
      );

      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR' } });
    }
  };

  router.patch('/:id', authenticate, requirePermission('vendors:manage'), handleUpdateVendor);
  router.put('/:id', authenticate, requirePermission('vendors:manage'), handleUpdateVendor);
  router.post('/:id/edit', authenticate, requirePermission('vendors:manage'), handleUpdateVendor);
  router.patch('/:id/edit', authenticate, requirePermission('vendors:manage'), handleUpdateVendor);
  router.put('/:id/edit', authenticate, requirePermission('vendors:manage'), handleUpdateVendor);

  // DELETE /api/v1/vendors/:id (Soft delete to Recycle Bin)
  const handleDeleteVendor = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_ID', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE vendors
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
          WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
          RETURNING id, public_id, display_name;`,
        [req.company.id, lookup.param, req.user?.id || null]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Vendor not found.' }
        });
      }

      return res.status(200).json({
        data: { message: `Vendor '${result.rows[0].display_name}' moved to Recycle Bin.` }
      });
    } catch (err) {
      return res.status(500).json({
        error: { code: 'DELETE_ERROR', message: 'Failed to delete vendor.' }
      });
    }
  };

  router.post('/bulk-delete', authenticate, requirePermission('vendors:manage'), async (req, res) => {
    try {
      const ids = req.body?.vendorIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'vendors',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'BULK_DELETE_ERROR', message: 'Failed to delete selected vendors.' } });
    }
  });

  router.delete('/:id', authenticate, requirePermission('vendors:manage'), handleDeleteVendor);
  router.delete('/:id/delete', authenticate, requirePermission('vendors:manage'), handleDeleteVendor);
  router.post('/:id/delete', authenticate, requirePermission('vendors:manage'), handleDeleteVendor);

  return router;
}
