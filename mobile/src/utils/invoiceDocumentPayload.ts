export interface MobileNormalizedLineItem {
  name: string;
  description: string;
  hsn: string;
  rate: number;
  sellingPrice: number;
  qty: number;
  unit: string;
  discountStr: string;
  discountPercent: number;
  lineDiscountAmount: number;
  lineTotal: number;
  taxRate: number;
  taxAmount: number;
  isTaxInclusive: boolean;
}

export interface MobileNormalizedInvoiceSummary {
  normalizedItems: MobileNormalizedLineItem[];
  customerName: string;
  billingAddress: string;
  customerPhone: string;
  customerGstin: string;
  customerEmail: string;
  totalQty: number;
  rawExtraDiscount: number;
  totalDiscount: number;
  grossTotalAmount: number;
  hasTaxInclusiveItems: boolean;
  grossTotalInclGstAmount: number;
  subtotalAmount: number;
  effectiveTaxTotal: number;
  effectiveCgstTotal: number;
  effectiveSgstTotal: number;
  effectiveIgstTotal: number;
  roundOffAmount: number;
  grandTotal: number;
  amountPaidAmount: number;
  netAmountPayable: number;
}

export function parseMobileIssueSnapshot(invoice: any): any | null {
  if (!invoice?.issue_snapshot) return null;
  if (typeof invoice.issue_snapshot === 'string') {
    try {
      return JSON.parse(invoice.issue_snapshot);
    } catch {
      return null;
    }
  }
  return typeof invoice.issue_snapshot === 'object' ? invoice.issue_snapshot : null;
}

export function parseMobileInvoiceItems(invoice: any): any[] {
  const snap = parseMobileIssueSnapshot(invoice);
  const raw = invoice?.items ?? snap?.items ?? [];
  let list: any[] = [];
  if (Array.isArray(raw) && raw.length > 0) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  } else if (Array.isArray(snap?.items)) {
    list = snap.items;
  }
  return list;
}

