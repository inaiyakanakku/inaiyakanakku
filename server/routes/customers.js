import express from 'express';
import { requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../middleware/audit.js';
import { lookupPincode } from '../services/pincodeService.js';
import { allocateOrgRecordId, generatePublicId, buildRecordLookup, serializeRecord } from '../services/idAllocator.js';
import { softDeleteRecordsByIds } from '../services/recycleBin.js';
import { extractIdempotencyKey, lookupIdempotentResponse, saveIdempotentResponse } from '../lib/idempotency.js';
import { resolveAssetUrlForStorage } from '../services/objectStorage.js';
import {
  validateEmailInput,
  validatePhoneInput,
  validateOptionalGstinInput,
} from '../lib/fieldValidation.js';

export function createCustomersRouter(db, authenticate) {
  const router = express.Router();

  async function generateUniqueCustomerCode(companyId) {
    const maxRes = await db.query(
      `SELECT COALESCE(
         MAX(
           CASE
             WHEN customer_code ~ '^CUST-[0-9]{1,9}$' THEN SUBSTRING(customer_code FROM 6)::integer
             ELSE 0
           END
         ),
         0
       ) AS max_num
       FROM customers
       WHERE company_id = $1;`,
      [companyId]
    );
    const startNum = Math.max(1, Number(maxRes.rows[0]?.max_num || 0) + 1);
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = `CUST-${String(startNum + attempt).padStart(3, '0')}`;
      const existsRes = await db.query(
        `SELECT 1 FROM customers WHERE company_id = $1 AND customer_code = $2 LIMIT 1;`,
        [companyId, candidate]
      );
      if (existsRes.rows.length === 0) {
        return candidate;
      }
    }
    return `CUST-${Date.now().toString().slice(-6)}`;
  }

  // GET /api/v1/customers/pincode/:pincode (Must precede /:id)
  router.get('/pincode/:pincode', authenticate, async (req, res) => {
    const { pincode } = req.params;
    const cleanPin = String(pincode || '').replace(/[^0-9]/g, '');
    if (cleanPin.length !== 6) {
      return res.status(400).json({
        error: { code: 'INVALID_PINCODE', message: 'Pincode must be exactly 6 numeric digits.' },
      });
    }
    const result = lookupPincode(cleanPin);
    if (!result) {
      return res.status(200).json({
        success: true,
        data: { pincode: cleanPin, city: '', state: '' },
      });
    }
    return res.status(200).json({
      success: true,
      data: {
        pincode: cleanPin,
        ...result,
      },
    });
  });

  // GET /api/v1/customers
  router.get('/', authenticate, requirePermission('customers:view'), async (req, res) => {
    const { search, type, status = 'ACTIVE', limit = 50, offset = 0 } = req.query;
    const companyId = req.company.id;

    try {
      let query = `
        SELECT id, public_id, org_record_id, customer_code, display_name, legal_name, phone, email,
               billing_address, shipping_address, customer_type, gstin, gst_registration_status, status,
               image_url, default_discount_percent,
               billing_address_line1, billing_address_line2, billing_address_line3, billing_address_line4, billing_address_line5,
               billing_pincode, billing_city, billing_state, billing_country,
               shipping_address_line1, shipping_address_line2, shipping_address_line3, shipping_address_line4, shipping_address_line5,
               shipping_pincode, shipping_city, shipping_state, shipping_country,
               notes, created_at, updated_at
        FROM customers
        WHERE company_id = $1
          AND deleted_at IS NULL
          AND status != 'ARCHIVED'
      `;
      const params = [companyId];
      let paramIndex = 2;

      if (status && status !== 'ALL' && status !== 'ARCHIVED') {
        query += ` AND status = $${paramIndex++}`;
        params.push(status);
      }

      if (type) {
        query += ` AND customer_type = $${paramIndex++}`;
        params.push(type);
      }

      if (search && search.trim()) {
        const term = `%${search.trim().toLowerCase()}%`;
        const digits = search.replace(/\D/g, '');
        if (digits.length >= 2) {
          query += ` AND (lower(display_name) LIKE $${paramIndex} OR lower(COALESCE(legal_name, '')) LIKE $${paramIndex} OR lower(COALESCE(phone, '')) LIKE $${paramIndex} OR regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g') LIKE $${paramIndex + 1} OR lower(COALESCE(email, '')) LIKE $${paramIndex} OR lower(COALESCE(gstin, '')) LIKE $${paramIndex} OR lower(COALESCE(customer_code, '')) LIKE $${paramIndex})`;
          params.push(term, `%${digits}%`);
          paramIndex += 2;
        } else {
          query += ` AND (lower(display_name) LIKE $${paramIndex} OR lower(COALESCE(legal_name, '')) LIKE $${paramIndex} OR lower(COALESCE(phone, '')) LIKE $${paramIndex} OR lower(COALESCE(email, '')) LIKE $${paramIndex} OR lower(COALESCE(gstin, '')) LIKE $${paramIndex} OR lower(COALESCE(customer_code, '')) LIKE $${paramIndex})`;
          params.push(term);
          paramIndex++;
        }
      }

      const parsedLimit = Math.min(Math.max(parseInt(String(limit), 10) || 50, 1), 500);
      const parsedOffset = Math.max(parseInt(String(offset), 10) || 0, 0);
      query += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++};`;
      params.push(parsedLimit, parsedOffset);

      const result = await db.query(query, params);
      const countRes = await db.query(
        `SELECT COUNT(*) AS total FROM customers WHERE company_id = $1 AND deleted_at IS NULL AND status != 'ARCHIVED';`,
        [companyId]
      );

      return res.status(200).json({
        data: result.rows.map(serializeCustomer),
        pagination: {
          total: parseInt(countRes.rows[0].total, 10),
          limit: parseInt(limit, 10),
          offset: parseInt(offset, 10),
        },
      });
    } catch (err) {
      console.error('[CustomersRoute] List error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to list customers.' } });
    }
  });

  // GET /api/v1/customers/:id (Supports dual lookup: UUID public_id or 12-30 digit org_record_id)
  const handleGetCustomer = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT * FROM customers WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL;`,
        [lookup.param, req.company.id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found.' } });
      }

      return res.status(200).json({ data: serializeCustomer(result.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch customer.' } });
    }
  };

  router.get('/:id', authenticate, requirePermission('customers:view'), handleGetCustomer);
  router.get('/:id/edit', authenticate, requirePermission('customers:view'), handleGetCustomer);

  const formatAddressHelper = (l1, l2, l3, l4, l5, city, state, pin) => {
    const parts = [l1, l2, l3, l4, l5].map((s) => s && String(s).trim()).filter(Boolean);
    const cityStatePin = [city && String(city).trim(), state && String(state).trim(), pin && String(pin).trim() ? `- ${String(pin).trim()}` : '']
      .filter(Boolean)
      .join(' ');
    if (cityStatePin) parts.push(cityStatePin);
    return parts.join(', ');
  };

  const parseDefaultDiscountPercent = (raw) => {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return { provided: false, value: 0 };
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      return { error: 'Default discount percentage must be between 0 and 100.' };
    }
    return { provided: true, value: Math.round(parsed * 100) / 100 };
  };

  const serializeCustomer = (row) => {
    const rec = serializeRecord(row);
    if (rec && typeof rec === 'object') {
      rec.default_discount_percent = Number(rec.default_discount_percent ?? 0);
    }
    return rec;
  };

  // POST /api/v1/customers
  const handleCreateCustomer = async (req, res) => {
    const idempotencyKey = extractIdempotencyKey(req);
    if (idempotencyKey && req.company?.id) {
      const cached = await lookupIdempotentResponse(db, req.company.id, idempotencyKey, '/api/v1/customers');
      if (cached) {
        return res.status(cached.status).json(cached.body);
      }
    }

    const {
      displayName,
      legalName,
      customerCode,
      phone,
      email,
      billingAddress,
      shippingAddress,
      billingAddressLine1,
      billingAddressLine2,
      billingAddressLine3,
      billingAddressLine4,
      billingAddressLine5,
      billingPincode,
      billingCity,
      billingState,
      shippingAddressLine1,
      shippingAddressLine2,
      shippingAddressLine3,
      shippingAddressLine4,
      shippingAddressLine5,
      shippingPincode,
      shippingCity,
      shippingState,
      customerType = 'RETAIL',
      gstin,
      notes,
      imageUrl,
      image_url,
      defaultDiscountPercent,
      default_discount_percent,
    } = req.body || {};

    const parsedDiscount = parseDefaultDiscountPercent(
      defaultDiscountPercent !== undefined ? defaultDiscountPercent : default_discount_percent
    );
    if (parsedDiscount.error) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: parsedDiscount.error },
      });
    }

    const rawTargetImageUrl = imageUrl || image_url || null;
    const resolvedTargetImage = await resolveAssetUrlForStorage(rawTargetImageUrl, {
      companyId: req.company.id,
      folder: 'customers',
    });
    const targetImageUrl = resolvedTargetImage.url;

    if (!displayName || displayName.trim().length < 2) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Customer display name must be at least 2 characters.' },
      });
    }

    // Phone, email, and GSTIN validation
    const phoneCheck = validatePhoneInput(phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        error: { code: 'INVALID_PHONE', message: phoneCheck.error },
      });
    }
    const normalizedPhone = phoneCheck.value;

    const emailCheck = validateEmailInput(email);
    if (!emailCheck.valid) {
      return res.status(400).json({
        error: { code: 'INVALID_EMAIL', message: emailCheck.error },
      });
    }
    const cleanEmail = emailCheck.value;

    const gstinCheck = validateOptionalGstinInput(gstin);
    if (!gstinCheck.valid) {
      return res.status(400).json({
        error: { code: 'INVALID_GSTIN_FORMAT', message: gstinCheck.error },
      });
    }
    const cleanGstin = gstinCheck.value;

    const companyId = req.company.id;

    const computedBilling = formatAddressHelper(
      billingAddressLine1, billingAddressLine2, billingAddressLine3, billingAddressLine4, billingAddressLine5,
      billingCity, billingState, billingPincode
    );
    const effectiveBilling = billingAddress || computedBilling || null;

    const computedShipping = formatAddressHelper(
      shippingAddressLine1, shippingAddressLine2, shippingAddressLine3, shippingAddressLine4, shippingAddressLine5,
      shippingCity, shippingState, shippingPincode
    );
    const effectiveShipping = shippingAddress || computedShipping || effectiveBilling || null;

    try {
      const orgRecordId = await allocateOrgRecordId(companyId, 'customers', db);
      const publicId = generatePublicId();
      const manualCustomerCode = String(customerCode ?? req.body?.customer_code ?? '').trim();
      const isAutoGeneratedCode = manualCustomerCode.length === 0;

      let result;
      const maxAttempts = isAutoGeneratedCode ? 5 : 1;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const resolvedCustomerCode = isAutoGeneratedCode
          ? await generateUniqueCustomerCode(companyId)
          : manualCustomerCode;
        try {
          result = await db.query(
            `INSERT INTO customers (
              company_id, customer_code, display_name, legal_name, phone, email,
              billing_address, shipping_address, customer_type, gstin, notes, created_by, updated_at,
              billing_address_line1, billing_address_line2, billing_address_line3, billing_address_line4, billing_address_line5,
              billing_pincode, billing_city, billing_state,
              shipping_address_line1, shipping_address_line2, shipping_address_line3, shipping_address_line4, shipping_address_line5,
              shipping_pincode, shipping_city, shipping_state, image_url,
              default_discount_percent,
              public_id, org_record_id
            ) VALUES (
              $1, $2, $3, $4, $5, $6,
              $7, $8, $9, $10, $11, $12, now(),
              $13, $14, $15, $16, $17,
              $18, $19, $20,
              $21, $22, $23, $24, $25,
              $26, $27, $28, $29,
              $30,
              $31, $32
            )
            RETURNING *;`,
            [
              companyId,
              resolvedCustomerCode,
              displayName.trim(),
              legalName ? legalName.trim() : null,
              normalizedPhone,
              cleanEmail,
              effectiveBilling,
              effectiveShipping,
              customerType,
              cleanGstin,
              notes || null,
              req.user.id,
              billingAddressLine1 || null,
              billingAddressLine2 || null,
              billingAddressLine3 || null,
              billingAddressLine4 || null,
              billingAddressLine5 || null,
              billingPincode || null,
              billingCity || null,
              billingState || null,
              shippingAddressLine1 || null,
              shippingAddressLine2 || null,
              shippingAddressLine3 || null,
              shippingAddressLine4 || null,
              shippingAddressLine5 || null,
              shippingPincode || null,
              shippingCity || null,
              shippingState || null,
              targetImageUrl,
              parsedDiscount.value,
              publicId,
              orgRecordId,
            ]
          );
          break;
        } catch (insertErr) {
          const isUniqueErr = insertErr?.code === '23505' || (insertErr?.message && insertErr.message.includes('unique'));
          if (isAutoGeneratedCode && isUniqueErr && attempt < maxAttempts - 1) {
            continue;
          }
          throw insertErr;
        }
      }

      const customer = serializeCustomer(result.rows[0]);

      await recordAudit(db, {
        companyId,
        actorUserId: req.user.id,
        action: 'CUSTOMER_CREATE',
        targetType: 'customer',
        targetId: customer.id,
        details: { displayName: customer.display_name, phone: customer.phone, orgRecordId: customer.org_record_id },
        ipAddress: req.ip,
      });

      const responsePayload = { data: customer };
      if (idempotencyKey) {
        await saveIdempotentResponse(db, companyId, idempotencyKey, '/api/v1/customers', 201, responsePayload);
      }
      return res.status(201).json(responsePayload);
    } catch (err) {
      console.error('[CustomersRoute] Create error:', err);
      if (err.message && err.message.includes('unique')) {
        return res.status(409).json({
          error: { code: 'DUPLICATE_CODE', message: 'A customer with this code already exists in your company.' },
        });
      }
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create customer.' } });
    }
  };

  router.post('/', authenticate, requirePermission('customers:manage'), handleCreateCustomer);
  router.post('/create', authenticate, requirePermission('customers:manage'), handleCreateCustomer);

  // PATCH /api/v1/customers/:id
  const handleUpdateCustomer = async (req, res) => {
    const body = req.body || {};
    const {
      displayName,
      legalName,
      customerCode,
      customer_code,
      phone,
      email,
      billingAddress,
      shippingAddress,
      billingAddressLine1,
      billingAddressLine2,
      billingAddressLine3,
      billingAddressLine4,
      billingAddressLine5,
      billingPincode,
      billingCity,
      billingState,
      billingCountry,
      shippingAddressLine1,
      shippingAddressLine2,
      shippingAddressLine3,
      shippingAddressLine4,
      shippingAddressLine5,
      shippingPincode,
      shippingCity,
      shippingState,
      shippingCountry,
      customerType,
      gstin,
      gstRegistrationStatus,
      status,
      notes,
      imageUrl,
      image_url,
      defaultDiscountPercent,
      default_discount_percent,
    } = body;

    const rawDiscountInput =
      defaultDiscountPercent !== undefined ? defaultDiscountPercent : default_discount_percent;
    const hasDiscountUpdate = rawDiscountInput !== undefined;
    const parsedDiscount = hasDiscountUpdate
      ? parseDefaultDiscountPercent(rawDiscountInput)
      : { provided: false, value: null };
    if (parsedDiscount.error) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: parsedDiscount.error },
      });
    }

    const hasImageUpdate = imageUrl !== undefined || image_url !== undefined;
    const rawTargetImageUrl = imageUrl !== undefined ? imageUrl : image_url;
    const resolvedTargetImage = hasImageUpdate
      ? await resolveAssetUrlForStorage(rawTargetImageUrl, {
          companyId: req.company.id,
          folder: 'customers',
        })
      : { url: undefined };
    const targetImageUrl = resolvedTargetImage.url;

    let normalizedPhone;
    if (phone !== undefined) {
      const phoneCheck = validatePhoneInput(phone);
      if (!phoneCheck.valid) {
        return res.status(400).json({ error: { code: 'INVALID_PHONE', message: phoneCheck.error } });
      }
      normalizedPhone = phoneCheck.value;
    }

    let normalizedGstin;
    if (gstin !== undefined) {
      const gstCheck = validateOptionalGstinInput(gstin);
      if (!gstCheck.valid) {
        return res.status(400).json({ error: { code: 'INVALID_GSTIN_FORMAT', message: gstCheck.error } });
      }
      normalizedGstin = gstCheck.value;
    }

    const computedBilling = formatAddressHelper(
      billingAddressLine1, billingAddressLine2, billingAddressLine3, billingAddressLine4, billingAddressLine5,
      billingCity, billingState, billingPincode
    );
    const effectiveBilling = billingAddress !== undefined
      ? (billingAddress ? String(billingAddress).trim() : null)
      : (computedBilling || undefined);

    const computedShipping = formatAddressHelper(
      shippingAddressLine1, shippingAddressLine2, shippingAddressLine3, shippingAddressLine4, shippingAddressLine5,
      shippingCity, shippingState, shippingPincode
    );
    const effectiveShipping = shippingAddress !== undefined
      ? (shippingAddress ? String(shippingAddress).trim() : null)
      : (computedShipping || undefined);

    try {
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const updates = [];
      const params = [req.company.id, lookup.param];
      let pIdx = 3;

      if (displayName !== undefined) {
        const trimmed = String(displayName ?? '').trim();
        if (trimmed.length < 2) {
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Customer name must be at least 2 characters.' } });
        }
        updates.push(`display_name = $${pIdx++}`);
        params.push(trimmed);
      }
      if (legalName !== undefined) {
        updates.push(`legal_name = $${pIdx++}`);
        params.push(legalName ? String(legalName).trim() : null);
      }
      const rawCustomerCode = customerCode !== undefined ? customerCode : customer_code;
      if (rawCustomerCode !== undefined) {
        updates.push(`customer_code = $${pIdx++}`);
        params.push(String(rawCustomerCode || '').trim() || null);
      }
      if (normalizedPhone !== undefined) {
        updates.push(`phone = $${pIdx++}`);
        params.push(normalizedPhone);
      }
      if (email !== undefined) {
        const trimmedEmail = email ? String(email).trim().toLowerCase() : null;
        if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
          return res.status(400).json({ error: { code: 'INVALID_EMAIL', message: 'Please enter a valid email address.' } });
        }
        updates.push(`email = $${pIdx++}`);
        params.push(trimmedEmail);
      }
      if (effectiveBilling !== undefined) {
        updates.push(`billing_address = $${pIdx++}`);
        params.push(effectiveBilling);
      }
      if (effectiveShipping !== undefined) {
        updates.push(`shipping_address = $${pIdx++}`);
        params.push(effectiveShipping);
      }
      if (customerType !== undefined) {
        const validTypes = ['RETAIL', 'WHOLESALE', 'CORPORATE'];
        if (!validTypes.includes(customerType)) {
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid customer type.' } });
        }
        updates.push(`customer_type = $${pIdx++}`);
        params.push(customerType);
      }
      if (gstin !== undefined) {
        updates.push(`gstin = $${pIdx++}`);
        params.push(normalizedGstin);
      }
      if (gstRegistrationStatus !== undefined) {
        const validGstStatuses = ['REGISTERED', 'UNREGISTERED', 'COMPOSITION', 'OVERSEAS', 'UNKNOWN'];
        if (!validGstStatuses.includes(gstRegistrationStatus)) {
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid GST registration status.' } });
        }
        updates.push(`gst_registration_status = $${pIdx++}`);
        params.push(gstRegistrationStatus);
      }
      if (status !== undefined) {
        const validStatuses = ['ACTIVE', 'INACTIVE', 'ARCHIVED'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid customer status.' } });
        }
        updates.push(`status = $${pIdx++}`);
        params.push(status);
      }
      if (notes !== undefined) {
        updates.push(`notes = $${pIdx++}`);
        params.push(notes === null ? null : String(notes));
      }

      const addressFields = [
        ['billing_address_line1', billingAddressLine1],
        ['billing_address_line2', billingAddressLine2],
        ['billing_address_line3', billingAddressLine3],
        ['billing_address_line4', billingAddressLine4],
        ['billing_address_line5', billingAddressLine5],
        ['billing_pincode', billingPincode],
        ['billing_city', billingCity],
        ['billing_state', billingState],
        ['billing_country', billingCountry],
        ['shipping_address_line1', shippingAddressLine1],
        ['shipping_address_line2', shippingAddressLine2],
        ['shipping_address_line3', shippingAddressLine3],
        ['shipping_address_line4', shippingAddressLine4],
        ['shipping_address_line5', shippingAddressLine5],
        ['shipping_pincode', shippingPincode],
        ['shipping_city', shippingCity],
        ['shipping_state', shippingState],
        ['shipping_country', shippingCountry],
      ];
      for (const [col, val] of addressFields) {
        if (val !== undefined) {
          updates.push(`${col} = $${pIdx++}`);
          params.push(val === null || val === '' ? null : String(val));
        }
      }

      if (hasImageUpdate) {
        updates.push(`image_url = $${pIdx++}`);
        params.push(targetImageUrl || null);
      }
      if (hasDiscountUpdate) {
        updates.push(`default_discount_percent = $${pIdx++}::numeric`);
        params.push(parsedDiscount.value);
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: { code: 'NO_CHANGES', message: 'No updatable fields provided.' } });
      }
      updates.push(`updated_at = now()`);

      const result = await db.query(
        `UPDATE customers
         SET ${updates.join(', ')}
         WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
         RETURNING *;`,
        params
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Customer not found.' } });
      }

      let updatedRow = result.rows[0];
      if (!updatedRow.customer_code) {
        for (let attempt = 0; attempt < 5; attempt++) {
          const backfillCode = await generateUniqueCustomerCode(req.company.id);
          try {
            const backfillRes = await db.query(
              `UPDATE customers SET customer_code = $1 WHERE id = $2 AND company_id = $3 AND (customer_code IS NULL OR customer_code = '') RETURNING *;`,
              [backfillCode, updatedRow.id, req.company.id]
            );
            if (backfillRes.rows.length > 0) {
              updatedRow = backfillRes.rows[0];
            }
            break;
          } catch (bfErr) {
            const isUniqueErr = bfErr?.code === '23505' || (bfErr?.message && bfErr.message.includes('unique'));
            if (!isUniqueErr || attempt === 4) break;
          }
        }
      }

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'CUSTOMER_UPDATE',
        targetType: 'customer',
        targetId: updatedRow.id,
        details: {
          displayName: updatedRow.display_name,
          customerCode: updatedRow.customer_code || null,
          orgRecordId: updatedRow.org_record_id || null,
        },
        ipAddress: req.ip,
      });

      return res.status(200).json({ data: serializeCustomer(updatedRow) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'UPDATE_ERROR', message: 'Failed to update customer.' } });
    }
  };

  router.patch('/:id', authenticate, requirePermission('customers:manage'), handleUpdateCustomer);
  router.put('/:id', authenticate, requirePermission('customers:manage'), handleUpdateCustomer);
  router.post('/:id/edit', authenticate, requirePermission('customers:manage'), handleUpdateCustomer);
  router.patch('/:id/edit', authenticate, requirePermission('customers:manage'), handleUpdateCustomer);
  router.put('/:id/edit', authenticate, requirePermission('customers:manage'), handleUpdateCustomer);

  // DELETE or POST /api/v1/customers/:id/archive
  const handleArchive = async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE customers
            SET status = 'ARCHIVED',
                deleted_at = now(),
                deleted_by_user_id = $3,
                updated_at = now()
          WHERE ${lookup.clause} AND company_id = $2 AND deleted_at IS NULL
          RETURNING id, status, public_id, display_name, customer_code, org_record_id;`,
        [lookup.param, req.company.id, req.user?.id || null]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user.id,
        action: 'CUSTOMER_ARCHIVE',
        targetType: 'customer',
        targetId: result.rows[0].id,
        details: {
          displayName: result.rows[0].display_name,
          customerCode: result.rows[0].customer_code || null,
          orgRecordId: result.rows[0].org_record_id || null,
        },
        ipAddress: req.ip,
      });

      return res.status(200).json({ data: serializeCustomer(result.rows[0]) });
    } catch (e) {
      return res.status(500).json({ error: { code: 'ARCHIVE_ERROR' } });
    }
  };

  router.post('/:id/archive', authenticate, requirePermission('customers:manage'), handleArchive);
  router.delete('/:id', authenticate, requirePermission('customers:manage'), handleArchive);
  router.delete('/:id/delete', authenticate, requirePermission('customers:manage'), handleArchive);
  router.post('/:id/delete', authenticate, requirePermission('customers:manage'), handleArchive);

  // POST /api/v1/customers/bulk-delete - Soft delete selected customers to Recycle Bin
  router.post('/bulk-delete', authenticate, requirePermission('customers:manage'), async (req, res) => {
    try {
      const ids = req.body?.customerIds || req.body?.ids || [];
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'ids array is required.' } });
      }
      const result = await softDeleteRecordsByIds(db, {
        table: 'customers',
        companyId: req.company.id,
        userId: req.user?.id,
        ids,
        extraSetSql: `, status = 'ARCHIVED'`,
      });
      await recordAudit(db, {
        companyId: req.company.id,
        actorUserId: req.user?.id,
        action: 'CUSTOMER_BULK_DELETE',
        targetType: 'customer',
        details: { deletedCount: result.deletedCount },
        ipAddress: req.ip,
      });
      return res.status(200).json({ data: { deletedCount: result.deletedCount } });
    } catch (err) {
      return res.status(500).json({ error: { code: 'BULK_DELETE_ERROR', message: 'Failed to delete selected customers.' } });
    }
  });

  // POST /api/v1/customers/:id/restore
  router.post('/:id/restore', authenticate, requirePermission('customers:manage'), async (req, res) => {
    try {
      const lookup = buildRecordLookup(req.params.id, '', 1);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE customers SET status = 'ACTIVE', deleted_at = NULL, deleted_by_user_id = NULL, updated_at = now() WHERE ${lookup.clause} AND company_id = $2 RETURNING id, status, public_id;`,
        [lookup.param, req.company.id]
      );
      if (result.rows.length === 0) return res.status(404).json({ error: { code: 'NOT_FOUND' } });

      return res.status(200).json({ data: serializeCustomer(result.rows[0]) });
    } catch (e) {
      return res.status(500).json({ error: { code: 'RESTORE_ERROR' } });
    }
  });

  return router;
}
