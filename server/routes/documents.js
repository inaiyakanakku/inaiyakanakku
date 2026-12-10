import express from 'express';
import { withTransaction } from '../db/connection.js';
import { getScopedCache } from '../lib/cache.js';
import { resolveDynamicUpiQr } from '../lib/upiHelper.js';
import { requirePermission } from '../middleware/auth.js';
import { publishOutboxEvent } from '../services/outboxService.js';
import {
  escapeHtml,
  compileTemplateHtml,
  computeChecksum,
  generatePdfResult,
  inlineHtmlAssetsForPdf,
  numberToWords,
  formatLineDiscount,
  sanitizeDocumentHtml,
  generateServerWatermarkHtml,
} from '../services/documentEngine.js';
import { hydrateTemplateRecord } from '../services/templateContentStorage.js';

export function createDocumentsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  const appCache = getScopedCache(db);

  // Distributed-ready PDF cache (Redis or in-memory LRU) so POST /generate -> GET /:id/download
  // avoids re-spawning Chrome across requests or instances.
  const cachePdfBuffer = async (docId, pdfResult) => {
    if (!docId || !pdfResult) return;
    const normalized = Buffer.isBuffer(pdfResult)
      ? { buffer: pdfResult, renderer: 'chromium' }
      : pdfResult;
    if (!normalized.buffer) return;
    await appCache.set(
      `doc:pdf:${docId}`,
      {
        bufferBase64: normalized.buffer.toString('base64'),
        renderer: normalized.renderer || 'chromium',
      },
      300,
      { jitterRatio: 0.05 }
    );
  };
  const getCachedPdfResult = async (docId) => {
    if (!docId) return null;
    const entry = await appCache.get(`doc:pdf:${docId}`);
    if (!entry || !entry.bufferBase64) return null;
    return {
      buffer: Buffer.from(entry.bufferBase64, 'base64'),
      renderer: entry.renderer || 'chromium',
    };
  };

  // 1. GET /api/v1/documents - List generated documents with filters
  router.get('/', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const {
        moduleApiName,
        purpose,
        search,
        status,
        limit = 50,
        offset = 0,
      } = req.query;

      let query = `
        SELECT d.id, d.document_number, d.module_api_name, d.record_id,
               d.document_purpose, d.status, d.page_size, d.output_format,
               d.file_size_bytes, d.checksum_sha256, d.created_at,
               t.name as template_name,
               u.display_name as creator_name,
               (SELECT COUNT(*) FROM document_signoffs ds WHERE ds.document_id = d.id) as signoff_count
        FROM generated_documents d
        LEFT JOIN document_templates t ON t.id = d.template_id
        LEFT JOIN users u ON u.id = d.created_by
        WHERE d.company_id = $1
      `;
      const params = [companyId];
      let pIdx = 2;

      if (moduleApiName) {
        query += ` AND d.module_api_name = $${pIdx++}`;
        params.push(moduleApiName);
      }

      if (purpose) {
        query += ` AND d.document_purpose = $${pIdx++}`;
        params.push(purpose);
      }

      if (status) {
        query += ` AND d.status = $${pIdx++}`;
        params.push(status);
      }

      if (search && search.trim()) {
        query += ` AND (d.document_number ILIKE $${pIdx} OR d.record_id ILIKE $${pIdx})`;
        params.push(`%${search.trim()}%`);
        pIdx++;
      }

      query += ` ORDER BY d.created_at DESC LIMIT $${pIdx++} OFFSET $${pIdx++}`;
      params.push(parseInt(limit, 10) || 50, parseInt(offset, 10) || 0);

      const result = await db.query(query, params);

      const countRes = await db.query(
        `SELECT COUNT(*) FROM generated_documents WHERE company_id = $1`,
        [companyId]
      );

      return res.status(200).json({
        data: result.rows,
        pagination: {
          total: parseInt(countRes.rows[0].count, 10),
          limit: parseInt(limit, 10) || 50,
          offset: parseInt(offset, 10) || 0,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // Shared preparation helper for synchronous and async document generation
  async function prepareCompiledDocumentContext(req) {
      const companyId = req.company.id;
      const userId = req.user.id;
      const {
        templateId,
        moduleApiName = 'invoices',
        recordId = req.body.entityId || null,
        documentNumber,
        documentPurpose = 'INVOICE',
        pageSize,
        outputFormat,
        data = {},
      } = req.body;

      if (!documentNumber || !documentNumber.trim()) {
        return {
          errorStatus: 400,
          errorBody: { error: { code: 'VALIDATION_FAILED', message: 'Document number is required.' } },
        };
      }

      // 1. Locate template (either by ID or default for this module)
      let template = null;
      if (templateId && templateId !== 'default') {
        const tmplRes = await db.query(
          `SELECT * FROM document_templates WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL`,
          [templateId, companyId]
        );
        if (tmplRes.rows.length > 0) template = tmplRes.rows[0];
      }

      if (!template) {
        const defRes = await db.query(
          `SELECT * FROM document_templates
           WHERE company_id = $1 
             AND is_active = true
             AND (
               module_api_name = $2 
               OR LOWER(module_api_name) = LOWER($2)
               OR (LOWER($2) IN ('orders', 'invoices') AND LOWER(module_api_name) IN ('orders', 'invoices'))
             ) 
             AND deleted_at IS NULL
           ORDER BY is_default DESC, updated_at DESC LIMIT 1`,
          [companyId, moduleApiName]
        );
        if (defRes.rows.length > 0) template = defRes.rows[0];
      }

      if (!template) {
        return {
          errorStatus: 404,
          errorBody: {
            error: {
              code: 'NO_TEMPLATE_AVAILABLE',
              message: `No active document template found for module "${moduleApiName}".`,
            },
          },
        };
      }

      template = await hydrateTemplateRecord(template, db);

      // 2. Get latest template version snapshot ID
      const verRes = await db.query(
        `SELECT id, version_number FROM document_template_versions
         WHERE template_id = $1 AND company_id = $2
         ORDER BY version_number DESC LIMIT 1`,
        [template.id, companyId]
      );
      const templateVersionId = verRes.rows[0]?.id || null;

      // 3. Fetch company profile for company merge tokens
      const compRes = await db.query(
        `SELECT c.legal_name, c.display_name, c.base_currency,
                cp.address_line1, cp.address_line2, cp.city, cp.state_region as state_name,
                cp.postal_code, cp.contact_phone, cp.contact_email, cp.website, cp.logo_file_id,
                gp.gstin, gp.registration_type
         FROM companies c
         LEFT JOIN company_profiles cp ON cp.company_id = c.id
         LEFT JOIN company_gst_profiles gp ON gp.company_id = c.id
         WHERE c.id = $1`,
        [companyId]
      );
      const companyProfile = compRes.rows[0] || {};
      const orgGstEnabled = companyProfile.registration_type !== 'UNREGISTERED';

      // 4. Retrieve signature asset if configured
      const sigRes = await db.query(
        `SELECT * FROM signature_assets WHERE company_id = $1 ORDER BY is_default DESC, created_at DESC LIMIT 1`,
        [companyId]
      );
      const defaultSig = sigRes.rows[0];

      // 4b. Load invoice record if recordId or documentNumber is provided
      let dbInvoice = null;
      let dbItems = [];
      if (recordId || documentNumber) {
        try {
          const conditions = [];
          const params = [companyId];
          let paramIdx = 2;

          if (recordId) {
            const trimmed = String(recordId).trim();
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed);
            const isOrgRecordId = /^\d{12,30}$/.test(trimmed);
            const isBigInt = /^\d{1,11}$/.test(trimmed);

            if (isUuid) {
              conditions.push(`(i.public_id = $${paramIdx} OR i.id = $${paramIdx})`);
              params.push(trimmed);
              paramIdx++;
            } else if (isOrgRecordId) {
              conditions.push(`i.org_record_id = $${paramIdx}::numeric`);
              params.push(trimmed);
              paramIdx++;
            } else if (isBigInt) {
              conditions.push(`i.internal_id = $${paramIdx}::bigint`);
              params.push(trimmed);
              paramIdx++;
            }
          }

          if (documentNumber && String(documentNumber).trim()) {
            conditions.push(`i.invoice_number = $${paramIdx}`);
            params.push(String(documentNumber).trim());
            paramIdx++;
          }

          if (conditions.length > 0) {
            const invRes = await db.query(
              `SELECT i.*, COALESCE(c.display_name, i.customer_name) as customer_display_name,
                      c.customer_code, c.phone as customer_phone, c.email as customer_email,
                      c.gstin as customer_gstin, c.billing_address, c.shipping_address,
                      c.notes as customer_notes
               FROM invoices i
               LEFT JOIN customers c ON c.id = i.customer_id
               WHERE i.company_id = $1 AND i.deleted_at IS NULL AND (${conditions.join(' OR ')})
               ORDER BY i.created_at DESC LIMIT 1`,
              params
            );
            if (invRes.rows.length > 0) {
              dbInvoice = invRes.rows[0];
              let rawItems = dbInvoice.items;
              if (typeof rawItems === 'string') {
                try { rawItems = JSON.parse(rawItems); } catch (_) { rawItems = []; }
              }
              if (!Array.isArray(rawItems) || rawItems.length === 0) {
                if (dbInvoice.issue_snapshot && typeof dbInvoice.issue_snapshot === 'object' && Array.isArray(dbInvoice.issue_snapshot.items)) {
                  rawItems = dbInvoice.issue_snapshot.items;
                } else if (typeof dbInvoice.issue_snapshot === 'string') {
                  try {
                    const parsed = JSON.parse(dbInvoice.issue_snapshot);
                    if (Array.isArray(parsed.items)) rawItems = parsed.items;
                  } catch (_) {}
                }
              }
              if (!Array.isArray(rawItems) || rawItems.length === 0) {
                const itmRes = await db.query(
                  `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id`,
                  [dbInvoice.id]
                ).catch(() => ({ rows: [] }));
                rawItems = itmRes.rows || [];
              }
              dbItems = Array.isArray(rawItems) ? rawItems : [];
            }
          }
        } catch (e) {
          console.warn('[DocumentsRoute] Error querying invoice record:', e.message);
        }
      }

      // 4c. Load company payment methods to resolve configured bank details
      let companyPaymentMethods = [];
      try {
        const settRes = await db.query(
          `SELECT setting_value FROM company_settings WHERE company_id = $1 AND setting_key = 'payment_methods' LIMIT 1;`,
          [companyId]
        );
        if (settRes.rows[0]) {
          let pmVal = settRes.rows[0].setting_value;
          if (typeof pmVal === 'string') {
            try { pmVal = JSON.parse(pmVal); } catch (_) {}
          }
          if (Array.isArray(pmVal)) companyPaymentMethods = pmVal;
        }
      } catch (e) {
        console.warn('[DocumentsRoute] Error querying company payment methods:', e.message);
      }

      // Resolve bank account details for document context
      const invBanking = dbInvoice?.issue_snapshot?.banking || {};
      const activeBankMethod =
        companyPaymentMethods.find((m) => m.id === invBanking.paymentMethodId) ||
        companyPaymentMethods.find((m) => m.type === 'BANK' && (m.name === dbInvoice?.payment_mode || m.name === invBanking.paymentMode)) ||
        companyPaymentMethods.find((m) => m.type === 'BANK' && m.is_default) ||
        companyPaymentMethods.find((m) => m.type === 'BANK' && m.enabled !== false) ||
        companyPaymentMethods.find((m) => m.type === 'BANK') ||
        {};

      const resolvedBankName = invBanking.bankName || dbInvoice?.bank_name || activeBankMethod.bank_name || activeBankMethod.name || 'HDFC Bank';
      const resolvedAccountHolder = invBanking.accountHolder || activeBankMethod.account_holder || 'Karunakaran Srinivasan';
      const resolvedAccountNo = invBanking.accountNumber || activeBankMethod.account_number || '50200012345678';
      const resolvedIfsc = invBanking.ifsc || activeBankMethod.ifsc_code || 'HDFC0001234';
      const resolvedBranch = invBanking.branch || activeBankMethod.branch || 'Anna Nagar';
      const incomingQrUrl = invBanking.qrCodeUrl || invBanking.qr_code_url || activeBankMethod.qr_code_url || '';
      const incomingQrData = invBanking.qrCodeData || invBanking.qr_code_data || activeBankMethod.qr_code_data || '';
      const resolvedUpiId = (invBanking.upiId || invBanking.upi_id || activeBankMethod.upi_id || '').trim();
      const configuredGpay = (invBanking.gpayNumber || invBanking.gpay || activeBankMethod.gpay_number || activeBankMethod.gpay || '').trim();
      const resolvedGpay = (configuredGpay || resolvedUpiId || '9841788855@upi').trim();
      const resolvedAccountType = invBanking.accountType || invBanking.account_type || activeBankMethod.account_type || '';

      // Normalize signature asset URL
      let sigImageUrl = defaultSig?.image_data || '';
      if (sigImageUrl.startsWith('data:image/svg+xml;utf8,')) {
        const rawSvg = sigImageUrl.replace('data:image/svg+xml;utf8,', '');
        sigImageUrl = `data:image/svg+xml;base64,${Buffer.from(rawSvg).toString('base64')}`;
      }

      // Formatted line items
      const formattedLines = dbItems.map((it, idx) => {
        const pName = it.product_name || it.productName || it.item_name || it.description || it.name || `Item ${idx + 1}`;
        const desc = it.description && it.description !== pName ? it.description : '';
        const hsn = it.hsn_code || it.hsnSac || it.hsn || it.hsn_sac || '-';
        const qty = it.quantity !== undefined ? it.quantity : (it.qty !== undefined ? it.qty : 1);
        const uom = it.uom || it.unit || 'PCS';
        const price = it.unit_price !== undefined ? it.unit_price : (it.unitPrice !== undefined ? it.unitPrice : (it.price !== undefined ? it.price : (it.rate !== undefined ? it.rate : 0)));
        const rateStr = isNaN(Number(price)) ? String(price) : Number(price).toFixed(2);
        const taxRate = it.tax_rate !== undefined ? it.tax_rate : (it.taxRate !== undefined ? it.taxRate : (it.gst_rate !== undefined ? it.gst_rate : (it.taxPercent || 0)));
        const discStr = formatLineDiscount(
          it.discount,
          it.discountPercent ?? it.discount_percent,
          it.discountAmount ?? it.discount_amount,
          (Number(price) || 0) * (Number(qty) || 1)
        );
        const taxAmt = it.tax_amount !== undefined
          ? Number(it.tax_amount).toFixed(2)
          : (it.taxAmount !== undefined ? Number(it.taxAmount).toFixed(2) : (it.totalTax !== undefined ? Number(it.totalTax).toFixed(2) : '0.00'));
        const total = it.line_total !== undefined
          ? it.line_total
          : (it.lineTotal !== undefined ? it.lineTotal : (it.total !== undefined ? it.total : (it.taxable_amount || it.taxableValue || it.amount || 0)));
        const totalStr = isNaN(Number(total)) ? String(total) : Number(total).toFixed(2);

        return {
          item_number: idx + 1,
          product_name: pName,
          description: desc,
          hsn_code: hsn,
          quantity: qty,
          uom,
          unit_price: rateStr,
          tax_rate: String(taxRate),
          discount: discStr,
          tax_amount: taxAmt,
          line_total: totalStr,
        };
      });

      const requestDoc = (data && data.document) || {};
      const requestInv = (data && data.invoices) || {};
      const requestCust = (data && (data.customers || data.customer)) || {};

      const custName = requestCust.customer_name || requestCust.name || dbInvoice?.customer_display_name || dbInvoice?.customer_name || 'Customer';
      const custAddress = (requestCust.address || requestCust.billing_address || requestCust.shipping_address || dbInvoice?.billing_address || dbInvoice?.shipping_address || '').trim();
      const custGstin = (requestCust.gstin || dbInvoice?.customer_gstin || dbInvoice?.gstin || '').trim();
      const custPhone = requestCust.phone || dbInvoice?.customer_phone || dbInvoice?.phone || '';
      const custEmail = requestCust.email || dbInvoice?.customer_email || dbInvoice?.email || '';
      const invNotes = dbInvoice?.notes || dbInvoice?.terms_conditions || '';
      const custNotes = dbInvoice?.customer_notes || '';
      const effectiveNotes = invNotes || custNotes || 'Thank you for your business!';
      const issueDate = dbInvoice?.issue_date
        ? (typeof dbInvoice.issue_date === 'string' && dbInvoice.issue_date.includes('-') && dbInvoice.issue_date.length === 10 ? dbInvoice.issue_date : new Date(dbInvoice.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
        : (requestDoc.issue_date || requestInv.issue_date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }));
      const dueDate = dbInvoice?.due_date
        ? (typeof dbInvoice.due_date === 'string' && dbInvoice.due_date.includes('-') && dbInvoice.due_date.length === 10 ? dbInvoice.due_date : new Date(dbInvoice.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
        : (requestDoc.due_date || requestInv.due_date || issueDate);

      const grandTotal = (requestDoc.grand_total !== undefined && Number(requestDoc.grand_total) > 0)
        ? Number(requestDoc.grand_total).toFixed(2)
        : (requestInv.grand_total !== undefined && Number(requestInv.grand_total) > 0)
        ? Number(requestInv.grand_total).toFixed(2)
        : Number(dbInvoice?.grand_total || dbInvoice?.total || 0).toFixed(2);

      const subtotal = (requestDoc.subtotal !== undefined && Number(requestDoc.subtotal) > 0)
        ? Number(requestDoc.subtotal).toFixed(2)
        : (requestInv.subtotal !== undefined && Number(requestInv.subtotal) > 0)
        ? Number(requestInv.subtotal).toFixed(2)
        : Number(dbInvoice?.subtotal || grandTotal).toFixed(2);

      const taxTotal = !orgGstEnabled
        ? '0.00'
        : (requestDoc.tax_total !== undefined)
        ? Number(requestDoc.tax_total).toFixed(2)
        : Number(dbInvoice?.tax_total || 0).toFixed(2);
      const cgstTotal = !orgGstEnabled
        ? '0.00'
        : (requestDoc.cgst_total !== undefined)
        ? Number(requestDoc.cgst_total).toFixed(2)
        : Number(dbInvoice?.cgst_total || 0).toFixed(2);
      const sgstTotal = !orgGstEnabled
        ? '0.00'
        : (requestDoc.sgst_total !== undefined)
        ? Number(requestDoc.sgst_total).toFixed(2)
        : Number(dbInvoice?.sgst_total || 0).toFixed(2);
      const igstTotal = !orgGstEnabled
        ? '0.00'
        : (requestDoc.igst_total !== undefined)
        ? Number(requestDoc.igst_total).toFixed(2)
        : Number(dbInvoice?.igst_total || 0).toFixed(2);

      const amountPaidVal = (requestDoc.amount_paid !== undefined)
        ? Number(requestDoc.amount_paid)
        : (requestDoc.already_paid !== undefined)
        ? Number(requestDoc.already_paid)
        : (requestInv.amount_paid !== undefined)
        ? Number(requestInv.amount_paid)
        : Number(dbInvoice?.amount_paid || 0);
      const amountPaid = Math.max(0, amountPaidVal).toFixed(2);
      const netAmountNum = (requestDoc.net_amount !== undefined && Number(requestDoc.net_amount) >= 0)
        ? Number(requestDoc.net_amount)
        : Math.max(0, Number(grandTotal) - Number(amountPaid));
      const netAmount = netAmountNum.toFixed(2);

      // Resolve dynamic bill-amount UPI QR after final payable amount is known
      const requestedPayable = requestDoc.amount_payable !== undefined
        ? Number(requestDoc.amount_payable)
        : (requestDoc.net_amount !== undefined ? Number(requestDoc.net_amount) : undefined);
      const effectivePayableForQr = (requestedPayable !== undefined && !isNaN(requestedPayable) && requestedPayable > 0)
        ? requestedPayable
        : (netAmountNum > 0
          ? netAmountNum
          : (Number(dbInvoice?.balance_due) > 0
            ? Number(dbInvoice.balance_due)
            : Number(grandTotal || 0)));
      const invoiceDocNum = documentNumber || dbInvoice?.invoice_number || 'INV';
      const qrUpiId = resolvedUpiId || (configuredGpay.includes('@') || /^\d{10}$/.test(configuredGpay) ? configuredGpay : '');
      const fallbackUpiForMissingQr = !incomingQrUrl && resolvedGpay.includes('@') ? resolvedGpay : '';
      const qrResolved = await resolveDynamicUpiQr({
        upiId: qrUpiId || fallbackUpiForMissingQr,
        gpay: configuredGpay,
        payeeName: resolvedAccountHolder || companyProfile.legal_name || companyProfile.display_name || 'Merchant',
        amount: effectivePayableForQr,
        invoiceNumber: invoiceDocNum,
        existingQrUrl: incomingQrUrl,
        existingQrData: incomingQrData,
      });
      const resolvedQrCodeUrl = qrResolved.qrCodeUrl;
      const resolvedQrCodeData = qrResolved.qrCodeData;

      const words = requestDoc.amount_in_words
        ? String(requestDoc.amount_in_words).trim()
        : numberToWords(netAmount);

      const effectiveLines = (Array.isArray(data?.lines) && data.lines.length > 0)
        ? data.lines
        : formattedLines;

      const calcLineGrossSum = effectiveLines.reduce(
        (acc, it) => acc + ((Number(it.unit_price ?? it.unitPrice ?? 0)) * (Number(it.quantity ?? it.qty ?? 1))),
        0
      );
      const calcLineDiscountSum = effectiveLines.reduce((acc, it) => {
        const explicitAmt = Number(it.discountAmount ?? it.discount_amount ?? 0);
        if (explicitAmt > 0) return acc + explicitAmt;
        const q = Number(it.quantity ?? it.qty ?? 1) || 0;
        const p = Number(it.unit_price ?? it.unitPrice ?? it.rate ?? it.selling_price ?? it.sellingPrice ?? 0) || 0;
        const pct = Number(it.discountPercent ?? it.discount_percent ?? (typeof it.discount === 'string' && it.discount.includes('%') ? parseFloat(it.discount) : 0)) || 0;
        return acc + (pct > 0 ? Math.round(q * p * (pct / 100) * 100) / 100 : 0);
      }, 0);
      const reqDisc = Number(requestDoc.discount_total ?? requestDoc.total_discount ?? 0);
      const dbDisc = Number(dbInvoice?.discount_total ?? 0);
      const dbExtraDisc = Number(dbInvoice?.extra_discount ?? 0);
      const discountNum = reqDisc > 0
        ? reqDisc
        : dbDisc > 0
          ? dbDisc
          : Math.round((calcLineDiscountSum + dbExtraDisc) * 100) / 100;
      const discountTotalStr = discountNum.toFixed(2);
      const grossTotal = (requestDoc.gross_total !== undefined && Number(requestDoc.gross_total) > 0)
        ? Number(requestDoc.gross_total).toFixed(2)
        : (calcLineGrossSum > 0 ? calcLineGrossSum : (Number(subtotal) + discountNum)).toFixed(2);

      const calcTotalItems = requestDoc.total_items
        ? String(requestDoc.total_items)
        : (effectiveLines.length > 0 ? String(effectiveLines.length) : String(template.sample_data?.document?.total_items || '0'));

      const calcTotalQty = requestDoc.total_qty
        ? String(requestDoc.total_qty)
        : (effectiveLines.length > 0 ? String(effectiveLines.reduce((acc, it) => acc + (Number(it.quantity || it.qty) || 0), 0)) : String(template.sample_data?.document?.total_qty || '0'));

      // 5. Build complete data context (sample_data acts as fallback; deep-merge nested override objects from request data)
      const baseContext = {
        ...(template.sample_data || {}),
        company: {
          ...((template.sample_data && template.sample_data.company) || {}),
          legal_name: companyProfile.legal_name || 'AK ENTERPRISES',
          display_name: companyProfile.display_name || 'AK ENTERPRISES',
          logo_url: companyProfile.logo_file_id || '',
          gstin: orgGstEnabled ? (companyProfile.gstin || '').trim() : '',
          registration_type: companyProfile.registration_type || 'REGULAR',
          gst_enabled: orgGstEnabled,
          address_line1: companyProfile.address_line1 || 'No:2, Mailai Ramamurthy Street , Vembuli Nagar,- Sembakkam, Chengalpattu',
          address_line2: companyProfile.address_line2 || '',
          city: companyProfile.city || 'Chengalpattu',
          state_name: companyProfile.state_name || 'TAMIL NADU',
          postal_code: companyProfile.postal_code || '600073',
          contact_phone: companyProfile.contact_phone || '+91 9841788855',
          contact_email: companyProfile.contact_email || 'akmilletsnacks@gmail.com',
          website: companyProfile.website || 'https://akmillets.com',
          bank_name: resolvedBankName,
          bank_account_holder: resolvedAccountHolder,
          bank_person_name: resolvedAccountHolder,
          bank_account_name: resolvedAccountHolder,
          bank_account_no: resolvedAccountNo,
          bank_account_number: resolvedAccountNo,
          bank_ifsc: resolvedIfsc,
          bank_ifsc_code: resolvedIfsc,
          bank_branch: resolvedBranch,
          bank_branch_name: resolvedBranch,
          bank_account_type: resolvedAccountType,
          bank_gpay: resolvedGpay,
          bank_upi_id: resolvedUpiId || (resolvedGpay.includes('@') ? resolvedGpay : ''),
          payment_qr: resolvedQrCodeUrl,
          payment_qr_url: resolvedQrCodeUrl,
          payment_qr_code: resolvedQrCodeUrl,
          qr_code_url: resolvedQrCodeUrl,
          payment_qr_data: resolvedQrCodeData,
          qr_code_data: resolvedQrCodeData,
          _qrGeneratedForAmount: qrResolved.regenerated,
        },
        customers: {
          ...((template.sample_data && template.sample_data.customers) || {}),
          customer_name: custName,
          name: custName,
          customer_code: dbInvoice?.customer_code || '',
          address: custAddress,
          billing_address: custAddress,
          shipping_address: dbInvoice?.shipping_address || custAddress,
          phone: custPhone,
          gstin: custGstin,
          email: custEmail,
          notes: custNotes || effectiveNotes,
        },
        customer: {
          ...((template.sample_data && template.sample_data.customer) || {}),
          name: custName,
          customer_name: custName,
          customer_code: dbInvoice?.customer_code || '',
          address: custAddress,
          billing_address: custAddress,
          shipping_address: dbInvoice?.shipping_address || custAddress,
          phone: custPhone,
          gstin: custGstin,
          email: custEmail,
          notes: custNotes || effectiveNotes,
        },
        invoices: {
          ...((template.sample_data && template.sample_data.invoices) || {}),
          invoice_number: documentNumber.trim(),
          invoice_no: documentNumber.trim(),
          number: documentNumber.trim(),
          issue_date: issueDate,
          date: issueDate,
          due_date: dueDate,
          payment_due_date: dueDate,
          place_of_supply: dbInvoice?.place_of_supply || '33 - Tamil Nadu',
          gross_total: grossTotal,
          subtotal,
          taxable_total: subtotal,
          tax_total: taxTotal,
          cgst_total: cgstTotal,
          sgst_total: sgstTotal,
          igst_total: igstTotal,
          round_off: Number(dbInvoice?.round_off || 0).toFixed(2),
          discount_total: discountTotalStr,
          extra_discount: dbExtraDisc.toFixed(2),
          amount_paid: amountPaid,
          already_paid: amountPaid,
          balance_due: netAmount,
          net_amount: netAmount,
          grand_total: grandTotal,
          total: grandTotal,
          amount_in_words: words,
          notes: effectiveNotes,
          customer_notes: custNotes || effectiveNotes,
          terms: dbInvoice?.terms_conditions || invNotes || '',
          terms_conditions: dbInvoice?.terms_conditions || invNotes || '',
          status: dbInvoice?.status || 'ISSUED',
        },
        invoice: {
          ...((template.sample_data && template.sample_data.invoice) || {}),
          invoice_number: documentNumber.trim(),
          invoice_no: documentNumber.trim(),
          number: documentNumber.trim(),
          issue_date: issueDate,
          due_date: dueDate,
          subtotal,
          tax_total: taxTotal,
          grand_total: grandTotal,
          total: grandTotal,
          notes: effectiveNotes,
        },
        current_user: {
          display_name: req.user.displayName || 'Authorized User',
          email: req.user.email || 'user@akmillets.com',
        },
        signature: {
          image_url: sigImageUrl,
          signer_name: defaultSig?.signer_name || 'Sundar Pichappa',
          designation: defaultSig?.signer_designation || 'Authorized Representative',
          signed_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
        },
        document: {
          ...((template.sample_data && template.sample_data.document) || {}),
          document_number: documentNumber.trim(),
          invoice_number: documentNumber.trim(),
          issue_date: issueDate,
          due_date: dueDate,
          place_of_supply: dbInvoice?.place_of_supply || '33 - Tamil Nadu',
          gross_total: grossTotal,
          subtotal,
          taxable_total: subtotal,
          tax_total: taxTotal,
          cgst_total: cgstTotal,
          sgst_total: sgstTotal,
          igst_total: igstTotal,
          round_off: Number(dbInvoice?.round_off || 0).toFixed(2),
          total_discount: discountTotalStr,
          discount_total: discountTotalStr,
          extra_discount: dbExtraDisc.toFixed(2),
          amount_paid: amountPaid,
          already_paid: amountPaid,
          balance_due: netAmount,
          net_amount: netAmount,
          grand_total: grandTotal,
          amount_payable: netAmount,
          total: grandTotal,
          amount_in_words: words,
          total_items: calcTotalItems,
          total_qty: calcTotalQty,
          notes: effectiveNotes,
          terms: dbInvoice?.terms_conditions || invNotes || '',
          terms_conditions: dbInvoice?.terms_conditions || invNotes || '',
        },
        ...(effectiveLines.length > 0 ? {
          lines: effectiveLines,
          items: effectiveLines,
        } : {}),
      };

      const fullContext = {
        ...baseContext,
        ...data,
        company: { ...baseContext.company, ...((data && data.company) || {}) },
        customers: { ...baseContext.customers, ...((data && data.customers) || {}) },
        customer: { ...baseContext.customer, ...((data && data.customer) || {}) },
        invoices: { ...baseContext.invoices, ...((data && data.invoices) || {}) },
        invoice: { ...baseContext.invoice, ...((data && data.invoice) || {}) },
        document: { ...baseContext.document, ...((data && data.document) || {}) },
        signature: { ...baseContext.signature, ...((data && data.signature) || {}) },
      };

      // Ensure document.document_number is synced
      if (!fullContext.document) fullContext.document = {};
      fullContext.document.document_number = documentNumber.trim();

      const finalPageSize = pageSize || template.page_size || 'A4';
      const finalFormat = outputFormat || template.output_format || 'PDF';

      // 5b. Fetch module document layout settings (watermark, branding)
      let moduleDocSettings = null;
      try {
        const layoutRes = await db.query(
          `SELECT settings FROM page_layouts 
           WHERE company_id = $1 AND (UPPER(entity_type) = UPPER($2) OR LOWER(entity_type) = LOWER($2)) AND layout_type = 'DOCUMENT_SETTINGS'
           ORDER BY updated_at DESC LIMIT 1`,
          [companyId, moduleApiName]
        );
        if (layoutRes.rows[0]?.settings) {
          moduleDocSettings = typeof layoutRes.rows[0].settings === 'string'
            ? JSON.parse(layoutRes.rows[0].settings)
            : layoutRes.rows[0].settings;
        }
      } catch (_) {}

      // 6. Compile immutable HTML snapshot
      let compiledHtml = compileTemplateHtml(template.content_html, template.content_css, fullContext);
      if (
        moduleDocSettings?.branding?.showWatermark &&
        !compiledHtml.includes('data-watermark=') &&
        !compiledHtml.includes('data-document-watermark=')
      ) {
        const wmHtml = generateServerWatermarkHtml(moduleDocSettings.branding);
        if (wmHtml) {
          if (compiledHtml.includes('class="swipe-invoice-sheet"')) {
            compiledHtml = compiledHtml.replace(/class="swipe-invoice-sheet"([^>]*)>/i, `class="swipe-invoice-sheet"$1>${wmHtml}`);
          } else if (compiledHtml.includes('</body>')) {
            compiledHtml = compiledHtml.replace('</body>', `${wmHtml}</body>`);
          } else {
            compiledHtml = `<div style="position: relative;">${wmHtml}${compiledHtml}</div>`;
          }
        }
      }
      const checksum = computeChecksum(compiledHtml);
      return {
        prepared: {
          companyId,
          userId,
          moduleApiName,
          recordId,
          documentNumber: documentNumber.trim(),
          documentPurpose,
          template,
          templateVersionId,
          companyProfile,
          fullContext,
          finalPageSize,
          finalFormat,
          compiledHtml,
          checksum,
        },
      };
  }

  // 2. POST /api/v1/documents/render-jobs or /generate - Generate immutable document snapshot
  router.post(['/render-jobs', '/generate'], requirePermission('documents:generate'), async (req, res, next) => {
    try {
      const prep = await prepareCompiledDocumentContext(req);
      if (prep.errorStatus) {
        return res.status(prep.errorStatus).json(prep.errorBody);
      }
      const {
        companyId,
        userId,
        moduleApiName,
        recordId,
        documentNumber,
        documentPurpose,
        template,
        templateVersionId,
        companyProfile,
        fullContext,
        finalPageSize,
        finalFormat,
        compiledHtml,
        checksum,
      } = prep.prepared;

      // 7. Render high-fidelity PDF bytes from compiled HTML
      const pdfResult = await generatePdfResult(compiledHtml, {
        pageSize: finalPageSize,
        orientation: template.orientation || 'PORTRAIT',
        documentNumber,
        companyName: companyProfile.legal_name || 'AK Millet Snacks Private Limited',
        db,
      });
      const pdfBuffer = pdfResult.buffer;

      // 8. Store immutable snapshot in PostgreSQL
      const insRes = await db.query(
        `INSERT INTO generated_documents (
           company_id, template_id, template_version_id, module_api_name,
           record_id, document_number, document_purpose, status,
           page_size, output_format, file_size_bytes, checksum_sha256,
           content_snapshot_html, data_snapshot, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'ISSUED', $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          companyId,
          template.id,
          templateVersionId,
          moduleApiName,
          recordId,
          documentNumber,
          documentPurpose,
          finalPageSize,
          finalFormat,
          pdfBuffer.length,
          checksum,
          compiledHtml,
          JSON.stringify(fullContext),
          userId,
        ]
      );

      const document = insRes.rows[0];
      await cachePdfBuffer(document.id, pdfResult);
      const renderedHtmlForClient =
        pdfResult.renderer === 'chromium' ? undefined : await inlineHtmlAssetsForPdf(compiledHtml, db);

      return res.status(201).json({
        data: {
          id: document.id,
          documentNumber: document.document_number,
          moduleApiName: document.module_api_name,
          recordId: document.record_id,
          status: document.status,
          pageSize: document.page_size,
          outputFormat: document.output_format,
          fileSizeBytes: document.file_size_bytes,
          checksumSha256: document.checksum_sha256,
          templateName: template.name,
          templateVersion: template.version,
          createdAt: document.created_at,
          pdfRenderer: pdfResult.renderer,
          ...(renderedHtmlForClient ? { renderedHtml: renderedHtmlForClient } : {}),
          downloadUrl: `/api/v1/documents/${document.id}/download`,
          previewUrl: `/api/v1/documents/${document.id}/preview-html`,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 2b. POST /api/v1/documents/generate-async - Enqueue PDF rendering onto background outbox worker
  router.post('/generate-async', requirePermission('documents:generate'), async (req, res, next) => {
    try {
      const prep = await prepareCompiledDocumentContext(req);
      if (prep.errorStatus) {
        return res.status(prep.errorStatus).json(prep.errorBody);
      }
      const {
        companyId,
        userId,
        moduleApiName,
        recordId,
        documentNumber,
        documentPurpose,
        template,
        templateVersionId,
        companyProfile,
        fullContext,
        finalPageSize,
        finalFormat,
        compiledHtml,
        checksum,
      } = prep.prepared;

      const job = await withTransaction(db, async (tx) => {
        const jobRes = await tx.query(
          `INSERT INTO pdf_render_jobs (
             company_id, created_by, module_api_name, record_id,
             document_number, template_id, status, payload
           ) VALUES ($1, $2, $3, $4, $5, $6, 'QUEUED', $7::jsonb)
           RETURNING *`,
          [
            companyId,
            userId,
            moduleApiName,
            recordId,
            documentNumber,
            template.id,
            JSON.stringify({
              compiledHtml,
              pageSize: finalPageSize,
              orientation: template.orientation || 'PORTRAIT',
              outputFormat: finalFormat,
              documentNumber,
              companyName: companyProfile.legal_name || 'AK Millet Snacks Private Limited',
              templateId: template.id,
              templateVersionId,
              moduleApiName,
              recordId,
              documentPurpose,
              checksum,
              dataSnapshot: fullContext,
              userId,
            }),
          ]
        );
        const createdJob = jobRes.rows[0];
        await publishOutboxEvent(tx, {
          companyId,
          aggregateType: 'pdf_render_job',
          aggregateId: createdJob.id,
          eventType: 'DOCUMENT_PDF_JOB_REQUESTED',
          deduplicationKey: `pdf-job:${createdJob.id}`,
          payload: { jobId: createdJob.id, documentNumber },
        });
        return createdJob;
      });

      return res.status(202).json({
        data: {
          jobId: job.id,
          status: job.status,
          documentNumber: job.document_number,
          statusUrl: `/api/v1/documents/jobs/${job.id}`,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 2c. GET /api/v1/documents/jobs/:jobId - Poll async PDF job status
  router.get('/jobs/:jobId', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { jobId } = req.params;

      const jobRes = await db.query(
        `SELECT id, company_id, module_api_name, record_id, document_number,
                template_id, status, document_id, error_message, started_at, completed_at, created_at
         FROM pdf_render_jobs
         WHERE id = $1 AND company_id = $2`,
        [jobId, companyId]
      );
      if (jobRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'PDF_JOB_NOT_FOUND', message: 'Async PDF job not found.' },
        });
      }
      const job = jobRes.rows[0];
      return res.status(200).json({
        data: {
          ...job,
          ...(job.document_id
            ? {
                downloadUrl: `/api/v1/documents/${job.document_id}/download`,
                previewUrl: `/api/v1/documents/${job.document_id}/preview-html`,
              }
            : {}),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 3. GET /api/v1/documents/:id - Retrieve document details & verification
  router.get('/:id', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const docRes = await db.query(
        `SELECT d.*, t.name as template_name, u.display_name as creator_name
         FROM generated_documents d
         LEFT JOIN document_templates t ON t.id = d.template_id
         LEFT JOIN users u ON u.id = d.created_by
         WHERE d.id = $1 AND d.company_id = $2`,
        [id, companyId]
      );

      if (docRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'DOCUMENT_NOT_FOUND', message: 'Generated document not found.' },
        });
      }

      const doc = docRes.rows[0];

      // Sign-off verification list
      const signRes = await db.query(
        `SELECT s.*, sa.title as signature_title
         FROM document_signoffs s
         LEFT JOIN signature_assets sa ON sa.id = s.signature_asset_id
         WHERE s.document_id = $1 AND s.company_id = $2
         ORDER BY s.signed_at ASC`,
        [id, companyId]
      );

      return res.status(200).json({
        data: {
          ...doc,
          signoffs: signRes.rows,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 4. GET /api/v1/documents/:id/preview-html - View HTML snapshot
  router.get('/:id/preview-html', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const docRes = await db.query(
        `SELECT content_snapshot_html FROM generated_documents WHERE id = $1 AND company_id = $2`,
        [id, companyId]
      );

      if (docRes.rows.length === 0) {
        return res.status(404).send('Document not found');
      }

      const sanitizedSnapshot = sanitizeDocumentHtml(docRes.rows[0].content_snapshot_html);
      const resolvedHtml = await inlineHtmlAssetsForPdf(sanitizedSnapshot, db);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(resolvedHtml);
    } catch (err) {
      next(err);
    }
  });

  // 5. GET /api/v1/documents/:id/download - Stream binary PDF or HTML
  router.get('/:id/download', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const docRes = await db.query(
        `SELECT d.*, c.legal_name as company_name, t.orientation as template_orientation
         FROM generated_documents d
         JOIN companies c ON c.id = d.company_id
         LEFT JOIN document_templates t ON t.id = d.template_id
         WHERE d.id = $1 AND d.company_id = $2`,
        [id, companyId]
      );

      if (docRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' },
        });
      }

      const doc = docRes.rows[0];
      const requestedFilename = req.query.filename ? String(req.query.filename).replace(/[<>:"/\\|?*\x00-\x1F]/g, '').trim() : '';

      if (doc.output_format === 'HTML') {
        const downloadName = requestedFilename
          ? (requestedFilename.toLowerCase().endsWith('.html') ? requestedFilename : `${requestedFilename}.html`)
          : `${doc.document_number}.html`;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${downloadName}"`
        );
        return res.send(doc.content_snapshot_html);
      }

      // Stream cached PDF buffer if recently generated, otherwise render from compiled HTML snapshot
      let pdfResult = await getCachedPdfResult(doc.id);
      if (!pdfResult) {
        pdfResult = await generatePdfResult(sanitizeDocumentHtml(doc.content_snapshot_html), {
          pageSize: doc.page_size,
          orientation: doc.template_orientation || 'PORTRAIT',
          documentNumber: doc.document_number,
          companyName: doc.company_name || 'AK Millet Snacks Private Limited',
          db,
        });
        await cachePdfBuffer(doc.id, pdfResult);
      }
      const pdfBuffer = pdfResult.buffer;

      const downloadName = requestedFilename
        ? (requestedFilename.toLowerCase().endsWith('.pdf') ? requestedFilename : `${requestedFilename}.pdf`)
        : `${doc.document_number}.pdf`;

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${downloadName}"`
      );
      res.setHeader('Content-Length', pdfBuffer.length);
      res.setHeader('X-Document-Checksum', doc.checksum_sha256);
      res.setHeader('X-Pdf-Renderer', pdfResult.renderer || 'pdfkit-fallback');
      res.setHeader('Access-Control-Expose-Headers', 'X-Pdf-Renderer, X-Document-Checksum');
      return res.end(pdfBuffer);
    } catch (err) {
      next(err);
    }
  });

  // 6. POST /api/v1/documents/:id/sign-off - Record internal legal sign-off with hash verification
  router.post('/:id/sign-off', requirePermission('documents:sign'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const userId = req.user.id;
      const { id } = req.params;
      const {
        signatureAssetId,
        signerName = req.user.displayName || 'Authorized User',
        signoffType = 'INTERNAL_APPROVAL',
        consentText = 'I confirm that this document is accurate, reviewed, and approved.',
      } = req.body;

      // Verify document exists and retrieve its immutable hash
      const docRes = await db.query(
        `SELECT id, checksum_sha256, document_number FROM generated_documents WHERE id = $1 AND company_id = $2`,
        [id, companyId]
      );

      if (docRes.rows.length === 0) {
        return res.status(404).json({
          error: { code: 'DOCUMENT_NOT_FOUND', message: 'Document not found.' },
        });
      }

      const doc = docRes.rows[0];

      // Insert sign-off
      const insRes = await db.query(
        `INSERT INTO document_signoffs (
           company_id, document_id, signer_user_id, signer_name,
           signature_asset_id, signoff_type, document_hash_at_sign,
           consent_text, ip_address, user_agent
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          companyId,
          doc.id,
          userId,
          signerName.trim(),
          signatureAssetId || null,
          signoffType,
          doc.checksum_sha256,
          consentText.trim(),
          req.ip || '127.0.0.1',
          req.headers['user-agent'] || 'Antigravity Platform Client',
        ]
      );

      const signoff = insRes.rows[0];

      return res.status(201).json({
        data: {
          signoffId: signoff.id,
          documentId: doc.id,
          documentNumber: doc.document_number,
          signerName: signoff.signer_name,
          signoffType: signoff.signoff_type,
          verifiedDocumentHash: signoff.document_hash_at_sign,
          signedAt: signoff.signed_at,
          status: 'VERIFIED',
          message: 'Document sign-off cryptographically bound to snapshot hash.',
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // 7. GET /api/v1/documents/:id/signoffs - List sign-offs
  router.get('/:id/signoffs', requirePermission('documents:view'), async (req, res, next) => {
    try {
      const companyId = req.company.id;
      const { id } = req.params;

      const signRes = await db.query(
        `SELECT s.*, sa.title as signature_title, u.email_normalized as signer_email
         FROM document_signoffs s
         LEFT JOIN signature_assets sa ON sa.id = s.signature_asset_id
         LEFT JOIN users u ON u.id = s.signer_user_id
         WHERE s.document_id = $1 AND s.company_id = $2
         ORDER BY s.signed_at ASC`,
        [id, companyId]
      );

      return res.status(200).json({ data: signRes.rows });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
