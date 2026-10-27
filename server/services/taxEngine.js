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

export function calculateInvoiceTaxes({
  items = [],
  placeOfSupply = '33-Tamil Nadu',
  supplierState = '33-Tamil Nadu',
  extraDiscount = 0,
  roundOff = true,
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
    const taxRate = Math.max(0, parseFloat(item.taxPercent ?? item.taxRate ?? 0));
    const isTaxInclusive = Boolean(item.isTaxInclusive);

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

  const subtotal = Math.round(calculatedItems.reduce((acc, it) => acc + it.taxableValue, 0) * 100) / 100;
  const itemDiscountTotal = Math.round(calculatedItems.reduce((acc, it) => acc + it.discountAmount, 0) * 100) / 100;
  const totalCgst = Math.round(calculatedItems.reduce((acc, it) => acc + it.cgstAmount, 0) * 100) / 100;
  const totalSgst = Math.round(calculatedItems.reduce((acc, it) => acc + it.sgstAmount, 0) * 100) / 100;
  const totalIgst = Math.round(calculatedItems.reduce((acc, it) => acc + it.igstAmount, 0) * 100) / 100;
  const taxTotal = Math.round((totalCgst + totalSgst + totalIgst) * 100) / 100;

  const rawGrandTotal = Math.max(0, Math.round((subtotal + taxTotal - extraDiscountNum) * 100) / 100);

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
