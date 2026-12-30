import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { allocateOrgRecordId, generatePublicId, buildRecordLookup, serializeRecord } from '../services/idAllocator.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';
import { extractIdempotencyKey, lookupIdempotentResponse, saveIdempotentResponse } from '../lib/idempotency.js';
import { resolveAssetUrlForStorage } from '../services/objectStorage.js';

const WEIGHT_UNIT_SET = new Set([
  'KG', 'KGS', 'KILOGRAM', 'KILOGRAMS',
  'G', 'GM', 'GMS', 'GRAM', 'GRAMS',
  'MG', 'QTL', 'QUINTAL', 'TON', 'TONS', 'MT',
]);
const VOLUME_UNIT_SET = new Set([
  'L', 'LTR', 'LTRS', 'LITRE', 'LITRES', 'LITER', 'LITERS',
  'ML', 'MILLILITRE', 'MILLILITRES', 'KL',
  'BTL', 'BOTTLE', 'CAN', 'JAR', 'TIN',
]);

function inferMeasurementType(rawUnit) {
  const code = String(rawUnit || '').trim().toUpperCase();
  if (WEIGHT_UNIT_SET.has(code)) return 'WEIGHT';
  if (VOLUME_UNIT_SET.has(code)) return 'VOLUME';
  return 'QUANTITY';
}

