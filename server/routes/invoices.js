import express from 'express';
import crypto from 'crypto';
import { withTransaction } from '../db/connection.js';
import { resolveDynamicUpiQr } from '../lib/upiHelper.js';
import { calculateInvoiceTaxes, extractStateCode, resolveItemsTaxInclusivity } from '../services/taxEngine.js';
import { allocateOrgRecordId, generatePublicId, buildRecordLookup, serializeRecord, resolveCustomerId } from '../services/idAllocator.js';
import { allocateDocumentNumber } from '../services/documentSequence.js';
import { publishOutboxEvent } from '../services/outboxService.js';
import { checkPlanQuota } from '../services/subscriptionService.js';
import { syncUsageThresholdNotifications } from '../services/notificationService.js';
import { recordAudit } from '../middleware/audit.js';
import { extractIdempotencyKey, lookupIdempotentResponse, saveIdempotentResponse } from '../lib/idempotency.js';
import { escapeHtml } from '../services/documentEngine.js';
import { dispatchTrackedEmail, resolveAppBaseUrl } from '../services/emailService.js';
import {
  buildWhatsappWebUrl,
  dispatchTrackedWhatsapp,
  resolveWhatsappConfig,
} from '../services/whatsappService.js';
import {
  buildInvoicePortalUrl,
  createOrGetInvoicePortalToken,
} from '../services/invoicePortalService.js';
import { generateGstEInvoicePayload } from '../services/gstComplianceService.js';

function normalizeIsoDateParam(raw) {
  if (raw === undefined || raw === null) return { provided: false, value: null, valid: true };
  const s = String(raw).trim();
  if (!s) return { provided: true, value: null, valid: true };
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/);
  if (!match) return { provided: true, value: null, valid: false };
  const [, yyyy, mm, dd] = match;
  const year = Number(yyyy);
  const month = Number(mm);
  const day = Number(dd);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() + 1 !== month ||
    dt.getUTCDate() !== day
  ) {
    return { provided: true, value: null, valid: false };
  }
  return { provided: true, value: `${yyyy}-${mm}-${dd}`, valid: true };
}