export function normalizeMobileInvoiceForDocument(invoice: any): MobileNormalizedInvoiceSummary {
  const snap = parseMobileIssueSnapshot(invoice);
  const snapFin = snap?.financials || {};
  const itemsList = parseMobileInvoiceItems(invoice);

  const customerName = invoice?.customer_display_name || invoice?.customer_name || 'Customer';
  const billingAddress = (invoice?.billing_address || invoice?.customer_billing_address || '').trim();
  const customerPhone = (invoice?.customer_phone || invoice?.phone || '').trim();
  const customerGstin = (invoice?.customer_gstin || invoice?.gstin || '').trim();
  const customerEmail = (invoice?.customer_email || invoice?.email || '').trim();

  const normalizedItems: MobileNormalizedLineItem[] = itemsList.map((it: any, idx: number) => {
    const name =
      it.productName || it.product_name || it.item_name || it.name || it.description || `Item ${idx + 1}`;
    const description = it.description && it.description !== name ? String(it.description) : '';
    const hsn = it.hsnSac || it.hsn_sac || it.hsn_code || it.hsn || '-';
    const rate = Number(
      it.unitPrice ?? it.unit_price ?? it.price ?? it.rate ?? it.sellingPrice ?? it.selling_price ?? 0
    );
    const sellingPrice = Number(it.sellingPrice ?? it.selling_price ?? rate);
    const qty = Number(it.quantity ?? it.qty ?? 1);
    const unit = it.unit || it.uom || 'PCS';
    const gross = rate * qty;
    const discPctRaw = it.discountPercent ?? it.discount_percent;
    const explicitDiscAmt = Number(it.discountAmount ?? it.discount_amount ?? 0);

    let discountStr = '';
    if (discPctRaw !== undefined && discPctRaw !== null && Number(discPctRaw) > 0) {
      const pct = Number(discPctRaw);
      discountStr = `${Number.isInteger(pct) ? pct : Number(pct.toFixed(2))}%`;
    } else if (explicitDiscAmt > 0 && gross > 0) {
      const derivedPct = Math.round((explicitDiscAmt / gross) * 10000) / 100;
      discountStr = `${Number.isInteger(derivedPct) ? derivedPct : Number(derivedPct.toFixed(2))}%`;
    } else if (typeof it.discount === 'string' && it.discount.trim() && it.discount.trim() !== '-') {
      discountStr = it.discount.trim();
    }

    const discountPercent =
      discPctRaw !== undefined && discPctRaw !== null && Number(discPctRaw) > 0
        ? Number(discPctRaw)
        : explicitDiscAmt > 0 && gross > 0
        ? Math.round((explicitDiscAmt / gross) * 10000) / 100
        : 0;
    const lineDiscountAmount =
      explicitDiscAmt > 0
        ? explicitDiscAmt
        : discountPercent > 0
        ? Math.round(((gross * discountPercent) / 100) * 100) / 100
        : 0;

    const netAfterDisc = Math.max(0, gross - lineDiscountAmount);
    const isTaxInclusive = Boolean(
      it.isTaxInclusive ?? it.is_tax_inclusive ?? it.priceInclusive ?? false
    );
    const taxRate = Number(it.taxRate ?? it.tax_rate ?? it.gst_rate ?? it.taxPercent ?? 0);
    const explicitTaxAmount = it.taxAmount ?? it.tax_amount ?? it.totalTax ?? it.total_tax;
    const taxAmount =
      explicitTaxAmount !== undefined && explicitTaxAmount !== null
        ? Number(explicitTaxAmount)
        : taxRate > 0
        ? isTaxInclusive
          ? Math.round((netAfterDisc - netAfterDisc / (1 + taxRate / 100)) * 100) / 100
          : Math.round(((netAfterDisc * taxRate) / 100) * 100) / 100
        : 0;

    const explicitLineTotal = it.lineTotal ?? it.line_total ?? it.total ?? it.amount;
    const lineTotal =
      explicitLineTotal !== undefined && explicitLineTotal !== null
        ? Number(explicitLineTotal)
        : isTaxInclusive || taxRate <= 0
        ? Math.round(netAfterDisc * 100) / 100
        : Math.round((netAfterDisc + taxAmount) * 100) / 100;

    return {
      name,
      description,
      hsn,
      rate,
      sellingPrice,
      qty,
      unit,
      discountStr,
      discountPercent,
      lineDiscountAmount,
      lineTotal,
      taxRate,
      taxAmount,
      isTaxInclusive,
    };
  });

  const totalQty = normalizedItems.reduce((sum, it) => sum + Number(it.qty || 0), 0);
  const itemsDiscountSum = normalizedItems.reduce(
    (sum, it) => sum + Number(it.lineDiscountAmount || 0),
    0
  );
  const rawDbDiscount = Number(invoice?.discount_total ?? snapFin.totalDiscount ?? 0);
  const rawExtraDiscount = Number(invoice?.extra_discount ?? snapFin.extraDiscount ?? 0);
  const totalDiscount =
    rawDbDiscount > 0
      ? rawDbDiscount
      : Math.round((itemsDiscountSum + rawExtraDiscount) * 100) / 100;

  const calculatedGross = normalizedItems.reduce((sum, it) => sum + it.rate * it.qty, 0);
  const effectiveTaxTotal = Number(
    invoice?.tax_total ??
      snapFin.taxTotal ??
      normalizedItems.reduce((sum, it) => sum + Number(it.taxAmount || 0), 0)
  );
  const effectiveIgstTotal = Number(invoice?.igst_total ?? snapFin.igstTotal ?? 0);
  const effectiveCgstTotal = effectiveIgstTotal > 0
    ? 0
    : Number(
        invoice?.cgst_total ?? snapFin.cgstTotal ?? Math.round((effectiveTaxTotal / 2) * 100) / 100
      );
  const effectiveSgstTotal = effectiveIgstTotal > 0
    ? 0
    : Number(
        invoice?.sgst_total ??
          snapFin.sgstTotal ??
          Math.round((effectiveTaxTotal - effectiveCgstTotal) * 100) / 100
      );

  const subtotalAmount = Number(invoice?.subtotal ?? snapFin.subtotal ?? 0);
  const roundOffAmount = Number(invoice?.round_off ?? snapFin.roundOff ?? 0);
  const grandTotal = Number(invoice?.grand_total ?? invoice?.total ?? snapFin.grandTotal ?? 0);
  const amountPaidAmount = Math.max(0, Number(invoice?.amount_paid ?? snapFin.amountPaid ?? 0));
  const netAmountPayable =
    invoice?.balance_due !== undefined && invoice?.balance_due !== null && amountPaidAmount > 0
      ? Math.max(0, Number(invoice.balance_due))
      : Math.max(0, Math.round((grandTotal - amountPaidAmount) * 100) / 100);

  const grossTotalAmount =
    calculatedGross > 0
      ? Math.round(calculatedGross * 100) / 100
      : Math.round((subtotalAmount + Math.max(0, totalDiscount - rawExtraDiscount)) * 100) / 100;

  const hasTaxInclusiveItems =
    Boolean(snapFin.hasTaxInclusiveItems) ||
    normalizedItems.some((it) => Boolean(it.isTaxInclusive));

  const calculatedGrossInclGst = normalizedItems.reduce((sum, it) => {
    const lineGross = Number(it.rate || 0) * Number(it.qty || 1);
    const rate = Number(it.taxRate || 0);
    return (
      sum +
      (it.isTaxInclusive || rate <= 0
        ? lineGross
        : Math.round(lineGross * (1 + rate / 100) * 100) / 100)
    );
  }, 0);

  const grossTotalInclGstAmount =
    Number(snapFin.grossTotalInclGst || 0) > 0
      ? Number(snapFin.grossTotalInclGst)
      : calculatedGrossInclGst > 0
      ? Math.round(calculatedGrossInclGst * 100) / 100
      : Math.round((subtotalAmount + effectiveTaxTotal + totalDiscount) * 100) / 100;

  return {
    normalizedItems,
    customerName,
    billingAddress,
    customerPhone,
    customerGstin,
    customerEmail,
    totalQty,
    rawExtraDiscount,
    totalDiscount,
    grossTotalAmount,
    hasTaxInclusiveItems,
    grossTotalInclGstAmount,
    subtotalAmount,
    effectiveTaxTotal,
    effectiveCgstTotal,
    effectiveSgstTotal,
    effectiveIgstTotal,
    roundOffAmount,
    grandTotal,
    amountPaidAmount,
    netAmountPayable,
  };
}

