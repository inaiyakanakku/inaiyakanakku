import express from 'express';
import crypto from 'crypto';
import { queryRead } from '../db/connection.js';
import { computeGstr3bNetLiability } from '../services/gstComplianceService.js';
import { getTrialBalance } from '../services/accountingService.js';

export function createReportsRouter(db, authenticate) {
  const router = express.Router();
  router.use(authenticate);

  // 1. GET /api/v1/reports/definitions - List report definitions
  router.get('/definitions', async (req, res) => {
    try {
      const companyId = req.company.id;
      const { category } = req.query;

      let query = `SELECT * FROM report_definitions WHERE company_id = $1`;
      const params = [companyId];
      if (category && category !== 'ALL') {
        query += ` AND category = $2`;
        params.push(category);
      }
      query += ` ORDER BY is_system DESC, name ASC;`;

      const result = await db.query(query, params);
      return res.status(200).json({ data: result.rows });
    } catch (err) {
      console.error('[ReportsRoute] Fetch definitions error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch report definitions.' } });
    }
  });

  // 2. POST /api/v1/reports/definitions - Create custom report definition
  router.post('/definitions', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { reportKey, name, description, category = 'CUSTOM', config = {} } = req.body;

      if (!reportKey || !name) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Report key and name are required.' } });
      }

      const cleanKey = reportKey.trim().toUpperCase().replace(/\s+/g, '_');

      const insertRes = await db.query(
        `INSERT INTO report_definitions (
          company_id, report_key, name, description, category, config, is_system, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, false, $7)
        ON CONFLICT (company_id, report_key) DO UPDATE
        SET name = EXCLUDED.name, description = EXCLUDED.description, config = EXCLUDED.config, updated_at = CURRENT_TIMESTAMP
        RETURNING *;`,
        [companyId, cleanKey, name.trim(), description || '', category, JSON.stringify(config), userId]
      );

      return res.status(201).json({ data: insertRes.rows[0] });
    } catch (err) {
      console.error('[ReportsRoute] Create definition error:', err);
      return res.status(500).json({ error: { code: 'CREATE_ERROR', message: err.message } });
    }
  });

  // 3. POST /api/v1/reports/run - Execute reconciled financial/tax/inventory reports
  router.post('/run', async (req, res) => {
    try {
      const companyId = req.company.id;
      const userId = req.user?.id || null;
      const { reportKey = 'SALES_REGISTER_DETAILED', startDate, endDate, customerId } = req.body;

      // Base query params for invoices
      const invoiceConditions = ['i.company_id = $1', 'i.deleted_at IS NULL'];
      const invoiceParams = [companyId];
      let pIdx = 2;

      if (startDate) {
        invoiceConditions.push(`i.issue_date >= $${pIdx++}`);
        invoiceParams.push(startDate);
      }
      if (endDate) {
        invoiceConditions.push(`i.issue_date <= $${pIdx++}`);
        invoiceParams.push(endDate);
      }
      if (customerId) {
        invoiceConditions.push(`i.customer_id = $${pIdx++}`);
        invoiceParams.push(customerId);
      }

      const invWhereClause = invoiceConditions.join(' AND ');

      // Reconciled Executive Financial Metrics (Routed to Read Replica when configured)
      const salesSummaryRes = await queryRead(
        db,
        `SELECT
          COUNT(*) FILTER (WHERE i.status != 'CANCELLED') AS valid_invoice_count,
          COALESCE(SUM(i.subtotal) FILTER (WHERE i.status != 'CANCELLED'), 0) AS total_taxable_sales,
          COALESCE(SUM(i.tax_total) FILTER (WHERE i.status != 'CANCELLED'), 0) AS total_tax,
          COALESCE(SUM(i.extra_discount) FILTER (WHERE i.status != 'CANCELLED'), 0) AS total_extra_discount,
          COALESCE(SUM(i.grand_total) FILTER (WHERE i.status != 'CANCELLED'), 0) AS total_invoiced_value,
          COALESCE(SUM(i.amount_paid) FILTER (WHERE i.status != 'CANCELLED'), 0) AS settled_invoice_amount,
          COALESCE(SUM(i.balance_due) FILTER (WHERE i.status != 'CANCELLED'), 0) AS total_outstanding_receivables,
          COUNT(*) FILTER (WHERE i.status = 'CANCELLED') AS cancelled_invoice_count,
          COALESCE(SUM(i.grand_total) FILTER (WHERE i.status = 'CANCELLED'), 0) AS cancelled_invoice_value
         FROM invoices i
         WHERE ${invWhereClause};`,
        invoiceParams
      );

      // Total Collections Received (From actual payments, separated from invoiced value)
      const paymentConditions = ['p.company_id = $1', "p.status = 'COMPLETED'", 'p.deleted_at IS NULL'];
      const paymentParams = [companyId];
      let payIdx = 2;
      if (startDate) {
        paymentConditions.push(`p.payment_date >= $${payIdx++}`);
        paymentParams.push(startDate);
      }
      if (endDate) {
        paymentConditions.push(`p.payment_date <= $${payIdx++}`);
        paymentParams.push(endDate);
      }

      const paymentsRes = await queryRead(
        db,
        `SELECT
          COUNT(*) AS payment_count,
          COALESCE(SUM(p.amount), 0) AS total_collections_received,
          COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'UPI'), 0) AS upi_collections,
          COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'BANK_TRANSFER'), 0) AS bank_collections,
          COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'CASH'), 0) AS cash_collections,
          COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'CARD'), 0) AS card_collections
         FROM payments p
         WHERE ${paymentConditions.join(' AND ')};`,
        paymentParams
      );

      // Allocations total
      const allocRes = await queryRead(
        db,
        `SELECT COALESCE(SUM(pa.allocated_amount), 0) as total_allocated
         FROM payment_allocations pa
         JOIN payments p ON p.id = pa.payment_id
         WHERE ${paymentConditions.join(' AND ')};`,
        paymentParams
      );

      const salesSummary = salesSummaryRes.rows[0];
      const paySummary = paymentsRes.rows[0];
      const totalAllocated = parseFloat(allocRes.rows[0].total_allocated || 0);
      const totalCollected = parseFloat(paySummary.total_collections_received || 0);
      const unallocatedCash = Math.max(0, totalCollected - totalAllocated);

      let reportData = [];
      let extraStats = {};

      // 3.1 SALES REGISTER DETAILED REPORT
      if (reportKey === 'SALES_REGISTER_DETAILED') {
        const rowsRes = await queryRead(
          db,
          `SELECT
            i.id,
            i.invoice_number,
            i.issue_date,
            i.due_date,
            i.status,
            i.subtotal AS taxable_value,
            i.tax_total AS total_tax,
            COALESCE(i.extra_discount, 0) AS extra_discount,
            i.grand_total,
            i.amount_paid,
            i.balance_due,
            COALESCE(c.display_name, i.customer_name) AS customer_name,
            c.gstin AS customer_gstin,
            COALESCE(i.place_of_supply, c.billing_address, 'Tamil Nadu (33)') AS place_of_supply
           FROM invoices i
           LEFT JOIN customers c ON c.id = i.customer_id
           WHERE ${invWhereClause}
           ORDER BY i.issue_date DESC, i.invoice_number DESC;`,
          invoiceParams
        );
        reportData = rowsRes.rows;
      }

      // 3.2 GSTR-1 MONTHLY RETURN SUMMARY
      else if (reportKey === 'GST_GSTR1_SUMMARY') {
        const allInvoicesRes = await queryRead(
          db,
          `SELECT
            i.invoice_number,
            i.issue_date,
            COALESCE(c.display_name, i.customer_name) AS customer_name,
            c.gstin AS customer_gstin,
            COALESCE(SUBSTRING(c.gstin FROM 1 FOR 2), '33') AS state_code,
            COALESCE(i.place_of_supply, c.billing_address, 'Tamil Nadu') AS place_of_supply,
            i.subtotal AS taxable_value,
            i.tax_total,
            i.grand_total,
            i.items
           FROM invoices i
           LEFT JOIN customers c ON c.id = i.customer_id
           WHERE ${invWhereClause} AND i.status != 'CANCELLED'
           ORDER BY i.issue_date DESC;`,
          invoiceParams
        );

        const b2bInvoices = [];
        const b2cInvoices = [];
        const rateMap = {};

        allInvoicesRes.rows.forEach((inv) => {
          const hasGstin = inv.customer_gstin && inv.customer_gstin.trim().length === 15;
          if (hasGstin) {
            b2bInvoices.push(inv);
          } else {
            b2cInvoices.push(inv);
          }

          const items = Array.isArray(inv.items)
            ? inv.items
            : typeof inv.items === 'string'
            ? JSON.parse(inv.items || '[]')
            : [];

          items.forEach((it) => {
            const taxPct = parseFloat(it.taxRate ?? it.taxPercent ?? it.tax_percent ?? 0);
            const totalVal = parseFloat(it.taxableValue ?? it.total ?? (parseFloat(it.unitPrice || 0) * parseFloat(it.quantity || 0)));
            const taxAmt = parseFloat(it.totalTax ?? it.taxAmount ?? (totalVal * (taxPct / 100)));

            if (!rateMap[taxPct]) {
              rateMap[taxPct] = { tax_percent: taxPct, taxable_value: 0, tax_amount: 0 };
            }
            rateMap[taxPct].taxable_value += totalVal;
            rateMap[taxPct].tax_amount += taxAmt;
          });
        });

        // Credit notes in period
        const cnRes = await db.query(
          `SELECT cn.*, i.invoice_number AS original_invoice_number
           FROM credit_notes cn
           LEFT JOIN invoices i ON i.id = cn.invoice_id
           WHERE cn.company_id = $1 AND cn.status = 'ISSUED' AND cn.deleted_at IS NULL
           ORDER BY cn.created_at DESC;`,
          [companyId]
        );

        const rateBuckets = Object.values(rateMap).sort((a, b) => a.tax_percent - b.tax_percent);

        extraStats = {
          b2bCount: b2bInvoices.length,
          b2bTaxable: b2bInvoices.reduce((sum, r) => sum + parseFloat(r.taxable_value || 0), 0),
          b2bTax: b2bInvoices.reduce((sum, r) => sum + parseFloat(r.tax_total || 0), 0),
          b2cCount: b2cInvoices.length,
          b2cTaxable: b2cInvoices.reduce((sum, r) => sum + parseFloat(r.taxable_value || 0), 0),
          b2cTax: b2cInvoices.reduce((sum, r) => sum + parseFloat(r.tax_total || 0), 0),
          creditNotesCount: cnRes.rows.length,
          creditNotesTotal: cnRes.rows.reduce((sum, r) => sum + parseFloat(r.grand_total || 0), 0),
          rateBuckets,
        };

        reportData = {
          b2bInvoices,
          b2cInvoices,
          creditNotes: cnRes.rows,
        };
      }

      // 3.3 HSN / SAC CODE SUMMARY
      else if (reportKey === 'GST_HSN_SUMMARY') {
        const invRows = await db.query(
          `SELECT i.items
           FROM invoices i
           WHERE ${invWhereClause} AND i.status != 'CANCELLED';`,
          invoiceParams
        );

        const hsnMap = new Map();
        invRows.rows.forEach((inv) => {
          const items = Array.isArray(inv.items)
            ? inv.items
            : typeof inv.items === 'string'
            ? JSON.parse(inv.items || '[]')
            : [];

          items.forEach((it) => {
            const hsn = (it.hsnSac || it.hsn_sac || '1904').toString().trim();
            const uom = (it.unit || 'UNIT').toString().toUpperCase();
            const rate = parseFloat(it.taxRate ?? it.taxPercent ?? it.tax_percent ?? 0);
            const qty = parseFloat(it.quantity || 0);
            const taxable = parseFloat(it.taxableValue ?? it.total ?? (parseFloat(it.unitPrice || 0) * qty));
            const tax = parseFloat(it.totalTax ?? it.taxAmount ?? (taxable * (rate / 100)));
            const key = `${hsn}__${uom}__${rate}`;

            if (!hsnMap.has(key)) {
              hsnMap.set(key, {
                hsn_code: hsn,
                uom,
                total_quantity: 0,
                total_taxable_value: 0,
                tax_percent: rate,
                total_tax: 0,
                cgst_amount: 0,
                sgst_amount: 0,
              });
            }
            const entry = hsnMap.get(key);
            entry.total_quantity += qty;
            entry.total_taxable_value += taxable;
            entry.total_tax += tax;
            entry.cgst_amount += tax / 2;
            entry.sgst_amount += tax / 2;
          });
        });

        reportData = Array.from(hsnMap.values()).sort((a, b) => b.total_taxable_value - a.total_taxable_value);
      }

      // 3.4 COLLECTIONS RECONCILIATION
      else if (reportKey === 'COLLECTIONS_RECONCILIATION') {
        const payListRes = await db.query(
          `SELECT
            p.id,
            p.payment_number,
            p.payment_date,
            p.payment_method AS payment_mode,
            p.amount,
            p.notes,
            c.display_name AS customer_name,
            COALESCE((SELECT SUM(pa.allocated_amount) FROM payment_allocations pa WHERE pa.payment_id = p.id), 0) AS allocated_amount
           FROM payments p
           LEFT JOIN customers c ON c.id = p.customer_id
           WHERE ${paymentConditions.join(' AND ')}
           ORDER BY p.payment_date DESC;`,
          paymentParams
        );
        reportData = payListRes.rows;
      }

      // 3.5 INVENTORY VALUATION
      else if (reportKey === 'INVENTORY_VALUATION') {
        const invRes = await db.query(
          `SELECT
            p.id,
            p.name,
            p.sku,
            p.hsn_sac,
            COALESCE((
              SELECT SUM(CASE WHEN sm.movement_type IN ('OPENING_STOCK', 'PURCHASE_RECEIPT', 'RETURN') THEN sm.quantity ELSE -sm.quantity END)
              FROM stock_movements sm
              WHERE sm.product_id = p.id AND sm.deleted_at IS NULL
            ), 50.00) AS stock_quantity,
            10.00 AS reorder_level,
            COALESCE(pp.unit_rate, pp.per_kg_rate, 100.00) AS selling_price
           FROM products p
           LEFT JOIN product_pricing_profiles pp ON pp.product_id = p.id
           WHERE p.company_id = $1 AND p.deleted_at IS NULL AND p.sale_status != 'ARCHIVED'
           ORDER BY p.name ASC;`,
          [companyId]
        );

        reportData = invRes.rows.map((r) => {
          const qty = parseFloat(r.stock_quantity || 0);
          const price = parseFloat(r.selling_price || 0);
          const reorder = parseFloat(r.reorder_level || 0);
          const invVal = qty * price;
          return {
            ...r,
            stock_quantity: qty,
            selling_price: price,
            inventory_value: invVal,
            is_low_stock: qty <= reorder,
          };
        });

        extraStats = {
          totalProductsCount: reportData.length,
          totalStockValuation: reportData.reduce((sum, r) => sum + r.inventory_value, 0),
          lowStockCount: reportData.filter((r) => r.is_low_stock).length,
        };
      }

      // 3.6 GSTR-3B & INPUT TAX CREDIT (GSTR-2B) NET LIABILITY
      else if (reportKey === 'GST_GSTR3B_SUMMARY') {
        const gstr3b = await computeGstr3bNetLiability(db, companyId, { startDate, endDate });
        extraStats = gstr3b;
        reportData = [
          {
            particulars: 'Outward Taxable Supplies (Output GST less Credit Notes)',
            taxable_value: gstr3b.outward.taxableValue,
            cgst_amount: gstr3b.outward.cgst,
            sgst_amount: gstr3b.outward.sgst,
            igst_amount: gstr3b.outward.igst,
            total_tax: gstr3b.outward.totalTax,
          },
          {
            particulars: 'Eligible Input Tax Credit (GSTR-2B Purchase Bills & Expenses)',
            taxable_value: gstr3b.inwardItc.taxableValue,
            cgst_amount: gstr3b.inwardItc.cgst,
            sgst_amount: gstr3b.inwardItc.sgst,
            igst_amount: gstr3b.inwardItc.igst,
            total_tax: gstr3b.inwardItc.totalItc,
          },
          {
            particulars: 'Net GST Liability Payable / (Excess ITC Carried Forward)',
            taxable_value: Math.max(0, gstr3b.outward.taxableValue - gstr3b.inwardItc.taxableValue),
            cgst_amount: gstr3b.netLiability.cgst,
            sgst_amount: gstr3b.netLiability.sgst,
            igst_amount: gstr3b.netLiability.igst,
            total_tax: gstr3b.netLiability.netTaxPayable,
          },
        ];
      }

      // 3.7 VENDOR PAYABLES & AGEING SUMMARY
      else if (reportKey === 'VENDOR_PAYABLES_AGEING') {
        const billParams = [companyId];
        let billDateCond = '';
        if (startDate) {
          billParams.push(startDate);
          billDateCond += ` AND pb.bill_date >= $${billParams.length}::date`;
        }
        if (endDate) {
          billParams.push(endDate);
          billDateCond += ` AND pb.bill_date <= $${billParams.length}::date`;
        }
        const vRes = await queryRead(
          db,
          `SELECT
             COALESCE(pb.vendor_id::text, pb.vendor_name) AS vendor_key,
             pb.vendor_name,
             MAX(pb.vendor_gstin) AS vendor_gstin,
             COUNT(*)::int AS bills_count,
             COALESCE(SUM(pb.grand_total), 0) AS total_billed,
             COALESCE(SUM(pb.amount_paid), 0) AS total_paid,
             COALESCE(SUM(pb.balance_due), 0) AS total_payable,
             COALESCE(SUM(pb.balance_due) FILTER (WHERE pb.due_date IS NULL OR CURRENT_DATE - pb.due_date <= 30), 0) AS bucket_0_30,
             COALESCE(SUM(pb.balance_due) FILTER (WHERE pb.due_date IS NOT NULL AND CURRENT_DATE - pb.due_date BETWEEN 31 AND 60), 0) AS bucket_31_60,
             COALESCE(SUM(pb.balance_due) FILTER (WHERE pb.due_date IS NOT NULL AND CURRENT_DATE - pb.due_date > 60), 0) AS bucket_61_plus
           FROM purchase_bills pb
           WHERE pb.company_id = $1 AND pb.deleted_at IS NULL AND pb.status NOT IN ('DRAFT', 'CANCELLED') ${billDateCond}
           GROUP BY COALESCE(pb.vendor_id::text, pb.vendor_name), pb.vendor_name
           ORDER BY total_payable DESC, pb.vendor_name ASC;`,
          billParams
        );
        reportData = vRes.rows;
        extraStats = {
          vendorsCount: vRes.rows.length,
          totalPayables: vRes.rows.reduce((s, r) => s + Number(r.total_payable || 0), 0),
          totalOverdue61Plus: vRes.rows.reduce((s, r) => s + Number(r.bucket_61_plus || 0), 0),
        };
      }

      // 3.8 PROFIT & LOSS AND ACCOUNTING LEDGER SNAPSHOT
      else if (reportKey === 'PROFIT_AND_LOSS') {
        const [tb, billRes, expRes] = await Promise.all([
          getTrialBalance(db, companyId, { startDate, endDate }),
          db.query(
            `SELECT COALESCE(SUM(subtotal), 0) AS purchases_taxable, COALESCE(SUM(grand_total), 0) AS purchases_gross
             FROM purchase_bills
             WHERE company_id = $1 AND deleted_at IS NULL AND status NOT IN ('DRAFT', 'CANCELLED')
               ${startDate ? `AND bill_date >= $2::date` : ''}
               ${endDate ? `AND bill_date <= $${startDate ? 3 : 2}::date` : ''};`,
            [companyId, ...(startDate ? [startDate] : []), ...(endDate ? [endDate] : [])]
          ),
          db.query(
            `SELECT COALESCE(SUM(amount), 0) AS operating_expenses
             FROM expenses
             WHERE company_id = $1 AND deleted_at IS NULL AND status != 'CANCELLED'
               ${startDate ? `AND expense_date >= $2::date` : ''}
               ${endDate ? `AND expense_date <= $${startDate ? 3 : 2}::date` : ''};`,
            [companyId, ...(startDate ? [startDate] : []), ...(endDate ? [endDate] : [])]
          ),
        ]);
        const revenue = Number(salesSummary.total_taxable_sales || 0);
        const purchases = Number(billRes.rows[0]?.purchases_taxable || 0);
        const opEx = Number(expRes.rows[0]?.operating_expenses || 0);
        const grossProfit = Math.round((revenue - purchases) * 100) / 100;
        const netProfit = Math.round((grossProfit - opEx) * 100) / 100;
        extraStats = {
          revenue,
          purchases,
          operatingExpenses: opEx,
          grossProfit,
          netProfit,
          trialBalance: tb,
        };
        reportData = tb.rows;
      }

      const summary = {
        reconciliation: {
          validInvoicesCount: parseInt(salesSummary.valid_invoice_count),
          totalTaxableSales: parseFloat(salesSummary.total_taxable_sales),
          totalTax: parseFloat(salesSummary.total_tax),
          totalInvoicedValue: parseFloat(salesSummary.total_invoiced_value),
          settledInvoiceAmount: parseFloat(salesSummary.settled_invoice_amount),
          totalOutstandingReceivables: parseFloat(salesSummary.total_outstanding_receivables),
          cancelledInvoicesCount: parseInt(salesSummary.cancelled_invoice_count),
          cancelledInvoicesValue: parseFloat(salesSummary.cancelled_invoice_value),
          totalCollectionsReceived: totalCollected,
          totalAllocatedAmount: totalAllocated,
          unallocatedCashBalance: unallocatedCash,
          paymentsByMode: {
            upi: parseFloat(paySummary.upi_collections || 0),
            bankTransfer: parseFloat(paySummary.bank_collections || 0),
            cash: parseFloat(paySummary.cash_collections || 0),
            card: parseFloat(paySummary.card_collections || 0),
          },
        },
        extra: extraStats,
      };

      // Record in report_runs
      const runNumber = `RUN-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
      await db.query(
        `INSERT INTO report_runs (
          company_id, report_key, run_number, status, filters_applied, summary_data, row_count, generated_by
        ) VALUES ($1, $2, $3, 'COMPLETED', $4, $5, $6, $7);`,
        [
          companyId,
          reportKey,
          runNumber,
          JSON.stringify({ startDate, endDate, customerId }),
          JSON.stringify(summary),
          Array.isArray(reportData) ? reportData.length : 1,
          userId,
        ]
      );

      return res.status(200).json({
        data: {
          reportKey,
          runNumber,
          generatedAt: new Date().toISOString(),
          summary,
          rows: reportData,
        },
      });
    } catch (err) {
      console.error('[ReportsRoute] Run error:', err);
      return res.status(500).json({ error: { code: 'REPORT_RUN_ERROR', message: err.message } });
    }
  });

  // 4. GET /api/v1/reports/gst/exceptions - Scan for tax compliance issues
  router.get('/gst/exceptions', async (req, res) => {
    try {
      const companyId = req.company.id;
      const exceptions = [];

      // A. Missing GSTIN on B2B / High-value transactions
      const missingGstinRes = await db.query(
        `SELECT i.invoice_number, i.grand_total, c.display_name AS customer_name
         FROM invoices i
         JOIN customers c ON c.id = i.customer_id
         WHERE i.company_id = $1 AND i.deleted_at IS NULL AND i.status != 'CANCELLED' AND c.customer_type = 'WHOLESALE' AND (c.gstin IS NULL OR c.gstin = '')
         LIMIT 20;`,
        [companyId]
      );
      missingGstinRes.rows.forEach((r) => {
        exceptions.push({
          type: 'MISSING_CUSTOMER_GSTIN',
          severity: 'HIGH',
          entityType: 'INVOICE',
          entityNumber: r.invoice_number,
          description: `Wholesale customer "${r.customer_name}" is missing GSTIN for invoice ${r.invoice_number} (₹${r.grand_total}).`,
          advice: 'Update the customer GSTIN before monthly GSTR-1 return filing.',
        });
      });

      // B. Missing HSN / SAC codes in items
      const missingHsnRes = await db.query(
        `SELECT i.invoice_number, i.items
         FROM invoices i
         WHERE i.company_id = $1 AND i.deleted_at IS NULL AND i.status != 'CANCELLED'
         LIMIT 50;`,
        [companyId]
      );
      missingHsnRes.rows.forEach((r) => {
        const items = Array.isArray(r.items)
          ? r.items
          : typeof r.items === 'string'
          ? JSON.parse(r.items || '[]')
          : [];
        items.forEach((it) => {
          const hsn = (it.hsnSac || it.hsn_sac || '').toString().trim();
          if (!hsn || hsn === 'UNSPECIFIED') {
            exceptions.push({
              type: 'MISSING_HSN_SAC',
              severity: 'MEDIUM',
              entityType: 'PRODUCT_ITEM',
              entityNumber: r.invoice_number,
              description: `Item "${it.name || it.productName || 'Line item'}" in invoice ${r.invoice_number} lacks an official HSN/SAC code.`,
              advice: 'Assign a valid 4-to-8 digit HSN/SAC code to ensure table 12 HSN compliance.',
            });
          }
        });
      });

      // C. Invalid GSTIN format scanner
      const invalidGstinRes = await db.query(
        `SELECT display_name, gstin FROM customers
         WHERE company_id = $1 AND deleted_at IS NULL AND status != 'ARCHIVED' AND gstin IS NOT NULL AND gstin != ''
           AND NOT (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$')
         LIMIT 20;`,
        [companyId]
      );
      invalidGstinRes.rows.forEach((r) => {
        exceptions.push({
          type: 'INVALID_GSTIN_FORMAT',
          severity: 'HIGH',
          entityType: 'CUSTOMER',
          entityNumber: r.display_name,
          description: `Customer "${r.display_name}" has malformed GSTIN "${r.gstin}". Expected 15-character format.`,
          advice: 'Verify and fix GSTIN structure (2-digit state code + PAN + entity + check digit).',
        });
      });

      // D. ITC-eligible Purchase Bills missing Vendor GSTIN or malformed GSTIN
      const missingVendorGstinBills = await db.query(
        `SELECT bill_number, vendor_name, tax_total, grand_total
         FROM purchase_bills
         WHERE company_id = $1 AND deleted_at IS NULL AND status NOT IN ('DRAFT', 'CANCELLED')
           AND is_itc_eligible = true AND tax_total > 0 AND (vendor_gstin IS NULL OR vendor_gstin = '')
         LIMIT 20;`,
        [companyId]
      );
      missingVendorGstinBills.rows.forEach((r) => {
        exceptions.push({
          type: 'MISSING_VENDOR_GSTIN_ITC',
          severity: 'HIGH',
          entityType: 'PURCHASE_BILL',
          entityNumber: r.bill_number,
          description: `Purchase Bill ${r.bill_number} (${r.vendor_name}) claims ₹${r.tax_total} ITC without a Vendor GSTIN.`,
          advice: 'Add the supplier 15-character GSTIN or mark ITC ineligible before GSTR-3B filing.',
        });
      });

      const invalidVendorGstinRes = await db.query(
        `SELECT display_name, gstin FROM vendors
         WHERE company_id = $1 AND deleted_at IS NULL AND gstin IS NOT NULL AND gstin != ''
           AND NOT (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$')
         LIMIT 20;`,
        [companyId]
      );
      invalidVendorGstinRes.rows.forEach((r) => {
        exceptions.push({
          type: 'INVALID_VENDOR_GSTIN_FORMAT',
          severity: 'HIGH',
          entityType: 'VENDOR',
          entityNumber: r.display_name,
          description: `Vendor "${r.display_name}" has invalid GSTIN "${r.gstin}".`,
          advice: 'Correct the vendor GSTIN so GSTR-2B reconciliation matches.',
        });
      });

      return res.status(200).json({
        data: {
          totalExceptions: exceptions.length,
          hasCriticalErrors: exceptions.some((e) => e.severity === 'HIGH'),
          exceptions,
        },
      });
    } catch (err) {
      console.error('[ReportsRoute] Exception scan error:', err);
      return res.status(500).json({ error: { code: 'EXCEPTION_SCAN_ERROR', message: err.message } });
    }
  });

  return router;
}
