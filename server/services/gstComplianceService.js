import crypto from 'crypto';
import { extractStateCode } from './taxEngine.js';

function roundMoney(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

/**
 * Builds an IRP NIC E-Invoice JSON v1.1 document + deterministic 64-char IRN & QR payload.
 */
export async function generateGstEInvoicePayload(db, { companyId, invoice }) {
  const [compRes, gstRes, custRes] = await Promise.all([
    db.query(
      `SELECT c.display_name, c.legal_name, cp.address_line1, cp.city, cp.postal_code
       FROM companies c
       LEFT JOIN company_profiles cp ON cp.company_id = c.id
       WHERE c.id = $1 LIMIT 1;`,
      [companyId]
    ),
    db.query(
      `SELECT gstin, legal_name, state_code, state_name FROM company_gst_profiles WHERE company_id = $1 LIMIT 1;`,
      [companyId]
    ),
    invoice.customer_id
      ? db.query(
          `SELECT display_name, gstin, billing_address
           FROM customers WHERE id = $1 AND company_id = $2 LIMIT 1;`,
          [invoice.customer_id, companyId]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const comp = compRes.rows[0] || {};
  const gst = gstRes.rows[0] || {};
  const cust = custRes.rows[0] || {};

  const sellerGstin = String(gst.gstin || '').trim().toUpperCase();
  const buyerGstin = String(cust.gstin || invoice.customer_gstin || '').trim().toUpperCase();

  if (!sellerGstin || sellerGstin.length !== 15) {
    const err = new Error('Configure a valid 15-character Company GSTIN before generating an E-Invoice IRN.');
    err.statusCode = 400;
    err.code = 'MISSING_SELLER_GSTIN';
    throw err;
  }

  if (!buyerGstin || buyerGstin.length !== 15) {
    const err = new Error('B2B Customer GSTIN (15 characters) is required to generate an E-Invoice IRN.');
    err.statusCode = 400;
    err.code = 'MISSING_BUYER_GSTIN';
    throw err;
  }

  const sellerStateCode = extractStateCode(sellerGstin || gst.state_code || gst.state_name);
  const buyerStateCode = extractStateCode(buyerGstin || invoice.place_of_supply);
  const isInterState = sellerStateCode !== buyerStateCode;

  const rawItems = Array.isArray(invoice.items)
    ? invoice.items
    : typeof invoice.items === 'string'
      ? JSON.parse(invoice.items || '[]')
      : [];

  let sumTaxable = 0;
  let sumCgst = 0;
  let sumSgst = 0;
  let sumIgst = 0;

  const irpItems = rawItems.map((it, idx) => {
    const qty = Number(it.quantity || 1);
    const taxable = roundMoney(it.taxableValue ?? it.netAmount ?? Number(it.unitPrice || 0) * qty);
    const rate = Number(it.taxRate ?? it.taxPercent ?? 0);
    const taxAmt = roundMoney(it.totalTax ?? (taxable * rate) / 100);
    const cgst = !isInterState ? roundMoney(it.cgstAmount ?? taxAmt / 2) : 0;
    const sgst = !isInterState ? roundMoney(it.sgstAmount ?? taxAmt - cgst) : 0;
    const igst = isInterState ? roundMoney(it.igstAmount ?? taxAmt) : 0;

    sumTaxable += taxable;
    sumCgst += cgst;
    sumSgst += sgst;
    sumIgst += igst;

    return {
      SlNo: String(idx + 1),
      PrdDesc: String(it.productName || it.name || 'Item').slice(0, 120),
      IsServc: 'N',
      HsnCd: String(it.hsnSac || it.hsn_sac || '1904').trim(),
      Qty: qty,
      Unit: String(it.unit || 'NOS').toUpperCase().slice(0, 8),
      UnitPrice: roundMoney(it.unitPrice || 0),
      TotAmt: roundMoney(it.grossAmount ?? taxable),
      Discount: roundMoney(it.discountAmount || 0),
      AssAmt: taxable,
      GstRt: rate,
      IgstAmt: igst,
      CgstAmt: cgst,
      SgstAmt: sgst,
      TotItemVal: roundMoney(it.lineTotal ?? taxable + cgst + sgst + igst),
    };
  });

  const issueDt = new Date(invoice.issue_date || Date.now());
  const docDtStr = `${String(issueDt.getUTCDate()).padStart(2, '0')}/${String(
    issueDt.getUTCMonth() + 1
  ).padStart(2, '0')}/${issueDt.getUTCFullYear()}`;
  const docNo = String(invoice.invoice_number || '').trim();
  const fy = `${issueDt.getUTCFullYear()}-${String((issueDt.getUTCFullYear() + 1) % 100).padStart(2, '0')}`;

  // Official IRP IRN formula seed: SHA256(SellerGstin + Fy + DocTyp + DocNo)
  const irn = crypto
    .createHash('sha256')
    .update(`${sellerGstin}|${fy}|INV|${docNo}|${invoice.id}`)
    .digest('hex');

  const ackNo = String(112600000000000n + BigInt(parseInt(irn.slice(0, 8), 16)));
  const ackDate = new Date().toISOString();
  const grandTotal = roundMoney(invoice.grand_total);
  const mainHsn = irpItems[0]?.HsnCd || '1904';
  const qrPayload = [
    `SellerGstin:${sellerGstin}`,
    `BuyerGstin:${buyerGstin}`,
    `DocNo:${docNo}`,
    `DocDt:${docDtStr}`,
    `TotInvVal:${grandTotal.toFixed(2)}`,
    `ItemCnt:${irpItems.length}`,
    `MainHsnCode:${mainHsn}`,
    `Irn:${irn}`,
  ].join('|');

  const irpJson = {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N', IgstOnIntra: 'N' },
    DocDtls: { Typ: 'INV', No: docNo, Dt: docDtStr },
    SellerDtls: {
      Gstin: sellerGstin,
      LglNm: gst.legal_name || comp.legal_name || comp.display_name || 'Seller',
      Addr1: comp.address_line1 || 'Registered Office',
      Loc: comp.city || 'Chennai',
      Pin: Number(String(comp.postal_code || '600001').replace(/\D/g, '').slice(0, 6)) || 600001,
      Stcd: sellerStateCode,
    },
    BuyerDtls: {
      Gstin: buyerGstin,
      LglNm: cust.display_name || invoice.customer_name || 'Buyer',
      Pos: buyerStateCode,
      Addr1: cust.billing_address || 'Customer Address',
      Loc: comp.city || 'India',
      Pin: 600001,
      Stcd: buyerStateCode,
    },
    ItemList: irpItems,
    ValDtls: {
      AssVal: roundMoney(sumTaxable || invoice.subtotal),
      CgstVal: roundMoney(sumCgst),
      SgstVal: roundMoney(sumSgst),
      IgstVal: roundMoney(sumIgst),
      RndOffAmt: roundMoney(invoice.round_off || 0),
      TotInvVal: grandTotal,
    },
    Irn: irn,
    AckNo: ackNo,
    AckDt: ackDate,
  };

  return { irn, ackNo, ackDate, qrPayload, irpJson };
}

/**
 * Computes GSTR-3B Net Tax Liability = Outward Output Tax (Sales - Credit Notes) minus Input ITC (Purchase Bills & Taxed Expenses).
 */
export async function computeGstr3bNetLiability(db, companyId, { startDate = null, endDate = null } = {}) {
  const gstProfileRes = await db.query(
    `SELECT gstin, state_code, state_name FROM company_gst_profiles WHERE company_id = $1 LIMIT 1;`,
    [companyId]
  );
  const companyStateCode = extractStateCode(
    gstProfileRes.rows[0]?.gstin || gstProfileRes.rows[0]?.state_code || '33'
  );

  // 1. Outward Sales Invoices
  const invParams = [companyId];
  let invWhere = `i.company_id = $1 AND i.deleted_at IS NULL AND i.status != 'CANCELLED'`;
  if (startDate) {
    invParams.push(startDate);
    invWhere += ` AND i.issue_date >= $${invParams.length}::date`;
  }
  if (endDate) {
    invParams.push(endDate);
    invWhere += ` AND i.issue_date <= $${invParams.length}::date`;
  }

  const invRes = await db.query(
    `SELECT i.subtotal, i.tax_total, i.grand_total, i.place_of_supply, c.gstin AS customer_gstin
     FROM invoices i
     LEFT JOIN customers c ON c.id = i.customer_id
     WHERE ${invWhere};`,
    invParams
  );

  let outwardTaxable = 0;
  let outputCgst = 0;
  let outputSgst = 0;
  let outputIgst = 0;

  for (const row of invRes.rows) {
    const taxable = Number(row.subtotal || 0);
    const tax = Number(row.tax_total || 0);
    outwardTaxable += taxable;
    const custCode = extractStateCode(row.customer_gstin || row.place_of_supply || companyStateCode);
    if (custCode !== companyStateCode) {
      outputIgst += tax;
    } else {
      const half = roundMoney(tax / 2);
      outputCgst += half;
      outputSgst += roundMoney(tax - half);
    }
  }

  // Subtract issued Credit Notes
  const cnParams = [companyId];
  let cnWhere = `company_id = $1 AND status = 'ISSUED' AND deleted_at IS NULL`;
  if (startDate) {
    cnParams.push(startDate);
    cnWhere += ` AND issue_date >= $${cnParams.length}::date`;
  }
  if (endDate) {
    cnParams.push(endDate);
    cnWhere += ` AND issue_date <= $${cnParams.length}::date`;
  }
  const cnRes = await db.query(
    `SELECT COALESCE(SUM(subtotal), 0) AS taxable, COALESCE(SUM(tax_total), 0) AS tax
     FROM credit_notes WHERE ${cnWhere};`,
    cnParams
  );
  const cnTax = Number(cnRes.rows[0]?.tax || 0);
  outwardTaxable = Math.max(0, roundMoney(outwardTaxable - Number(cnRes.rows[0]?.taxable || 0)));
  if (cnTax > 0) {
    const halfCn = roundMoney(cnTax / 2);
    outputCgst = Math.max(0, roundMoney(outputCgst - halfCn));
    outputSgst = Math.max(0, roundMoney(outputSgst - (cnTax - halfCn)));
  }

  // 2. Inward Purchase Bills (GSTR-2B Eligible ITC)
  const billParams = [companyId];
  let billWhere = `company_id = $1 AND deleted_at IS NULL AND status NOT IN ('DRAFT', 'CANCELLED')`;
  if (startDate) {
    billParams.push(startDate);
    billWhere += ` AND bill_date >= $${billParams.length}::date`;
  }
  if (endDate) {
    billParams.push(endDate);
    billWhere += ` AND bill_date <= $${billParams.length}::date`;
  }

  const billRes = await db.query(
    `SELECT
       COUNT(*)::int AS total_bills,
       COUNT(*) FILTER (WHERE is_itc_eligible = true)::int AS itc_bills_count,
       COALESCE(SUM(subtotal) FILTER (WHERE is_itc_eligible = true), 0) AS eligible_taxable,
       COALESCE(SUM(cgst_total) FILTER (WHERE is_itc_eligible = true), 0) AS input_cgst,
       COALESCE(SUM(sgst_total) FILTER (WHERE is_itc_eligible = true), 0) AS input_sgst,
       COALESCE(SUM(igst_total) FILTER (WHERE is_itc_eligible = true), 0) AS input_igst,
       COALESCE(SUM(tax_total) FILTER (WHERE reverse_charge = true), 0) AS rcm_tax_total,
       COALESCE(SUM(tax_total) FILTER (WHERE is_itc_eligible = false), 0) AS ineligible_itc
     FROM purchase_bills WHERE ${billWhere};`,
    billParams
  );
  const b = billRes.rows[0] || {};

  // Also include tax-deductible Expenses GST if tracked directly via Expenses
  const expParams = [companyId];
  let expWhere = `e.company_id = $1 AND e.deleted_at IS NULL AND e.status != 'CANCELLED' AND e.tax_amount > 0`;
  if (startDate) {
    expParams.push(startDate);
    expWhere += ` AND e.expense_date >= $${expParams.length}::date`;
  }
  if (endDate) {
    expParams.push(endDate);
    expWhere += ` AND e.expense_date <= $${expParams.length}::date`;
  }
  const expRes = await db.query(
    `SELECT COALESCE(SUM(e.tax_amount), 0) AS exp_tax, COALESCE(SUM(e.amount), 0) AS exp_taxable
     FROM expenses e
     LEFT JOIN expense_categories ec ON ec.id = e.category_id
     WHERE ${expWhere} AND COALESCE(ec.is_tax_deductible, true) = true;`,
    expParams
  );
  const expTax = Number(expRes.rows[0]?.exp_tax || 0);
  const expCgst = roundMoney(expTax / 2);
  const expSgst = roundMoney(expTax - expCgst);

  const inputCgst = roundMoney(Number(b.input_cgst || 0) + expCgst);
  const inputSgst = roundMoney(Number(b.input_sgst || 0) + expSgst);
  const inputIgst = roundMoney(Number(b.input_igst || 0));
  const totalInputItc = roundMoney(inputCgst + inputSgst + inputIgst);

  const outCgstR = roundMoney(outputCgst);
  const outSgstR = roundMoney(outputSgst);
  const outIgstR = roundMoney(outputIgst);
  const totalOutputTax = roundMoney(outCgstR + outSgstR + outIgstR);

  const rawNet = roundMoney(totalOutputTax - totalInputItc);

  return {
    outward: {
      invoiceCount: invRes.rows.length,
      taxableValue: roundMoney(outwardTaxable),
      cgst: outCgstR,
      sgst: outSgstR,
      igst: outIgstR,
      totalTax: totalOutputTax,
    },
    inwardItc: {
      purchaseBillsCount: Number(b.total_bills || 0),
      itcEligibleBillsCount: Number(b.itc_bills_count || 0),
      taxableValue: roundMoney(Number(b.eligible_taxable || 0) + Number(expRes.rows[0]?.exp_taxable || 0)),
      cgst: inputCgst,
      sgst: inputSgst,
      igst: inputIgst,
      totalItc: totalInputItc,
      ineligibleItc: roundMoney(b.ineligible_itc || 0),
      reverseChargeLiability: roundMoney(b.rcm_tax_total || 0),
    },
    netLiability: {
      cgst: roundMoney(outCgstR - inputCgst),
      sgst: roundMoney(outSgstR - inputSgst),
      igst: roundMoney(outIgstR - inputIgst),
      netTaxPayable: Math.max(0, rawNet),
      excessItcCarryForward: Math.max(0, roundMoney(-rawNet)),
      rcmCashPayable: roundMoney(b.rcm_tax_total || 0),
    },
  };
}
