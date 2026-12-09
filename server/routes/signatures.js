import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { resolveAssetUrlForStorage, deleteManagedR2Asset } from '../services/objectStorage.js';

export function createSignaturesRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/signatures - List signature assets
  router.get('/', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;

      const result = await db.query(
        `SELECT s.*, u.display_name as user_name
         FROM signature_assets s
         LEFT JOIN users u ON u.id = s.user_id
         WHERE s.company_id = $1
         ORDER BY s.is_default DESC, s.created_at DESC`,
        [companyId]
      );

      return res.status(200).json({ data: result.rows });
    } catch (err) {
      next(err);
    }
  });

  // 2. POST /api/v1/signatures - Create signature asset
  router.post('/', requirePermission('documents:sign'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;
      const {
        title,
        signerName,
        signerDesignation = 'Authorized Representative',
        imageData,
        isDefault = false,
      } = req.body;

      if (!title || !title.trim()) {
        return res.status(400).json({
          error: { code: 'VALIDATION_FAILED', message: 'Signature title is required.' },
        });
      }

      if (!signerName || !signerName.trim()) {
        return res.status(400).json({
          error: { code: 'VALIDATION_FAILED', message: 'Signer full name is required.' },
        });
      }

      if (!imageData || !imageData.trim()) {
        return res.status(400).json({
          error: { code: 'VALIDATION_FAILED', message: 'Signature image data is required.' },
        });
      }

      if (isDefault) {
        await db.query(`UPDATE signature_assets SET is_default = false WHERE company_id = $1`, [companyId]);
      }

      const resolvedSigImg = await resolveAssetUrlForStorage(imageData.trim(), {
        companyId,
        folder: 'signatures',
      });

      const insRes = await db.query(
        `INSERT INTO signature_assets (
           company_id, user_id, title, signer_name, signer_designation, image_data, is_default
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          companyId,
          userId,
          title.trim(),
          signerName.trim(),
          signerDesignation.trim(),
          resolvedSigImg.url,
          isDefault,
        ]
      );

      return res.status(201).json({ data: insRes.rows[0] });
    } catch (err) {
      next(err);
    }
  });

  // 3. DELETE /api/v1/signatures/:id - Remove signature asset
  router.delete('/:id', requirePermission('documents:sign'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `DELETE FROM signature_assets WHERE id = $1 AND company_id = $2 RETURNING id, title, image_data`,
        [id, companyId]
      );
      if (delRes.rows[0]?.image_data) {
        deleteManagedR2Asset(delRes.rows[0].image_data).catch(() => {});
      }

      if (delRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Signature asset not found.' },
        });
      }

      return res.status(200).json({
        data: {
          id,
          message: `Signature asset "${delRes.rows[0].title}" removed.`,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 4. PATCH /api/v1/signatures/:id/default - Set signature as default
  router.patch('/:id/default', requirePermission('documents:sign'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      await db.query(`UPDATE signature_assets SET is_default = false WHERE company_id = $1`, [companyId]);
      const updateRes = await db.query(
        `UPDATE signature_assets SET is_default = true WHERE id = $1 AND company_id = $2 RETURNING *`,
        [id, companyId]
      );

      if (updateRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Signature asset not found.' },
        });
      }

      return res.status(200).json({ data: updateRes.rows[0] });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