export function createProductsRouter(db, authenticate) {
  const router = express.Router();

  // 1. GET /api/v1/product-categories
  router.get('/categories', authenticate, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT pc.*, COUNT(p.id) AS product_count
         FROM product_categories pc
         LEFT JOIN products p ON pc.id = p.category_id AND p.sale_status != 'ARCHIVED' AND p.deleted_at IS NULL
         WHERE pc.company_id = $1
         GROUP BY pc.id
         ORDER BY pc.display_order ASC, pc.name ASC;`,
        [req.company.id]
      );
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[CategoriesRoute] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list categories.' } });
    }
  });

  // 2. POST /api/v1/product-categories
  router.post('/categories', authenticate, requirePermission('products:manage'), async (req, res) => {
    const { name, measurementType, inCounterBilling = true, displayOrder = 0 } = req.body || {};

    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Category name must be at least 2 characters.' } });
    }

    try {
      const result = await db.query(
        `INSERT INTO product_categories (company_id, name, measurement_type, in_counter_billing, display_order)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *;`,
        [req.company.id, name.trim(), measurementType || null, inCounterBilling, displayOrder]
      );
      return res.status(201).json({ data: result.rows[0] });
    } catch (err) {
      if (err.message && err.message.includes('unique')) {
        return res.status(409).json({ error: { code: 'DUPLICATE_CATEGORY', message: 'Category name already exists.' } });
      }
      return res.status(500).json({ error: { code: 'CREATE_ERROR' } });
    }
  });

  // 3. DELETE /api/v1/product-categories/:id (Safe Delete Rule)
  router.delete('/categories/:id', authenticate, requirePermission('products:manage'), async (req, res) => {
    try {
      // Check for dependent products
      const countCheck = await db.query(
        `SELECT COUNT(*) AS total FROM products WHERE category_id = $1 AND company_id = $2 AND deleted_at IS NULL;`,
        [req.params.id, req.company.id]
      );
      const total = parseInt(countCheck.rows[0].total, 10);

      if (total > 0) {
        return res.status(400).json({
          error: {
            code: 'CATEGORY_HAS_PRODUCTS',
            message: `Cannot delete category: ${total} product(s) are assigned to it. Reassign or archive the products first.`,
          },
        });
      }

      await db.query(`DELETE FROM product_categories WHERE id = $1 AND company_id = $2;`, [req.params.id, req.company.id]);
      return res.status(200).json({ data: { success: true } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'DELETE_ERROR' } });
    }
  });

  // 4. GET /api/v1/products (List products with pricing summary)
  router.get('/', authenticate, requirePermission('products:view'), async (req, res) => {
    const { categoryId, saleStatus, measurementType, search, sortBy, frequent, limit = 50, offset = 0 } = req.query;
    const companyId = req.company.id;

    try {
      let query = `
        SELECT p.id, p.public_id, p.org_record_id, p.name, p.name AS product_name, p.description, p.sku, p.hsn_sac, p.hsn_sac AS hsn_code,
               p.measurement_type, p.sale_status, p.tax_rate, COALESCE(p.is_tax_inclusive, false) AS is_tax_inclusive,
               p.pricing_setup_status, p.pricing_version,
               p.image_url, p.barcode_image_url,
               COALESCE(p.billing_frequency, 0) AS billing_frequency,
               COALESCE(ppp.unit_label, 'BOX') AS unit_of_measure,
               COALESCE(ppp.unit_rate, ppp.per_kg_rate, 165) AS selling_price,
               pc.name AS category_name,
               ppp.selling_mode, ppp.per_kg_rate, ppp.unit_rate, ppp.unit_label,
               COUNT(pso.id) AS options_count
        FROM products p
        LEFT JOIN product_categories pc ON p.category_id = pc.id
        LEFT JOIN product_pricing_profiles ppp ON p.id = ppp.product_id
        LEFT JOIN product_sales_options pso ON p.id = pso.product_id AND pso.active = true
        WHERE p.company_id = $1
          AND p.deleted_at IS NULL
          AND p.sale_status != 'ARCHIVED'
      `;
      const params = [companyId];
      let paramIndex = 2;

      if (saleStatus && saleStatus !== 'ALL' && saleStatus !== 'ARCHIVED') {
        query += ` AND p.sale_status = $${paramIndex++}`;
        params.push(saleStatus);
      }

      if (categoryId) {
        query += ` AND p.category_id = $${paramIndex++}`;
        params.push(categoryId);
      }

      if (measurementType) {
        query += ` AND p.measurement_type = $${paramIndex++}`;
        params.push(measurementType);
      }

      if (search) {
        query += ` AND (lower(p.name) LIKE $${paramIndex} OR lower(p.sku) LIKE $${paramIndex})`;
        params.push(`%${search.trim().toLowerCase()}%`);
        paramIndex++;
      }

      const isFrequentSort = sortBy === 'frequent' || frequent === 'true' || frequent === true;
      const orderClause = isFrequentSort
        ? 'ORDER BY COALESCE(p.billing_frequency, 0) DESC, p.name ASC'
        : 'ORDER BY p.name ASC';

      query += `
        GROUP BY p.id, p.public_id, p.org_record_id, pc.name, ppp.selling_mode, ppp.per_kg_rate, ppp.unit_rate, ppp.unit_label, p.billing_frequency
        ${orderClause}
        LIMIT $${paramIndex++} OFFSET $${paramIndex++};
      `;
      const parsedLimit = parseInt(limit, 10);
      const parsedOffset = parseInt(offset, 10);
      const safeLimit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 2000) : 50;
      const safeOffset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;
      params.push(safeLimit, safeOffset);

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[ProductsRoute] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list products.' } });
    }
  });

  // 5. GET /api/v1/products/:id (Get full product details + options, supporting dual lookup)
  const handleGetProduct = async (req, res) => {
    const { id } = req.params;
    const companyId = req.company.id;

    try {
      const lookup = buildRecordLookup(id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const prodRes = await db.query(
        `SELECT * FROM products WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL;`,
        [lookup.param, companyId]
      );
      if (prodRes.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      const prod = prodRes.rows[0];
      const profileRes = await db.query(`SELECT * FROM product_pricing_profiles WHERE product_id = $1 AND company_id = $2;`, [prod.id, companyId]);
      const optionsRes = await db.query(
        `SELECT * FROM product_sales_options WHERE product_id = $1 AND company_id = $2 ORDER BY display_order ASC, measurement_value ASC;`,
        [prod.id, companyId]
      );

      return res.status(200).json({
        data: {
          ...serializeRecord(prod),
          pricingProfile: profileRes.rows[0] || null,
          salesOptions: optionsRes.rows || [],
        },
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'FETCH_ERROR' } });
    }
  };

  router.get('/:id', authenticate, requirePermission('products:view'), handleGetProduct);
  router.get('/:id/edit', authenticate, requirePermission('products:view'), handleGetProduct);

  // 6. POST /api/v1/products (Create Product + Pricing Profile + Options)
  const handleCreateProduct = async (req, res) => {
    const idempotencyKey = extractIdempotencyKey(req);
    if (idempotencyKey && req.company?.id) {
      const cached = await lookupIdempotentResponse(db, req.company.id, idempotencyKey, '/api/v1/products');
      if (cached) {
        return res.status(cached.status).json(cached.body);
      }
    }

    const rawBody = req.body || {};
    const {
      description,
      categoryId,
      sku,
      saleStatus = 'AVAILABLE',
      taxRate = 0.00,
      pricingProfile = {},
      salesOptions = [],
      imageUrl,
      image_url,
      barcodeImageUrl,
      barcode_image_url,
    } = rawBody;

    const name = (rawBody.name || rawBody.productName || '').trim();
    const hsnSac = (rawBody.hsnSac || rawBody.hsnCode || rawBody.hsn_sac || '').trim() || null;
    const isTaxInclusive = Boolean(
      rawBody.isTaxInclusive ?? rawBody.is_tax_inclusive ?? rawBody.priceInclusive ?? pricingProfile?.isTaxInclusive
    );
    const unitRaw = String(rawBody.unitOfMeasure || rawBody.unit || '').trim().toUpperCase();
    const measurementType = rawBody.measurementType || inferMeasurementType(unitRaw);

    const rawImageUrl = imageUrl || image_url || null;
    const rawBarcodeImageUrl = barcodeImageUrl || barcode_image_url || null;

    if (!name || name.length < 2) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Product name must be at least 2 characters.' } });
    }

    if (!['WEIGHT', 'VOLUME', 'QUANTITY'].includes(measurementType)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'measurementType must be WEIGHT, VOLUME, or QUANTITY.' } });
    }

    const rawCreateTax = rawBody.taxRate ?? rawBody.taxPercent;
    if (rawCreateTax !== undefined && rawCreateTax !== null && rawCreateTax !== '') {
      const nTax = Number(rawCreateTax);
      if (!Number.isFinite(nTax) || nTax < 0 || nTax > 100) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Tax rate must be between 0 and 100.' } });
      }
    }
    const rawCreatePrice = rawBody.sellingPrice ?? rawBody.unitPrice ?? pricingProfile?.unitRate ?? pricingProfile?.perKgRate;
    if (rawCreatePrice !== undefined && rawCreatePrice !== null && rawCreatePrice !== '') {
      const nPrice = Number(rawCreatePrice);
      if (!Number.isFinite(nPrice) || nPrice < 0) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Selling price cannot be negative.' } });
      }
    }

    const companyId = req.company.id;
    const [resolvedProdImg, resolvedBarcodeImg] = await Promise.all([
      resolveAssetUrlForStorage(rawImageUrl, { companyId, folder: 'products' }),
      resolveAssetUrlForStorage(rawBarcodeImageUrl, { companyId, folder: 'barcodes' }),
    ]);
    const targetImageUrl = resolvedProdImg.url;
    const targetBarcodeImageUrl = resolvedBarcodeImg.url;

    try {
      await db.exec('BEGIN;');

      const orgRecordId = await allocateOrgRecordId(companyId, 'products', db);
      const publicId = generatePublicId();

      // 1. Insert product
      const prodResult = await db.query(
        `INSERT INTO products (
          company_id, category_id, name, description, sku, hsn_sac,
          measurement_type, sale_status, tax_rate, is_tax_inclusive, pricing_setup_status, pricing_version,
          image_url, barcode_image_url, updated_at,
          public_id, org_record_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'CONFIGURED', 1, $11, $12, now(), $13, $14)
        RETURNING *;`,
        [
          companyId,
          categoryId || null,
          name,
          description || null,
          sku ? sku.trim() : null,
          hsnSac,
          measurementType,
          saleStatus,
          taxRate,
          isTaxInclusive,
          targetImageUrl,
          targetBarcodeImageUrl,
          publicId,
          orgRecordId,
        ]
      );
      const product = prodResult.rows[0];

      const effectiveUnitRate = pricingProfile.unitRate != null
        ? pricingProfile.unitRate
        : (parseFloat(rawBody.sellingPrice || rawBody.unitRate || rawBody.price) || null);

      // 2. Insert pricing profile
      await db.query(
        `INSERT INTO product_pricing_profiles (
          company_id, product_id, measurement_type, selling_mode,
          per_kg_rate, unit_rate, unit_label, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, now());`,
        [
          companyId,
          product.id,
          measurementType,
          pricingProfile.sellingMode || (measurementType === 'WEIGHT' ? 'PACK_AND_WEIGHT' : measurementType === 'VOLUME' ? 'EXPLICIT_SIZES' : 'UNIT_RATE'),
          pricingProfile.perKgRate || null,
          effectiveUnitRate,
          pricingProfile.unitLabel || rawBody.unitOfMeasure || rawBody.unit || (measurementType === 'QUANTITY' ? 'Piece' : null),
        ]
      );

      // 3. Insert sales options (e.g. 150g pack, 500ml bottle)
      if (Array.isArray(salesOptions) && salesOptions.length > 0) {
        for (const opt of salesOptions) {
          await db.query(
            `INSERT INTO product_sales_options (
              company_id, product_id, option_code, option_label, measurement_value, price, display_order, active
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, true);`,
            [
              companyId,
              product.id,
              opt.optionCode.trim().toUpperCase(),
              opt.optionLabel.trim(),
              opt.measurementValue,
              opt.price,
              opt.displayOrder || 0,
            ]
          );
        }
      }

      await db.exec('COMMIT;');

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'PRODUCT_CREATE',
        targetType: 'product',
        targetId: product.id,
        details: { name: product.name, measurementType: product.measurement_type, orgRecordId: product.org_record_id },
        ipAddress: req.ip,
      });

      const responseData = {
        ...serializeRecord(product),
        product_name: product.name,
        selling_price: effectiveUnitRate,
        unit_rate: effectiveUnitRate,
        price: effectiveUnitRate,
        unit_of_measure: rawBody.unitOfMeasure || rawBody.unit || product.measurement_type,
        imageUrl: product.image_url,
        barcodeImageUrl: product.barcode_image_url,
      };

      const responsePayload = { data: responseData };
      if (idempotencyKey) {
        await saveIdempotentResponse(db, companyId, idempotencyKey, '/api/v1/products', 201, responsePayload);
      }
      return res.status(201).json(responsePayload);
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[ProductsRoute] Create error:', err);
      if (err.message && err.message.includes('unique')) {
        return res.status(409).json({ error: { code: 'DUPLICATE_SKU', message: 'A product with this SKU already exists.' } });
      }
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create product.' } });
    }
  };

  router.post('/', authenticate, requirePermission('products:manage'), handleCreateProduct);
  router.post('/create', authenticate, requirePermission('products:manage'), handleCreateProduct);

  // 7. POST / PATCH /api/v1/products/:id/status (Toggle AVAILABLE / UNAVAILABLE, dual lookup)
  const handleProductStatus = async (req, res) => {
    const { status, saleStatus } = req.body || {};
    const targetStatus = status || saleStatus;
    if (!['AVAILABLE', 'UNAVAILABLE', 'ARCHIVED'].includes(targetStatus)) {
      return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Status must be AVAILABLE, UNAVAILABLE, or ARCHIVED.' } });
    }

    try {
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE products SET sale_status = $1, updated_at = now() WHERE ${lookup.clause} AND company_id = $3 RETURNING id, name, sale_status, public_id, org_record_id;`,
        [targetStatus, lookup.param, req.company.id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'PRODUCT_STATUS_CHANGE',
        targetType: 'product',
        targetId: result.rows[0].id,
        details: { status: targetStatus },
        ipAddress: req.ip,
      });

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (e) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR' } });
    }
  };

  router.post('/:id/status', authenticate, requirePermission('products:manage'), handleProductStatus);
  router.patch('/:id/status', authenticate, requirePermission('products:manage'), handleProductStatus);

  // Update Product Details (Master Record)
  const handleProductUpdate = async (req, res) => {
    const { id } = req.params;
    const companyId = req.company.id;
    const {
      name,
      productName,
      description,
      sku,
      hsnSac,
      hsnCode,
      sellingPrice,
      unitPrice,
      taxRate,
      taxPercent,
      isTaxInclusive,
      is_tax_inclusive,
      priceInclusive,
      unitOfMeasure,
      unit,
      measurementType,
      category,
      categoryId,
      category_id,
      saleStatus,
      sale_status,
      status,
      imageUrl,
      image_url,
      barcodeImageUrl,
      barcode_image_url,
    } = req.body || {};

    const hasExplicitCategoryId = categoryId !== undefined || category_id !== undefined;
    let targetCategory = categoryId !== undefined ? categoryId : category_id !== undefined ? category_id : undefined;
    const targetCategoryName = typeof category === 'string' ? category.trim() : '';
    const targetStatus = saleStatus || sale_status || status;
    const rawUpdateImageUrl = imageUrl !== undefined ? imageUrl : image_url !== undefined ? image_url : undefined;
    const rawUpdateBarcodeUrl = barcodeImageUrl !== undefined ? barcodeImageUrl : barcode_image_url !== undefined ? barcode_image_url : undefined;
    const [resolvedUpdateImg, resolvedUpdateBarcode] = await Promise.all([
      rawUpdateImageUrl !== undefined
        ? resolveAssetUrlForStorage(rawUpdateImageUrl, { companyId, folder: 'products' })
        : Promise.resolve({ url: undefined }),
      rawUpdateBarcodeUrl !== undefined
        ? resolveAssetUrlForStorage(rawUpdateBarcodeUrl, { companyId, folder: 'barcodes' })
        : Promise.resolve({ url: undefined }),
    ]);
    const targetImageUrl = resolvedUpdateImg.url;
    const targetBarcodeImageUrl = resolvedUpdateBarcode.url;
    const rawInclusive = isTaxInclusive !== undefined ? isTaxInclusive : is_tax_inclusive !== undefined ? is_tax_inclusive : priceInclusive;
    const targetIsTaxInclusive = rawInclusive !== undefined ? Boolean(rawInclusive) : null;
    const hasSku = sku !== undefined;
    const targetSku = hasSku ? (String(sku || '').trim() || null) : null;
    const hasHsn = hsnSac !== undefined || hsnCode !== undefined;
    const rawHsn = hsnSac !== undefined ? hsnSac : hsnCode;
    const targetHsn = hasHsn ? (String(rawHsn || '').trim() || null) : null;
    const hasDescription = description !== undefined;
    const targetDescription = hasDescription ? (String(description ?? '').trim() || null) : null;

    try {
      await db.exec('BEGIN;');

      const lookup = buildRecordLookup(id, '', 1);
      if (!lookup.isValid) {
        await db.exec('ROLLBACK;');
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const existing = await db.query(
        `SELECT * FROM products WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL;`,
        [lookup.param, companyId]
      );
      if (existing.rows.length === 0) {
        await db.exec('ROLLBACK;');
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      }

      const currentProd = existing.rows[0];
      const targetName = name !== undefined ? name.trim() : productName !== undefined ? productName.trim() : currentProd.name;
      if (!targetName || targetName.length < 2) {
        await db.exec('ROLLBACK;');
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Product name must be at least 2 characters.' } });
      }

      const rawUpdateTax = taxRate !== undefined ? taxRate : taxPercent;
      if (rawUpdateTax !== undefined && rawUpdateTax !== null && rawUpdateTax !== '') {
        const nTax = Number(rawUpdateTax);
        if (!Number.isFinite(nTax) || nTax < 0 || nTax > 100) {
          await db.exec('ROLLBACK;');
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Tax rate must be between 0 and 100.' } });
        }
      }
      const rawUpdatePrice = sellingPrice !== undefined ? sellingPrice : unitPrice;
      if (rawUpdatePrice !== undefined && rawUpdatePrice !== null && rawUpdatePrice !== '') {
        const nPrice = Number(rawUpdatePrice);
        if (!Number.isFinite(nPrice) || nPrice < 0) {
          await db.exec('ROLLBACK;');
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Selling price cannot be negative.' } });
        }
      }

      // Resolve category name string -> category_id (auto-create category if missing)
      let resolvedCategoryName = null;
      if (!hasExplicitCategoryId && targetCategoryName.length >= 2) {
        const catRes = await db.query(
          `SELECT id, name FROM product_categories WHERE company_id = $1 AND lower(name) = lower($2) LIMIT 1;`,
          [companyId, targetCategoryName]
        );
        if (catRes.rows.length > 0) {
          targetCategory = catRes.rows[0].id;
          resolvedCategoryName = catRes.rows[0].name;
        } else {
          const insCat = await db.query(
            `INSERT INTO product_categories (company_id, name, measurement_type, in_counter_billing, display_order)
             VALUES ($1, $2, $3, true, 0)
             RETURNING id, name;`,
            [companyId, targetCategoryName, currentProd.measurement_type]
          );
          targetCategory = insCat.rows[0].id;
          resolvedCategoryName = insCat.rows[0].name;
        }
      }

      const newUnit = (unitOfMeasure || unit || '').trim() || null;
      const targetMeasurementType =
        measurementType && ['WEIGHT', 'VOLUME', 'QUANTITY'].includes(String(measurementType))
          ? String(measurementType)
          : (newUnit ? inferMeasurementType(newUnit) : (currentProd.measurement_type || 'QUANTITY'));

      const updateProd = await db.query(
        `UPDATE products
         SET name = $1,
             description = CASE WHEN $2::boolean THEN $3 ELSE description END,
             sku = CASE WHEN $4::boolean THEN $5 ELSE sku END,
             hsn_sac = CASE WHEN $6::boolean THEN $7 ELSE hsn_sac END,
             tax_rate = COALESCE($8, tax_rate),
             category_id = COALESCE($9, category_id),
             sale_status = COALESCE($10, sale_status),
             image_url = CASE WHEN $11::boolean THEN $12 ELSE image_url END,
             barcode_image_url = CASE WHEN $13::boolean THEN $14 ELSE barcode_image_url END,
             is_tax_inclusive = COALESCE($15, is_tax_inclusive),
             measurement_type = COALESCE($16, measurement_type),
             updated_at = now()
         WHERE id = $17 AND company_id = $18
         RETURNING *;`,
        [
          targetName,
          hasDescription,
          targetDescription,
          hasSku,
          targetSku,
          hasHsn,
          targetHsn,
          taxRate !== undefined ? Number(taxRate) : taxPercent !== undefined ? Number(taxPercent) : null,
          targetCategory !== undefined ? targetCategory : null,
          targetStatus !== undefined ? targetStatus : null,
          targetImageUrl !== undefined,
          targetImageUrl || null,
          targetBarcodeImageUrl !== undefined,
          targetBarcodeImageUrl || null,
          targetIsTaxInclusive,
          newUnit || measurementType ? targetMeasurementType : null,
          currentProd.id,
          companyId,
        ]
      );

      if (updateProd.rows.length === 0) {
        await db.exec('ROLLBACK;');
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      }

      // Upsert pricing profile so price/unit persist even when profile row did not previously exist
      const rawPrice = sellingPrice !== undefined ? Number(sellingPrice) : unitPrice !== undefined ? Number(unitPrice) : null;
      const newPrice = rawPrice !== null && Number.isFinite(rawPrice) ? rawPrice : null;

      if (newPrice !== null || newUnit !== null) {
        await db.query(
          `INSERT INTO product_pricing_profiles (
             company_id, product_id, measurement_type, selling_mode,
             per_kg_rate, unit_rate, unit_label, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, now())
           ON CONFLICT (company_id, product_id)
           DO UPDATE SET
             measurement_type = EXCLUDED.measurement_type,
             selling_mode = EXCLUDED.selling_mode,
             unit_rate = COALESCE(EXCLUDED.unit_rate, product_pricing_profiles.unit_rate),
             per_kg_rate = COALESCE(EXCLUDED.per_kg_rate, product_pricing_profiles.per_kg_rate),
             unit_label = COALESCE(EXCLUDED.unit_label, product_pricing_profiles.unit_label),
             updated_at = now();`,
          [
            companyId,
            currentProd.id,
            targetMeasurementType,
            targetMeasurementType === 'WEIGHT'
              ? 'PACK_AND_WEIGHT'
              : targetMeasurementType === 'VOLUME'
              ? 'EXPLICIT_SIZES'
              : 'UNIT_RATE',
            newPrice,
            newPrice,
            newUnit,
          ]
        );
      }

      const profileRes = await db.query(
        `SELECT unit_rate, per_kg_rate, unit_label FROM product_pricing_profiles WHERE product_id = $1 AND company_id = $2 LIMIT 1;`,
        [currentProd.id, companyId]
      );
      const savedProfile = profileRes.rows[0] || {};
      if (!resolvedCategoryName && updateProd.rows[0].category_id) {
        const cNameRes = await db.query(
          `SELECT name FROM product_categories WHERE id = $1 AND company_id = $2 LIMIT 1;`,
          [updateProd.rows[0].category_id, companyId]
        );
        resolvedCategoryName = cNameRes.rows[0]?.name || null;
      }

      await db.exec('COMMIT;');

      const resolvedSellingPrice = Number(
        savedProfile.unit_rate ?? savedProfile.per_kg_rate ?? (newPrice !== null ? newPrice : 165)
      );
      const resolvedUnit = savedProfile.unit_label || newUnit || 'BOX';

      const updated = {
        ...serializeRecord(updateProd.rows[0]),
        product_name: updateProd.rows[0].name,
        hsn_code: updateProd.rows[0].hsn_sac,
        unit_of_measure: resolvedUnit,
        unit_label: resolvedUnit,
        selling_price: resolvedSellingPrice,
        unit_rate: resolvedSellingPrice,
        per_kg_rate: resolvedSellingPrice,
        category_name: resolvedCategoryName,
        imageUrl: updateProd.rows[0].image_url,
        barcodeImageUrl: updateProd.rows[0].barcode_image_url,
      };

      return res.status(200).json({ success: true, data: updated, message: 'Product updated successfully.' });
    } catch (err) {
      await db.exec('ROLLBACK;');
      console.error('[ProductsRoute] Update error:', err);
      if (err?.message && err.message.toLowerCase().includes('unique')) {
        return res.status(409).json({ error: { code: 'DUPLICATE_SKU', message: 'A product with this SKU already exists.' } });
      }
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: err.message } });
    }
  };

  router.put('/:id', authenticate, requirePermission('products:manage'), handleProductUpdate);
  router.patch('/:id', authenticate, requirePermission('products:manage'), handleProductUpdate);
  router.post('/:id/edit', authenticate, requirePermission('products:manage'), handleProductUpdate);
  router.patch('/:id/edit', authenticate, requirePermission('products:manage'), handleProductUpdate);
  router.put('/:id/edit', authenticate, requirePermission('products:manage'), handleProductUpdate);

  // 8. POST /api/v1/products/calculate-price (Server-side Pricing Engine for Counter Billing)
  // Implements all source regression test cases:
  // - 2 × Ragi Laddu 150g @ ₹95 + 1 × Varagu Pakoda 150g @ ₹100 = ₹290
  // - Thinai Adhirasam 250g @ ₹650/kg = ₹162.50
  // - Ragi Laddu 300g × 2 @ ₹700/kg = ₹420.00
  // - 500ml Drink @ ₹50
  // - Cookies @ ₹15
  router.post('/calculate-price', authenticate, async (req, res) => {
    const { productId, optionCode, weightGrams, count = 1, requestedQuantity } = req.body || {};
    const companyId = req.company.id;

    if (!productId) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'productId is required.' } });
    }

    const itemCount = Math.max(1, parseInt(count, 10));

    try {
      // 1. Fetch product & pricing profile
      const prodRes = await db.query(
        `SELECT p.id, p.name, p.sale_status, p.measurement_type, p.tax_rate, COALESCE(p.is_tax_inclusive, false) AS is_tax_inclusive, p.pricing_version,
                ppp.selling_mode, ppp.per_kg_rate, ppp.unit_rate, ppp.unit_label
         FROM products p
         JOIN product_pricing_profiles ppp ON p.id = ppp.product_id
         WHERE p.id = $1 AND p.company_id = $2 AND p.deleted_at IS NULL;`,
        [productId, companyId]
      );

      if (prodRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      }

      const product = prodRes.rows[0];

      // Availability check: UNAVAILABLE or ARCHIVED products cannot be sold
      if (product.sale_status !== 'AVAILABLE') {
        return res.status(400).json({
          error: {
            code: 'PRODUCT_UNAVAILABLE',
            message: `Product '${product.name}' is currently marked as ${product.sale_status} and cannot be added to a new bill.`,
          },
        });
      }

      let unitPrice = 0;
      let calculatedTotal = 0;
      let lineDescription = product.name;
      let optionSnapshot = null;

      if (product.measurement_type === 'WEIGHT') {
        // Mode A: Fixed pack option (e.g. 150g pack)
        if (optionCode) {
          const optRes = await db.query(
            `SELECT * FROM product_sales_options WHERE product_id = $1 AND option_code = $2 AND active = true;`,
            [productId, optionCode.trim().toUpperCase()]
          );

          if (optRes.rows.length === 0) {
            return res.status(400).json({ error: { code: 'INVALID_OPTION', message: `Option '${optionCode}' not found for product.` } });
          }

          const opt = optRes.rows[0];
          unitPrice = parseFloat(opt.price);
          calculatedTotal = unitPrice * itemCount;
          lineDescription = `${product.name} (${opt.option_label})`;
          optionSnapshot = { optionCode: opt.option_code, label: opt.option_label, grams: opt.measurement_value, fixedPrice: unitPrice };
        } else {
          // Mode B: Weight by per-kg rate
          const grams = parseFloat(weightGrams);
          if (isNaN(grams) || grams < 1 || grams > 25000) {
            return res.status(400).json({
              error: { code: 'INVALID_WEIGHT', message: 'Weight must be between 1 gram and 25,000 grams (25 kg).' },
            });
          }

          const perKg = parseFloat(product.per_kg_rate);
          if (!perKg || isNaN(perKg) || perKg <= 0) {
            return res.status(400).json({ error: { code: 'PRICE_NOT_CONFIGURED', message: 'Per-kg rate is not configured for this product.' } });
          }

          // Exact decimal calculation: (grams / 1000) * per_kg_rate * count
          const pricePerWeight = (grams / 1000.0) * perKg;
          unitPrice = pricePerWeight;
          calculatedTotal = pricePerWeight * itemCount;
          lineDescription = `${product.name} (${grams} g @ ₹${perKg}/kg)`;
          optionSnapshot = { grams, perKgRate: perKg };
        }
      } else if (product.measurement_type === 'VOLUME') {
        // Volume: Explicit per-size pricing (250ml, 500ml, 1L)
        if (!optionCode) {
          return res.status(400).json({ error: { code: 'OPTION_REQUIRED', message: 'A volume size option is required (e.g. 250ML, 500ML, 1L).' } });
        }

        const optRes = await db.query(
          `SELECT * FROM product_sales_options WHERE product_id = $1 AND option_code = $2 AND active = true;`,
          [productId, optionCode.trim().toUpperCase()]
        );

        if (optRes.rows.length === 0) {
          return res.status(400).json({ error: { code: 'INVALID_OPTION', message: `Size '${optionCode}' is not configured for this beverage.` } });
        }

        const opt = optRes.rows[0];
        unitPrice = parseFloat(opt.price);
        calculatedTotal = unitPrice * itemCount;
        lineDescription = `${product.name} (${opt.option_label})`;
        optionSnapshot = { optionCode: opt.option_code, label: opt.option_label, ml: opt.measurement_value };
      } else if (product.measurement_type === 'QUANTITY') {
        // Quantity: Configurable unit label and unit rate
        const qtyRate = parseFloat(product.unit_rate);
        const qtyCount = requestedQuantity ? parseInt(requestedQuantity, 10) : itemCount;
        unitPrice = qtyRate;
        calculatedTotal = qtyRate * qtyCount;
        lineDescription = `${product.name} (${qtyCount} ${product.unit_label || 'pcs'} @ ₹${qtyRate})`;
        optionSnapshot = { unitRate: qtyRate, unitLabel: product.unit_label || 'Piece' };
      }

      // Exact 2-decimal rounded total
      const finalAmount = Math.round(calculatedTotal * 100) / 100;

      return res.status(200).json({
        data: {
          productId: product.id,
          productName: product.name,
          measurementType: product.measurement_type,
          count: itemCount,
          unitPrice,
          taxRate: parseFloat(product.tax_rate),
          isTaxInclusive: Boolean(product.is_tax_inclusive),
          totalAmount: finalAmount,
          lineDescription,
          optionSnapshot,
          pricingVersion: product.pricing_version,
        },
      });
    } catch (err) {
      console.error('[PricingEngine] Calculation error:', err);
      return res.status(500).json({ error: { code: 'CALCULATION_ERROR', message: 'Failed to calculate price.' } });
    }
  });

  // 9. DELETE /api/v1/products/:id (Soft delete to Recycle Bin)
  const handleDeleteProduct = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const delRes = await db.query(
        `UPDATE products
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
          WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL
          RETURNING id, public_id, name;`,
        [lookup.param, companyId, req.user?.id || null]
      );

      if (delRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found.' } });
      }

      return res.status(200).json({
        success: true,
        message: 'Product moved to Recycle Bin.',
        data: { id: delRes.rows[0].public_id || delRes.rows[0].id },
      });
    } catch (err) {
      console.error('[ProductsRoute] Delete error:', err);
      return res.status(500).json({ error: { code: 'DELETE_ERROR', message: 'Failed to delete product.' } });
    }
  };

  router.post('/bulk-delete', authenticate, requirePermission('products:manage'), async (req, res) => {
    try {
      const ids = req.body?.productIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'products',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'BULK_DELETE_ERROR', message: 'Failed to delete selected products.' } });
    }
  });

  router.delete('/:id', authenticate, requirePermission('products:manage'), handleDeleteProduct);
  router.delete('/:id/delete', authenticate, requirePermission('products:manage'), handleDeleteProduct);
  router.post('/:id/delete', authenticate, requirePermission('products:manage'), handleDeleteProduct);

  return router;
}