export function buildMobileInvoiceDocumentData(invoice: any) {
  const n = normalizeMobileInvoiceForDocument(invoice);
  return {
    document: {
      document_number: invoice?.invoice_number || '',
      invoice_number: invoice?.invoice_number || '',
      place_of_supply: invoice?.place_of_supply || '33 - Tamil Nadu',
      gross_total: n.grossTotalAmount.toFixed(2),
      gross_total_incl_gst: n.grossTotalInclGstAmount.toFixed(2),
      has_tax_inclusive_items: n.hasTaxInclusiveItems ? 'true' : 'false',
      subtotal: n.subtotalAmount.toFixed(2),
      taxable_total: n.subtotalAmount.toFixed(2),
      tax_total: n.effectiveTaxTotal.toFixed(2),
      cgst_total: n.effectiveCgstTotal.toFixed(2),
      sgst_total: n.effectiveSgstTotal.toFixed(2),
      igst_total: n.effectiveIgstTotal.toFixed(2),
      round_off: n.roundOffAmount.toFixed(2),
      discount_total: n.totalDiscount.toFixed(2),
      total_discount: n.totalDiscount.toFixed(2),
      extra_discount: n.rawExtraDiscount.toFixed(2),
      grand_total: n.grandTotal.toFixed(2),
      amount_paid: n.amountPaidAmount.toFixed(2),
      already_paid: n.amountPaidAmount.toFixed(2),
      balance_due: n.netAmountPayable.toFixed(2),
      net_amount: n.netAmountPayable.toFixed(2),
      amount_payable: n.netAmountPayable.toFixed(2),
      total_items: String(n.normalizedItems.length),
      total_qty: String(n.totalQty),
    },
    invoices: {
      invoice_number: invoice?.invoice_number || '',
      customer_name: n.customerName,
      gross_total: n.grossTotalAmount.toFixed(2),
      gross_total_incl_gst: n.grossTotalInclGstAmount.toFixed(2),
      has_tax_inclusive_items: n.hasTaxInclusiveItems ? 'true' : 'false',
      tax_total: n.effectiveTaxTotal.toFixed(2),
      cgst_total: n.effectiveCgstTotal.toFixed(2),
      sgst_total: n.effectiveSgstTotal.toFixed(2),
      igst_total: n.effectiveIgstTotal.toFixed(2),
      discount_total: n.totalDiscount.toFixed(2),
      extra_discount: n.rawExtraDiscount.toFixed(2),
      round_off: n.roundOffAmount.toFixed(2),
      grand_total: n.grandTotal.toFixed(2),
      subtotal: n.subtotalAmount.toFixed(2),
      total: n.grandTotal.toFixed(2),
      amount_paid: n.amountPaidAmount.toFixed(2),
      already_paid: n.amountPaidAmount.toFixed(2),
      balance_due: n.netAmountPayable.toFixed(2),
      net_amount: n.netAmountPayable.toFixed(2),
    },
    customers: {
      customer_name: n.customerName,
      name: n.customerName,
      address: n.billingAddress,
      billing_address: n.billingAddress,
      shipping_address: invoice?.shipping_address || n.billingAddress,
      phone: n.customerPhone,
      gstin: n.customerGstin,
      email: n.customerEmail,
    },
    customer: {
      customer_name: n.customerName,
      name: n.customerName,
      address: n.billingAddress,
      billing_address: n.billingAddress,
      shipping_address: invoice?.shipping_address || n.billingAddress,
      phone: n.customerPhone,
      gstin: n.customerGstin,
      email: n.customerEmail,
    },
    lines: n.normalizedItems.map((it, idx) => ({
      item_number: idx + 1,
      product_name: it.name,
      description: it.description,
      hsn_code: it.hsn || '-',
      quantity: it.qty,
      uom: it.unit,
      unit_price: it.rate.toFixed(2),
      selling_price: Number(it.sellingPrice ?? it.rate).toFixed(2),
      discount: it.discountStr,
      discount_percent: Number(it.discountPercent || 0),
      discount_amount: Number(it.lineDiscountAmount || 0),
      tax_rate: String(it.taxRate || 0),
      tax_amount: Number(it.taxAmount || 0).toFixed(2),
      is_tax_inclusive: Boolean(it.isTaxInclusive),
      line_total: it.lineTotal.toFixed(2),
    })),
  };
}
