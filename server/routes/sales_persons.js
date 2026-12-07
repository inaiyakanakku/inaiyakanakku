import express from 'express';
import {
  allocateOrgRecordId,
  generatePublicId,
  buildRecordLookup,
  serializeRecord,
} from '../services/idAllocator.js';

export function createSalesPersonsRouter(db, authenticate) {
  const router = express.Router();

  router.use(authenticate);

  // 1. GET /api/v1/sales-persons - List sales persons for active company
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { activeOnly } = req.query;

      let query = `SELECT * FROM sales_persons WHERE company_id = $1`;
      const params = [companyId];

      if (activeOnly === 'true' || activeOnly === true) {
        query += ` AND is_active = true`;
      }

      query += ` ORDER BY is_default DESC, name ASC`;

      const result = await db.query(query, params);
      return res.status(200).json({ success: true, data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[SalesPersons] Fetch error:', err);
      return res.status(500).json({ success: false, error: { code: 'FETCH_ERROR', message: err.message } });
    }
  });

  // 2. POST /api/v1/sales-persons - Create sales person
  router.post('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        name,
        email = null,
        phone = null,
        code = null,
        commissionRate = 0.0,
        isActive = true,
        isDefault = false,
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Sales Person name is required.' },
        });
      }

      // If marked as default, clear existing defaults for this company
      if (isDefault) {
        await db.query(`UPDATE sales_persons SET is_default = false WHERE company_id = $1`, [companyId]);
      }

      const orgRecordId = await allocateOrgRecordId(companyId, 'sales_persons', db);
      const publicId = generatePublicId();

      const insertRes = await db.query(
        `INSERT INTO sales_persons (
          company_id, name, email, phone, code, commission_rate, is_active, is_default, created_at, updated_at,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now(), now(), $9, $10)
        RETURNING *;`,
        [companyId, name.trim(), email, phone, code, Number(commissionRate) || 0.0, Boolean(isActive), Boolean(isDefault), publicId, orgRecordId]
      );

      return res.status(201).json({
        success: true,
        data: serializeRecord(insertRes.rows[0]),
        message: 'Sales Person added successfully.',
      });
    } catch (err) {
      console.error('[SalesPersons] Create error:', err);
      return res.status(500).json({ success: false, error: { code: 'CREATE_ERROR', message: err.message } });
    }
  });

  // 3. PUT /api/v1/sales-persons/:id - Update sales person
  router.put('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        name,
        email,
        phone,
        code,
        commissionRate,
        isActive,
        isDefault,
      } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Sales Person name is required.' },
        });
      }

      const lookup = buildRecordLookup(req.params.id, '', 8);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ success: false, error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      // If marked as default, clear other defaults
      if (isDefault) {
        const clearLookup = buildRecordLookup(req.params.id, '', 2);
        await db.query(
          `UPDATE sales_persons SET is_default = false WHERE company_id = $1 AND NOT (${clearLookup.clause})`,
          [companyId, clearLookup.param]
        );
      }

      const updateRes = await db.query(
        `UPDATE sales_persons
         SET name = $1,
             email = $2,
             phone = $3,
             code = $4,
             commission_rate = $5,
             is_active = $6,
             is_default = $7,
             updated_at = now()
         WHERE ${lookup.clause} AND company_id = $9
         RETURNING *;`,
        [
          name.trim(),
          email,
          phone,
          code,
          Number(commissionRate) || 0.0,
          isActive !== undefined ? Boolean(isActive) : true,
          Boolean(isDefault),
          lookup.param,
          companyId,
        ]
      );

      if (updateRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Sales Person not found.' } });
      }

      return res.status(200).json({
        success: true,
        data: serializeRecord(updateRes.rows[0]),
        message: 'Sales Person updated successfully.',
      });
    } catch (err) {
      console.error('[SalesPersons] Update error:', err);
      return res.status(500).json({ success: false, error: { code: 'UPDATE_ERROR', message: err.message } });
    }
  });

  // 4. DELETE /api/v1/sales-persons/:id - Delete sales person
  router.delete('/:id', async (req, res) => {
    try {
      const companyId = req.company.id;

      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ success: false, error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const deleteRes = await db.query(
        `DELETE FROM sales_persons WHERE ${lookup.clause} AND company_id = $2 RETURNING id, name;`,
        [lookup.param, companyId]
      );

      if (deleteRes.rows.length === 0) {
        return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Sales Person not found.' } });
      }

      return res.status(200).json({
        success: true,
        data: deleteRes.rows[0],
        message: 'Sales Person deleted successfully.',
      });
    } catch (err) {
      console.error('[SalesPersons] Delete error:', err);
      return res.status(500).json({ success: false, error: { code: 'DELETE_ERROR', message: err.message } });
    }
  });

  return router;
}
