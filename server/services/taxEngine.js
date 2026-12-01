/**
 * GST and Tax Engine for Billing & Business Management Platform (Phase 7)
 * Authoritative financial calculations for GST, state classification, item & document taxes,
 * and nearest-rupee rounding.
 */

const STATE_CODE_MAP = {
  'tamil nadu': '33',
  'karnataka': '29',
  'kerala': '32',
  'maharashtra': '27',
  'delhi': '07',
  'telangana': '36',
  'andhra pradesh': '37',
  'gujarat': '24',
  'rajasthan': '08',
  'uttar pradesh': '09',
  'west bengal': '19',
};

export function extractStateCode(stateOrGstin) {
  if (!stateOrGstin || typeof stateOrGstin !== 'string') return '33';
  const trimmed = stateOrGstin.trim();
  
  // 1. Check if starts with 2 digits (e.g. '33-Tamil Nadu' or '33AAAAA0000A1Z5')
  const digitMatch = trimmed.match(/^(\d{2})/);
  if (digitMatch) {
    return digitMatch[1];
  }

  // 2. Lookup state name
  const lower = trimmed.toLowerCase();
  for (const [name, code] of Object.entries(STATE_CODE_MAP)) {
    if (lower.includes(name)) {
      return code;
    }
  }

  return '33'; // Default to Tamil Nadu
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveItemsTaxInclusivity(db, companyId, items = []) {
  if (!db || !companyId || !Array.isArray(items) || items.length === 0) {
    return items;
  }

  const productIds = Array.from(
    new Set(
      items
        .filter(
          (it) =>
            it &&
            it.isTaxInclusive === undefined &&
            it.is_tax_inclusive === undefined &&
            it.priceInclusive === undefined &&
            typeof (it.productId || it.product_id) === 'string' &&
            UUID_REGEX.test(String(it.productId || it.product_id).trim())
        )
        .map((it) => String(it.productId || it.product_id).trim())
    )
  );

  if (productIds.length === 0) return items;

  try {
    const res = await db.query(
      `SELECT id, public_id, COALESCE(is_tax_inclusive, false) AS is_tax_inclusive
       FROM products
       WHERE company_id = $1 AND (id = ANY($2::uuid[]) OR public_id = ANY($2::uuid[]));`,
      [companyId, productIds]
    );
    const map = new Map();
    for (const r of res.rows) {
      const inclusive = Boolean(r.is_tax_inclusive);
      if (r.id) map.set(String(r.id), inclusive);
      if (r.public_id) map.set(String(r.public_id), inclusive);
    }
    if (map.size === 0) return items;
    return items.map((it) => {
      if (
        !it ||
        it.isTaxInclusive !== undefined ||
        it.is_tax_inclusive !== undefined ||
        it.priceInclusive !== undefined
      ) {
        return it;
      }
      const pid = String(it.productId || it.product_id || '').trim();
      if (map.has(pid)) {
        return { ...it, isTaxInclusive: map.get(pid) };
      }
      return it;
    });
  } catch {
    return items;
  }
}

export function calculateInvoiceTaxes({
  items = [],
  placeOfSupply = '33-Tamil Nadu',
  supplierState = '33-Tamil Nadu',
  extraDiscount = 0,
  roundOff = true,
  gstEnabled = true,
}) {
  const supplierCode = extractStateCode(supplierState);
  const customerCode = extractStateCode(placeOfSupply);
  const isInterState = supplierCode !== customerCode;

  const extraDiscountNum = Math.max(0, parseFloat(extraDiscount) || 0);

  const calculatedItems = items.map((item) => {
    const qty = Math.max(0, parseFloat(item.quantity) || 0);
    const unitPrice = Math.max(0, parseFloat(item.unitPrice || item.price || 0));
    const grossAmount = Math.round(qty * unitPrice * 100) / 100;

    let discountAmount = 0;
    if (item.discountPercent && parseFloat(item.discountPercent) > 0) {
      discountAmount = Math.round(grossAmount * (parseFloat(item.discountPercent) / 100) * 100) / 100;
    } else if (item.discountAmount && parseFloat(item.discountAmount) > 0) {
      discountAmount = Math.min(grossAmount, parseFloat(item.discountAmount));
    }

    const netAmount = Math.max(0, grossAmount - discountAmount);
    const taxRate = gstEnabled ? Math.max(0, parseFloat(item.taxPercent ?? item.taxRate ?? 0)) : 0;
    const isTaxInclusive = gstEnabled
      ? Boolean(item.isTaxInclusive ?? item.is_tax_inclusive ?? item.priceInclusive)
      : false;

    let taxableValue = 0;
    let taxAmount = 0;
    let lineTotal = 0;

    if (taxRate === 0) {
      taxableValue = netAmount;
      taxAmount = 0;
      lineTotal = netAmount;
    } else if (isTaxInclusive) {
      taxableValue = Math.round((netAmount / (1 + (taxRate / 100))) * 100) / 100;
      taxAmount = Math.round((netAmount - taxableValue) * 100) / 100;
      lineTotal = netAmount;
    } else {
      taxableValue = netAmount;
      taxAmount = Math.round((taxableValue * (taxRate / 100)) * 100) / 100;
      lineTotal = Math.round((taxableValue + taxAmount) * 100) / 100;
    }

    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (taxRate > 0) {
      if (!isInterState) {
        cgstRate = taxRate / 2;
        cgstAmount = Math.round((taxAmount / 2) * 100) / 100;
        sgstRate = taxRate / 2;
        sgstAmount = Math.round((taxAmount - cgstAmount) * 100) / 100; // prevent 1-paisa drift
      } else {
        igstRate = taxRate;
        igstAmount = taxAmount;
      }
    }

    return {
      productId: item.productId || item.id,
      productName: item.productName || item.name || 'Item',
      description: item.description || '',
      hsnSac: item.hsnSac || item.hsn_code || '1904',
      quantity: qty,
      unit: item.unit || 'BOX',
      unitPrice,
      sellingPrice: item.sellingPrice !== undefined && !isNaN(parseFloat(item.sellingPrice))
        ? Math.max(0, parseFloat(item.sellingPrice))
        : (item.selling_price !== undefined && !isNaN(parseFloat(item.selling_price)) ? Math.max(0, parseFloat(item.selling_price)) : unitPrice),
      grossAmount,
      discountPercent: parseFloat(item.discountPercent) || 0,
      discountAmount,
      netAmount,
      taxRate,
      isTaxInclusive,
      taxableValue,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      totalTax: Math.round((cgstAmount + sgstAmount + igstAmount) * 100) / 100,
      lineTotal,
    };
  });

  // GST After Discount: when extraDiscount > 0 and invoice has taxable items, deduct extraDiscount
  // proportionally BEFORE computing final taxable value and GST (CGST Act Section 15(3)).
  const hasAnyTaxableItem = gstEnabled && calculatedItems.some((it) => it.taxRate > 0);
  let unappliedExtraDiscount = 0;

  if (extraDiscountNum > 0) {
    if (hasAnyTaxableItem) {
      const totalEligibleBase = calculatedItems.reduce(
        (acc, it) => acc + (it.isTaxInclusive ? it.lineTotal : it.taxableValue),
        0
      );
      const effectiveExtra = Math.min(extraDiscountNum, totalEligibleBase);
      let remainingExtra = effectiveExtra;

      calculatedItems.forEach((it, idx) => {
        const itemBase = it.isTaxInclusive ? it.lineTotal : it.taxableValue;
        const share =
          idx === calculatedItems.length - 1
            ? Math.min(itemBase, Math.round(remainingExtra * 100) / 100)
            : totalEligibleBase > 0
              ? Math.min(itemBase, Math.round((effectiveExtra * (itemBase / totalEligibleBase)) * 100) / 100)
              : 0;
        remainingExtra = Math.max(0, Math.round((remainingExtra - share) * 100) / 100);

        if (it.taxRate === 0) {
          it.taxableValue = Math.max(0, Math.round((it.taxableValue - share) * 100) / 100);
          it.lineTotal = it.taxableValue;
          return;
        }

        if (it.isTaxInclusive) {
          const postExtraIncl = Math.max(0, Math.round((it.lineTotal - share) * 100) / 100);
          it.taxableValue = Math.round((postExtraIncl / (1 + it.taxRate / 100)) * 100) / 100;
          const postTax = Math.round((postExtraIncl - it.taxableValue) * 100) / 100;
          it.lineTotal = postExtraIncl;
          it.cgstAmount = !isInterState ? Math.round((postTax / 2) * 100) / 100 : 0;
          it.sgstAmount = !isInterState ? Math.round((postTax - it.cgstAmount) * 100) / 100 : 0;
          it.igstAmount = isInterState ? postTax : 0;
        } else {
          it.taxableValue = Math.max(0, Math.round((it.taxableValue - share) * 100) / 100);
          const postTax = Math.round((it.taxableValue * (it.taxRate / 100)) * 100) / 100;
          it.cgstAmount = !isInterState ? Math.round((postTax / 2) * 100) / 100 : 0;
          it.sgstAmount = !isInterState ? Math.round((postTax - it.cgstAmount) * 100) / 100 : 0;
          it.igstAmount = isInterState ? postTax : 0;
          it.lineTotal = Math.round((it.taxableValue + postTax) * 100) / 100;
        }
        it.totalTax = Math.round((it.cgstAmount + it.sgstAmount + it.igstAmount) * 100) / 100;
      });
    } else {
      unappliedExtraDiscount = extraDiscountNum;
    }
  }

  const subtotal = Math.round(calculatedItems.reduce((acc, it) => acc + it.taxableValue, 0) * 100) / 100;
  const itemDiscountTotal = Math.round(calculatedItems.reduce((acc, it) => acc + it.discountAmount, 0) * 100) / 100;
  const totalCgst = Math.round(calculatedItems.reduce((acc, it) => acc + it.cgstAmount, 0) * 100) / 100;
  const totalSgst = Math.round(calculatedItems.reduce((acc, it) => acc + it.sgstAmount, 0) * 100) / 100;
  const totalIgst = Math.round(calculatedItems.reduce((acc, it) => acc + it.igstAmount, 0) * 100) / 100;
  const taxTotal = Math.round((totalCgst + totalSgst + totalIgst) * 100) / 100;

  const hasTaxInclusiveItems = calculatedItems.some((it) => it.isTaxInclusive);
  const grossTotalInclGst = Math.round(
    calculatedItems.reduce(
      (acc, it) =>
        acc +
        (it.isTaxInclusive
          ? it.grossAmount
          : Math.round((it.grossAmount * (1 + (gstEnabled ? it.taxRate : 0) / 100)) * 100) / 100),
      0
    ) * 100
  ) / 100;

  const rawGrandTotal = Math.max(0, Math.round((subtotal + taxTotal - unappliedExtraDiscount) * 100) / 100);

  let grandTotal = rawGrandTotal;
  let roundOffAmount = 0;

  if (roundOff === true || roundOff === undefined) {
    grandTotal = Math.round(rawGrandTotal);
    roundOffAmount = Math.round((grandTotal - rawGrandTotal) * 100) / 100;
  } else if (typeof roundOff === 'number') {
    roundOffAmount = roundOff;
    grandTotal = Math.round((rawGrandTotal + roundOffAmount) * 100) / 100;
  }

  return {
    items: calculatedItems,
    gstEnabled: Boolean(gstEnabled),
    hasTaxInclusiveItems,
    grossTotalInclGst,
    placeOfSupply,
    supplierState,
    supplierCode,
    customerCode,
    isInterState,
    subtotal,
    itemDiscountTotal,
    extraDiscount: extraDiscountNum,
    totalDiscount: Math.round((itemDiscountTotal + extraDiscountNum) * 100) / 100,
    cgstTotal: totalCgst,
    sgstTotal: totalSgst,
    igstTotal: totalIgst,
    taxTotal,
    rawGrandTotal,
    roundOff: roundOffAmount,
    grandTotal,
  };
}
