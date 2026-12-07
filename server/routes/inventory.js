import express from 'express';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';
import { buildRecordLookup } from '../services/idAllocator.js';

export function createInventoryRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/inventory/summary - Current on-hand stock and valuation per product
  router.get('/summary', async (req, res) => {
    try {
      const companyId = req.company.id;

      const result = await db.query(`
        SELECT 
          COALESCE(p.public_id, p.id) AS product_id,
          p.name AS product_name,
          p.sku,
          COALESCE(pp.unit_rate, pp.per_kg_rate, 0.00) AS unit_price,
          COALESCE(pp.unit_label, p.measurement_type) AS unit_of_measure,
          COALESCE(SUM(
            CASE 
              WHEN sm.movement_type IN ('OPENING_STOCK', 'PURCHASE_RECEIPT', 'RETURN') THEN sm.quantity
              WHEN sm.movement_type = 'SALES_ISSUE' THEN -ABS(sm.quantity)
              WHEN sm.movement_type = 'ADJUSTMENT' THEN sm.quantity
              ELSE sm.quantity
            END
          ), 0) AS current_stock,
          COALESCE(MAX(sm.created_at), p.created_at) AS last_movement_at,
          COUNT(sm.id) AS movement_count
        FROM products p
        LEFT JOIN product_pricing_profiles pp ON p.id = pp.product_id
        LEFT JOIN stock_movements sm ON p.id = sm.product_id AND sm.company_id = p.company_id AND sm.deleted_at IS NULL
        WHERE p.company_id = $1 AND p.deleted_at IS NULL AND p.sale_status != 'ARCHIVED'
        GROUP BY p.id, p.public_id, p.name, p.sku, pp.unit_rate, pp.per_kg_rate, pp.unit_label, p.measurement_type, p.created_at
        ORDER BY p.name ASC;
      `, [companyId]);

      // Calculate totals
      let totalStockUnits = 0;
      let totalStockValuation = 0;
      let lowStockCount = 0;

      const productsWithValuation = result.rows.map((row) => {
        const stock = parseFloat(row.current_stock);
        const unitPrice = parseFloat(row.unit_price || 0);
        const valuation = stock * unitPrice;

        totalStockUnits += stock;
        totalStockValuation += valuation;
        if (stock <= 10) lowStockCount++;

        return {
          ...row,
          current_stock: stock,
          valuation,
          is_low_stock: stock <= 10,
        };
      });

      return res.status(200).json({
        data: {
          items: productsWithValuation,
          summary: {
            totalProducts: productsWithValuation.length,
            totalStockUnits,
            totalStockValuation,
            lowStockCount,
          }
        }
      });
    } catch (err) {
      console.error('[InventoryRoute] Error fetching inventory summary:', err);
      return res.status(500).json({ error: { code: 'INVENTORY_SUMMARY_ERROR', message: 'Failed to fetch inventory summary.' } });
    }
  });

  // 2. GET /api/v1/inventory/movements - Traceable stock ledger
  router.get('/movements', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { productId, movementType, search, limit = 50, offset = 0 } = req.query;

      let query = `
        SELECT sm.*,
               COALESCE(p.public_id, sm.product_id) AS product_id,
               p.sku,
               p.measurement_type AS unit_of_measure
        FROM stock_movements sm
        LEFT JOIN products p ON sm.product_id = p.id
        WHERE sm.company_id = $1 AND sm.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (productId && productId !== 'ALL') {
        const prodLookup = buildRecordLookup(String(productId), 'p', pIdx);
        if (!prodLookup.isValid) {
          return res.status(prodLookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: prodLookup.error } });
        }
        query += ` AND ${prodLookup.clause}`;
        params.push(prodLookup.param);
        pIdx++;
      }

      if (movementType && movementType !== 'ALL') {
        query += ` AND sm.movement_type = $${pIdx++}`;
        params.push(movementType);
      }

      if (search && search.trim()) {
        query += ` AND (sm.movement_number ILIKE $${pIdx} OR sm.product_name ILIKE $${pIdx} OR sm.notes ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY sm.created_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++};`;
      params.push(parseInt(limit), parseInt(offset));

      const result = await db.query(query, params);
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[InventoryRoute] Error listing movements:', err);
      return res.status(500).json({ error: { code: 'MOVEMENTS_FETCH_ERROR', message: 'Failed to fetch stock movements.' } });
    }
  });

  // 3. POST /api/v1/inventory/movements - Record traceable stock movement / adjustment
  router.post('/movements', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;

      const {
        productId,
        productName,
        movementType = 'ADJUSTMENT',
        quantity,
        unitCost = 0.00,
        referenceType = 'MANUAL_ADJUSTMENT',
        referenceId = null,
        notes = '',
      } = req.body;

      if (!productId) {
        return res.status(400).json({ error: { code: 'PRODUCT_REQUIRED', message: 'Product ID is required.' } });
      }

      if (quantity === undefined || quantity === null || parseFloat(quantity) === 0) {
        return res.status(400).json({ error: { code: 'INVALID_QUANTITY', message: 'A non-zero quantity is required.' } });
      }

      // Verify product belongs to company across UUID PK, public_id UUIDv7, or org_record_id
      const prodLookup = buildRecordLookup(String(productId), '', 2);
      if (!prodLookup.isValid) {
        return res.status(prodLookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: prodLookup.error } });
      }
      const prodRes = await db.query(
        `SELECT id, public_id, name FROM products WHERE company_id = $1 AND ${prodLookup.clause};`,
        [companyId, prodLookup.param]
      );
      if (prodRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' } });
      }
      const prod = prodRes.rows[0];

      const qty = parseFloat(quantity);
      const cost = parseFloat(unitCost || 0);

      // Generate sequence number
      const countRes = await db.query(`SELECT COUNT(*) FROM stock_movements WHERE company_id = $1;`, [companyId]);
      const nextNum = parseInt(countRes.rows[0].count) + 1;
      const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const movementNumber = `STK-${todayStr}-${String(nextNum).padStart(4, '0')}`;

      const insertRes = await db.query(
        `INSERT INTO stock_movements (
          company_id, movement_number, product_id, product_name, movement_type,
          quantity, unit_cost, reference_type, reference_id, notes, created_by_user_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *;`,
        [
          companyId,
          movementNumber,
          prod.id,
          productName || prod.name,
          movementType,
          qty,
          cost,
          referenceType,
          referenceId,
          notes,
          userId,
        ]
      );
      const createdMovement = insertRes.rows[0];

      // Audit Event
      await db.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, target_type, target_id, details)
         VALUES ($1, $2, 'stock.moved', 'product', $3, $4);`,
        [
          companyId,
          userId,
          prod.id,
          JSON.stringify({
            movementNumber,
            productName: prod.name,
            movementType,
            quantity: qty,
          })
        ]
      );

      return res.status(201).json({
        data: {
          ...createdMovement,
          product_id: prod.public_id || createdMovement.product_id,
        },
      });
    } catch (err) {
      console.error('[InventoryRoute] Error recording movement:', err);
      return res.status(500).json({ error: { code: 'STOCK_MOVEMENT_ERROR', message: err.message || 'Failed to record stock movement.' } });
    }
  });

  // 4. POST /api/v1/inventory/movements/bulk-delete & DELETE /api/v1/inventory/movements/:id - Soft delete to Recycle Bin
  router.post('/movements/bulk-delete', async (req, res) => {
    try {
      const ids = req.body?.movementIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'stock_movements',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
        hasThreeLevelId: false,
        hasUpdatedAt: false,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'STOCK_BULK_DELETE_ERROR', message: 'Failed to delete stock movements.' } });
    }
  });

  router.delete('/movements/:id', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const delRes = await db.query(
        `UPDATE stock_movements
            SET deleted_at = now(), deleted_by_user_id = $3
          WHERE company_id = $1 AND id = $2 AND deleted_at IS NULL
          RETURNING id, movement_number;`,
        [companyId, id, req.user?.id || null]
      );

      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Stock movement not found.' } });
      }

      return res.status(200).json({
        data: { message: `Stock movement '${delRes.rows[0].movement_number}' moved to Recycle Bin.` }
      });
    } catch (err) {
      console.error('[InventoryRoute] Error deleting movement:', err);
      return res.status(500).json({ error: { code: 'STOCK_DELETE_ERROR', message: err.message || 'Failed to delete movement.' } });
    }
  });

  return router;
}