export function createInvoicesRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. POST /api/v1/invoices/calculate-tax - Standalone tax engine calculation
  router.post('/calculate-tax', async (req, res) => {
    try {
      const companyId = req.company.id;
      const {
        items = [],
        placeOfSupply = '33-Tamil Nadu',
        extraDiscount = 0,
        roundOff = true,
      } = req.body;

      // Fetch company GST info for supplier state
      let supplierState = '33-Tamil Nadu';
      let gstEnabled = true;
      const companyRes = await db.query(
        `SELECT c.country_code, g.gstin, g.state_code, g.state_name, g.registration_type
         FROM companies c
         LEFT JOIN company_gst_profiles g ON c.id = g.company_id
         WHERE c.id = $1;`,
        [companyId]
      );
      if (companyRes.rows.length > 0) {
        const c = companyRes.rows[0];
        gstEnabled = c.registration_type !== 'UNREGISTERED';
        if (c.gstin) {
          supplierState = c.gstin;
        } else if (c.state_code) {
          supplierState = `${c.state_code}-${c.state_name || 'State'}`;
        }
      }

      const resolvedItems = await resolveItemsTaxInclusivity(db, companyId, items);
      const calculated = calculateInvoiceTaxes({
        items: resolvedItems,
        placeOfSupply,
        supplierState,
        extraDiscount,
        roundOff,
        gstEnabled,
      });

      return res.status(200).json({ data: calculated });
    } catch (err) {
      console.error('[InvoicesRoute] Error calculating tax:', err);
      return res.status(500).json({ error: { code: 'TAX_CALCULATION_ERROR', message: 'Failed to calculate taxes.' } });
    }
  });

  // 2. GET /api/v1/invoices - List sales invoices
  router.get('/', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { status, search } = req.query;

      let query = `
        SELECT 
          inv.*,
          c.public_id::text as customer_public_id,
          c.org_record_id::text as customer_org_record_id,
          COALESCE(c.display_name, inv.customer_name) as customer_name,
          COALESCE(c.legal_name, '') as customer_legal_name,
          COALESCE(c.phone, '') as customer_phone,
          COALESCE(c.email, '') as customer_email,
          COALESCE(c.gstin, '') as customer_gstin,
          COALESCE(
            c.billing_address,
            CONCAT_WS(', ', NULLIF(c.billing_address_line1, ''), NULLIF(c.billing_city, ''), NULLIF(c.billing_state, ''), NULLIF(c.billing_pincode, ''))
          ) as billing_address
        FROM invoices inv
        LEFT JOIN customers c ON c.id = inv.customer_id
        WHERE inv.company_id = $1 AND inv.deleted_at IS NULL
      `;
      const params = [companyId];
      let pIdx = 2;

      if (status && status !== 'ALL') {
        query += ` AND inv.status = $${pIdx++}`;
        params.push(status);
      }

      if (search && search.trim()) {
        const term = `%${search.trim()}%`;
        const digits = search.replace(/\D/g, '');
        if (digits.length >= 2) {
          query += ` AND (inv.invoice_number ILIKE $${pIdx} OR inv.customer_name ILIKE $${pIdx} OR COALESCE(c.display_name, '') ILIKE $${pIdx} OR COALESCE(c.legal_name, '') ILIKE $${pIdx} OR COALESCE(c.phone, '') ILIKE $${pIdx} OR regexp_replace(COALESCE(c.phone, ''), '[^0-9]', '', 'g') LIKE $${pIdx + 1})`;
          params.push(term, `%${digits}%`);
          pIdx += 2;
        } else {
          query += ` AND (inv.invoice_number ILIKE $${pIdx} OR inv.customer_name ILIKE $${pIdx} OR COALESCE(c.display_name, '') ILIKE $${pIdx} OR COALESCE(c.legal_name, '') ILIKE $${pIdx} OR COALESCE(c.phone, '') ILIKE $${pIdx})`;
          params.push(term);
          pIdx++;
        }
      }

      query += ` ORDER BY inv.issue_date DESC, inv.created_at DESC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: serializeRecord(result.rows) });
    } catch (err) {
      console.error('[InvoicesRoute] Error listing invoices:', err);
      return res.status(500).json({ error: { code: 'INVOICES_FETCH_ERROR', message: 'Failed to fetch invoices.' } });
    }
  });

  // 3. GET /api/v1/invoices/:id - Get single invoice with snapshot (supports dual lookup)
  const handleGetInvoice = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, 'inv', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `SELECT 
          inv.*,
          c.public_id::text as customer_public_id,
          c.org_record_id::text as customer_org_record_id,
          COALESCE(c.display_name, inv.customer_name) as customer_display_name,
          COALESCE(c.phone, '') as customer_phone,
          COALESCE(c.email, '') as customer_email,
          COALESCE(c.gstin, '') as customer_gstin,
          COALESCE(
            c.billing_address,
            CONCAT_WS(', ', NULLIF(c.billing_address_line1, ''), NULLIF(c.billing_city, ''), NULLIF(c.billing_state, ''), NULLIF(c.billing_pincode, ''))
          ) as customer_billing_address,
          COALESCE(
            c.shipping_address,
            CONCAT_WS(', ', NULLIF(c.shipping_address_line1, ''), NULLIF(c.shipping_city, ''), NULLIF(c.shipping_state, ''), NULLIF(c.shipping_pincode, ''))
          ) as customer_shipping_address
        FROM invoices inv
        LEFT JOIN customers c ON c.id = inv.customer_id
        WHERE inv.company_id = $1 AND ${lookup.clause} AND inv.deleted_at IS NULL;`,
        [companyId, lookup.param]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }

      const row = result.rows[0];
      if (!row.billing_address && row.customer_billing_address) {
        row.billing_address = row.customer_billing_address;
      }
      if (!row.customer_phone && row.phone) {
        row.customer_phone = row.phone;
      }
      if (!row.customer_name && row.customer_display_name) {
        row.customer_name = row.customer_display_name;
      }

      // Attach active linked payment receipts / allocations for visibility and reversal
      const linkedPayRes = await db.query(
        `SELECT DISTINCT ON (p.id)
           p.id,
           p.public_id,
           p.org_record_id,
           p.payment_number,
           COALESCE(pa.allocated_amount, p.amount) AS allocated_amount,
           COALESCE(pa.allocated_amount, p.amount) AS settled_amount,
           p.amount AS total_payment_amount,
           p.payment_method,
           p.payment_date,
           p.reference_number,
           p.status,
           p.notes,
           p.created_at
         FROM payments p
         LEFT JOIN payment_allocations pa ON pa.payment_id = p.id AND pa.invoice_id = $2::uuid
         WHERE p.company_id = $1
           AND p.deleted_at IS NULL
           AND (p.invoice_id = $2::text OR pa.invoice_id = $2::uuid)
         ORDER BY p.id, p.payment_date DESC, p.created_at DESC;`,
        [companyId, row.id]
      );
      row.payments = linkedPayRes.rows.map((p) => serializeRecord(p));

      return res.status(200).json({ data: serializeRecord(row) });
    } catch (err) {
      console.error('[InvoicesRoute] Error fetching invoice:', err);
      return res.status(500).json({ error: { code: 'INVOICE_FETCH_ERROR', message: 'Failed to fetch invoice.' } });
    }
  };

  router.get('/:id', handleGetInvoice);
  router.get('/:id/edit', handleGetInvoice);

  // 4. POST /api/v1/invoices - Create invoice with server calculation authority & immutable snapshot
  const handleCreateInvoice = async (req, res) => {
    try {
      const companyId = req.company.id;
      const idempotencyKey = extractIdempotencyKey(req);
      if (idempotencyKey) {
        const cached = await lookupIdempotentResponse(db, companyId, idempotencyKey, '/api/v1/invoices');
        if (cached) {
          return res.status(cached.status).json(cached.body);
        }
      }
      let {
        customerName,
        customerId,
        placeOfSupply = '33-Tamil Nadu',
        dueDate,
        amountPaid = 0,
        notes = '',
        items = [],
        customHeaders = {},
        bankAccountId = null,
        bankName = '',
        bankDetails = null,
        paymentMethodId = null,
        paymentMode = 'UPI',
        signatureId = null,
        signatureName = '',
        signatureImageUrl = '',
        termsConditions = '',
        ewayBill = false,
        einvoice = false,
        roundOff = true,
        extraDiscount = 0,
        tdsApplicable = false,
        tcsApplicable = false,
        requestedStatus = null,
      } = req.body;

      if (!customerName || !customerName.trim()) {
        return res.status(400).json({ error: { code: 'INVALID_INVOICE', message: 'Customer name is required.' } });
      }

      const issueDateRes = normalizeIsoDateParam(
        req.body?.issueDate ?? req.body?.issue_date ?? req.body?.invoiceDate
      );
      if (!issueDateRes.valid) {
        return res.status(400).json({ error: { code: 'INVALID_INVOICE_DATE', message: 'Invalid invoice date format. Expected YYYY-MM-DD.' } });
      }

      // Safely resolve customerId across UUID, public_id, org_record_id, 'SHOP_SALES', or name match
      customerId = await resolveCustomerId(companyId, customerId, customerName, db);

      // 1. Fetch Company profile & GST state
      const compRes = await db.query(
        `SELECT c.id, c.display_name as name, c.legal_name, c.country_code, c.base_currency,
                g.gstin, g.state_code, g.state_name, g.registration_type
         FROM companies c
         LEFT JOIN company_gst_profiles g ON c.id = g.company_id
         WHERE c.id = $1;`,
        [companyId]
      );
      const company = compRes.rows[0] || {};
      const gstEnabled = company.registration_type !== 'UNREGISTERED';
      const supplierState = company.gstin || (company.state_code ? `${company.state_code}-${company.state_name || 'State'}` : null) || '33-Tamil Nadu';

      // 2. Authoritative Server-side Tax & Financial Calculations
      const resolvedItems = await resolveItemsTaxInclusivity(db, companyId, items);
      const calcResult = calculateInvoiceTaxes({
        items: resolvedItems,
        placeOfSupply,
        supplierState,
        extraDiscount,
        roundOff,
        gstEnabled,
      });

      // Verification: Client cannot artificially lower grand total
      const clientGrandTotal = parseFloat(req.body.grandTotal);
      if (
        !isNaN(clientGrandTotal) &&
        items.length > 0 &&
        calcResult.grandTotal > 0 &&
        (calcResult.grandTotal - clientGrandTotal) > 0.50
      ) {
        return res.status(400).json({
          error: {
            code: 'SERVER_CALCULATION_MISMATCH',
            message: `Submitted grand total (₹${clientGrandTotal.toFixed(2)}) is lower than authoritative server calculation (₹${calcResult.grandTotal.toFixed(2)}).`,
          },
        });
      }

      const quota = await checkPlanQuota(db, companyId, req.user?.id || null, 'invoices');
      if (!quota.allowed) {
        return res.status(402).json({
          error: {
            code: quota.code,
            message: quota.message,
            upgradeRequired: true,
            limit: quota.limit,
            current: quota.current,
            planId: quota.planId,
          },
        });
      }

      const { invoiceNumber, createdInvoice } = await withTransaction(db, async (tx) => {
        // Concurrency-safe invoice sequence generation (uses Settings -> Document Sequences when configured)
        const invSeqAlloc = await allocateDocumentNumber(tx, companyId, 'INVOICE', {
          tableName: 'invoices',
          numberColumn: 'invoice_number',
          fallbackPrefix: `INV-${new Date().getFullYear()}-`,
          fallbackPaddingWidth: 4,
          manualNumber: req.body.invoiceNumber || null,
        });
        const allocatedNumber = invSeqAlloc.number;

        const total = calcResult.grandTotal;
        const paid = parseFloat(amountPaid) || 0;
        const balance = Math.max(0, Math.round((total - paid) * 100) / 100);

        let status = requestedStatus || (paid >= total && total > 0 ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'ISSUED');

        const effectiveBankName = bankDetails?.bankName || bankDetails?.bank_name || bankName || '';

        // 3. Generate Immutable Issue Snapshot
        let issueSnapshot = null;
        if (status === 'ISSUED' || status === 'PAID' || status === 'PARTIALLY_PAID') {
          const rawUpiId = (bankDetails?.upiId || bankDetails?.upi_id || '').trim();
          const rawGpay = (bankDetails?.gpayNumber || bankDetails?.gpay || '').trim();
          const payableAmount = balance > 0
            ? balance
            : Number(calcResult.amountPayable || calcResult.grandTotal || total || 0);
          const qrResolved = await resolveDynamicUpiQr({
            upiId: rawUpiId,
            gpay: rawGpay,
            payeeName: bankDetails?.accountHolder || bankDetails?.personName || company.legal_name || company.name || 'Merchant',
            amount: payableAmount,
            invoiceNumber: allocatedNumber,
            existingQrUrl: bankDetails?.qrCodeUrl || bankDetails?.qr_code_url || req.body.qrCodeUrl || req.body.qr_code_url || '',
            existingQrData: bankDetails?.qrCodeData || bankDetails?.qr_code_data || req.body.qrCodeData || req.body.qr_code_data || '',
          });
          const effectiveQrUrl = qrResolved.qrCodeUrl;
          const effectiveQrData = qrResolved.qrCodeData;

            issueSnapshot = {
            snapshotVersion: '1.0',
            issuedAt: new Date().toISOString(),
            invoiceNumber: allocatedNumber,
            ...(issueDateRes.value ? { issueDate: issueDateRes.value } : {}),
            placeOfSupply,
            company: {
              id: company.id,
              name: company.name || company.legal_name,
              legalName: company.legal_name,
              gstin: company.gstin,
            },
            customer: {
              id: customerId || null,
              name: customerName.trim(),
              placeOfSupply,
            },
            items: calcResult.items,
            financials: {
              subtotal: calcResult.subtotal,
              extraDiscount: calcResult.extraDiscount,
              totalDiscount: calcResult.totalDiscount,
              grossTotalInclGst: calcResult.grossTotalInclGst,
              hasTaxInclusiveItems: calcResult.hasTaxInclusiveItems,
              cgstTotal: calcResult.cgstTotal,
              sgstTotal: calcResult.sgstTotal,
              igstTotal: calcResult.igstTotal,
              taxTotal: calcResult.taxTotal,
              roundOff: calcResult.roundOff,
              grandTotal: calcResult.grandTotal,
              amountPaid: paid,
              balanceDue: balance,
            },
            signature: {
              id: signatureId,
              name: signatureName,
              imageUrl: signatureImageUrl,
            },
            banking: {
              accountId: bankAccountId,
              bankName: effectiveBankName,
              bank_name: effectiveBankName,
              accountNumber: bankDetails?.accountNumber || bankDetails?.account_number || '',
              account_number: bankDetails?.accountNumber || bankDetails?.account_number || '',
              ifsc: bankDetails?.ifsc || bankDetails?.ifsc_code || '',
              ifsc_code: bankDetails?.ifsc || bankDetails?.ifsc_code || '',
              branch: bankDetails?.branch || '',
              accountHolder: bankDetails?.accountHolder || bankDetails?.account_holder || bankDetails?.personName || bankDetails?.person_name || '',
              account_holder: bankDetails?.accountHolder || bankDetails?.account_holder || bankDetails?.personName || bankDetails?.person_name || '',
              personName: bankDetails?.personName || bankDetails?.person_name || bankDetails?.accountHolder || bankDetails?.account_holder || '',
              person_name: bankDetails?.personName || bankDetails?.person_name || bankDetails?.accountHolder || bankDetails?.account_holder || '',
              upiId: rawUpiId,
              upi_id: rawUpiId,
              qrCodeUrl: effectiveQrUrl,
              qr_code_url: effectiveQrUrl,
              qrCodeData: effectiveQrData,
              qr_code_data: effectiveQrData,
              paymentMode,
              paymentMethodId,
            },
          };
        }

        const orgRecordId = await allocateOrgRecordId(companyId, 'invoices', tx);
        const publicId = generatePublicId();

        const insertRes = await tx.query(
          `INSERT INTO invoices (
            company_id, invoice_number, customer_id, customer_name, place_of_supply, issue_date, due_date,
            status, subtotal, tax_total, discount_total, cgst_total, sgst_total, igst_total,
            grand_total, amount_paid, balance_due, notes,
            items, custom_headers, bank_account_id, bank_name, payment_mode,
            signature_id, signature_name, signature_image_url, terms_conditions,
            eway_bill, einvoice, round_off, extra_discount, tds_applicable, tcs_applicable,
            issue_snapshot, public_id, org_record_id
          ) VALUES (
            $1, $2, $3, $4, $5, COALESCE($36::date, CURRENT_DATE), $6,
            $7, $8, $9, $10, $11, $12, $13,
            $14, $15, $16, $17,
            $18, $19, $20, $21, $22,
            $23, $24, $25, $26,
            $27, $28, $29, $30, $31, $32,
            $33, $34, $35
          )
          RETURNING *;`,
          [
            companyId,
            allocatedNumber,
            customerId || null,
            customerName.trim(),
            placeOfSupply,
            dueDate || null,
            status,
            calcResult.subtotal,
            calcResult.taxTotal,
            calcResult.totalDiscount,
            calcResult.cgstTotal,
            calcResult.sgstTotal,
            calcResult.igstTotal,
            total,
            paid,
            balance,
            notes,
            JSON.stringify(calcResult.items || []),
            JSON.stringify(customHeaders || {}),
            bankAccountId,
            effectiveBankName,
            paymentMode,
            signatureId,
            signatureName,
            signatureImageUrl,
            termsConditions,
            !!ewayBill,
            !!einvoice,
            calcResult.roundOff,
            calcResult.extraDiscount,
            !!tdsApplicable,
            !!tcsApplicable,
            issueSnapshot ? JSON.stringify(issueSnapshot) : null,
            publicId,
            orgRecordId,
            issueDateRes.value,
          ]
        );

        const invoiceRow = insertRes.rows[0];

        // Atomically auto-record upfront payment inside the same invoice transaction
        if (paid > 0) {
          const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
          const paySeqAlloc = await allocateDocumentNumber(tx, companyId, 'RECEIPT', {
            tableName: 'payments',
            numberColumn: 'payment_number',
            fallbackPrefix: `PAY-${todayStr}-`,
            fallbackPaddingWidth: 4,
          });
          const paymentNumber = paySeqAlloc.number;

          let normalizedPaymentMethod = 'UPI';
          const modeUpper = String(paymentMode || '').toUpperCase().trim();
          if (modeUpper === 'BANK' || modeUpper.includes('BANK') || modeUpper.includes('NEFT') || modeUpper.includes('IMPS') || modeUpper.includes('RTGS')) {
            normalizedPaymentMethod = 'BANK_TRANSFER';
          } else if (modeUpper === 'CASH' || modeUpper.includes('CASH')) {
            normalizedPaymentMethod = 'CASH';
          } else if (modeUpper === 'UPI' || modeUpper.includes('UPI') || modeUpper.includes('QR')) {
            normalizedPaymentMethod = 'UPI';
          } else if (modeUpper === 'CARD' || modeUpper.includes('CARD')) {
            normalizedPaymentMethod = 'CARD';
          } else if (modeUpper === 'CHEQUE' || modeUpper.includes('CHEQUE')) {
            normalizedPaymentMethod = 'CHEQUE';
          } else {
            normalizedPaymentMethod = 'OTHER';
          }

          await tx.query(
            `INSERT INTO payments (
              company_id, payment_number, customer_id, customer_name, invoice_id, invoice_number,
              amount, payment_method, reference_number, payment_date, status, notes
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_DATE, 'COMPLETED', $10);`,
            [
              companyId,
              paymentNumber,
              customerId || null,
              customerName.trim(),
              invoiceRow.id,
              allocatedNumber,
              paid,
              normalizedPaymentMethod,
              `INV-PAY-${allocatedNumber}`,
              `Collected for Invoice ${allocatedNumber} via ${paymentMode || normalizedPaymentMethod}`,
            ]
          );
        }

        // Publish outbox event atomically alongside invoice commit
        await publishOutboxEvent(tx, {
          companyId,
          aggregateType: 'invoice',
          aggregateId: invoiceRow.id,
          eventType: 'INVOICE_CREATED',
          deduplicationKey: `invoice-created:${invoiceRow.id}`,
          payload: {
            invoiceId: invoiceRow.id,
            invoiceNumber: allocatedNumber,
            customerId: invoiceRow.customer_id,
            customerName: invoiceRow.customer_name,
            grandTotal: total,
            amountPaid: paid,
            status,
          },
        });

        return { invoiceNumber: allocatedNumber, createdInvoice: invoiceRow };
      });

      // Update billing frequency for frequently billed products (best-effort post-commit)
      if (Array.isArray(calcResult.items)) {
        for (const itm of calcResult.items) {
          const prodId = itm.productId;
          const prodName = itm.productName || itm.name;
          if (prodId && !String(prodId).startsWith('item-')) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(prodId));
            const isNum = /^\d{1,30}$/.test(String(prodId));
            if (isUuid) {
              await db.query(
                `UPDATE products SET billing_frequency = COALESCE(billing_frequency, 0) + 1 WHERE (id = $1 OR public_id = $1) AND company_id = $2;`,
                [prodId, companyId]
              ).catch(() => { });
            } else if (isNum) {
              await db.query(
                `UPDATE products SET billing_frequency = COALESCE(billing_frequency, 0) + 1 WHERE (org_record_id = $1::numeric OR internal_id = $1::bigint) AND company_id = $2;`,
                [prodId, companyId]
              ).catch(() => { });
            }
          } else if (prodName) {
            await db.query(
              `UPDATE products SET billing_frequency = COALESCE(billing_frequency, 0) + 1 WHERE (lower(name) = lower($1) OR lower(product_name) = lower($1)) AND company_id = $2;`,
              [prodName, companyId]
            ).catch(() => { });
          }
        }
      }

      await syncUsageThresholdNotifications(db, { companyId, userId: req.user?.id || null }).catch(() => {});

      const responsePayload = { data: serializeRecord(createdInvoice) };
      if (idempotencyKey) {
        await saveIdempotentResponse(db, companyId, idempotencyKey, '/api/v1/invoices', 201, responsePayload);
      }
      return res.status(201).json(responsePayload);
    } catch (err) {
      if (err?.status === 409) {
        return res.status(409).json({ error: { code: err.code || 'DUPLICATE_INVOICE_NUMBER', message: err.message } });
      }
      console.error('[InvoicesRoute] Error creating invoice:', err);
      return res.status(500).json({ error: { code: 'INVOICE_CREATE_ERROR', message: 'Failed to create invoice.' } });
    }
  };

  router.post('/', handleCreateInvoice);
  router.post('/create', handleCreateInvoice);

  // 5. POST /api/v1/invoices/:id/cancel - Controlled invoice cancellation with mandatory reason (dual lookup)
  router.post('/:id/cancel', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const { reason } = req.body;

      if (!reason || typeof reason !== 'string' || reason.trim().length < 5) {
        return res.status(400).json({
          error: {
            code: 'CANCELLATION_REASON_REQUIRED',
            message: 'A detailed cancellation reason of at least 5 characters is mandatory.',
          },
        });
      }

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const existingRes = await db.query(
        `SELECT * FROM invoices WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [companyId, lookup.param]
      );

      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }

      const invoice = existingRes.rows[0];

      if (invoice.status === 'CANCELLED') {
        return res.status(400).json({
          error: { code: 'INVOICE_ALREADY_CANCELLED', message: 'This invoice is already cancelled.' },
        });
      }

      const cancelledInvoice = await withTransaction(db, async (tx) => {
        const updateRes = await tx.query(
          `UPDATE invoices
           SET status = 'CANCELLED',
               cancellation_reason = $1,
               cancelled_at = now(),
               updated_at = now()
           WHERE company_id = $2 AND id = $3
           RETURNING *;`,
          [reason.trim(), companyId, invoice.id]
        );

        const updatedRow = updateRes.rows[0];

        await tx.query(
          `INSERT INTO audit_events (
            company_id, actor_user_id, action, target_type, target_id, details
          ) VALUES ($1, $2, 'INVOICE_CANCELLED', 'invoices', $3, $4);`,
          [
            companyId,
            req.user?.id || null,
            invoice.id,
            JSON.stringify({ invoiceNumber: invoice.invoice_number, reason: reason.trim() }),
          ]
        );

        await publishOutboxEvent(tx, {
          companyId,
          aggregateType: 'invoice',
          aggregateId: invoice.id,
          eventType: 'INVOICE_CANCELLED',
          deduplicationKey: `invoice-cancelled:${invoice.id}`,
          payload: {
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoice_number,
            reason: reason.trim(),
          },
        });

        return updatedRow;
      });

      return res.status(200).json({ data: serializeRecord(cancelledInvoice) });
    } catch (err) {
      console.error('[InvoicesRoute] Error cancelling invoice:', err);
      return res.status(500).json({ error: { code: 'INVOICE_CANCEL_ERROR', message: 'Failed to cancel invoice.' } });
    }
  });

  // 6. PATCH /api/v1/invoices/:id/status - Update invoice status
  router.patch('/:id/status', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;
      const { status } = req.body;

      const validStatuses = ['DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Invalid invoice status.' } });
      }

      const result = await db.query(
        `UPDATE invoices
         SET status = $1, updated_at = now()
         WHERE company_id = $2 AND id = $3 AND deleted_at IS NULL
         RETURNING *;`,
        [status, companyId, id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }

      return res.status(200).json({ data: result.rows[0] });
    } catch (err) {
      console.error('[InvoicesRoute] Error updating invoice:', err);
      return res.status(500).json({ error: { code: 'INVOICE_UPDATE_ERROR', message: 'Failed to update invoice.' } });
    }
  });

  const buildBulkIdFilter = (ids, startParamIdx) => {
    const validUuids = [];
    const validNums = [];
    for (const it of ids || []) {
      const s = String(it).trim();
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
        validUuids.push(s);
      } else if (/^\d{1,30}$/.test(s)) {
        validNums.push(s);
      }
    }

    const conditions = [];
    const params = [];
    let pIdx = startParamIdx;

    if (validUuids.length > 0) {
      conditions.push(`(id = ANY($${pIdx}::uuid[]) OR public_id = ANY($${pIdx}::uuid[]))`);
      params.push(validUuids);
      pIdx++;
    }
    if (validNums.length > 0) {
      conditions.push(`(org_record_id = ANY($${pIdx}::numeric[]))`);
      params.push(validNums);
      pIdx++;
    }

    const clause = conditions.length > 0 ? `(${conditions.join(' OR ')})` : '1=0';
    return { clause, params, nextParamIdx: pIdx };
  };

  const handleUpdateInvoice = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      // 1. Full Invoice Edit Mode (Line items, taxes, banking, customer details submitted)
      if (req.body && Array.isArray(req.body.items)) {
        let {
          customerName,
          customerId,
          placeOfSupply = '33-Tamil Nadu',
          dueDate,
          amountPaid = 0,
          notes = '',
          items = [],
          customHeaders = {},
          bankAccountId = null,
          bankName = '',
          bankDetails = null,
          paymentMethodId = null,
          paymentMode = 'UPI',
          signatureId = null,
          signatureName = '',
          signatureImageUrl = '',
          termsConditions = '',
          ewayBill = false,
          einvoice = false,
          roundOff = true,
          extraDiscount = 0,
          tdsApplicable = false,
          tcsApplicable = false,
          requestedStatus = null,
          status: bodyStatus,
        } = req.body;

        if (!customerName || !customerName.trim()) {
          return res.status(400).json({ error: { code: 'INVALID_INVOICE', message: 'Customer name is required.' } });
        }

        const issueDateRes = normalizeIsoDateParam(
          req.body?.issueDate ?? req.body?.issue_date ?? req.body?.invoiceDate
        );
        if (!issueDateRes.valid) {
          return res.status(400).json({ error: { code: 'INVALID_INVOICE_DATE', message: 'Invalid invoice date format. Expected YYYY-MM-DD.' } });
        }

        // Fetch existing invoice record
        const existingRes = await db.query(
          `SELECT * FROM invoices WHERE company_id = $1 AND ${lookup.clause};`,
          [companyId, lookup.param]
        );
        if (existingRes.rows.length === 0) {
          return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
        }
        const existing = existingRes.rows[0];
        let invoiceNumber = existing.invoice_number;

        // Allow updating invoice_number on edit (never advancing document_sequences on edit)
        const rawRequestedNumber = req.body?.invoiceNumber ?? req.body?.invoice_number;
        if (rawRequestedNumber !== undefined && rawRequestedNumber !== null) {
          const trimmedNum = String(rawRequestedNumber).trim();
          if (!trimmedNum) {
            return res.status(400).json({
              error: { code: 'VALIDATION_ERROR', message: 'Invoice number cannot be empty.' },
            });
          }
          if (trimmedNum !== existing.invoice_number) {
            const dupRes = await db.query(
              `SELECT 1 FROM invoices WHERE company_id = $1 AND invoice_number = $2 AND id <> $3 LIMIT 1;`,
              [companyId, trimmedNum, existing.id]
            );
            if (dupRes.rows.length > 0) {
              return res.status(409).json({
                error: {
                  code: 'DUPLICATE_DOCUMENT_NUMBER',
                  message: `Invoice number "${trimmedNum}" already exists.`,
                },
              });
            }
            invoiceNumber = trimmedNum;
          }
        }

        // Safely resolve customerId across UUID, public_id, org_record_id, 'SHOP_SALES', or name match
        customerId = await resolveCustomerId(companyId, customerId, customerName, db);

        // Fetch Company profile & GST state
        const compRes = await db.query(
          `SELECT c.id, c.display_name as name, c.legal_name, c.country_code, c.base_currency,
                  g.gstin, g.state_code, g.state_name, g.registration_type
           FROM companies c
           LEFT JOIN company_gst_profiles g ON c.id = g.company_id
           WHERE c.id = $1;`,
          [companyId]
        );
        const company = compRes.rows[0] || {};
        const gstEnabled = company.registration_type !== 'UNREGISTERED';
        const supplierState = company.gstin || (company.state_code ? `${company.state_code}-${company.state_name || 'State'}` : null) || '33-Tamil Nadu';

        // Authoritative Server-side Tax & Financial Calculations
        const resolvedItems = await resolveItemsTaxInclusivity(db, companyId, items);
        const calcResult = calculateInvoiceTaxes({
          items: resolvedItems,
          placeOfSupply,
          supplierState,
          extraDiscount,
          roundOff,
          gstEnabled,
        });

        const total = calcResult.grandTotal;
        const paid = parseFloat(amountPaid) || 0;
        const balance = Math.max(0, Math.round((total - paid) * 100) / 100);

        let finalStatus = bodyStatus || requestedStatus || (paid >= total && total > 0 ? 'PAID' : paid > 0 ? 'PARTIALLY_PAID' : 'ISSUED');

        const effectiveBankName = bankDetails?.bankName || bankDetails?.bank_name || bankName || '';

        // Generate updated snapshot
        let issueSnapshot = existing.issue_snapshot;
        if (typeof issueSnapshot === 'string') {
          try { issueSnapshot = JSON.parse(issueSnapshot); } catch (_) { issueSnapshot = null; }
        }

        const rawUpiId = (bankDetails?.upiId || bankDetails?.upi_id || '').trim();
        const rawGpay = (bankDetails?.gpayNumber || bankDetails?.gpay || '').trim();
        const payableAmount = balance > 0
          ? balance
          : Number(calcResult.amountPayable || calcResult.grandTotal || total || 0);
        const qrResolved = await resolveDynamicUpiQr({
          upiId: rawUpiId,
          gpay: rawGpay,
          payeeName: bankDetails?.accountHolder || bankDetails?.personName || company.legal_name || company.name || 'Merchant',
          amount: payableAmount,
          invoiceNumber,
          existingQrUrl: bankDetails?.qrCodeUrl || bankDetails?.qr_code_url || req.body.qrCodeUrl || req.body.qr_code_url || '',
          existingQrData: bankDetails?.qrCodeData || bankDetails?.qr_code_data || req.body.qrCodeData || req.body.qr_code_data || '',
        });
        const effectiveQrUrl = qrResolved.qrCodeUrl;
        const effectiveQrData = qrResolved.qrCodeData;

        issueSnapshot = {
          ...(issueSnapshot || {}),
          snapshotVersion: '1.0',
          updatedAt: new Date().toISOString(),
          invoiceNumber,
          ...(issueDateRes.value ? { issueDate: issueDateRes.value } : {}),
          placeOfSupply,
          company: {
            id: company.id,
            name: company.name || company.legal_name,
            legalName: company.legal_name,
            gstin: company.gstin,
          },
          customer: {
            id: customerId || null,
            name: customerName.trim(),
            placeOfSupply,
          },
          items: calcResult.items,
          financials: {
            subtotal: calcResult.subtotal,
            extraDiscount: calcResult.extraDiscount,
            totalDiscount: calcResult.totalDiscount,
            grossTotalInclGst: calcResult.grossTotalInclGst,
            hasTaxInclusiveItems: calcResult.hasTaxInclusiveItems,
            cgstTotal: calcResult.cgstTotal,
            sgstTotal: calcResult.sgstTotal,
            igstTotal: calcResult.igstTotal,
            taxTotal: calcResult.taxTotal,
            roundOff: calcResult.roundOff,
            grandTotal: calcResult.grandTotal,
            amountPaid: paid,
            balanceDue: balance,
          },
          signature: {
            id: signatureId,
            name: signatureName,
            imageUrl: signatureImageUrl,
          },
          banking: {
            accountId: bankAccountId,
            bankName: effectiveBankName,
            bank_name: effectiveBankName,
            accountNumber: bankDetails?.accountNumber || bankDetails?.account_number || '',
            account_number: bankDetails?.accountNumber || bankDetails?.account_number || '',
            ifsc: bankDetails?.ifsc || bankDetails?.ifsc_code || '',
            ifsc_code: bankDetails?.ifsc || bankDetails?.ifsc_code || '',
            branch: bankDetails?.branch || '',
            accountHolder: bankDetails?.accountHolder || bankDetails?.account_holder || bankDetails?.personName || bankDetails?.person_name || '',
            account_holder: bankDetails?.accountHolder || bankDetails?.account_holder || bankDetails?.personName || bankDetails?.person_name || '',
            upiId: rawUpiId,
            upi_id: rawUpiId,
            qrCodeUrl: effectiveQrUrl,
            qr_code_url: effectiveQrUrl,
            qrCodeData: effectiveQrData,
            qr_code_data: effectiveQrData,
            paymentMode,
            paymentMethodId,
          },
        };

        const updateResult = await db.query(
          `UPDATE invoices SET
            invoice_number = $34,
            issue_date = COALESCE($35::date, issue_date),
            customer_id = $3,
            customer_name = $4,
            place_of_supply = $5,
            due_date = $6,
            status = $7,
            subtotal = $8,
            tax_total = $9,
            discount_total = $10,
            cgst_total = $11,
            sgst_total = $12,
            igst_total = $13,
            grand_total = $14,
            amount_paid = $15,
            balance_due = $16,
            notes = $17,
            items = $18,
            custom_headers = $19,
            bank_account_id = $20,
            bank_name = $21,
            payment_mode = $22,
            signature_id = $23,
            signature_name = $24,
            signature_image_url = $25,
            terms_conditions = $26,
            eway_bill = $27,
            einvoice = $28,
            round_off = $29,
            extra_discount = $30,
            tds_applicable = $31,
            tcs_applicable = $32,
            issue_snapshot = $33,
            updated_at = now()
          WHERE company_id = $1 AND ${lookup.clause}
          RETURNING *;`,
          [
            companyId,
            lookup.param,
            customerId || null,
            customerName.trim(),
            placeOfSupply,
            dueDate || null,
            finalStatus,
            calcResult.subtotal,
            calcResult.taxTotal,
            calcResult.totalDiscount,
            calcResult.cgstTotal,
            calcResult.sgstTotal,
            calcResult.igstTotal,
            total,
            paid,
            balance,
            notes,
            JSON.stringify(calcResult.items || []),
            JSON.stringify(customHeaders || {}),
            bankAccountId,
            effectiveBankName,
            paymentMode,
            signatureId,
            signatureName,
            signatureImageUrl,
            termsConditions,
            !!ewayBill,
            !!einvoice,
            calcResult.roundOff,
            calcResult.extraDiscount,
            !!tdsApplicable,
            !!tcsApplicable,
            JSON.stringify(issueSnapshot),
            invoiceNumber,
            issueDateRes.value,
          ]
        );

        if (updateResult.rows.length > 0 && invoiceNumber !== existing.invoice_number) {
          await db.query(
            `UPDATE payments SET invoice_number = $1, updated_at = now() WHERE company_id = $2 AND invoice_id = $3;`,
            [invoiceNumber, companyId, existing.id]
          ).catch(() => {});
        }

        if (updateResult.rows.length === 0) {
          return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
        }

        return res.status(200).json({ data: serializeRecord(updateResult.rows[0]) });
      }

      // 2. Partial Quick Update (status, notes, issueDate, dueDate, amountPaid, termsConditions, paymentMode, placeOfSupply)
      const { status, notes, dueDate, amountPaid, termsConditions, paymentMode, placeOfSupply } = req.body || {};
      const rawIssueDate = req.body?.issueDate ?? req.body?.issue_date ?? req.body?.invoiceDate;
      const issueDateRes = normalizeIsoDateParam(rawIssueDate);
      if (issueDateRes.provided && (!issueDateRes.valid || !issueDateRes.value)) {
        return res.status(400).json({ error: { code: 'INVALID_INVOICE_DATE', message: 'Valid invoice date (YYYY-MM-DD) is required.' } });
      }

      const existingLookup = await db.query(
        `SELECT id, grand_total, status FROM invoices WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [companyId, lookup.param]
      );
      if (existingLookup.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }
      const existingInv = existingLookup.rows[0];

      const updates = [];
      const params = [companyId, lookup.param];
      let pIdx = 3;

      if (status !== undefined) {
        const validStatuses = ['DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Invalid invoice status.' } });
        }
        updates.push(`status = $${pIdx++}`);
        params.push(status);
      }
      if (notes !== undefined) {
        updates.push(`notes = $${pIdx++}`);
        params.push(notes === null ? null : String(notes));
      }
      if (termsConditions !== undefined) {
        updates.push(`terms_conditions = $${pIdx++}`);
        params.push(termsConditions === null ? null : String(termsConditions));
      }
      if (paymentMode !== undefined) {
        updates.push(`payment_mode = $${pIdx++}`);
        params.push(paymentMode ? String(paymentMode).trim() : null);
      }
      if (placeOfSupply !== undefined) {
        updates.push(`place_of_supply = $${pIdx++}`);
        params.push(placeOfSupply ? String(placeOfSupply).trim() : null);
      }
      if (dueDate !== undefined) {
        updates.push(`due_date = $${pIdx++}`);
        params.push(dueDate === '' || dueDate === null ? null : dueDate);
      }
      if (issueDateRes.provided && issueDateRes.value) {
        updates.push(`issue_date = $${pIdx++}::date`);
        params.push(issueDateRes.value);
      }
      if (amountPaid !== undefined) {
        const grand = Math.max(0, Number(existingInv.grand_total || 0));
        const clampedPaid = Math.min(Math.max(0, Math.round((Number(amountPaid) || 0) * 100) / 100), grand);
        const nextBalance = Math.max(0, Math.round((grand - clampedPaid) * 100) / 100);
        updates.push(`amount_paid = $${pIdx++}`);
        params.push(clampedPaid);
        updates.push(`balance_due = $${pIdx++}`);
        params.push(nextBalance);
        if (!status && existingInv.status !== 'CANCELLED' && existingInv.status !== 'DRAFT') {
          const derivedStatus =
            clampedPaid >= grand && grand > 0
              ? 'PAID'
              : clampedPaid > 0
                ? 'PARTIALLY_PAID'
                : 'ISSUED';
          updates.push(`status = $${pIdx++}`);
          params.push(derivedStatus);
        }
      }

      updates.push(`updated_at = now()`);

      const result = await db.query(
        `UPDATE invoices
         SET ${updates.join(', ')}
         WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
         RETURNING *;`,
        params
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }

      return res.status(200).json({ data: serializeRecord(result.rows[0]) });
    } catch (err) {
      console.error('[InvoicesRoute] Error updating invoice:', err);
      return res.status(500).json({ error: { code: 'INVOICE_UPDATE_ERROR', message: 'Failed to update invoice.' } });
    }
  };

  router.patch('/:id', handleUpdateInvoice);
  router.put('/:id', handleUpdateInvoice);
  router.post('/:id/edit', handleUpdateInvoice);
  router.patch('/:id/edit', handleUpdateInvoice);
  router.put('/:id/edit', handleUpdateInvoice);

  // 6b. POST /api/v1/invoices/:id/reverse-payment (& DELETE /:id/amount-paid) - Clear/reverse already-paid mistakes
  const handleReverseInvoicePayment = async (req, res) => {
    try {
      const companyId = req.company.id;
      const hasAuthz =
        req.isOwner ||
        req.permissions?.has('payments:record') ||
        req.permissions?.has('invoices:issue');
      if (!hasAuthz) {
        return res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: "Forbidden: Missing permission ('payments:record' or 'invoices:issue') to reverse paid amounts.",
          },
        });
      }

      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const invRes = await db.query(
        `SELECT * FROM invoices WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL;`,
        [companyId, lookup.param]
      );
      if (invRes.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }

      const inv = invRes.rows[0];
      if (inv.status === 'CANCELLED') {
        return res.status(400).json({
          error: { code: 'INVALID_OPERATION', message: 'Cannot reverse payments on a cancelled invoice.' },
        });
      }

      const prevPaid = Number(inv.amount_paid || 0);
      const linkedPayRes = await db.query(
        `SELECT DISTINCT ON (p.id) p.id, p.amount, p.payment_number, pa.allocated_amount
         FROM payments p
         LEFT JOIN payment_allocations pa ON pa.payment_id = p.id AND pa.invoice_id = $2::uuid
         WHERE p.company_id = $1
           AND p.deleted_at IS NULL
           AND (p.invoice_id = $2::text OR pa.invoice_id = $2::uuid);`,
        [companyId, inv.id]
      );

      let reversedPaymentsCount = 0;
      for (const lp of linkedPayRes.rows) {
        const otherAllocRes = await db.query(
          `SELECT COUNT(*)::int AS cnt FROM payment_allocations WHERE payment_id = $1 AND invoice_id <> $2;`,
          [lp.id, inv.id]
        );
        const otherCount = otherAllocRes.rows[0]?.cnt || 0;
        if (otherCount > 0) {
          // Multi-invoice receipt: detach only this invoice's allocation and return it to unallocated credit
          await db.query(
            `DELETE FROM payment_allocations WHERE payment_id = $1 AND invoice_id = $2;`,
            [lp.id, inv.id]
          );
          await db.query(
            `UPDATE payments SET unallocated_amount = unallocated_amount + $1 WHERE id = $2 AND company_id = $3;`,
            [Number(lp.allocated_amount || 0), lp.id, companyId]
          );
        } else {
          // Dedicated receipt for this invoice: soft-delete to Recycle Bin
          await db.query(
            `UPDATE payments SET deleted_at = now(), deleted_by_user_id = $3 WHERE company_id = $1 AND id = $2 AND deleted_at IS NULL;`,
            [companyId, lp.id, req.user?.id || null]
          );
        }
        reversedPaymentsCount++;
      }

      const grandTotal = Number(inv.grand_total || 0);
      const nextStatus =
        inv.status === 'PAID' || inv.status === 'PARTIALLY_PAID' ? 'ISSUED' : inv.status;

      let updatedSnapshot = inv.issue_snapshot;
      if (updatedSnapshot && typeof updatedSnapshot === 'object' && updatedSnapshot.financials) {
        updatedSnapshot = {
          ...updatedSnapshot,
          financials: {
            ...updatedSnapshot.financials,
            amountPaid: 0,
            balanceDue: grandTotal,
          },
        };
      }

      const updRes = await db.query(
        `UPDATE invoices
         SET amount_paid = 0,
             balance_due = $1,
             status = $2,
             issue_snapshot = $3,
             updated_at = now()
         WHERE company_id = $4 AND id = $5 AND deleted_at IS NULL
         RETURNING *;`,
        [grandTotal, nextStatus, updatedSnapshot ? JSON.stringify(updatedSnapshot) : null, companyId, inv.id]
      );

      await recordAudit(db, {
        companyId,
        actorUserId: req.user?.id || null,
        action: 'INVOICE_PAYMENT_REVERSED',
        targetType: 'invoice',
        targetId: inv.id,
        details: {
          invoiceNumber: inv.invoice_number,
          previousAmountPaid: prevPaid,
          reversedPaymentsCount,
          restoredBalanceDue: grandTotal,
        },
        ipAddress: req.ip,
      });

      const serialized = serializeRecord(updRes.rows[0]);
      serialized.payments = [];
      return res.status(200).json({ data: serialized });
    } catch (err) {
      console.error('[InvoicesRoute] Error reversing paid amount:', err);
      return res.status(500).json({
        error: { code: 'PAYMENT_REVERSAL_ERROR', message: 'Failed to reverse already paid amount.' },
      });
    }
  };

  router.post('/:id/reverse-payment', handleReverseInvoicePayment);
  router.delete('/:id/amount-paid', handleReverseInvoicePayment);

  // 7. POST /api/v1/invoices/bulk-status - Bulk update status (e.g. Bulk Mark as Paid)
  router.post('/bulk-status', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { invoiceIds, status } = req.body || {};

      if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'invoiceIds array is required.' } });
      }

      const validStatuses = ['DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: { code: 'INVALID_STATUS', message: 'Invalid invoice status.' } });
      }

      const filter = buildBulkIdFilter(invoiceIds, 3);
      let query;
      let params;
      if (status === 'PAID') {
        query = `UPDATE invoices
                 SET status = $1, amount_paid = grand_total, balance_due = 0, updated_at = now()
                 WHERE company_id = $2 AND deleted_at IS NULL AND ${filter.clause}
                 RETURNING id, invoice_number, status;`;
        params = [status, companyId, ...filter.params];
      } else {
        query = `UPDATE invoices
                 SET status = $1, updated_at = now()
                 WHERE company_id = $2 AND deleted_at IS NULL AND ${filter.clause}
                 RETURNING id, invoice_number, status;`;
        params = [status, companyId, ...filter.params];
      }

      const result = await db.query(query, params);
      return res.status(200).json({
        data: {
          updatedCount: result.rows.length,
          invoices: result.rows,
        },
      });
    } catch (err) {
      console.error('[InvoicesRoute] Bulk status error:', err);
      return res.status(500).json({ error: { code: 'BULK_STATUS_ERROR', message: err.message || 'Failed to update invoice statuses.' } });
    }
  });

  // 8. POST /api/v1/invoices/bulk-update - Bulk update fields (status, mode, dueDate, notes)
  router.post('/bulk-update', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { invoiceIds, updates } = req.body || {};

      if (!Array.isArray(invoiceIds) || invoiceIds.length === 0) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'invoiceIds array is required.' } });
      }

      if (!updates || typeof updates !== 'object') {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'updates object is required.' } });
      }

      const setClauses = [];
      const setParams = [];
      let pIdx = 1;

      if (updates.status) {
        const validStatuses = ['DRAFT', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'];
        if (validStatuses.includes(updates.status)) {
          setClauses.push(`status = $${pIdx++}`);
          setParams.push(updates.status);
          if (updates.status === 'PAID') {
            setClauses.push(`amount_paid = grand_total, balance_due = 0`);
          }
        }
      }

      if (updates.paymentMode !== undefined) {
        setClauses.push(`payment_mode = $${pIdx++}`);
        setParams.push(updates.paymentMode);
      }

      if (updates.dueDate !== undefined) {
        setClauses.push(`due_date = $${pIdx++}`);
        setParams.push(updates.dueDate || null);
      }

      if (updates.notes !== undefined) {
        setClauses.push(`notes = $${pIdx++}`);
        setParams.push(updates.notes);
      }

      if (setClauses.length === 0) {
        return res.status(400).json({ error: { code: 'NO_VALID_UPDATES', message: 'No valid fields to update.' } });
      }

      setClauses.push(`updated_at = now()`);

      const companyParamIdx = pIdx++;
      const filter = buildBulkIdFilter(invoiceIds, pIdx);
      const params = [...setParams, companyId, ...filter.params];

      const query = `UPDATE invoices
                     SET ${setClauses.join(', ')}
                     WHERE company_id = $${companyParamIdx} AND deleted_at IS NULL AND ${filter.clause}
                     RETURNING id, invoice_number, status, payment_mode, due_date;`;

      const result = await db.query(query, params);
      return res.status(200).json({
        data: {
          updatedCount: result.rows.length,
          invoices: result.rows,
        },
      });
    } catch (err) {
      console.error('[InvoicesRoute] Bulk update error:', err);
      return res.status(500).json({ error: { code: 'BULK_UPDATE_ERROR', message: err.message || 'Failed to update invoices.' } });
    }
  });

  // 9. POST /api/v1/invoices/bulk-delete - Soft delete selected invoices to Recycle Bin
  router.post('/bulk-delete', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { invoiceIds } = req.body || {};
      const ids = Array.isArray(invoiceIds) ? invoiceIds : req.body?.ids;

      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'invoiceIds array is required.' } });
      }

      const filter = buildBulkIdFilter(ids, 3);
      const result = await db.query(
        `UPDATE invoices
            SET deleted_at = now(), deleted_by_user_id = $2, updated_at = now()
          WHERE company_id = $1 AND deleted_at IS NULL AND ${filter.clause}
          RETURNING id, invoice_number, public_id;`,
        [companyId, req.user?.id || null, ...filter.params]
      );

      return res.status(200).json({
        data: {
          deletedCount: result.rows.length,
          deletedInvoices: result.rows,
        },
      });
    } catch (err) {
      console.error('[InvoicesRoute] Bulk delete error:', err);
      return res.status(500).json({ error: { code: 'BULK_DELETE_ERROR', message: 'Failed to delete invoices.' } });
    }
  });

  // 9a. POST /api/v1/invoices/:id/portal-link - Generate or fetch public Customer Invoice Portal URL
  router.post('/:id/portal-link', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { tokenRow, invoice } = await createOrGetInvoicePortalToken(db, {
        companyId,
        invoiceId: req.params.id,
        userId: req.user?.id || null,
        expiresInDays: Number(req.body?.expiresInDays) || 90,
      });

      const baseUrl = resolveAppBaseUrl(req);
      const portalUrl = buildInvoicePortalUrl(baseUrl, tokenRow.token);
      const compRes = await db.query(
        `SELECT COALESCE(NULLIF(display_name, ''), legal_name) AS name FROM companies WHERE id = $1 LIMIT 1;`,
        [companyId]
      );
      const companyName = compRes.rows[0]?.name || 'Our Business';

      let customerPhone = '';
      let customerEmail = '';
      if (invoice.customer_id) {
        const custRes = await db.query(
          `SELECT phone, email FROM customers WHERE company_id = $1 AND id = $2 LIMIT 1;`,
          [companyId, invoice.customer_id]
        );
        customerPhone = custRes.rows[0]?.phone || '';
        customerEmail = custRes.rows[0]?.email || '';
      }

      const amountNum = Number(invoice.balance_due ?? invoice.grand_total ?? 0);
      const shareText = `Hello${invoice.customer_name ? ` ${invoice.customer_name}` : ''},\n\nHere is your invoice ${invoice.invoice_number} from ${companyName} for ₹${amountNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.\n\nView, download PDF, or pay online via UPI:\n${portalUrl}`;
      const whatsappUrl = buildWhatsappWebUrl(customerPhone, shareText);

      return res.status(200).json({
        data: {
          portalUrl,
          token: tokenRow.token,
          expiresAt: tokenRow.expires_at,
          viewCount: Number(tokenRow.view_count || 0),
          lastViewedAt: tokenRow.last_viewed_at,
          paymentClaimedAt: tokenRow.payment_claimed_at,
          claimedUtr: tokenRow.claimed_utr,
          claimedAmount: tokenRow.claimed_amount == null ? null : Number(tokenRow.claimed_amount),
          customerPhone,
          customerEmail,
          whatsappUrl,
        },
      });
    } catch (err) {
      if (err?.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code || 'PORTAL_LINK_ERROR', message: err.message } });
      }
      console.error('[InvoicesRoute] Portal link error:', err);
      return res.status(500).json({ error: { code: 'PORTAL_LINK_ERROR', message: 'Failed to generate invoice portal link.' } });
    }
  });

  // 9b. POST /api/v1/invoices/:id/send-collection - Send payment link via Email and/or WhatsApp
  router.post('/:id/send-collection', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const rawChannel = String(req.body?.channel || 'WHATSAPP').trim().toUpperCase();
      const channel = ['EMAIL', 'WHATSAPP', 'BOTH'].includes(rawChannel) ? rawChannel : 'WHATSAPP';

      const { tokenRow, invoice } = await createOrGetInvoicePortalToken(db, {
        companyId,
        invoiceId: req.params.id,
        userId,
        expiresInDays: 90,
      });

      const baseUrl = resolveAppBaseUrl(req);
      const portalUrl = buildInvoicePortalUrl(baseUrl, tokenRow.token);

      const compRes = await db.query(
        `SELECT COALESCE(NULLIF(display_name, ''), legal_name) AS name FROM companies WHERE id = $1 LIMIT 1;`,
        [companyId]
      );
      const companyName = compRes.rows[0]?.name || 'Our Business';

      let customerEmail = String(req.body?.email || '').trim();
      let customerPhone = String(req.body?.phone || '').trim();
      let customerName = String(invoice.customer_name || 'Customer').trim();
      if (invoice.customer_id) {
        const custRes = await db.query(
          `SELECT display_name, legal_name, email, phone FROM customers WHERE company_id = $1 AND id = $2 LIMIT 1;`,
          [companyId, invoice.customer_id]
        );
        const cust = custRes.rows[0];
        if (cust) {
          customerName = cust.display_name || cust.legal_name || customerName;
          if (!customerEmail) customerEmail = String(cust.email || '').trim();
          if (!customerPhone) customerPhone = String(cust.phone || '').trim();
        }
      }

      const amountDue = Number(invoice.balance_due ?? invoice.grand_total ?? 0);
      const formattedAmount = `₹${amountDue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      const dueStr = invoice.due_date ? ` (Due: ${String(invoice.due_date).slice(0, 10)})` : '';
      const messageBody =
        String(req.body?.customMessage || '').trim() ||
        `Hello ${customerName},\n\nInvoice ${invoice.invoice_number} from ${companyName} is ready for ${formattedAmount}${dueStr}.\n\nView invoice, download PDF, or pay online via UPI:\n${portalUrl}\n\nThank you for your business!`;

      const wantsEmail = channel === 'EMAIL' || channel === 'BOTH';
      const wantsWhatsapp = channel === 'WHATSAPP' || channel === 'BOTH';

      if (wantsEmail && !customerEmail) {
        return res.status(400).json({ error: { code: 'EMAIL_REQUIRED', message: 'Customer email address is required to send via Email.' } });
      }
      if (wantsWhatsapp && !customerPhone) {
        return res.status(400).json({ error: { code: 'PHONE_REQUIRED', message: 'Customer phone number is required to send via WhatsApp.' } });
      }

      let emailDispatch = null;
      let emailSent = false;
      let emailError = null;
      if (wantsEmail) {
        const quota = await checkPlanQuota(db, companyId, userId, 'emails');
        if (!quota.allowed) {
          return res.status(402).json({
            error: {
              code: quota.code,
              message: quota.message,
              limit: quota.limit,
              current: quota.current,
              planId: quota.planId,
              planName: quota.planName,
            },
          });
        }
        const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const dispatchNumber = `COL-EM-${todayStr}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const emailSubject =
          String(req.body?.subject || '').trim() ||
          `Invoice ${invoice.invoice_number} from ${companyName} — ${formattedAmount}`;
        const htmlBody = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #1e293b;">
            <p>Hello ${escapeHtml(customerName)},</p>
            <p>Your invoice <strong>${escapeHtml(invoice.invoice_number)}</strong> from <strong>${escapeHtml(companyName)}</strong> is ready for <strong>${escapeHtml(formattedAmount)}</strong>${dueStr ? escapeHtml(dueStr) : ''}.</p>
            <p style="margin: 24px 0;">
              <a href="${escapeHtml(portalUrl)}" style="background: #0f766e; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; display: inline-block;">View &amp; Pay Invoice</a>
            </p>
            <p style="font-size: 13px; color: #64748b;">Or open this secure link: <a href="${escapeHtml(portalUrl)}">${escapeHtml(portalUrl)}</a></p>
          </div>
        `;
        const emailRes = await dispatchTrackedEmail(db, {
          companyId,
          dispatchNumber,
          recipient: customerEmail,
          recipientName: customerName,
          subject: emailSubject,
          bodyText: messageBody,
          bodyHtml: htmlBody,
          templateKey: 'INVOICE_PORTAL_COLLECTION',
          sourceType: 'INVOICE',
          sourceId: String(invoice.id),
          customerId: invoice.customer_id || null,
          baseUrl,
        });
        emailDispatch = emailRes.dispatch;
        emailSent = Boolean(emailRes.emailSent);
        emailError = emailRes.emailError || null;
      }

      let whatsappDispatch = null;
      let whatsappSent = false;
      let whatsappError = null;
      let whatsappUrl = buildWhatsappWebUrl(customerPhone, messageBody);
      let whatsappMode = 'WA_ME_LINK';
      if (wantsWhatsapp) {
        const waCfg = await resolveWhatsappConfig(db, companyId);
        const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const dispatchNumber = `COL-WA-${todayStr}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const waRes = await dispatchTrackedWhatsapp(db, {
          companyId,
          dispatchNumber,
          recipientPhone: customerPhone,
          recipientName: customerName,
          bodyText: messageBody,
          templateKey: 'INVOICE_PORTAL_COLLECTION',
          sourceType: 'INVOICE',
          sourceId: String(invoice.id),
          customerId: invoice.customer_id || null,
          allowManualLinkFallback: true,
          allowSimulatedInTest: false,
        });
        whatsappDispatch = waRes.dispatch;
        whatsappSent = Boolean(waRes.whatsappSent);
        whatsappError = waRes.whatsappError || null;
        whatsappUrl = waRes.whatsappUrl || whatsappUrl;
        whatsappMode = waRes.manualLinkOnly
          ? 'WA_ME_LINK'
          : waCfg.isCloudConfigured && waCfg.mode === 'META_CLOUD'
          ? 'META_CLOUD'
          : whatsappSent
          ? 'META_CLOUD'
          : 'WA_ME_LINK';
      }

      return res.status(200).json({
        data: {
          portalUrl,
          whatsappUrl,
          whatsappMode,
          emailSent,
          whatsappSent,
          emailError,
          whatsappError,
          emailDispatch,
          whatsappDispatch,
        },
      });
    } catch (err) {
      if (err?.statusCode) {
        return res.status(err.statusCode).json({ error: { code: err.code || 'COLLECTION_ERROR', message: err.message } });
      }
      console.error('[InvoicesRoute] Send collection error:', err);
      return res.status(500).json({ error: { code: 'COLLECTION_ERROR', message: 'Failed to send collection message.' } });
    }
  });

  // 9b. POST /api/v1/invoices/:id/einvoice/generate - Generate GST IRP v1.1 IRN, Ack No & QR payload
  router.post('/:id/einvoice/generate', async (req, res) => {
    try {
      const companyId = req.company.id;
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }
      const invRes = await db.query(
        `SELECT * FROM invoices WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL LIMIT 1;`,
        [companyId, lookup.param]
      );
      const invoice = invRes.rows[0];
      if (!invoice) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }

      const generated = await generateGstEInvoicePayload(db, { companyId, invoice });
      const upd = await db.query(
        `UPDATE invoices
         SET einvoice = true,
             irn = $1,
             ack_no = $2,
             ack_date = $3,
             einvoice_qr_data = $4,
             einvoice_status = 'GENERATED',
             updated_at = now()
         WHERE company_id = $5 AND id = $6
         RETURNING *;`,
        [generated.irn, generated.ackNo, generated.ackDate, generated.qrPayload, companyId, invoice.id]
      );

      return res.status(200).json({ data: { invoice: serializeRecord(upd.rows[0]), irpJson: generated.irpJson } });
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        error: { code: err.code || 'EINVOICE_ERROR', message: err.message || 'Failed to generate E-Invoice IRN.' },
      });
    }
  });

  // 9c. GET /api/v1/invoices/:id/einvoice/irp-json - Download IRP v1.1 JSON Schema
  router.get('/:id/einvoice/irp-json', async (req, res) => {
    try {
      const companyId = req.company.id;
      const lookup = buildRecordLookup(req.params.id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }
      const invRes = await db.query(
        `SELECT * FROM invoices WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL LIMIT 1;`,
        [companyId, lookup.param]
      );
      const invoice = invRes.rows[0];
      if (!invoice) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }
      const generated = await generateGstEInvoicePayload(db, { companyId, invoice });
      return res.status(200).json({ data: generated.irpJson });
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        error: { code: err.code || 'EINVOICE_JSON_ERROR', message: err.message || 'Failed to build IRP JSON.' },
      });
    }
  });

  // 9d. POST /api/v1/invoices/:id/eway-bill - Save E-Way Bill dispatch number & transporter metadata
  router.post('/:id/eway-bill', async (req, res) => {
    try {
      const companyId = req.company.id;
      const lookup = buildRecordLookup(req.params.id, '', 6);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }
      const { ewayBillNo, ewayBillValidTill = null, transporterName = '', vehicleNo = '' } = req.body || {};
      if (!ewayBillNo || !String(ewayBillNo).trim()) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'E-Way Bill number is required.' } });
      }
      const upd = await db.query(
        `UPDATE invoices
         SET eway_bill = true,
             eway_bill_no = $1,
             eway_bill_valid_till = $2,
             transporter_name = $3,
             vehicle_no = $4,
             updated_at = now()
         WHERE company_id = $5 AND ${lookup.clause} AND deleted_at IS NULL
         RETURNING *;`,
        [
          String(ewayBillNo).trim(),
          ewayBillValidTill || null,
          String(transporterName || '').trim() || null,
          String(vehicleNo || '').trim().toUpperCase() || null,
          companyId,
          lookup.param,
        ]
      );
      if (upd.rows.length === 0) {
        return res.status(404).json({ error: { code: 'INVOICE_NOT_FOUND', message: 'Invoice not found.' } });
      }
      return res.status(200).json({ data: serializeRecord(upd.rows[0]) });
    } catch (err) {
      return res.status(500).json({ error: { code: 'EWAY_BILL_ERROR', message: 'Failed to save E-Way Bill details.' } });
    }
  });

  // 10. DELETE /api/v1/invoices/:id - Soft delete single invoice to Recycle Bin
  const handleDeleteInvoice = async (req, res) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const lookup = buildRecordLookup(id, '', 2);
      if (!lookup.isValid) {
        return res.status(lookup.status || 400).json({ error: { code: 'INVALID_IDENTIFIER', message: lookup.error } });
      }

      const result = await db.query(
        `UPDATE invoices
            SET deleted_at = now(), deleted_by_user_id = $3, updated_at = now()
          WHERE company_id = $1 AND ${lookup.clause} AND deleted_at IS NULL
          RETURNING id, invoice_number, public_id;`,
        [companyId, lookup.param, req.user?.id || null]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Invoice not found.' } });
      }

      return res.status(200).json({ data: { message: 'Invoice moved to Recycle Bin.', invoice: result.rows[0] } });
    } catch (err) {
      console.error('[InvoicesRoute] Delete invoice error:', err);
      return res.status(500).json({ error: { code: 'DELETE_ERROR', message: 'Failed to delete invoice.' } });
    }
  };

  router.delete('/:id', handleDeleteInvoice);
  router.delete('/:id/delete', handleDeleteInvoice);
  router.post('/:id/delete', handleDeleteInvoice);

  return router;
}
