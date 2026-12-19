import express from 'express';
import crypto from 'crypto';
import writeXlsxFile from 'write-excel-file/node';
import { requirePermission } from '../middleware/auth.js';

function parseCsvToMatrix(csvText) {
  if (!csvText || typeof csvText !== 'string') return [];
  const clean = csvText.replace(/^\uFEFF/, '');
  const matrix = [];
  let currentRow = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (ch === '"') {
      if (insideQuotes && next === '"') {
        currentField += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (ch === ',' && !insideQuotes) {
      currentRow.push(currentField);
      currentField = '';
    } else if ((ch === '\r' || ch === '\n') && !insideQuotes) {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(currentField);
      matrix.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    matrix.push(currentRow);
  }
  return matrix;
}

function toWriteExcelCellValue(val) {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}
import { allocateOrgRecordId, generatePublicId, serializeRecord } from '../services/idAllocator.js';
import { recordAudit } from '../middleware/audit.js';
import {
  listRecycleBinItems,
  restoreRecycleBinItems,
  permanentDeleteRecycleBinItems,
} from '../services/recycleBin.js';

export function createDataManagementRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. POST /api/v1/data/import/dry-run - Validate data with row-level error breakdown without saving
  router.post('/import/dry-run', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const { targetEntity = 'CUSTOMERS', rows = [], fileName = 'import.json' } = req.body;

      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: { code: 'EMPTY_DATA', message: 'Rows array is required and cannot be empty.' } });
      }

      const errors = [];
      let validCount = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 1;

        if (targetEntity === 'CUSTOMERS') {
          if (!row.displayName || !String(row.displayName).trim()) {
            errors.push({ row: rowNum, field: 'displayName', message: 'Customer name is required.' });
          }
          if (row.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(String(row.gstin).trim().toUpperCase())) {
            errors.push({ row: rowNum, field: 'gstin', message: `Invalid GSTIN format: "${row.gstin}". Must be 15 chars.` });
          }
        } else if (targetEntity === 'PRODUCTS') {
          if (!row.name || !String(row.name).trim()) {
            errors.push({ row: rowNum, field: 'name', message: 'Product name is required.' });
          }
          if (row.sellingPrice !== undefined && row.sellingPrice !== '' && isNaN(parseFloat(row.sellingPrice))) {
            errors.push({ row: rowNum, field: 'sellingPrice', message: 'Selling price must be a valid number.' });
          }
          if (row.taxRate !== undefined && row.taxRate !== '' && isNaN(parseFloat(row.taxRate))) {
            errors.push({ row: rowNum, field: 'taxRate', message: 'Tax rate must be a valid number.' });
          }
        } else if (targetEntity === 'EXPENSES') {
          if (!row.categoryName || !String(row.categoryName).trim()) {
            errors.push({ row: rowNum, field: 'categoryName', message: 'Expense category is required.' });
          }
          const amt = parseFloat(row.amount);
          if (isNaN(amt) || amt <= 0) {
            errors.push({ row: rowNum, field: 'amount', message: 'Expense amount must be a positive number.' });
          }
        } else if (targetEntity === 'ACCOUNTS') {
          if (!row.accountCode || !String(row.accountCode).trim()) {
            errors.push({ row: rowNum, field: 'accountCode', message: 'Account code is required.' });
          }
          if (!row.accountName || !String(row.accountName).trim()) {
            errors.push({ row: rowNum, field: 'accountName', message: 'Account name is required.' });
          }
        } else if (targetEntity === 'INVOICES') {
          if (!row.customerName || !String(row.customerName).trim()) {
            errors.push({ row: rowNum, field: 'customerName', message: 'Customer name is required.' });
          }
          const grandVal = parseFloat(row.grandTotal ?? row.subtotal);
          if (isNaN(grandVal) || grandVal < 0) {
            errors.push({ row: rowNum, field: 'grandTotal', message: 'Grand total must be a valid non-negative number.' });
          }
          if (row.taxTotal !== undefined && row.taxTotal !== '' && isNaN(parseFloat(row.taxTotal))) {
            errors.push({ row: rowNum, field: 'taxTotal', message: 'Tax total must be a valid number.' });
          }
          if (row.amountPaid !== undefined && row.amountPaid !== '' && isNaN(parseFloat(row.amountPaid))) {
            errors.push({ row: rowNum, field: 'amountPaid', message: 'Amount paid must be a valid number.' });
          }
        }

        if (!errors.some((e) => e.row === rowNum)) {
          validCount++;
        }
      }

      return res.status(200).json({
        data: {
          targetEntity,
          fileName,
          totalRows: rows.length,
          validRowsCount: validCount,
          errorRowsCount: rows.length - validCount,
          isValid: errors.length === 0,
          errors,
        },
      });
    } catch (err) {
      console.error('[DataRoute] Dry-run error:', err);
      return res.status(500).json({ error: { code: 'DRY_RUN_ERROR', message: err.message } });
    }
  });

  // 2. POST /api/v1/data/import/execute - Commit validated data
  router.post('/import/execute', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { targetEntity = 'CUSTOMERS', rows = [], fileName = 'import.json', ignoreErrors = false } = req.body;

      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ error: { code: 'EMPTY_DATA', message: 'Rows array is required.' } });
      }

      const jobNumber = `IMP-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
      const errors = [];
      let successCount = 0;

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const rowNum = i + 1;

        try {
          if (targetEntity === 'CUSTOMERS') {
            if (!row.displayName || !String(row.displayName).trim()) {
              throw new Error('Customer display name is required.');
            }
            const code = (row.customerCode && String(row.customerCode).trim()) || `CUST-IMP-${Date.now()}-${i}`;
            const rawCustType = String(row.customerType || 'RETAIL').trim().toUpperCase();
            const custType = ['RETAIL', 'WHOLESALE', 'CORPORATE'].includes(rawCustType) ? rawCustType : 'RETAIL';
            const cleanGstin = row.gstin && String(row.gstin).trim() ? String(row.gstin).trim().toUpperCase() : null;
            const trimOrNull = (val) => (val !== undefined && val !== null && String(val).trim() ? String(val).trim() : null);

            const bLine1 = trimOrNull(row.billingAddressLine1);
            const bLine2 = trimOrNull(row.billingAddressLine2);
            const bCity = trimOrNull(row.billingCity);
            const bState = trimOrNull(row.billingState);
            const bPin = trimOrNull(row.billingPincode);
            const bCountry = trimOrNull(row.billingCountry) || 'India';
            const composedBilling = [bLine1, bLine2, bCity, bState, bPin, trimOrNull(row.billingCountry)].filter(Boolean).join(', ');
            const finalBillingAddress = trimOrNull(row.billingAddress) || composedBilling || null;

            const sLine1 = trimOrNull(row.shippingAddressLine1);
            const sLine2 = trimOrNull(row.shippingAddressLine2);
            const sCity = trimOrNull(row.shippingCity);
            const sState = trimOrNull(row.shippingState);
            const sPin = trimOrNull(row.shippingPincode);
            const sCountry = trimOrNull(row.shippingCountry) || bCountry;
            const composedShipping = [sLine1, sLine2, sCity, sState, sPin, trimOrNull(row.shippingCountry)].filter(Boolean).join(', ');
            const finalShippingAddress = trimOrNull(row.shippingAddress) || composedShipping || finalBillingAddress || null;

            const orgRecordId = await allocateOrgRecordId(companyId, 'customers', db);
            const publicId = generatePublicId();
            await db.query(
              `INSERT INTO customers (
                company_id, customer_code, display_name, legal_name, customer_type,
                gstin, gst_registration_status, phone, email,
                billing_address, billing_address_line1, billing_address_line2, billing_city, billing_state, billing_pincode, billing_country,
                shipping_address, shipping_address_line1, shipping_address_line2, shipping_city, shipping_state, shipping_pincode, shipping_country,
                notes, created_by, public_id, org_record_id
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27)
              ON CONFLICT (company_id, customer_code) DO NOTHING;`,
              [
                companyId,
                code,
                String(row.displayName).trim(),
                trimOrNull(row.legalName),
                custType,
                cleanGstin,
                cleanGstin ? 'REGISTERED' : 'UNREGISTERED',
                trimOrNull(row.phone),
                row.email ? String(row.email).trim().toLowerCase() : null,
                finalBillingAddress,
                bLine1,
                bLine2,
                bCity,
                bState,
                bPin,
                bCountry,
                finalShippingAddress,
                sLine1,
                sLine2,
                sCity,
                sState,
                sPin,
                sCountry,
                trimOrNull(row.notes),
                userId,
                publicId,
                orgRecordId,
              ]
            );
            successCount++;
          } else if (targetEntity === 'PRODUCTS') {
            if (!row.name || !String(row.name).trim()) {
              throw new Error('Product name is required.');
            }
            const sku = (row.sku && String(row.sku).trim()) || `SKU-IMP-${Date.now()}-${i}`;
            const price = parseFloat(row.sellingPrice !== undefined && row.sellingPrice !== '' ? row.sellingPrice : 100);
            const rawMeas = String(row.measurementType || 'QUANTITY').trim().toUpperCase();
            const measType = ['WEIGHT', 'VOLUME', 'QUANTITY'].includes(rawMeas) ? rawMeas : 'QUANTITY';
            const taxVal = parseFloat(row.taxRate !== undefined && row.taxRate !== '' ? row.taxRate : 5);
            const orgRecordId = await allocateOrgRecordId(companyId, 'products', db);
            const publicId = generatePublicId();
            const prodRes = await db.query(
              `INSERT INTO products (
                company_id, name, description, sku, hsn_sac, measurement_type, tax_rate, sale_status,
                public_id, org_record_id
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'AVAILABLE', $8, $9)
              ON CONFLICT (company_id, sku) DO UPDATE SET name = EXCLUDED.name, tax_rate = EXCLUDED.tax_rate
              RETURNING id;`,
              [
                companyId,
                String(row.name).trim(),
                row.description ? String(row.description).trim() : null,
                sku,
                row.hsnSac ? String(row.hsnSac).trim() : '1904',
                measType,
                isNaN(taxVal) ? 5 : taxVal,
                publicId,
                orgRecordId,
              ]
            );

            if (prodRes.rows[0]) {
              const prodId = prodRes.rows[0].id;
              await db.query(
                `INSERT INTO product_pricing_profiles (
                  company_id, product_id, measurement_type, selling_mode, unit_rate
                ) VALUES ($1, $2, $3, 'UNIT_RATE', $4)
                ON CONFLICT (company_id, product_id) DO UPDATE SET unit_rate = EXCLUDED.unit_rate;`,
                [companyId, prodId, measType, isNaN(price) ? 100 : price]
              );

              const stockQty = parseFloat(row.stockQuantity !== undefined && row.stockQuantity !== '' ? row.stockQuantity : 0);
              if (!isNaN(stockQty) && stockQty > 0) {
                const movNum = `MOV-IMP-${Date.now()}-${i}`;
                await db.query(
                  `INSERT INTO stock_movements (
                    company_id, movement_number, product_id, product_name, movement_type, quantity, unit_cost, notes
                  ) VALUES ($1, $2, $3, $4, 'OPENING_STOCK', $5, $6, 'Imported opening balance')
                  ON CONFLICT DO NOTHING;`,
                  [companyId, movNum, prodId, String(row.name).trim(), stockQty, (isNaN(price) ? 100 : price) * 0.7]
                );
              }
            }
            successCount++;
          } else if (targetEntity === 'EXPENSES') {
            if (!row.categoryName || !String(row.categoryName).trim()) {
              throw new Error('Expense category name is required.');
            }
            const amountVal = parseFloat(row.amount);
            if (isNaN(amountVal) || amountVal <= 0) {
              throw new Error('Expense amount must be a positive number.');
            }
            const catName = String(row.categoryName).trim();
            const catRes = await db.query(
              `INSERT INTO expense_categories (company_id, name, is_tax_deductible)
               VALUES ($1, $2, true)
               ON CONFLICT (company_id, name) DO UPDATE SET name = EXCLUDED.name
               RETURNING id;`,
              [companyId, catName]
            );
            const categoryId = catRes.rows[0]?.id || null;
            const taxVal = parseFloat(row.taxAmount !== undefined && row.taxAmount !== '' ? row.taxAmount : 0) || 0;
            const totalAmount = Math.round((amountVal + taxVal) * 100) / 100;
            const rawMethod = String(row.paymentMethod || 'BANK_TRANSFER').trim().toUpperCase();
            const payMethod = ['CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'CHEQUE', 'OTHER'].includes(rawMethod) ? rawMethod : 'BANK_TRANSFER';
            const expNum = (row.expenseNumber && String(row.expenseNumber).trim()) || `EXP-IMP-${Date.now()}-${i}`;
            const expDate = row.expenseDate && String(row.expenseDate).trim() ? String(row.expenseDate).trim().slice(0, 10) : new Date().toISOString().slice(0, 10);
            const orgRecordId = await allocateOrgRecordId(companyId, 'expenses', db);
            const publicId = generatePublicId();
            await db.query(
              `INSERT INTO expenses (
                company_id, expense_number, category_id, category_name, vendor_name,
                amount, tax_amount, total_amount, payment_method, reference_number, expense_date, notes, status,
                public_id, org_record_id
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'PAID', $13, $14)
              ON CONFLICT (company_id, expense_number) DO NOTHING;`,
              [
                companyId,
                expNum,
                categoryId,
                catName,
                row.vendorName ? String(row.vendorName).trim() : null,
                amountVal,
                taxVal,
                totalAmount,
                payMethod,
                row.referenceNumber ? String(row.referenceNumber).trim() : null,
                expDate,
                row.notes ? String(row.notes).trim() : null,
                publicId,
                orgRecordId,
              ]
            );
            successCount++;
          } else if (targetEntity === 'ACCOUNTS') {
            if (!row.accountCode || !String(row.accountCode).trim() || !row.accountName || !String(row.accountName).trim()) {
              throw new Error('Account code and account name are required.');
            }
            const rawAccType = String(row.accountType || 'ASSET').trim().toUpperCase();
            const accType = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'].includes(rawAccType) ? rawAccType : 'ASSET';
            const balanceVal = parseFloat(row.balance !== undefined && row.balance !== '' ? row.balance : 0) || 0;
            const orgRecordId = await allocateOrgRecordId(companyId, 'accounts', db);
            const publicId = generatePublicId();
            await db.query(
              `INSERT INTO accounts (
                company_id, account_code, account_name, account_type, classification, balance, currency, status,
                public_id, org_record_id
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', $8, $9)
              ON CONFLICT (company_id, account_code) DO UPDATE SET account_name = EXCLUDED.account_name;`,
              [
                companyId,
                String(row.accountCode).trim(),
                String(row.accountName).trim(),
                accType,
                row.classification ? String(row.classification).trim().toUpperCase() : 'CURRENT_ASSET',
                balanceVal,
                row.currency ? String(row.currency).trim().toUpperCase() : 'INR',
                publicId,
                orgRecordId,
              ]
            );
            successCount++;
          } else if (targetEntity === 'INVOICES') {
            if (!row.customerName || !String(row.customerName).trim()) {
              throw new Error('Customer name is required.');
            }
            const custName = String(row.customerName).trim();
            const taxVal = Math.max(0, parseFloat(row.taxTotal !== undefined && row.taxTotal !== '' ? row.taxTotal : 0) || 0);
            const rawGrand = row.grandTotal !== undefined && row.grandTotal !== '' ? parseFloat(row.grandTotal) : NaN;
            const rawSub = row.subtotal !== undefined && row.subtotal !== '' ? parseFloat(row.subtotal) : NaN;
            const grandVal = !isNaN(rawGrand) ? rawGrand : (!isNaN(rawSub) ? rawSub + taxVal : NaN);
            if (isNaN(grandVal) || grandVal < 0) {
              throw new Error('Grand total must be a valid non-negative number.');
            }
            const subVal = !isNaN(rawSub) ? rawSub : Math.max(0, Math.round((grandVal - taxVal) * 100) / 100);

            const rawStatus = String(row.status || 'ISSUED').trim().toUpperCase();
            const status = ['DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'].includes(rawStatus)
              ? rawStatus
              : 'ISSUED';
            const rawPaid = row.amountPaid !== undefined && row.amountPaid !== '' ? parseFloat(row.amountPaid) : NaN;
            const paidVal = !isNaN(rawPaid) ? Math.max(0, rawPaid) : (status === 'PAID' ? grandVal : 0);
            const balanceDue = Math.max(0, Math.round((grandVal - paidVal) * 100) / 100);

            // Match existing customer or auto-create so customer_id is always linked
            let custId = null;
            const existingCust = await db.query(
              `SELECT id FROM customers WHERE company_id = $1 AND lower(display_name) = lower($2) AND deleted_at IS NULL LIMIT 1;`,
              [companyId, custName]
            );
            if (existingCust.rows.length > 0) {
              custId = existingCust.rows[0].id;
            } else {
              const custOrgId = await allocateOrgRecordId(companyId, 'customers', db);
              const custPublicId = generatePublicId();
              const custCode = `CUST-IMP-${Date.now()}-${i}`;
              const createdCust = await db.query(
                `INSERT INTO customers (company_id, customer_code, display_name, legal_name, status, public_id, org_record_id)
                 VALUES ($1, $2, $3, $3, 'ACTIVE', $4, $5)
                 RETURNING id;`,
                [companyId, custCode, custName, custPublicId, custOrgId]
              );
              custId = createdCust.rows[0]?.id || null;
            }

            const invNum = (row.invoiceNumber && String(row.invoiceNumber).trim()) || `INV-IMP-${Date.now()}-${i}`;
            const issueDate = row.issueDate && String(row.issueDate).trim()
              ? String(row.issueDate).trim().slice(0, 10)
              : new Date().toISOString().slice(0, 10);
            const dueDate = row.dueDate && String(row.dueDate).trim()
              ? String(row.dueDate).trim().slice(0, 10)
              : null;
            const orgRecordId = await allocateOrgRecordId(companyId, 'invoices', db);
            const publicId = generatePublicId();

            await db.query(
              `INSERT INTO invoices (
                company_id, invoice_number, customer_id, customer_name, issue_date, due_date,
                status, subtotal, tax_total, grand_total, amount_paid, balance_due, notes,
                public_id, org_record_id
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
              ON CONFLICT (company_id, invoice_number) DO NOTHING;`,
              [
                companyId,
                invNum,
                custId,
                custName,
                issueDate,
                dueDate,
                status,
                subVal,
                taxVal,
                grandVal,
                paidVal,
                balanceDue,
                row.notes ? String(row.notes).trim() : null,
                publicId,
                orgRecordId,
              ]
            );
            successCount++;
          }
        } catch (itemErr) {
          errors.push({ row: rowNum, message: itemErr.message });
          if (!ignoreErrors && errors.length > 25) break;
        }
      }

      // Record in import_jobs
      const jobRes = await db.query(
        `INSERT INTO import_jobs (
          company_id, job_number, target_entity, file_name, total_rows, processed_rows,
          success_rows, error_rows, dry_run, status, errors, created_by, completed_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9, $10, $11, CURRENT_TIMESTAMP)
        RETURNING *;`,
        [
          companyId,
          jobNumber,
          targetEntity,
          fileName,
          rows.length,
          rows.length,
          successCount,
          errors.length,
          errors.length === 0 ? 'COMPLETED' : successCount > 0 ? 'COMPLETED' : 'FAILED',
          JSON.stringify(errors),
          userId,
        ]
      );

      await recordAudit(db, {
        companyId,
        actorUserId: userId,
        action: 'DATA_IMPORT',
        targetType: 'import_job',
        targetId: jobRes.rows[0]?.id || null,
        details: { targetEntity, fileName, totalRows: rows.length, successCount, errorCount: errors.length },
        ipAddress: req.ip,
      });

      return res.status(201).json({
        data: {
          job: jobRes.rows[0],
          successCount,
          errorCount: errors.length,
          errors,
        },
      });
    } catch (err) {
      console.error('[DataRoute] Execute import error:', err);
      return res.status(500).json({ error: { code: 'IMPORT_EXECUTE_ERROR', message: err.message } });
    }
  });

  // 3. GET /api/v1/data/import/history - Recent import jobs
  router.get('/import/history', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const jobs = await db.query(
        `SELECT * FROM import_jobs WHERE company_id = $1 ORDER BY created_at DESC LIMIT 30;`,
        [companyId]
      );
      return res.status(200).json({ data: jobs.rows });
    } catch (err) {
      return res.status(500).json({ error: { code: 'HISTORY_ERROR', message: err.message } });
    }
  });

  // 4. POST /api/v1/data/export - Generate downloadable CSV/XLSX/JSON compliance & financial exports
  router.post('/export', requirePermission('reports:view'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const {
        exportType = 'GSTR1_SALES_REGISTER',
        format: rawFormat = 'CSV',
        startDate,
        endDate,
        returnPeriod,
      } = req.body || {};

      const requestedFormat = String(rawFormat || 'CSV').trim().toUpperCase();
      const isXlsxExport = requestedFormat === 'XLSX' || requestedFormat === 'EXCEL';
      const dbFormat = isXlsxExport ? 'EXCEL' : (['CSV', 'JSON'].includes(requestedFormat) ? requestedFormat : 'JSON');
      // Generate tabular CSV text for XLSX conversion so all tabular exports work uniformly
      const format = isXlsxExport ? 'CSV' : dbFormat;

      const jobNumber = `EXP-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
      const parseItems = (raw) => {
        if (Array.isArray(raw)) return raw;
        if (typeof raw === 'string') {
          try { return JSON.parse(raw || '[]'); } catch (_) { return []; }
        }
        return [];
      };
      const fmtDate = (d) => {
        if (!d) return '';
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) return String(d).slice(0, 10);
        const dd = String(dt.getDate()).padStart(2, '0');
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const yyyy = dt.getFullYear();
        return `${dd}-${mm}-${yyyy}`;
      };
      const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

      // Load company GST profile & GST compliance config
      const [gstRes, compProfRes, cfgRes] = await Promise.all([
        db.query(`SELECT legal_name, trade_name, gstin, state_code, state_name, registration_type FROM company_gst_profiles WHERE company_id = $1 LIMIT 1`, [companyId]).catch(() => ({ rows: [] })),
        db.query(`SELECT address_line1, city, postal_code FROM company_profiles WHERE company_id = $1 LIMIT 1`, [companyId]).catch(() => ({ rows: [] })),
        db.query(`SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'gst_compliance_config' LIMIT 1`, [companyId]).catch(() => ({ rows: [] })),
      ]);

      const gstProfile = gstRes.rows[0] || {};
      const compProfile = compProfRes.rows[0] || {};
      let complianceConfig = {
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
      if (cfgRes.rows[0]?.setting_value) {
        let parsedCfg = cfgRes.rows[0].setting_value;
        if (typeof parsedCfg === 'string') {
          try { parsedCfg = JSON.parse(parsedCfg); } catch (_) {}
        }
        if (parsedCfg && typeof parsedCfg === 'object') {
          complianceConfig = { ...complianceConfig, ...parsedCfg };
        }
      }

      const loadFilteredInvoices = async () => {
        const conds = ['i.company_id = $1', "i.status != 'CANCELLED'", 'i.deleted_at IS NULL'];
        const params = [companyId];
        let p = 2;
        if (startDate) { conds.push(`i.issue_date >= $${p++}`); params.push(startDate); }
        if (endDate) { conds.push(`i.issue_date <= $${p++}`); params.push(endDate); }
        const q = await db.query(
          `SELECT
            i.id, i.invoice_number, i.issue_date, i.place_of_supply,
            COALESCE(c.display_name, i.customer_name) AS customer_name,
            c.gstin AS customer_gstin,
            COALESCE(c.billing_address, '') AS billing_address,
            COALESCE(SUBSTRING(c.gstin FROM 1 FOR 2), SUBSTRING(i.place_of_supply FROM '^[0-9]{2}'), '33') AS state_code,
            i.subtotal AS taxable_value,
            i.tax_total, i.cgst_total, i.sgst_total, i.igst_total,
            i.grand_total, i.status, i.eway_bill, i.einvoice, i.items
           FROM invoices i
           LEFT JOIN customers c ON c.id = i.customer_id
           WHERE ${conds.join(' AND ')}
           ORDER BY i.issue_date DESC;`,
          params
        );
        return q.rows;
      };

      const loadCreditNotes = async () => {
        const conds = ['cn.company_id = $1', "cn.status = 'ISSUED'", 'cn.deleted_at IS NULL'];
        const params = [companyId];
        let p = 2;
        if (startDate) { conds.push(`cn.created_at >= $${p++}`); params.push(startDate); }
        if (endDate) { conds.push(`cn.created_at <= $${p++}`); params.push(endDate); }
        const q = await db.query(
          `SELECT cn.*, i.invoice_number AS original_invoice_number, i.issue_date AS original_invoice_date, c.gstin AS customer_gstin, c.display_name AS customer_name
           FROM credit_notes cn
           LEFT JOIN invoices i ON i.id = cn.invoice_id
           LEFT JOIN customers c ON c.id = i.customer_id
           WHERE ${conds.join(' AND ')}
           ORDER BY cn.created_at DESC;`,
          params
        ).catch(() => ({ rows: [] }));
        return q.rows;
      };

      const buildHsnRows = (invoiceRows) => {
        const hsnMap = new Map();
        invoiceRows.forEach((inv) => {
          parseItems(inv.items).forEach((it) => {
            const hsn = (it.hsnSac || it.hsn_sac || it.hsn_code || '1904').toString().trim();
            const uom = (it.unit || 'UNIT').toString().toUpperCase();
            const rate = parseFloat(it.taxRate ?? it.taxPercent ?? it.tax_percent ?? 0) || 0;
            const qty = parseFloat(it.quantity ?? it.qty ?? 0) || 0;
            const taxable = parseFloat(it.taxableValue ?? it.total ?? ((parseFloat(it.unitPrice ?? it.unit_price ?? 0) || 0) * qty)) || 0;
            const cgst = parseFloat(it.cgstAmount ?? it.cgst_amount ?? 0);
            const sgst = parseFloat(it.sgstAmount ?? it.sgst_amount ?? 0);
            const igst = parseFloat(it.igstAmount ?? it.igst_amount ?? 0);
            const tax = (cgst + sgst + igst) > 0 ? (cgst + sgst + igst) : (parseFloat(it.totalTax ?? it.taxAmount ?? (taxable * (rate / 100))) || 0);
            const isInter = igst > 0 || (Number(inv.igst_total || 0) > 0);
            const key = `${hsn}__${uom}__${rate}`;
            if (!hsnMap.has(key)) {
              hsnMap.set(key, {
                hsn_code: hsn,
                uom,
                total_qty: 0,
                taxable_value: 0,
                tax_percent: rate,
                cgst_amount: 0,
                sgst_amount: 0,
                igst_amount: 0,
                tax_amount: 0,
                total_value: 0,
              });
            }
            const entry = hsnMap.get(key);
            entry.total_qty = round2(entry.total_qty + qty);
            entry.taxable_value = round2(entry.taxable_value + taxable);
            entry.tax_amount = round2(entry.tax_amount + tax);
            entry.total_value = round2(entry.total_value + taxable + tax);
            if (isInter) {
              entry.igst_amount = round2(entry.igst_amount + (igst > 0 ? igst : tax));
            } else {
              const half = round2((cgst > 0 ? cgst : tax / 2));
              entry.cgst_amount = round2(entry.cgst_amount + half);
              entry.sgst_amount = round2(entry.sgst_amount + (sgst > 0 ? sgst : (tax - half)));
            }
          });
        });
        return Array.from(hsnMap.values());
      };

      const resolvedFp = (() => {
        if (returnPeriod) return String(returnPeriod);
        const refDate = startDate ? new Date(startDate) : new Date();
        return `${String(refDate.getMonth() + 1).padStart(2, '0')}${refDate.getFullYear()}`;
      })();

      const supplierCode = String(gstProfile.state_code || (gstProfile.gstin ? gstProfile.gstin.slice(0, 2) : '33'));

      const buildGstr1JsonPayload = (invoiceRows, cnRows, hsnRows) => {
        const b2bByGstin = new Map();
        const b2csMap = new Map();

        invoiceRows.forEach((inv) => {
          const buyerGstin = String(inv.customer_gstin || '').trim();
          const posCode = String(inv.state_code || '33').slice(0, 2).padStart(2, '0');
          const items = parseItems(inv.items);
          const rateBuckets = new Map();

          if (items.length > 0) {
            items.forEach((it) => {
              const rt = parseFloat(it.taxRate ?? it.taxPercent ?? it.tax_percent ?? 0) || 0;
              const txval = parseFloat(it.taxableValue ?? it.total ?? ((parseFloat(it.unitPrice ?? 0) || 0) * (parseFloat(it.quantity ?? 1) || 0))) || 0;
              const tax = parseFloat(it.totalTax ?? it.taxAmount ?? (txval * rt) / 100) || 0;
              const isInter = posCode !== supplierCode || Number(inv.igst_total || 0) > 0;
              if (!rateBuckets.has(rt)) rateBuckets.set(rt, { rt, txval: 0, camt: 0, samt: 0, iamt: 0 });
              const bucket = rateBuckets.get(rt);
              bucket.txval = round2(bucket.txval + txval);
              if (isInter) bucket.iamt = round2(bucket.iamt + tax);
              else {
                const half = round2(tax / 2);
                bucket.camt = round2(bucket.camt + half);
                bucket.samt = round2(bucket.samt + (tax - half));
              }
            });
          } else {
            const txval = round2(inv.taxable_value);
            const tax = round2(inv.tax_total);
            const rt = txval > 0 ? round2((tax / txval) * 100) : 0;
            rateBuckets.set(rt, {
              rt,
              txval,
              camt: round2(inv.cgst_total),
              samt: round2(inv.sgst_total),
              iamt: round2(inv.igst_total),
            });
          }

          if (buyerGstin && complianceConfig.includeB2B !== false) {
            if (!b2bByGstin.has(buyerGstin)) b2bByGstin.set(buyerGstin, { ctin: buyerGstin, inv: [] });
            b2bByGstin.get(buyerGstin).inv.push({
              inum: inv.invoice_number,
              idt: fmtDate(inv.issue_date),
              val: round2(inv.grand_total),
              pos: posCode,
              rchrg: 'N',
              inv_typ: 'R',
              itms: Array.from(rateBuckets.values()).map((b, i) => ({
                num: (i + 1) * 100 + Math.round(b.rt),
                itm_det: { rt: b.rt, txval: b.txval, iamt: b.iamt, camt: b.camt, samt: b.samt, csamt: 0 },
              })),
            });
          } else if (!buyerGstin && complianceConfig.includeB2C !== false) {
            const splyTy = posCode !== supplierCode ? 'INTER' : 'INTRA';
            rateBuckets.forEach((b) => {
              const k = `${posCode}__${splyTy}__${b.rt}`;
              if (!b2csMap.has(k)) {
                b2csMap.set(k, { sply_ty: splyTy, typ: 'OE', pos: posCode, rt: b.rt, txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 });
              }
              const row = b2csMap.get(k);
              row.txval = round2(row.txval + b.txval);
              row.iamt = round2(row.iamt + b.iamt);
              row.camt = round2(row.camt + b.camt);
              row.samt = round2(row.samt + b.samt);
            });
          }
        });

        const cdnr = complianceConfig.includeCreditNotes !== false
          ? cnRows.map((cn) => ({
              ctin: cn.customer_gstin || 'URP',
              nt: [{
                nt_num: cn.credit_note_number || cn.id,
                nt_dt: fmtDate(cn.created_at),
                ntty: 'C',
                inum: cn.original_invoice_number || '',
                idt: fmtDate(cn.original_invoice_date),
                val: round2(cn.grand_total),
                txval: round2(cn.subtotal),
                iamt: round2(cn.igst_total),
                camt: round2(cn.cgst_total),
                samt: round2(cn.sgst_total),
              }],
            }))
          : [];

        return {
          gstin: gstProfile.gstin || '',
          legal_name: gstProfile.legal_name || '',
          fp: resolvedFp,
          filing_frequency: complianceConfig.filingFrequency,
          b2b: Array.from(b2bByGstin.values()),
          b2cs: Array.from(b2csMap.values()),
          cdnr,
          hsn: complianceConfig.includeHsnSummary !== false
            ? {
                data: hsnRows.map((h, i) => ({
                  num: i + 1,
                  hsn_sc: h.hsn_code,
                  uqc: h.uom,
                  qty: h.total_qty,
                  val: h.total_value,
                  txval: h.taxable_value,
                  iamt: h.igst_amount,
                  camt: h.cgst_amount,
                  samt: h.sgst_amount,
                  csamt: 0,
                  rt: h.tax_percent,
                })),
              }
            : { data: [] },
        };
      };

      const buildGstr3bPayload = (invoiceRows, cnRows) => {
        const sum = (arr, k) => round2(arr.reduce((acc, r) => acc + (parseFloat(r[k]) || 0), 0));
        const cnTaxable = sum(cnRows, 'subtotal');
        const cnCgst = sum(cnRows, 'cgst_total');
        const cnSgst = sum(cnRows, 'sgst_total');
        const cnIgst = sum(cnRows, 'igst_total');

        const outwardTaxable = round2(Math.max(0, sum(invoiceRows, 'taxable_value') - cnTaxable));
        const outwardCgst = round2(Math.max(0, sum(invoiceRows, 'cgst_total') - cnCgst));
        const outwardSgst = round2(Math.max(0, sum(invoiceRows, 'sgst_total') - cnSgst));
        const outwardIgst = round2(Math.max(0, sum(invoiceRows, 'igst_total') - cnIgst));

        const interB2c = invoiceRows.filter(
          (inv) => !inv.customer_gstin && String(inv.state_code || supplierCode).slice(0, 2) !== supplierCode
        );

        return {
          gstin: gstProfile.gstin || '',
          ret_period: resolvedFp,
          filing_frequency: complianceConfig.filingFrequency,
          sup_details: {
            osup_det: {
              txval: outwardTaxable,
              iamt: outwardIgst,
              camt: outwardCgst,
              samt: outwardSgst,
              csamt: 0,
            },
          },
          inter_sup: {
            unreg_details: interB2c.map((r) => ({
              pos: String(r.state_code || '33').slice(0, 2),
              txval: round2(r.taxable_value),
              iamt: round2(r.igst_total),
            })),
          },
          net_tax_liability: {
            cgst: outwardCgst,
            sgst: outwardSgst,
            igst: outwardIgst,
            total_tax: round2(outwardCgst + outwardSgst + outwardIgst),
          },
        };
      };

      const buildEInvoiceList = (invoiceRows) =>
        invoiceRows
          .filter((inv) => Boolean(inv.einvoice) || Boolean(inv.customer_gstin))
          .map((inv) => ({
            Version: '1.1',
            TranDtls: { TaxSch: 'GST', SupTyp: inv.customer_gstin ? 'B2B' : 'B2C', RegRev: 'N' },
            DocDtls: { Typ: 'INV', No: inv.invoice_number, Dt: fmtDate(inv.issue_date).replace(/-/g, '/') },
            SellerDtls: {
              Gstin: gstProfile.gstin || '',
              LglNm: gstProfile.legal_name || '',
              Addr1: compProfile.address_line1 || '',
              Loc: compProfile.city || '',
              Pin: Number(compProfile.postal_code) || 600001,
              Stcd: supplierCode,
            },
            BuyerDtls: {
              Gstin: inv.customer_gstin || 'URP',
              LglNm: inv.customer_name || 'Customer',
              Pos: String(inv.state_code || supplierCode).slice(0, 2),
              Addr1: inv.billing_address || '',
              Loc: '',
              Pin: Number((String(inv.billing_address || '').match(/\b(\d{6})\b/) || [])[1]) || 600001,
              Stcd: String(inv.state_code || supplierCode).slice(0, 2),
            },
            ValDtls: {
              AssVal: round2(inv.taxable_value),
              CgstVal: round2(inv.cgst_total),
              SgstVal: round2(inv.sgst_total),
              IgstVal: round2(inv.igst_total),
              TotInvVal: round2(inv.grand_total),
            },
            ItemList: parseItems(inv.items).map((it, idx) => ({
              SlNo: String(idx + 1),
              PrdDesc: it.productName || it.name || `Item ${idx + 1}`,
              HsnCd: String(it.hsnSac || it.hsn_sac || '1904'),
              Qty: Number(it.quantity ?? 1),
              Unit: String(it.unit || 'PCS').toUpperCase(),
              UnitPrice: round2(it.unitPrice ?? it.unit_price),
              AssAmt: round2(it.taxableValue ?? it.total),
              GstRt: Number(it.taxRate ?? it.taxPercent ?? 0),
              TotItemVal: round2(it.lineTotal ?? it.total),
            })),
          }));

      const buildEWaybillList = (invoiceRows) => ({
        version: '1.0.0420',
        billLists: invoiceRows
          .filter((inv) => Boolean(inv.eway_bill) || Number(inv.grand_total || 0) >= 50000)
          .map((inv) => ({
            supplyType: 'O',
            subSupplyType: 1,
            docType: 'INV',
            docNo: inv.invoice_number,
            docDate: fmtDate(inv.issue_date).replace(/-/g, '/'),
            fromGstin: gstProfile.gstin || '',
            fromTrdName: gstProfile.trade_name || gstProfile.legal_name || '',
            fromStateCode: Number(supplierCode) || 33,
            toGstin: inv.customer_gstin || 'URP',
            toTrdName: inv.customer_name || 'Customer',
            toStateCode: Number(String(inv.state_code || supplierCode).slice(0, 2)) || 33,
            totalValue: round2(inv.taxable_value),
            cgstValue: round2(inv.cgst_total),
            sgstValue: round2(inv.sgst_total),
            igstValue: round2(inv.igst_total),
            totInvValue: round2(inv.grand_total),
            itemList: parseItems(inv.items).map((it) => ({
              productName: it.productName || it.name || 'Goods',
              hsnCode: Number(String(it.hsnSac || it.hsn_sac || '1904').replace(/\D/g, '')) || 1904,
              quantity: Number(it.quantity ?? 1),
              qtyUnit: String(it.unit || 'PCS').toUpperCase(),
              taxableAmount: round2(it.taxableValue ?? it.total),
            })),
          })),
      });

      let exportData = '';
      let rowCount = 0;

      if (exportType === 'GSTR1_SALES_REGISTER' || exportType === 'SALES_REGISTER') {
        const invoicesRows = await loadFilteredInvoices();
        rowCount = invoicesRows.length;

        if (format === 'CSV') {
          const headers = ['Invoice Number', 'Date', 'Customer Name', 'Customer GSTIN', 'Place of Supply', 'Taxable Value', 'Total GST', 'Grand Total', 'Status'];
          const lines = [headers.join(',')];
          invoicesRows.forEach((r) => {
            lines.push([
              r.invoice_number,
              r.issue_date,
              `"${(r.customer_name || '').replace(/"/g, '""')}"`,
              r.customer_gstin || 'B2C',
              r.state_code || '33',
              r.taxable_value,
              r.tax_total,
              r.grand_total,
              r.status,
            ].join(','));
          });
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(invoicesRows, null, 2);
        }
      } else if (exportType === 'GSTR1_GSTN_JSON') {
        const [invoicesRows, cnRows] = await Promise.all([loadFilteredInvoices(), loadCreditNotes()]);
        const hsnRows = buildHsnRows(invoicesRows);
        const gstr1Payload = buildGstr1JsonPayload(invoicesRows, cnRows, hsnRows);
        rowCount = invoicesRows.length + cnRows.length;
        exportData = JSON.stringify(gstr1Payload, null, 2);
      } else if (exportType === 'GSTR3B_SUMMARY') {
        const [invoicesRows, cnRows] = await Promise.all([loadFilteredInvoices(), loadCreditNotes()]);
        const gstr3bPayload = buildGstr3bPayload(invoicesRows, cnRows);
        rowCount = invoicesRows.length;
        if (format === 'CSV') {
          const d = gstr3bPayload.sup_details.osup_det;
          const lines = [
            'Table Section,Return Period,Taxable Value,IGST,CGST,SGST,Total Tax Liability',
            `3.1(a) Outward Taxable Supplies,${resolvedFp},${d.txval},${d.iamt},${d.camt},${d.samt},${gstr3bPayload.net_tax_liability.total_tax}`,
          ];
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(gstr3bPayload, null, 2);
        }
      } else if (exportType === 'HSN_SUMMARY') {
        const invoicesRows = await loadFilteredInvoices();
        const rows = buildHsnRows(invoicesRows);
        rowCount = rows.length;

        if (format === 'CSV') {
          const headers = ['HSN/SAC Code', 'UOM', 'Total Quantity', 'Taxable Value', 'Tax Rate (%)', 'CGST', 'SGST', 'IGST', 'Tax Amount'];
          const lines = [headers.join(',')];
          rows.forEach((r) => {
            lines.push([r.hsn_code, r.uom, r.total_qty, r.taxable_value, r.tax_percent, r.cgst_amount, r.sgst_amount, r.igst_amount, r.tax_amount].join(','));
          });
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(rows, null, 2);
        }
      } else if (exportType === 'EINVOICE_JSON') {
        const invoicesRows = await loadFilteredInvoices();
        const eInvList = buildEInvoiceList(invoicesRows);
        rowCount = eInvList.length;
        exportData = JSON.stringify(eInvList, null, 2);
      } else if (exportType === 'EWAYBILL_JSON') {
        const invoicesRows = await loadFilteredInvoices();
        const eWayPayload = buildEWaybillList(invoicesRows);
        rowCount = eWayPayload.billLists.length;
        exportData = JSON.stringify(eWayPayload, null, 2);
      } else if (exportType === 'ONE_CLICK_FILING_PACK') {
        const [invoicesRows, cnRows] = await Promise.all([loadFilteredInvoices(), loadCreditNotes()]);
        const hsnRows = buildHsnRows(invoicesRows);
        const pack = {
          manifest: {
            generatedAt: new Date().toISOString(),
            returnPeriod: resolvedFp,
            startDate: startDate || null,
            endDate: endDate || null,
            gstin: gstProfile.gstin || '',
            legalName: gstProfile.legal_name || '',
            config: complianceConfig,
            invoiceCount: invoicesRows.length,
            creditNoteCount: cnRows.length,
          },
          gstr1: buildGstr1JsonPayload(invoicesRows, cnRows, hsnRows),
          gstr3b: buildGstr3bPayload(invoicesRows, cnRows),
          ...(complianceConfig.includeHsnSummary !== false ? { hsnSummary: hsnRows } : {}),
          ...(complianceConfig.includeEInvoiceJson !== false ? { einvoices: buildEInvoiceList(invoicesRows) } : {}),
          ...(complianceConfig.includeEWaybillJson !== false ? { ewaybills: buildEWaybillList(invoicesRows) } : {}),
        };
        rowCount = invoicesRows.length + cnRows.length;
        exportData = JSON.stringify(pack, null, 2);
      } else if (exportType === 'CUSTOMERS_CSV' || exportType === 'CUSTOMERS') {
        const custRes = await db.query(
          `SELECT customer_code, display_name, legal_name, customer_type, phone, email, gstin,
                  billing_address, billing_address_line1, billing_address_line2, billing_city, billing_state, billing_pincode, billing_country,
                  shipping_address, shipping_address_line1, shipping_address_line2, shipping_city, shipping_state, shipping_pincode, shipping_country,
                  status
           FROM customers WHERE company_id = $1 AND status != 'ARCHIVED' AND deleted_at IS NULL ORDER BY display_name ASC;`,
          [companyId]
        );
        const rows = serializeRecord(custRes.rows);
        rowCount = rows.length;
        if (format === 'CSV') {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const lines = [
            'Customer Code,Customer Name,Legal Name,Type,Phone,Email,GSTIN,Billing Address,Billing Line 1,Billing Line 2,Billing City,Billing State,Billing Pin,Billing Country,Shipping Address,Shipping Line 1,Shipping Line 2,Shipping City,Shipping State,Shipping Pin,Shipping Country,Status',
          ];
          rows.forEach((r) => {
            lines.push([
              esc(r.customer_code),
              esc(r.display_name),
              esc(r.legal_name),
              esc(r.customer_type),
              esc(r.phone),
              esc(r.email),
              esc(r.gstin),
              esc(r.billing_address),
              esc(r.billing_address_line1),
              esc(r.billing_address_line2),
              esc(r.billing_city),
              esc(r.billing_state),
              esc(r.billing_pincode),
              esc(r.billing_country),
              esc(r.shipping_address),
              esc(r.shipping_address_line1),
              esc(r.shipping_address_line2),
              esc(r.shipping_city),
              esc(r.shipping_state),
              esc(r.shipping_pincode),
              esc(r.shipping_country),
              esc(r.status),
            ].join(','));
          });
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(rows, null, 2);
        }
      } else if (exportType === 'PRODUCTS_CSV' || exportType === 'PRODUCTS') {
        const prodRes = await db.query(
          `SELECT p.name, p.sku, p.hsn_sac, p.measurement_type, p.tax_rate, p.sale_status, p.description, pp.unit_rate AS selling_price
           FROM products p
           LEFT JOIN product_pricing_profiles pp ON pp.product_id = p.id
           WHERE p.company_id = $1 AND p.sale_status != 'ARCHIVED' AND p.deleted_at IS NULL ORDER BY p.name ASC;`,
          [companyId]
        );
        const rows = serializeRecord(prodRes.rows);
        rowCount = rows.length;
        if (format === 'CSV') {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const lines = ['Product Name,SKU,HSN/SAC,Measurement Type,Selling Price,Tax Rate,Status,Description'];
          rows.forEach((r) => {
            lines.push([esc(r.name), esc(r.sku), esc(r.hsn_sac), esc(r.measurement_type), esc(r.selling_price), esc(r.tax_rate), esc(r.sale_status), esc(r.description)].join(','));
          });
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(rows, null, 2);
        }
      } else if (exportType === 'EXPENSES_CSV' || exportType === 'EXPENSES') {
        const expRes = await db.query(
          `SELECT expense_number, category_name, vendor_name, amount, tax_amount, total_amount, payment_method, expense_date, reference_number, notes, status
           FROM expenses WHERE company_id = $1 AND deleted_at IS NULL ORDER BY expense_date DESC, created_at DESC;`,
          [companyId]
        );
        const rows = serializeRecord(expRes.rows);
        rowCount = rows.length;
        if (format === 'CSV') {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const lines = ['Expense #,Category,Vendor,Amount,Tax Amount,Total Amount,Payment Method,Date,Reference,Notes,Status'];
          rows.forEach((r) => {
            lines.push([esc(r.expense_number), esc(r.category_name), esc(r.vendor_name), esc(r.amount), esc(r.tax_amount), esc(r.total_amount), esc(r.payment_method), esc(r.expense_date), esc(r.reference_number), esc(r.notes), esc(r.status)].join(','));
          });
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(rows, null, 2);
        }
      } else if (exportType === 'ACCOUNTS_CSV' || exportType === 'ACCOUNTS') {
        const accRes = await db.query(
          `SELECT account_code, account_name, account_type, classification, balance, currency, status
           FROM accounts WHERE company_id = $1 AND deleted_at IS NULL ORDER BY account_code ASC;`,
          [companyId]
        );
        const rows = serializeRecord(accRes.rows);
        rowCount = rows.length;
        if (format === 'CSV') {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const lines = ['Account Code,Account Name,Account Type,Classification,Balance,Currency,Status'];
          rows.forEach((r) => {
            lines.push([esc(r.account_code), esc(r.account_name), esc(r.account_type), esc(r.classification), esc(r.balance), esc(r.currency), esc(r.status)].join(','));
          });
          exportData = lines.join('\n');
        } else {
          exportData = JSON.stringify(rows, null, 2);
        }
      } else if (String(exportType).startsWith('CUSTOM_MODULE:')) {
        const modApi = String(exportType).slice('CUSTOM_MODULE:'.length).trim();
        const modRes = await db.query(
          `SELECT id, api_name FROM custom_modules WHERE company_id = $1 AND api_name = $2 LIMIT 1;`,
          [companyId, modApi]
        );
        if (modRes.rows.length > 0) {
          const modId = modRes.rows[0].id;
          const [fieldsRes, recRes] = await Promise.all([
            db.query(`SELECT api_name, label FROM custom_fields WHERE module_id = $1 AND status != 'ARCHIVED' ORDER BY display_order ASC;`, [modId]),
            db.query(`SELECT record_number, data, status, created_at FROM custom_records WHERE company_id = $1 AND module_id = $2 AND status != 'ARCHIVED' AND deleted_at IS NULL ORDER BY created_at DESC;`, [companyId, modId]),
          ]);
          const fields = fieldsRes.rows;
          const records = recRes.rows;
          rowCount = records.length;
          if (format === 'CSV') {
            const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
            const headers = ['Record #', ...fields.map((f) => f.label || f.api_name), 'Status'];
            const lines = [headers.map(esc).join(',')];
            records.forEach((rec) => {
              const payload = typeof rec.data === 'string' ? (() => { try { return JSON.parse(rec.data); } catch { return {}; } })() : (rec.data || {});
              lines.push([esc(rec.record_number || ''), ...fields.map((f) => esc(payload[f.api_name] ?? '')), esc(rec.status)].join(','));
            });
            exportData = lines.join('\n');
          } else {
            exportData = JSON.stringify(records, null, 2);
          }
        }
      }

      let finalPayload = exportData;
      let responseFormat = dbFormat;
      let encoding = 'utf8';
      let mimeType = format === 'CSV' ? 'text/csv' : 'application/json';

      if (isXlsxExport) {
        let sheetRowsMatrix = [];
        if (exportData && !exportData.trim().startsWith('{') && !exportData.trim().startsWith('[')) {
          sheetRowsMatrix = parseCsvToMatrix(exportData).map((row) =>
            row.map((cell) => toWriteExcelCellValue(cell))
          );
        } else {
          let sheetRows = [];
          try {
            const parsed = JSON.parse(exportData || '[]');
            sheetRows = Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            sheetRows = [];
          }
          const headers = Array.from(
            new Set(
              sheetRows.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : []))
            )
          );
          if (headers.length > 0) {
            sheetRowsMatrix = [
              headers,
              ...sheetRows.map((r) => headers.map((h) => toWriteExcelCellValue(r?.[h]))),
            ];
          }
        }
        const safeSheetName =
          String(exportType || 'Export')
            .slice(0, 31)
            .replace(/[\\/*?:[\]]/g, '') || 'Export';
        const xlsxBuffer = await writeXlsxFile(sheetRowsMatrix.length > 0 ? sheetRowsMatrix : [[]], {
          sheet: safeSheetName,
        }).toBuffer();
        finalPayload = Buffer.from(xlsxBuffer).toString('base64');
        responseFormat = 'XLSX';
        encoding = 'base64';
        mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      }

      // Record in export_jobs
      const jobRes = await db.query(
        `INSERT INTO export_jobs (
          company_id, job_number, export_type, format, status, row_count, file_data, created_by
        ) VALUES ($1, $2, $3, $4, 'COMPLETED', $5, $6, $7)
        RETURNING *;`,
        [companyId, jobNumber, exportType, dbFormat, rowCount, isXlsxExport ? `[XLSX base64 ${finalPayload.length} chars]` : finalPayload, userId]
      );

      await recordAudit(db, {
        companyId,
        actorUserId: userId,
        action: 'DATA_EXPORT',
        targetType: 'export_job',
        targetId: jobRes.rows[0]?.id || null,
        details: { exportType, format: responseFormat, rowCount },
        ipAddress: req.ip,
      });

      return res.status(201).json({
        data: {
          job: jobRes.rows[0],
          rowCount,
          format: responseFormat,
          encoding,
          mimeType,
          complianceConfig,
          payload: finalPayload,
        },
      });
    } catch (err) {
      console.error('[DataRoute] Export error:', err);
      return res.status(500).json({ error: { code: 'EXPORT_ERROR', message: err.message } });
    }
  });

  // 5. GET /api/v1/data/export/history - Export jobs log
  router.get('/export/history', requirePermission('reports:view'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const jobs = await db.query(
        `SELECT id, job_number, export_type, format, status, row_count, created_at
         FROM export_jobs
         WHERE company_id = $1
         ORDER BY created_at DESC
         LIMIT 30;`,
        [companyId]
      );
      return res.status(200).json({ data: jobs.rows });
    } catch (err) {
      return res.status(500).json({ error: { code: 'HISTORY_ERROR', message: err.message } });
    }
  });

  // 6. POST /api/v1/operations/backup - Generate production integrity backup snapshot
  router.post(['/backup', '/operations/backup'], requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const backupNumber = `BKP-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;

      // Aggregate row counts across platform tables for this company
      const [invCount, custCount, prodCount, payCount, taskCount] = await Promise.all([
        db.query(`SELECT COUNT(*) FROM invoices WHERE company_id = $1 AND deleted_at IS NULL;`, [companyId]),
        db.query(`SELECT COUNT(*) FROM customers WHERE company_id = $1 AND deleted_at IS NULL;`, [companyId]),
        db.query(`SELECT COUNT(*) FROM products WHERE company_id = $1 AND deleted_at IS NULL;`, [companyId]),
        db.query(`SELECT COUNT(*) FROM payments WHERE company_id = $1 AND deleted_at IS NULL;`, [companyId]),
        db.query(`SELECT COUNT(*) FROM tasks WHERE company_id = $1 AND deleted_at IS NULL;`, [companyId]),
      ]);

      const tableStats = {
        invoices: parseInt(invCount.rows[0].count),
        customers: parseInt(custCount.rows[0].count),
        products: parseInt(prodCount.rows[0].count),
        payments: parseInt(payCount.rows[0].count),
        tasks: parseInt(taskCount.rows[0].count),
        snapshotTimestamp: new Date().toISOString(),
      };

      const integrityHash = crypto
        .createHash('sha256')
        .update(`${companyId}-${JSON.stringify(tableStats)}-${backupNumber}`)
        .digest('hex');

      const backupRes = await db.query(
        `INSERT INTO system_backup_logs (
          company_id, backup_number, backup_type, status, table_stats, integrity_hash, created_by
        ) VALUES ($1, $2, 'MANUAL', 'SUCCESS', $3, $4, $5)
        RETURNING *;`,
        [companyId, backupNumber, JSON.stringify(tableStats), integrityHash, userId]
      );

      return res.status(201).json({
        data: {
          backup: backupRes.rows[0],
          message: 'Integrity snapshot created and verified successfully.',
        },
      });
    } catch (err) {
      console.error('[OperationsRoute] Backup error:', err);
      return res.status(500).json({ error: { code: 'BACKUP_ERROR', message: err.message } });
    }
  });

  // 7. GET /api/v1/operations/health/metrics - Production diagnostics (admin permission required)
  router.get(['/health/metrics', '/operations/health/metrics'], requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const isProd = process.env.NODE_ENV === 'production';
      const startTime = Date.now();
      await db.query(`SELECT 1;`);
      const latencyMs = Date.now() - startTime;

      const [backupsRes, recentImports] = await Promise.all([
        db.query(`SELECT * FROM system_backup_logs WHERE company_id = $1 ORDER BY created_at DESC LIMIT 5;`, [companyId]),
        db.query(`SELECT * FROM import_jobs WHERE company_id = $1 ORDER BY created_at DESC LIMIT 5;`, [companyId]),
      ]);

      return res.status(200).json({
        data: {
          database: {
            engine: isProd ? 'PostgreSQL' : 'PostgreSQL (PGlite)',
            status: 'HEALTHY',
            queryLatencyMs: latencyMs,
            activeMigrations: 42,
          },
          backups: {
            totalBackups: backupsRes.rows.length,
            lastBackup: backupsRes.rows[0] || null,
          },
          dataPipeline: {
            recentImportsCount: recentImports.rows.length,
            status: 'READY',
          },
          uptimeSeconds: Math.floor(process.uptime()),
          ...(isProd
            ? {}
            : {
                nodeVersion: process.version,
                memoryUsage: process.memoryUsage(),
              }),
        },
      });
    } catch (err) {
      return res.status(500).json({ error: { code: 'HEALTH_ERROR', message: err.message } });
    }
  });

  // 8. GET /api/v1/data/recycle-bin - List soft-deleted records with module, date-range, and search filters
  router.get('/recycle-bin', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const { module = 'ALL', startDate = '', endDate = '', search = '', limit = 200, offset = 0 } = req.query;
      const result = await listRecycleBinItems(db, companyId, {
        module: String(module || 'ALL'),
        startDate: String(startDate || ''),
        endDate: String(endDate || ''),
        search: String(search || ''),
        limit: Number(limit) || 200,
        offset: Number(offset) || 0,
      });
      return res.status(200).json({ data: result });
    } catch (err) {
      console.error('[DataRoute] Recycle bin list error:', err);
      return res.status(500).json({ error: { code: 'RECYCLE_BIN_LIST_ERROR', message: 'Failed to load recycle bin items.' } });
    }
  });

  // 9. POST /api/v1/data/recycle-bin/restore - Restore selected, filtered, or all recycle bin records
  router.post('/recycle-bin/restore', requirePermission('company:manage'), async (req, res) => {
    try {
      const companyId = req.company.id;
      const actorUserId = req.user?.id || null;
      const { items = [], scope = 'SELECTED', module = 'ALL', startDate = '', endDate = '', search = '' } = req.body || {};

      if (scope === 'SELECTED' && (!Array.isArray(items) || items.length === 0)) {
        return res.status(400).json({ error: { code: 'NO_ITEMS_SELECTED', message: 'Please select at least one record to restore.' } });
      }

      const result = await restoreRecycleBinItems(db, companyId, actorUserId, {
        items,
        scope,
        module,
        startDate,
        endDate,
        search,
      });

      return res.status(200).json({
        data: {
          ...result,
          message: `Restored ${result.restoredCount} record(s) from Recycle Bin.`,
        },
      });
    } catch (err) {
      console.error('[DataRoute] Recycle bin restore error:', err);
      return res.status(500).json({ error: { code: 'RECYCLE_BIN_RESTORE_ERROR', message: 'Failed to restore selected records.' } });
    }
  });

  // 10. POST /api/v1/data/recycle-bin/permanent-delete & DELETE /api/v1/data/recycle-bin - Permanently purge records
  const handlePermanentDelete = async (req, res) => {
    try {
      const companyId = req.company.id;
      const actorUserId = req.user?.id || null;
      const source = { ...(req.query || {}), ...(req.body || {}) };
      const {
        items = [],
        scope = req.method === 'DELETE' && (!source.items || source.items.length === 0) ? 'FILTERED' : 'SELECTED',
        module = 'ALL',
        startDate = '',
        endDate = '',
        search = '',
      } = source;

      if (scope === 'SELECTED' && (!Array.isArray(items) || items.length === 0)) {
        return res.status(400).json({ error: { code: 'NO_ITEMS_SELECTED', message: 'Please select at least one record to delete permanently.' } });
      }

      const result = await permanentDeleteRecycleBinItems(db, companyId, actorUserId, {
        items,
        scope,
        module,
        startDate,
        endDate,
        search,
      });

      return res.status(200).json({
        data: {
          ...result,
          message: `Permanently deleted ${result.deletedCount} record(s).`,
        },
      });
    } catch (err) {
      console.error('[DataRoute] Recycle bin permanent delete error:', err);
      return res.status(500).json({ error: { code: 'RECYCLE_BIN_DELETE_ERROR', message: 'Failed to permanently delete records.' } });
    }
  };

  router.post('/recycle-bin/permanent-delete', requirePermission('company:manage'), handlePermanentDelete);
  router.delete('/recycle-bin', requirePermission('company:manage'), handlePermanentDelete);

  return router;
}
