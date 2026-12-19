import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import { promisify } from 'util';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { buildUpiUri } from '../lib/upiHelper.js';
import { renderHtmlWithPooledPuppeteer } from './pdfWorkerPool.js';
import {
  isAllowedR2PublicUrl,
  fetchR2AssetAsDataUri,
  getObjectFromR2,
} from './objectStorage.js';

const execFileAsync = promisify(execFile);

const __engineDir = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_FONTS_ROOT = path.resolve(__engineDir, '../../public/fonts');
const TEMPLATE_FONTS_DIR = path.join(PUBLIC_FONTS_ROOT, 'templates');
const TEMPLATE_FONTS_MANIFEST_PATH = path.join(PUBLIC_FONTS_ROOT, 'template-fonts-manifest.json');

let cachedFontManifest = null;
const cachedFontBase64 = new Map();

function loadTemplateFontManifest() {
  if (cachedFontManifest !== null) return cachedFontManifest;
  try {
    if (fs.existsSync(TEMPLATE_FONTS_MANIFEST_PATH)) {
      cachedFontManifest = JSON.parse(fs.readFileSync(TEMPLATE_FONTS_MANIFEST_PATH, 'utf8'));
    } else {
      cachedFontManifest = [];
    }
  } catch {
    cachedFontManifest = [];
  }
  return cachedFontManifest;
}

function getBundledFontBase64(fileName) {
  const safeName = path.basename(String(fileName || ''));
  if (!safeName || safeName === '.' || safeName === '..') return null;
  if (cachedFontBase64.has(safeName)) return cachedFontBase64.get(safeName);
  try {
    const fullPath = path.resolve(TEMPLATE_FONTS_DIR, safeName);
    if (!fullPath.startsWith(TEMPLATE_FONTS_DIR + path.sep) || !fs.existsSync(fullPath)) return null;
    const b64 = fs.readFileSync(fullPath).toString('base64');
    cachedFontBase64.set(safeName, b64);
    return b64;
  } catch {
    return null;
  }
}

const FONT_NAME_MATCH_MAP = {
  'aptos': ['Inter'],
  'arial': ['Arimo'],
  'helvetica': ['Arimo'],
  'times new roman': ['Tinos'],
  'courier new': ['Courier Prime'],
  'garamond': ['EB Garamond'],
  'eb garamond': ['EB Garamond'],
  'calibri': ['Carlito'],
  'carlito': ['Carlito'],
  'cambria': ['Caladea'],
  'caladea': ['Caladea'],
};

/**
 * Generates inline @font-face declarations (base64 TrueType) for template fonts referenced
 * in the HTML/CSS so Puppeteer and headless Chrome render exact typography even offline.
 */
export function buildEmbeddedTemplateFontCss(htmlContent) {
  const manifest = loadTemplateFontManifest();
  if (!manifest.length) return '';

  const lower = String(htmlContent || '').toLowerCase();
  const neededFamilies = new Set(['Inter']);

  for (const entry of manifest) {
    const famLower = entry.family.toLowerCase();
    if (lower.includes(famLower)) {
      neededFamilies.add(entry.family);
    }
    for (const alias of entry.aliases || []) {
      if (lower.includes(alias.toLowerCase())) {
        neededFamilies.add(entry.family);
      }
    }
  }
  for (const [token, mappedList] of Object.entries(FONT_NAME_MATCH_MAP)) {
    if (lower.includes(token)) {
      for (const fam of mappedList) neededFamilies.add(fam);
    }
  }

  const rules = [];
  for (const entry of manifest) {
    if (!neededFamilies.has(entry.family)) continue;
    const b64 = getBundledFontBase64(entry.file);
    if (!b64) continue;
    rules.push(
      `@font-face { font-family: '${entry.family}'; font-style: normal; font-weight: ${entry.weight}; font-display: swap; src: url("data:font/ttf;base64,${b64}") format("truetype"); }`
    );
    for (const alias of entry.aliases || []) {
      rules.push(
        `@font-face { font-family: '${alias}'; font-style: normal; font-weight: ${entry.weight}; font-display: swap; src: local("${alias}"), url("data:font/ttf;base64,${b64}") format("truetype"); }`
      );
    }
  }
  return rules.length ? `<style id="antigravity-embedded-fonts">\n${rules.join('\n')}\n</style>` : '';
}

function resolvePdfKitFontsForHtml(htmlContent) {
  const manifest = loadTemplateFontManifest();
  const defaultFonts = { regular: 'Helvetica', bold: 'Helvetica-Bold', paths: null };
  if (!manifest.length) return defaultFonts;

  const fontMatch = String(htmlContent || '').match(/font-family\s*:\s*([^;}"']+)/i);
  const rawCandidate = (fontMatch?.[1] || '').split(',')[0].replace(/['"]/g, '').trim().toLowerCase();

  let targetFamily = null;
  if (!rawCandidate || rawCandidate === 'helvetica' || rawCandidate === 'arial' || rawCandidate === 'sans-serif' || rawCandidate === 'system-ui' || rawCandidate === 'segoe ui') {
    targetFamily = 'Arimo';
  } else if (FONT_NAME_MATCH_MAP[rawCandidate]?.[0]) {
    targetFamily = FONT_NAME_MATCH_MAP[rawCandidate][0];
  } else {
    const direct = manifest.find(
      (e) =>
        e.family.toLowerCase() === rawCandidate ||
        (e.aliases || []).some((a) => a.toLowerCase() === rawCandidate)
    );
    if (direct) targetFamily = direct.family;
  }

  if (!targetFamily) {
    if (rawCandidate.includes('times') || rawCandidate.includes('georgia')) {
      return { regular: 'Times-Roman', bold: 'Times-Bold', paths: null };
    }
    if (rawCandidate.includes('courier')) {
      return { regular: 'Courier', bold: 'Courier-Bold', paths: null };
    }
    targetFamily = 'Arimo';
  }

  let familyEntries = manifest.filter((e) => e.family === targetFamily);
  let regEntry = familyEntries.find((e) => e.weight === 400) || familyEntries[0];
  let boldEntry =
    familyEntries.find((e) => e.weight === 700) ||
    familyEntries.find((e) => e.weight === 600) ||
    regEntry;

  if (!regEntry || !fs.existsSync(path.join(TEMPLATE_FONTS_DIR, regEntry.file))) {
    familyEntries = manifest.filter((e) => e.family === 'Inter');
    regEntry = familyEntries.find((e) => e.weight === 400) || familyEntries[0];
    boldEntry =
      familyEntries.find((e) => e.weight === 700) ||
      familyEntries.find((e) => e.weight === 600) ||
      regEntry;
  }
  if (!regEntry) return defaultFonts;

  const regPath = path.join(TEMPLATE_FONTS_DIR, regEntry.file);
  const boldPath = path.join(TEMPLATE_FONTS_DIR, boldEntry.file);
  if (!fs.existsSync(regPath) || !fs.existsSync(boldPath)) return defaultFonts;

  return {
    regular: 'DocRegular',
    bold: 'DocBold',
    paths: { regular: regPath, bold: boldPath },
  };
}

/**
 * Synchronously generates an SVG string for a UPI QR code using official QRCode modules.
 */
export function generateQrSvgSync(text, margin = 1) {
  try {
    const qr = QRCode.create(text, { margin });
    const size = qr.modules.size;
    const data = qr.modules.data;
    let path = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (data[r * size + c]) {
          path += `M${c},${r}h1v1h-1z `;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#000" d="${path.trim()}"/></svg>`;
  } catch (err) {
    return '';
  }
}

/**
 * Escapes characters for safe HTML injection.
 * Prevents XSS, script injection, and template injection attacks.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Computes SHA-256 checksum for immutable document verification
 */
export function computeChecksum(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Formats line item discount cleanly.
 * If discount is 0, '0', '0%', 0.00, '-', '-%', or null/undefined, returns an empty string "".
 * Only returns a formatted string when discount is strictly greater than 0.
 */
export function formatLineDiscount(discountVal, discountPercentVal, discountAmountVal, grossAmountVal) {
  if (discountPercentVal !== undefined && discountPercentVal !== null && Number(discountPercentVal) > 0) {
    const pct = Number(discountPercentVal);
    return `${Number.isInteger(pct) ? pct : Number(pct.toFixed(2))}%`;
  }
  const raw = discountVal;
  if (raw !== undefined && raw !== null && raw !== '' && raw !== '-' && raw !== '-%') {
    const str = String(raw).trim();
    if (str !== '-' && str !== '-%' && str !== '0' && str !== '0%' && str !== '0.00' && str !== '0.00%' && str !== '₹0' && str !== '₹0.00') {
      const num = parseFloat(str.replace(/[^\d.-]/g, ''));
      if (!isNaN(num) && num > 0) {
        if (str.includes('%') && !/[₹$€£]/.test(str)) {
          return str;
        }
        if (/[₹$€£]/.test(str)) {
          if (grossAmountVal !== undefined && Number(grossAmountVal) > 0) {
            const derivedPct = Math.round((num / Number(grossAmountVal)) * 10000) / 100;
            return `${Number.isInteger(derivedPct) ? derivedPct : Number(derivedPct.toFixed(2))}%`;
          }
          return str.replace(/%+$/, '');
        }
        return `${Number.isInteger(num) ? num : Number(num.toFixed(2))}%`;
      }
    }
  }
  if (discountAmountVal !== undefined && discountAmountVal !== null && Number(discountAmountVal) > 0) {
    if (grossAmountVal !== undefined && Number(grossAmountVal) > 0) {
      const derivedPct = Math.round((Number(discountAmountVal) / Number(grossAmountVal)) * 10000) / 100;
      return `${Number.isInteger(derivedPct) ? derivedPct : Number(derivedPct.toFixed(2))}%`;
    }
    return `₹${Number(discountAmountVal).toFixed(2)}`;
  }
  return '';
}

/**
 * Converts numbers into standard Indian English words representation.
 * E.g., 744 -> "Seven Hundred And Forty-Four Rupees Only"
 */
/**
 * Resolves whether a raw line item should be treated as tax-inclusive.
 * Honors explicit booleans first and safely infers legacy inclusive rows when
 * lineTotal matches net price while taxAmt is strictly inside (lineTotal - taxableVal).
 */
export function resolveLineTaxInclusiveFlag(item) {
  if (!item || typeof item !== 'object') return false;
  const explicit = item.is_tax_inclusive ?? item.isTaxInclusive ?? item.priceInclusive;
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    if (typeof explicit === 'string') {
      const norm = explicit.trim().toLowerCase();
      return norm === 'true' || norm === '1' || norm === 'yes';
    }
    return Boolean(explicit);
  }
  const qty = Number(item.quantity ?? item.qty ?? 1) || 0;
  const unitPrice = Number(
    item.unit_price ?? item.unitPrice ?? item.price ?? item.rate ?? item.selling_price ?? item.sellingPrice ?? 0
  ) || 0;
  const taxRate = Number(item.tax_rate ?? item.taxRate ?? item.gst_rate ?? item.taxPercent ?? 0) || 0;
  const taxAmt = Number(
    item.tax_amount ?? item.taxAmount ?? item.total_tax ?? item.totalTax ?? 0
  ) || 0;
  const lineTotal = Number(item.line_total ?? item.lineTotal ?? item.total ?? item.amount ?? 0) || 0;
  const taxableVal = item.taxable_value ?? item.taxableValue ?? item.taxable_amount;
  if (taxRate > 0 && taxAmt > 0 && lineTotal > 0 && taxableVal !== undefined && taxableVal !== null) {
    const numTaxable = Number(taxableVal) || 0;
    const gross = qty * unitPrice;
    if (
      numTaxable > 0 &&
      Math.abs((numTaxable + taxAmt) - lineTotal) <= 0.1 &&
      Math.abs(lineTotal - numTaxable) > 0.05 &&
      (gross <= 0 || lineTotal <= gross + 0.05)
    ) {
      const expectedTaxable = lineTotal / (1 + taxRate / 100);
      if (Math.abs(numTaxable - expectedTaxable) <= 0.15 && (gross <= 0 || Math.abs(gross - lineTotal) <= gross * 0.99)) {
        const discPct = Number(item.discount_percent ?? item.discountPercent ?? 0) || 0;
        const discAmt = Number(item.discount_amount ?? item.discountAmount ?? 0) || 0;
        const netBeforeTax = discAmt > 0 ? Math.max(0, gross - discAmt) : gross * (1 - discPct / 100);
        if (netBeforeTax > 0 && Math.abs(netBeforeTax - lineTotal) <= 0.15 && Math.abs(netBeforeTax - numTaxable) > 0.05) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Normalizes DB/raw invoice line items into template-ready line objects while
 * preserving is_tax_inclusive, discount fields, and selling_price.
 */
export function formatInvoiceLinesForDocument(itemsSource = []) {
  return (Array.isArray(itemsSource) ? itemsSource : []).map((it, idx) => {
    const pName = it.product_name || it.productName || it.item_name || it.description || it.name || `Item ${idx + 1}`;
    const desc = it.description && it.description !== pName ? it.description : '';
    const hsn = it.hsn_code || it.hsnSac || it.hsn || it.hsn_sac || '-';
    const qty = it.quantity !== undefined ? it.quantity : (it.qty !== undefined ? it.qty : 1);
    const uom = it.uom || it.unit || 'PCS';
    const price = it.unit_price !== undefined
      ? it.unit_price
      : (it.unitPrice !== undefined ? it.unitPrice : (it.price !== undefined ? it.price : (it.rate !== undefined ? it.rate : (it.selling_price ?? it.sellingPrice ?? 0))));
    const rateStr = isNaN(Number(price)) ? String(price) : Number(price).toFixed(2);
    const rawSellingPrice = it.selling_price !== undefined ? it.selling_price : (it.sellingPrice !== undefined ? it.sellingPrice : price);
    const sellingPriceStr = isNaN(Number(rawSellingPrice)) ? String(rawSellingPrice) : Number(rawSellingPrice).toFixed(2);
    const taxRate = it.tax_rate !== undefined ? it.tax_rate : (it.taxRate !== undefined ? it.taxRate : (it.gst_rate !== undefined ? it.gst_rate : (it.taxPercent || 0)));
    const discPct = Number(it.discountPercent ?? it.discount_percent ?? 0) || 0;
    const discAmt = Number(it.discountAmount ?? it.discount_amount ?? 0) || 0;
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
    const isTaxInclusive = resolveLineTaxInclusiveFlag(it);

    return {
      item_number: idx + 1,
      product_name: pName,
      description: desc,
      hsn_code: hsn,
      quantity: qty,
      uom,
      unit_price: rateStr,
      selling_price: sellingPriceStr,
      tax_rate: String(taxRate),
      discount: discStr,
      discount_percent: discPct,
      discount_amount: discAmt,
      tax_amount: taxAmt,
      is_tax_inclusive: isTaxInclusive,
      line_total: totalStr,
    };
  });
}

/**
 * Computes consistent document/invoice summary tokens from a persisted DB invoice
 * row so direct entityId previews (e.g. mobile app) match web payload normalization.
 */
export function computeDbInvoiceDocumentSummary(
  inv,
  itemsSource = [],
  { orgGstEnabled = true, hideGstInTotals = false } = {}
) {
  let snap = inv?.issue_snapshot;
  if (typeof snap === 'string') {
    try { snap = JSON.parse(snap); } catch (_) { snap = null; }
  }
  const snapFin = (snap && typeof snap === 'object' && snap.financials) || {};
  const formattedLines = formatInvoiceLinesForDocument(itemsSource);

  const custName = inv.customer_display_name || inv.customer_name || 'Customer';
  const custAddress = (inv.billing_address || inv.shipping_address || '').trim();
  const custGstin = (inv.customer_gstin || inv.gstin || '').trim();
  const custPhone = inv.customer_phone || inv.phone || '';
  const custEmail = inv.customer_email || inv.email || '';
  const invNotes = inv.notes || inv.terms_conditions || '';
  const custNotes = inv.customer_notes || '';
  const effectiveNotes = invNotes || custNotes || 'Thank you for your business!';
  const issueDate = inv.issue_date
    ? (typeof inv.issue_date === 'string' && inv.issue_date.includes('-') && inv.issue_date.length === 10
        ? inv.issue_date
        : new Date(inv.issue_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
    : new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const dueDate = inv.due_date
    ? (typeof inv.due_date === 'string' && inv.due_date.includes('-') && inv.due_date.length === 10
        ? inv.due_date
        : new Date(inv.due_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }))
    : issueDate;

  const lineGrossSum = formattedLines.reduce(
    (acc, it) => acc + ((Number(it.unit_price) || 0) * (Number(it.quantity) || 0)),
    0
  );
  const rawDiscountTotal = Number(inv.discount_total ?? snapFin.totalDiscount ?? 0);
  const rawExtraDiscount = Number(inv.extra_discount ?? snapFin.extraDiscount ?? 0);
  const lineDiscountSum = (Array.isArray(itemsSource) ? itemsSource : []).reduce((acc, it) => {
    const explicitAmt = Number(it.discountAmount ?? it.discount_amount ?? 0);
    if (explicitAmt > 0) return acc + explicitAmt;
    const q = Number(it.quantity ?? it.qty ?? 1) || 0;
    const p = Number(it.unit_price ?? it.unitPrice ?? it.price ?? it.rate ?? it.selling_price ?? it.sellingPrice ?? 0) || 0;
    const pct = Number(it.discountPercent ?? it.discount_percent ?? 0) || 0;
    return acc + (pct > 0 ? Math.round(q * p * (pct / 100) * 100) / 100 : 0);
  }, 0);
  const discountTotalNum = rawDiscountTotal > 0
    ? rawDiscountTotal
    : Math.round((lineDiscountSum + rawExtraDiscount) * 100) / 100;
  const itemDiscountOnlyNum = lineDiscountSum > 0
    ? Math.round(lineDiscountSum * 100) / 100
    : Math.max(0, Math.round((discountTotalNum - rawExtraDiscount) * 100) / 100);

  const rawSubtotalNum = Number(inv.subtotal ?? snapFin.subtotal ?? 0);
  const rawInvTaxNum = Number(inv.tax_total ?? snapFin.taxTotal ?? 0);
  const taxTotalNum = orgGstEnabled ? rawInvTaxNum : 0;
  const cgstNum = orgGstEnabled ? Number(inv.cgst_total ?? snapFin.cgstTotal ?? 0) : 0;
  const sgstNum = orgGstEnabled ? Number(inv.sgst_total ?? snapFin.sgstTotal ?? 0) : 0;
  const igstNum = orgGstEnabled ? Number(inv.igst_total ?? snapFin.igstTotal ?? 0) : 0;
  const roundOffNum = Number(inv.round_off ?? snapFin.roundOff ?? 0);

  const rawGrandWithPossibleTax = Number(inv.grand_total || inv.total || snapFin.grandTotal || 0);
  const grandTotalNum = (!orgGstEnabled && rawSubtotalNum > 0 && rawInvTaxNum > 0 && Math.abs((rawSubtotalNum + rawInvTaxNum - discountTotalNum) - rawGrandWithPossibleTax) < 1)
    ? Math.max(0, rawSubtotalNum - discountTotalNum)
    : rawGrandWithPossibleTax;
  const amountPaidNum = Math.max(0, Number(inv.amount_paid ?? snapFin.amountPaid ?? 0));
  const balanceDueNum = Math.max(0, Math.round((grandTotalNum - amountPaidNum) * 100) / 100);

  const grossTotalNum = lineGrossSum > 0
    ? Math.round(lineGrossSum * 100) / 100
    : Math.round((rawSubtotalNum + itemDiscountOnlyNum) * 100) / 100;

  const hasTaxInclusiveItems = orgGstEnabled && (
    Boolean(snapFin.hasTaxInclusiveItems) ||
    formattedLines.some((it) => Boolean(it.is_tax_inclusive))
  );
  const allLinesLackFlag = formattedLines.every((it) => !it.is_tax_inclusive);
  const derivedGrossInclGst = formattedLines.reduce((sum, it) => {
    const lineGross = (Number(it.unit_price) || 0) * (Number(it.quantity) || 0);
    const rate = orgGstEnabled ? (Number(it.tax_rate) || 0) : 0;
    const treatIncl = Boolean(it.is_tax_inclusive) || (hasTaxInclusiveItems && allLinesLackFlag);
    return sum + (treatIncl || rate <= 0 ? lineGross : Math.round((lineGross * (1 + rate / 100)) * 100) / 100);
  }, 0);
  const grossTotalInclGstNum = Number(snapFin.grossTotalInclGst || 0) > 0
    ? Number(snapFin.grossTotalInclGst)
    : (derivedGrossInclGst > 0
        ? Math.round(derivedGrossInclGst * 100) / 100
        : Math.max(0, Math.round((rawSubtotalNum + taxTotalNum + discountTotalNum) * 100) / 100));

  const grandTotal = grandTotalNum.toFixed(2);
  const grossTotal = grossTotalNum.toFixed(2);
  const grossTotalInclGst = grossTotalInclGstNum.toFixed(2);
  const amountPaid = amountPaidNum.toFixed(2);
  const netAmount = balanceDueNum.toFixed(2);
  const subtotal = rawSubtotalNum.toFixed(2);
  const taxTotal = taxTotalNum.toFixed(2);
  const words = numberToWords(netAmount);

  const docData = {
    document_number: inv.invoice_number,
    invoice_number: inv.invoice_number,
    issue_date: issueDate,
    due_date: dueDate,
    place_of_supply: inv.place_of_supply || '33 - Tamil Nadu',
    gross_total: grossTotal,
    gross_total_incl_gst: grossTotalInclGst,
    has_tax_inclusive_items: hasTaxInclusiveItems ? 'true' : 'false',
    ...(hideGstInTotals ? { totals_mode: 'no-gst' } : {}),
    subtotal,
    taxable_total: subtotal,
    tax_total: taxTotal,
    cgst_total: cgstNum.toFixed(2),
    sgst_total: sgstNum.toFixed(2),
    igst_total: igstNum.toFixed(2),
    round_off: roundOffNum.toFixed(2),
    total_discount: discountTotalNum.toFixed(2),
    discount_total: discountTotalNum.toFixed(2),
    extra_discount: rawExtraDiscount.toFixed(2),
    amount_paid: amountPaid,
    already_paid: amountPaid,
    balance_due: netAmount,
    net_amount: netAmount,
    grand_total: grandTotal,
    amount_payable: netAmount,
    total: grandTotal,
    amount_in_words: words,
    total_items: String(formattedLines.length),
    total_qty: String(formattedLines.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0)),
    notes: effectiveNotes,
    terms: inv.terms_conditions || invNotes || '',
    terms_conditions: inv.terms_conditions || invNotes || '',
  };

  const invoiceData = {
    ...docData,
    invoice_no: inv.invoice_number,
    number: inv.invoice_number,
    date: issueDate,
    payment_due_date: dueDate,
    customer_notes: custNotes || effectiveNotes,
    status: inv.status || 'ISSUED',
  };

  const customerData = {
    name: custName,
    customer_name: custName,
    customer_code: inv.customer_code || '',
    address: custAddress,
    billing_address: custAddress,
    shipping_address: inv.shipping_address || custAddress,
    phone: custPhone,
    gstin: custGstin,
    email: custEmail,
    notes: custNotes || effectiveNotes,
  };

  return { formattedLines, docData, invoiceData, customerData };
}

export function numberToWords(num) {
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.abs(Number(num) || 0));
  if (n === 0) return 'Zero Rupees Only';

  function convertHundreds(val) {
    let str = '';
    if (val > 99) {
      str += a[Math.floor(val / 100)] + ' Hundred ';
      val %= 100;
      if (val > 0) str += 'And ';
    }
    if (val > 19) {
      str += b[Math.floor(val / 10)] + (val % 10 > 0 ? '-' + a[val % 10] : '') + ' ';
    } else if (val > 0) {
      str += a[val] + ' ';
    }
    return str.trim();
  }

  let words = '';
  const crores = Math.floor(n / 10000000);
  const lakhs = Math.floor((n % 10000000) / 100000);
  const thousands = Math.floor((n % 100000) / 1000);
  const hundreds = n % 1000;

  if (crores > 0) words += convertHundreds(crores) + ' Crore ';
  if (lakhs > 0) words += convertHundreds(lakhs) + ' Lakh ';
  if (thousands > 0) words += convertHundreds(thousands) + ' Thousand ';
  if (hundreds > 0) words += convertHundreds(hundreds);

  return `${words.trim()} Rupees Only`;
}

/**
 * Returns allowlisted merge field definitions for a module and context
 */
export async function getMergeFieldsForModule(db, companyId, moduleApiName) {
  // 1. Company Profile Tokens
  const companyTokens = [
    { token: '${company.legal_name}', label: 'Legal Business Name', example: 'AK Millet Snacks Private Limited' },
    { token: '${company.display_name}', label: 'Display Brand Name', example: 'AK Millet Snacks' },
    { token: '${company.logo_url}', label: 'Company Logo URL', example: 'https://...' },
    { token: '${company.gstin}', label: 'GSTIN Number', example: '33AABCA1234F1Z8' },
    { token: '${company.address_line1}', label: 'Address Line 1', example: 'Plot 42, SIDCO Industrial Estate' },
    { token: '${company.address_line2}', label: 'Address Line 2', example: 'Kappalur' },
    { token: '${company.city}', label: 'City', example: 'Madurai' },
    { token: '${company.state_name}', label: 'State Name', example: 'Tamil Nadu' },
    { token: '${company.postal_code}', label: 'Postal/PIN Code', example: '625008' },
    { token: '${company.contact_phone}', label: 'Support Phone', example: '+91 98421 54321' },
    { token: '${company.contact_email}', label: 'Official Email', example: 'billing@akmillets.com' },
    { token: '${company.website}', label: 'Official Website', example: 'https://akmillets.com' },
    { token: '${company.bank_name}', label: 'Bank Name', example: 'HDFC Bank' },
    { token: '${company.bank_account_holder}', label: 'Bank Account Holder', example: 'Karunakaran Srinivasan' },
    { token: '${company.bank_person_name}', label: 'Person Name / Account Holder', example: 'Sundar' },
    { token: '${company.bank_account_no}', label: 'Bank Account Number', example: '50200012345678' },
    { token: '${company.bank_ifsc}', label: 'Bank IFSC Code', example: 'HDFC0001234' },
    { token: '${company.bank_branch}', label: 'Bank Branch', example: 'Anna Nagar' },
    { token: '${company.bank_account_type}', label: 'Bank Account Type', example: 'Current Account' },
    { token: '${company.bank_gpay}', label: 'Gpay Number', example: '9025978855' },
    { token: '${company.bank_upi_id}', label: 'UPI ID / VPA', example: '202611prtvvsy4lwa9npstqrsbrp@cbin' },
    { token: '${company.payment_qr_code}', label: 'Payment QR Code (Amount-specific)', example: '[QR Code Image]' },
    { token: '${company.payment_qr_url}', label: 'Payment QR Code URL', example: 'data:image/png;base64,...' },
  ];

  // 2. User Context Tokens
  const userTokens = [
    { token: '${current_user.display_name}', label: 'Current User Name', example: 'Sundar (Owner)' },
    { token: '${current_user.email}', label: 'Current User Email', example: 'admin@akmillets.com' },
  ];

  // 3. Document Metadata Tokens
  const documentTokens = [
    { token: '${document.document_number}', label: 'Document Number', example: 'AKM-2026-0001' },
    { token: '${document.issue_date}', label: 'Issue Date', example: '2026-10-25' },
    { token: '${document.due_date}', label: 'Payment Due Date', example: '2026-11-09' },
    { token: '${document.place_of_supply}', label: 'Place of Supply', example: '33 - Tamil Nadu' },
    { token: '${document.gross_total}', label: 'Grand Total (Before Discount)', example: '1260.00' },
    { token: '${document.gross_total_incl_gst}', label: 'Total Amount Incl. GST (Before Discount)', example: '1050.00' },
    { token: '${document.discount_total}', label: 'Discount', example: '60.00' },
    { token: '${document.subtotal}', label: 'Taxable Total (Subtotal)', example: '1200.00' },
    { token: '${document.taxable_total}', label: 'Taxable Total', example: '1200.00' },
    { token: '${document.extra_discount}', label: 'Extra Discount', example: '0.00' },
    { token: '${document.tax_total}', label: 'Total Tax Amount', example: '60.00' },
    { token: '${document.cgst_total}', label: 'CGST Total', example: '30.00' },
    { token: '${document.sgst_total}', label: 'SGST Total', example: '30.00' },
    { token: '${document.igst_total}', label: 'IGST Total', example: '0.00' },
    { token: '${document.round_off}', label: 'Round Off', example: '0.00' },
    { token: '${document.already_paid}', label: 'Already Paid', example: '0.00' },
    { token: '${document.grand_total}', label: 'Grand Total Amount', example: '1260.00' },
    { token: '${document.net_amount}', label: 'Net Amount Payable', example: '1260.00' },
    { token: '${document.amount_in_words}', label: 'Amount in Words', example: 'Rupees One Thousand Two Hundred Sixty Only' },
    { token: '${document.total_items}', label: 'Total Item Count', example: '1' },
    { token: '${document.total_qty}', label: 'Total Quantity Sum', example: '62' },
    { token: '${document.copy_title}', label: 'Copy Designation', example: 'ORIGINAL FOR RECIPIENT' },
    { token: '${document.notes}', label: 'Terms and Notes', example: 'Subject to Madurai jurisdiction.' },
  ];

  // 4. Line Items Context (for invoices, sales orders, quotations)
  const lineTokens = [
    { token: '${lines.item_number}', label: 'Item Row Number', example: '1' },
    { token: '${lines.product_name}', label: 'Product / Item Name', example: 'Barnyard Millet Flakes 500g' },
    { token: '${lines.description}', label: 'Product Description', example: 'Vacuum packed roasted flakes' },
    { token: '${lines.hsn_code}', label: 'HSN / SAC Code', example: '19041090' },
    { token: '${lines.quantity}', label: 'Quantity', example: '10' },
    { token: '${lines.uom}', label: 'Unit of Measure', example: 'PKT' },
    { token: '${lines.unit_price}', label: 'Unit Price Rate', example: '80.00' },
    { token: '${lines.selling_price}', label: 'Selling Price', example: '80.00' },
    { token: '${lines.tax_rate}', label: 'GST Rate (%)', example: '5' },
    { token: '${lines.discount}', label: 'Line Discount (%)', example: '5%' },
    { token: '${lines.tax_amount}', label: 'Line Tax Amount', example: '40.00' },
    { token: '${lines.line_total}', label: 'Line Net Total', example: '800.00' },
  ];

  // 5. Signature Tokens
  const signatureTokens = [
    { token: '${signature.image_url}', label: 'Signatory Image Asset', example: 'data:image/svg+xml;utf8,...' },
    { token: '${signature.signer_name}', label: 'Signatory Full Name', example: 'Sundar Pichappa' },
    { token: '${signature.designation}', label: 'Signatory Title', example: 'Managing Director' },
    { token: '${signature.signed_at}', label: 'Verification Timestamp', example: '2026-10-25 15:30:00' },
  ];

  // 6. Module-Specific Dynamic Fields and Groups
  const customerTokens = [
    { token: '${customers.customer_name}', label: 'Customer Name', example: 'Aarav Stores Madurai' },
    { token: '${customers.customer_code}', label: 'Customer Code', example: 'CUST-0001' },
    { token: '${customers.gstin}', label: 'Customer GSTIN', example: '33AABCA1234F1Z8' },
    { token: '${customers.address}', label: 'Billing Address', example: '12 East Veli Street, Madurai' },
    { token: '${customers.city}', label: 'City', example: 'Madurai' },
    { token: '${customers.state_name}', label: 'State', example: 'Tamil Nadu' },
    { token: '${customers.postal_code}', label: 'Postal Code', example: '625001' },
    { token: '${customers.phone}', label: 'Phone', example: '+91 94431 23456' },
    { token: '${customers.email}', label: 'Email', example: 'aarav@example.com' },
  ];

  let groups = [];

  if (moduleApiName === 'invoices') {
    groups = [
      {
        name: 'Document Metadata & Totals',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Invoices)',
        description: 'Direct fields from the invoice header and financial totals',
        tokens: documentTokens,
      },
      {
        name: 'Customer Details',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Customer contact, billing address and GSTIN details',
        tokens: customerTokens,
      },
      {
        name: 'Repeating Line Items',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Line item product description, rate, HSN, quantity, and tax',
        tokens: lineTokens,
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Company legal identity, GSTIN, PAN, bank account and GPay',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Logged-in user and creator information',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Cryptographic stamp, signatory designation and timestamp',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'customers') {
    groups = [
      {
        name: 'Customer Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Customers)',
        description: 'Primary customer master fields and addresses',
        tokens: customerTokens,
      },
      {
        name: 'Related Invoices & Balances',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Ledger totals and outstanding balances',
        tokens: [
          { token: '${invoices.total_invoiced}', label: 'Total Invoiced Amount', example: '45,200.00' },
          { token: '${invoices.outstanding_balance}', label: 'Outstanding Balance', example: '8,500.00' },
          { token: '${invoices.last_invoice_date}', label: 'Last Invoice Date', example: '2026-10-20' },
          { token: '${invoices.total_paid}', label: 'Total Paid to Date', example: '36,700.00' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'vendors') {
    const vendorTokens = [
      { token: '${vendors.vendor_name}', label: 'Vendor Name', example: 'Madurai Organic Spices' },
      { token: '${vendors.vendor_code}', label: 'Vendor Code', example: 'VEND-0001' },
      { token: '${vendors.gstin}', label: 'Vendor GSTIN', example: '33AABCS5678B1Z2' },
      { token: '${vendors.contact_person}', label: 'Contact Person', example: 'M. Karuppan' },
      { token: '${vendors.phone}', label: 'Phone', example: '+91 98421 99887' },
      { token: '${vendors.email}', label: 'Email', example: 'spices@madurai.com' },
      { token: '${vendors.address}', label: 'Vendor Address', example: '45 Grain Market, Dindigul Road' },
    ];
    groups = [
      {
        name: 'Vendor Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Vendors)',
        tokens: vendorTokens,
      },
      {
        name: 'Related Purchase Bills & Payables',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        tokens: [
          { token: '${vendors.total_purchased}', label: 'Total Purchases (₹)', example: '1,20,000.00' },
          { token: '${vendors.outstanding_payable}', label: 'Outstanding Payable (₹)', example: '14,000.00' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'products') {
    const productTokens = [
      { token: '${products.name}', label: 'Product Name', example: 'Barnyard Millet Flakes' },
      { token: '${products.sku}', label: 'SKU Code', example: 'AKM-FLK-001' },
      { token: '${products.base_price}', label: 'Base Selling Price', example: '80.00' },
      { token: '${products.cost_price}', label: 'Purchase Cost Price', example: '62.00' },
      { token: '${products.hsn_code}', label: 'HSN / SAC Code', example: '19041090' },
      { token: '${products.tax_rate}', label: 'GST Tax Rate (%)', example: '5' },
      { token: '${products.uom}', label: 'Unit of Measure', example: 'PKT' },
      { token: '${products.category}', label: 'Category', example: 'Millet Flakes' },
    ];
    groups = [
      {
        name: 'Product Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Products)',
        tokens: productTokens,
      },
      {
        name: 'Related Stock & Inventory',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        tokens: [
          { token: '${inventory.stock_on_hand}', label: 'Current Stock Quantity', example: '250' },
          { token: '${inventory.reorder_level}', label: 'Reorder Level Alert', example: '50' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'payments') {
    const paymentTokens = [
      { token: '${payments.payment_number}', label: 'Payment / Receipt #', example: 'PAY-2026-0031' },
      { token: '${payments.payment_date}', label: 'Settlement Date', example: '2026-10-25' },
      { token: '${payments.amount}', label: 'Payment Amount (₹)', example: '1,416.00' },
      { token: '${payments.payment_mode}', label: 'Payment Mode', example: 'UPI' },
      { token: '${payments.reference_number}', label: 'UTR / Transaction Ref', example: 'UTR8839201948' },
      { token: '${payments.status}', label: 'Payment Status', example: 'COMPLETED' },
      { token: '${payments.notes}', label: 'Payment Remarks', example: 'Settlement against INV-2026-0048' },
    ];
    groups = [
      {
        name: 'Payment Details',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Payments)',
        tokens: paymentTokens,
      },
      {
        name: 'Related Customer & Invoice',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        tokens: [
          { token: '${customers.name}', label: 'Customer Name', example: 'Swayam Organic' },
          { token: '${customers.phone}', label: 'Customer Phone', example: '+91 94433 22110' },
          { token: '${invoices.invoice_number}', label: 'Linked Invoice #', example: 'INV-2026-0048' },
        ],
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  } else if (moduleApiName === 'orders') {
    const orderTokens = [
      { token: '${orders.order_number}', label: 'Sales Order #', example: 'ORD-2026-0092' },
      { token: '${orders.order_date}', label: 'Order Booking Date', example: '2026-10-24' },
      { token: '${orders.delivery_date}', label: 'Expected Delivery Date', example: '2026-10-28' },
      { token: '${orders.customer_name}', label: 'Customer Name', example: 'Acme Retailers Pvt Ltd' },
      { token: '${orders.status}', label: 'Fulfillment Status', example: 'CONFIRMED' },
      { token: '${orders.subtotal}', label: 'Subtotal Amount (₹)', example: '2,400.00' },
      { token: '${orders.tax_total}', label: 'Tax Total Amount (₹)', example: '120.00' },
      { token: '${orders.total_amount}', label: 'Grand Total Amount (₹)', example: '2,520.00' },
      { token: '${orders.amount_in_words}', label: 'Amount in Words', example: 'Rupees Two Thousand Five Hundred Twenty Only' },
      { token: '${orders.shipping_address}', label: 'Shipping Address', example: 'Warehouse 4, Ambattur IE' },
      { token: '${orders.notes}', label: 'Order Remarks / Terms', example: 'Deliver via Madurai Express Cargo.' },
    ];
    groups = [
      {
        name: 'Order Details & Totals',
        category: 'GIVEN_MODULE',
        category_label: 'Given Module Fields (Orders)',
        description: 'Direct fields from the sales order header and financial totals',
        tokens: orderTokens,
      },
      {
        name: 'Customer Details',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Customer contact, delivery address and GSTIN details',
        tokens: customerTokens,
      },
      {
        name: 'Repeating Line Items',
        category: 'RELATED_MODULE',
        category_label: 'Related Module Fields',
        description: 'Line item product description, rate, HSN, quantity, and tax',
        tokens: lineTokens,
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Company legal identity, GSTIN, PAN, bank account and GPay',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Logged-in user and creator information',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        description: 'Cryptographic stamp, signatory designation and timestamp',
        tokens: signatureTokens,
      },
    ];
  } else {
    // Custom module
    const customModRes = await db.query(
      `SELECT cm.id, cm.api_name, cm.label_singular,
              cf.api_name as field_api, cf.label as field_label, cf.field_type
       FROM custom_modules cm
       JOIN custom_fields cf ON cf.module_id = cm.id
       WHERE cm.company_id = $1 AND cm.api_name = $2 AND cf.status = 'ACTIVE'
       ORDER BY cf.display_order ASC`,
      [companyId, moduleApiName]
    );

    let moduleFields = [];
    let modLabel = moduleApiName;
    if (customModRes.rows.length > 0) {
      modLabel = customModRes.rows[0].label_singular || moduleApiName;
      moduleFields = customModRes.rows.map((r) => ({
        token: `\${${moduleApiName}.${r.field_api}}`,
        label: r.field_label,
        example: r.field_type === 'NUMBER' ? '100' : 'Sample Value',
      }));
    } else {
      moduleFields = [
        { token: `\${${moduleApiName}.id}`, label: 'Record ID', example: 'REC-001' },
        { token: `\${${moduleApiName}.name}`, label: 'Record Name', example: 'Sample Name' },
        { token: `\${${moduleApiName}.created_at}`, label: 'Creation Timestamp', example: '2026-10-25' },
      ];
    }

    groups = [
      {
        name: `${modLabel} Fields`,
        category: 'GIVEN_MODULE',
        category_label: `Given Module Fields (${modLabel})`,
        tokens: moduleFields,
      },
      {
        name: 'Company & Tax Profile',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: companyTokens,
      },
      {
        name: 'User Context',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: userTokens,
      },
      {
        name: 'Authorized Signatures',
        category: 'GLOBAL',
        category_label: 'Global Details',
        tokens: signatureTokens,
      },
    ];
  }

  return {
    moduleApiName,
    groups,
  };
}

/**
 * Safely compiles template HTML with contextual data.
 * Replaces tokens and executes repeating blocks without evaluating arbitrary code.
 */
export function compileTemplateHtml(html, css, dataContext = {}) {
  let actualCss = css;
  let actualContext = dataContext;
  if (css && typeof css === 'object' && !Array.isArray(css)) {
    actualContext = css;
    actualCss = '';
  }
  let compiled = html || '';

  // Self-heal template structure: Ensure line-items tables are never closed outside .swipe-invoice-sheet
  if (compiled.includes('swipe-invoice-sheet')) {
    // 1. Remove rogue data-block="text" from the root sheet wrapper if it was accidentally applied
    compiled = compiled.replace(/(<div\b[^>]*class=["'][^"']*swipe-invoice-sheet[^"']*["'])([^>]*?)data-block=["']text["']/gi, '$1$2');

    // 2. If table is outside the closing </div> of swipe-invoice-sheet, reposition it inside before totals or footer
    if (/<\/div>\s*<table\b[^>]*class=["'][^"']*items-grid-table/i.test(compiled) || /<\/div>\s*<table\b[^>]*data-block=["']table["']/i.test(compiled)) {
      const tableMatch = compiled.match(/<table\b(?:[^>]*class=["'][^"']*items-grid-table[^"']*["']|[^>]*data-block=["']table["'])[\s\S]*?<\/table>/i);
      if (tableMatch) {
        const tableHtml = tableMatch[0];
        // Remove table from current position
        compiled = compiled.replace(tableHtml, '');
        // Clean any duplicate trailing </div>
        compiled = compiled.replace(/<\/div>\s*<\/div>\s*$/i, '</div>');
        // Insert table into swipe-invoice-sheet before totals-bank-grid or before footer-sign-row or before last </div>
        if (compiled.includes('totals-bank-grid')) {
          compiled = compiled.replace(/(<!-- Totals & Bank Details Row -->|<div\b[^>]*class=["'][^"']*totals-bank-grid)/i, `${tableHtml}\n\n  $1`);
        } else if (compiled.includes('footer-sign-row')) {
          compiled = compiled.replace(/(<!-- Bottom Row: Signatory|<div\b[^>]*class=["'][^"']*footer-sign-row)/i, `${tableHtml}\n\n  $1`);
        } else {
          compiled = compiled.replace(/<\/div>\s*$/i, `\n  ${tableHtml}\n</div>`);
        }
      }
    }
  }

  // Enrich context with defaults if missing
  const ctx = { ...actualContext };
  if (!ctx.document) ctx.document = {};
  if (!ctx.company) ctx.company = {};
  if (!ctx.invoices) ctx.invoices = {};
  if (!ctx.customers) ctx.customers = {};
  if (!ctx.customer) ctx.customer = {};

  // Standard demonstration sample line items fallback
  const sampleLines = [
    {
      item_number: 1,
      product_name: 'Organic Barnyard Millet Flakes 500g',
      description: 'Roasted vacuum sealed healthy breakfast flakes',
      hsn_code: '19041090',
      quantity: 2,
      uom: 'PKT',
      unit_price: '80.00',
      selling_price: '80.00',
      tax_rate: '5',
      discount: '',
      tax_amount: '8.00',
      line_total: '168.00',
    },
    {
      item_number: 2,
      product_name: 'Foxtail Millet Cookies 200g',
      description: 'Traditional organic jaggery baked cookies',
      hsn_code: '19053100',
      quantity: 4,
      uom: 'PKT',
      unit_price: '50.00',
      selling_price: '50.00',
      tax_rate: '5',
      discount: '5%',
      tax_amount: '9.50',
      line_total: '199.50',
    },
    {
      item_number: 3,
      product_name: 'Little Millet Ready-to-Cook Mix 1kg',
      description: 'Stone-ground unpolished nutritious mix',
      hsn_code: '19042000',
      quantity: 1,
      uom: 'KG',
      unit_price: '172.50',
      selling_price: '172.50',
      tax_rate: '0',
      discount: '',
      tax_amount: '0.00',
      line_total: '172.50',
    },
  ];

  let rawLines = ctx.lines || ctx.items;
  if (typeof rawLines === 'string') {
    try { rawLines = JSON.parse(rawLines); } catch (_) { rawLines = []; }
  }
  const hasCallerLines = Array.isArray(rawLines) && rawLines.length > 0;
  const lines = hasCallerLines ? rawLines : sampleLines;
  ctx.lines = lines;
  ctx.items = lines;

  if (!ctx.document.total_items) {
    ctx.document.total_items = lines.length ? String(lines.length) : '1';
  }
  if (!ctx.document.total_qty) {
    const sumQty = lines.reduce((acc, curr) => acc + (Number(curr.quantity || curr.qty) || 0), 0);
    ctx.document.total_qty = sumQty ? String(sumQty) : '1';
  }
  if (!ctx.document.copy_title) {
    ctx.document.copy_title = 'ORIGINAL FOR RECIPIENT';
  }
  if (!ctx.document.grand_total && ctx.invoices.grand_total) {
    ctx.document.grand_total = ctx.invoices.grand_total;
  }
  if (!ctx.document.amount_in_words && ctx.document.grand_total) {
    ctx.document.amount_in_words = numberToWords(ctx.document.grand_total);
  }

  // Company bank defaults & aliases
  if (!ctx.company.bank_name) ctx.company.bank_name = 'Central Bank of India';
  if (!ctx.company.bank_account_holder) ctx.company.bank_account_holder = ctx.company.bank_person_name || 'AK MILLET SNACKS';
  if (!ctx.company.bank_person_name) ctx.company.bank_person_name = ctx.company.bank_account_holder;
  if (!ctx.company.bank_account_no) ctx.company.bank_account_no = ctx.company.bank_account_number || '4174825560';
  if (!ctx.company.bank_account_number) ctx.company.bank_account_number = ctx.company.bank_account_no;
  if (!ctx.company.bank_ifsc) ctx.company.bank_ifsc = ctx.company.bank_ifsc_code || 'CBIN0283692';
  if (!ctx.company.bank_ifsc_code) ctx.company.bank_ifsc_code = ctx.company.bank_ifsc;
  if (!ctx.company.bank_branch) ctx.company.bank_branch = ctx.company.bank_branch_name || 'TAMBARAM ,SELIAYUR';
  if (!ctx.company.bank_branch_name) ctx.company.bank_branch_name = ctx.company.bank_branch;
  if (!ctx.company.bank_account_type) ctx.company.bank_account_type = ctx.company.account_type || 'Current Account';
  if (!ctx.company.bank_upi_id && ctx.company.bank_gpay && ctx.company.bank_gpay.includes('@')) {
    ctx.company.bank_upi_id = ctx.company.bank_gpay;
  }
  if (!ctx.company.bank_gpay) ctx.company.bank_gpay = ctx.company.gpay_number || '9025978855';
  if (!ctx.company.bank_upi_id) ctx.company.bank_upi_id = ctx.company.upi_id || '202611prtvvsy4lwa9npstqrsbrp@cbin';

  // Helper to render a template block (like a table row) for a specific line item
  function renderLineBlock(templateBlock, line, idx) {
    let rowHtml = templateBlock;
    const pName = line.product_name || line.productName || line.item_name || line.name || line.description || `Item ${idx + 1}`;
    const desc = line.description && line.description !== pName ? line.description : '';
    const qty = line.quantity !== undefined ? line.quantity : (line.qty !== undefined ? line.qty : 1);
    const uom = line.uom || line.unit || 'PCS';
    const price = line.unit_price !== undefined ? line.unit_price : (line.unitPrice !== undefined ? line.unitPrice : (line.price !== undefined ? line.price : (line.rate !== undefined ? line.rate : (line.selling_price ?? line.sellingPrice ?? '0.00'))));
    const rateStr = isNaN(Number(price)) ? String(price) : Number(price).toFixed(2);
    const rawSellingPrice = line.selling_price !== undefined ? line.selling_price : (line.sellingPrice !== undefined ? line.sellingPrice : price);
    const sellingPriceStr = isNaN(Number(rawSellingPrice)) ? String(rawSellingPrice) : Number(rawSellingPrice).toFixed(2);
    const taxRate = line.tax_rate !== undefined ? line.tax_rate : (line.taxRate !== undefined ? line.taxRate : (line.gst_rate !== undefined ? line.gst_rate : (line.taxPercent || '0')));
    const discStr = formatLineDiscount(
      line.discount,
      line.discountPercent ?? line.discount_percent,
      line.discountAmount ?? line.discount_amount,
      (Number(price) || 0) * (Number(qty) || 1)
    );
    const taxAmt = line.tax_amount !== undefined
      ? Number(line.tax_amount).toFixed(2)
      : (line.taxAmount !== undefined ? Number(line.taxAmount).toFixed(2) : (line.totalTax !== undefined ? Number(line.totalTax).toFixed(2) : '0.00'));
    const total = line.line_total !== undefined
      ? line.line_total
      : (line.lineTotal !== undefined ? line.lineTotal : (line.total !== undefined ? line.total : (line.taxable_amount || line.taxableValue || line.amount || '0.00')));
    const totalStr = isNaN(Number(total)) ? String(total) : Number(total).toFixed(2);
    const hsn = line.hsn_code || line.hsnSac || line.hsn || line.hsn_sac || '-';

    const lineVars = {
      'lines.item_number': line.item_number || idx + 1,
      'lines.product_name': pName,
      'lines.description': desc,
      'lines.hsn_code': hsn,
      'lines.quantity': qty,
      'lines.uom': uom,
      'lines.unit_price': rateStr,
      'lines.selling_price': sellingPriceStr,
      'lines.tax_rate': String(taxRate),
      'lines.discount': discStr,
      'lines.tax_amount': taxAmt,
      'lines.line_total': totalStr,

      // items.* aliases
      'items.item_number': line.item_number || idx + 1,
      'items.product_name': pName,
      'items.description': desc,
      'items.hsn_code': hsn,
      'items.quantity': qty,
      'items.uom': uom,
      'items.unit_price': rateStr,
      'items.selling_price': sellingPriceStr,
      'items.tax_rate': String(taxRate),
      'items.discount': discStr,
      'items.tax_amount': taxAmt,
      'items.line_total': totalStr,

      // Invoiced Items.* presets
      'Invoiced Items.Product Name': pName,
      'Invoiced Items.Description': desc,
      'Invoiced Items.Quantity': qty,
      'Invoiced Items.Rate': rateStr,
      'Invoiced Items.Selling Price': sellingPriceStr,
      'Invoiced Items.Amount': totalStr,
      'Invoiced Items.HSN/SAC': hsn,
      'Invoiced Items.Tax Rate': String(taxRate),
      'Invoiced Items.Discount': discStr,
    };

    for (const [key, val] of Object.entries(lineVars)) {
      const tokenRegex = new RegExp(`\\$\\{${key.replace(/[/\\^$*+?.()|[\]{}]/g, '\\$&')}\\}`, 'g');
      rowHtml = rowHtml.replace(tokenRegex, escapeHtml(val));
    }
    return rowHtml;
  }

  function resolveZebraConfigBeforeOffset(htmlStr, offset) {
    const before = htmlStr.slice(Math.max(0, offset - 5000), offset);
    const lastTableIdx = before.lastIndexOf('<table');
    let targetTagStr = '';
    if (lastTableIdx !== -1) {
      const tagEnd = before.indexOf('>', lastTableIdx);
      if (tagEnd !== -1) {
        const candidate = before.slice(lastTableIdx, tagEnd + 1);
        if (/data-zebra=["']true["']/i.test(candidate)) {
          targetTagStr = candidate;
        }
      }
    }
    if (!targetTagStr) {
      const zebraMatches = [...before.matchAll(/<(?:div|table)\b[^>]*data-zebra=["']true["'][^>]*>/gi)];
      if (zebraMatches.length > 0) {
        targetTagStr = zebraMatches[zebraMatches.length - 1][0];
      }
    }
    if (!targetTagStr || !/data-zebra=["']true["']/i.test(targetTagStr)) {
      return null;
    }
    const rowBgMatch = targetTagStr.match(/data-row-bg=["']([^"']+)["']/i);
    const altBgMatch = targetTagStr.match(/data-alt-bg=["']([^"']+)["']/i);
    return {
      rowBg: rowBgMatch ? rowBgMatch[1] : 'transparent',
      altBg: altBgMatch ? altBgMatch[1] : '#f1f5f9',
      hasExplicitRowBg: Boolean(rowBgMatch && rowBgMatch[1] && rowBgMatch[1] !== 'transparent'),
    };
  }

  function renderRepeatingLines(templateBlock, sourceStr, matchOffset) {
    if (!templateBlock || !String(templateBlock).trim()) {
      return '';
    }
    const zebraCfg = resolveZebraConfigBeforeOffset(sourceStr, matchOffset);
    return lines
      .map((line, idx) => {
        let rowHtml = renderLineBlock(templateBlock, line, idx);
        if (zebraCfg) {
          const isAlt = idx % 2 === 1;
          const rowBg = isAlt ? zebraCfg.altBg : zebraCfg.rowBg;
          const isCustom = isAlt || zebraCfg.hasExplicitRowBg || (rowBg && rowBg !== 'transparent' && rowBg !== '#ffffff');

          rowHtml = rowHtml.replace(/<(tr|div)\b([^>]*)>/i, (_, tagName, attrs) => {
            let updatedAttrs = attrs;
            if (isCustom) {
              if (!/data-custom-bg/i.test(updatedAttrs)) updatedAttrs += ' data-custom-bg="true"';
              if (isAlt && !/data-alt-row/i.test(updatedAttrs)) updatedAttrs += ' data-alt-row="true"';
            }
            if (/style\s*=\s*["']/i.test(updatedAttrs)) {
              updatedAttrs = updatedAttrs.replace(/style\s*=\s*(["'])([\s\S]*?)\1/i, (__, q, styleBody) => {
                const cleaned = styleBody.replace(/background-color\s*:\s*[^;]+;?/gi, '').trim();
                const sep = cleaned && !cleaned.endsWith(';') ? '; ' : (cleaned ? ' ' : '');
                return `style=${q}${cleaned}${sep}background-color: ${rowBg}; -webkit-print-color-adjust: exact; print-color-adjust: exact;${q}`;
              });
              return `<${tagName}${updatedAttrs}>`;
            }
            return `<${tagName}${updatedAttrs} style="background-color: ${rowBg}; -webkit-print-color-adjust: exact; print-color-adjust: exact;">`;
          });

          // Also mark child td cells with data-alt-row and data-custom-bg if isAlt
          if (isAlt) {
            rowHtml = rowHtml.replace(/<td\b([^>]*)>/gi, (tdTag, tdAttrs) => {
              let updatedTd = tdAttrs;
              if (!/data-alt-row/i.test(updatedTd)) updatedTd += ' data-alt-row="true"';
              if (!/data-custom-bg/i.test(updatedTd)) updatedTd += ' data-custom-bg="true"';
              return `<td${updatedTd}>`;
            });
          }
        }
        return rowHtml;
      })
      .join('\n');
  }

  // Remove orphaned empty {{#lines}} {{/lines}} tags (even if bare text outside <p>)
  compiled = compiled.replace(
    /(?:<p\b[^>]*>)?(?:\s|&nbsp;|<br\s*\/?>)*\{\{#(?:lines|items)\}\}(?:\s|&nbsp;|<br\s*\/?>)*\{\{\/(?:lines|items)\}\}(?:\s|&nbsp;|<br\s*\/?>)*(?:<\/p>)?/gi,
    ''
  );

  // 1a. Process repeating blocks: {{#lines}} ... {{/lines}}
  const linesRegex = /\{\{#lines\}\}([\s\S]*?)\{\{\/lines\}\}/g;
  compiled = compiled.replace(linesRegex, (match, templateBlock, offset, fullStr) => {
    return renderRepeatingLines(templateBlock, fullStr, offset);
  });

  // 1b. Process repeating blocks: {{#items}} ... {{/items}}
  const itemsRegex = /\{\{#items\}\}([\s\S]*?)\{\{\/items\}\}/g;
  compiled = compiled.replace(itemsRegex, (match, templateBlock, offset, fullStr) => {
    return renderRepeatingLines(templateBlock, fullStr, offset);
  });

  // Collapse completely empty wrapper paragraphs left behind around repeating sections/line-items
  compiled = compiled.replace(/<p\b[^>]*>\s*<\/p>/gi, '');

  // 1c. Process repeating table rows containing lines.* or items.* tokens that are not inside {{#lines}}
  const repeatingTrRegex = /<tr\b[^>]*>(?:(?!<\/tr>)[\s\S])*?\$\{(?:lines|items|Invoiced Items)\.(?:(?!<\/tr>)[\s\S])*?<\/tr>/gi;
  if (!compiled.includes('{{#lines}}') && !compiled.includes('{{#items}}')) {
    compiled = compiled.replace(repeatingTrRegex, (singleTrBlock, offset, fullStr) => {
      return renderRepeatingLines(singleTrBlock, fullStr, offset);
    });
  }

  // 1d. Process Minimum Rows and Minimum Height for Line Items Tables
  compiled = compiled.replace(
    /(<table\b[^>]*data-line-items=["']true["'][^>]*>)([\s\S]*?)(<\/table>)/gi,
    (tableMatch, tableOpenTag, tableInnerHtml, tableCloseTag) => {
      // Check if table specifies min-rows, min-height, or filler-row
      const minRowsMatch = tableOpenTag.match(/data-min-rows=["'](\d+)["']/i);
      const minHeightMatch = tableOpenTag.match(/data-min-height=["'](\d+)["']/i);
      const emptyStyleMatch = tableOpenTag.match(/data-empty-rows-style=["'](grid|continuous)["']/i);
      const densityMatch = tableOpenTag.match(/data-density=["'](compact|normal|relaxed)["']/i);
      const rowBgMatch = tableOpenTag.match(/data-row-bg=["']([^"']+)["']/i);
      const fillerRowFlagMatch = tableOpenTag.match(/data-filler-row=["'](true|false)["']/i);
      const fillerHeightMatch = tableOpenTag.match(/data-filler-height=["'](\d+)["']/i);

      const minRows = minRowsMatch ? parseInt(minRowsMatch[1], 10) : 0;
      const minHeight = minHeightMatch ? parseInt(minHeightMatch[1], 10) : 0;
      const emptyStyle = emptyStyleMatch ? emptyStyleMatch[1] : 'continuous';
      const density = densityMatch ? densityMatch[1] : 'normal';
      const rowBgColor = rowBgMatch ? rowBgMatch[1] : '#ffffff';
      const hasExplicitFillerFlag = fillerRowFlagMatch ? fillerRowFlagMatch[1] === 'true' : false;
      const explicitFillerHeight = fillerHeightMatch ? parseInt(fillerHeightMatch[1], 10) : 40;

      if (minRows <= 0 && minHeight <= 0 && !hasExplicitFillerFlag) {
        return tableMatch;
      }

      // Count actual line rows in this table
      const actualLineRows = Array.isArray(lines) ? lines.length : 1;
      const rowHeight = density === 'compact' ? 28 : density === 'relaxed' ? 44 : 36;
      const missingRows = minRows > 0 ? Math.max(0, minRows - actualLineRows) : 0;

      let neededFillerHeight = 0;
      if (minHeight > 0) {
        const actualRenderedHeight = actualLineRows * rowHeight;
        neededFillerHeight = Math.max(0, minHeight - actualRenderedHeight, missingRows * rowHeight);
      } else if (missingRows > 0) {
        neededFillerHeight = missingRows * rowHeight;
      }

      // If minRows / minHeight are satisfied, drop placeholder filler row (older editor saves set data-filler-row="true" whenever minRows/minHeight > 0).
      if (neededFillerHeight === 0 && missingRows === 0) {
        if (!hasExplicitFillerFlag || minRows > 0 || minHeight > 0) {
          // Table already satisfies minimum space: remove placeholder filler row so no redundant gap is added
          const cleanedInner = tableInnerHtml.replace(/<tr\b[^>]*data-filler-row=["']true["'][\s\S]*?<\/tr>/gi, '');
          return `${tableOpenTag}${cleanedInner}${tableCloseTag}`;
        }
        neededFillerHeight = explicitFillerHeight;
      }

      // Extract existing filler row or cell template to preserve exact column widths & borders
      const fillerRowMatch = tableInnerHtml.match(/<tr\b[^>]*data-filler-row=["']true["'][^>]*>([\s\S]*?)<\/tr>/i);
      let fillerCellsHtml = '';
      if (fillerRowMatch) {
        fillerCellsHtml = fillerRowMatch[1];
      } else {
        const firstRowCells = [...tableInnerHtml.matchAll(/<(?:td|th)\b([^>]*)>[\s\S]*?<\/(?:td|th)>/gi)];
        if (firstRowCells.length > 0) {
          fillerCellsHtml = firstRowCells
            .map((c) => {
              const rawAttrs = c[1] || '';
              const cleanedAttrs = rawAttrs.replace(/style\s*=\s*(["'])([\s\S]*?)\1/i, (_, q, s) => {
                const borderStyles = s
                  .split(';')
                  .filter((rule) => /border/i.test(rule) || /width/i.test(rule))
                  .join(';');
                return `style=${q}${borderStyles}; padding: 0 8px;${q}`;
              });
              return `<td ${cleanedAttrs}>&nbsp;</td>`;
            })
            .join('');
        }
      }

      if (!fillerCellsHtml) {
        return tableMatch;
      }

      const applyFillerCellHeight = (tdAttrs, cellHeightPx) => {
        if (/style\s*=\s*(["'])([\s\S]*?)\1/i.test(tdAttrs)) {
          const mergedAttrs = tdAttrs.replace(/style\s*=\s*(["'])([\s\S]*?)\1/i, (_m, q, styleBody) => {
            const parts = styleBody
              .split(';')
              .map((rule) => rule.trim())
              .filter((rule) => rule && !/^height\s*:/i.test(rule) && !/^padding\s*:/i.test(rule));
            parts.push('padding: 0 8px', `height: ${cellHeightPx}px`);
            return `style=${q}${parts.join('; ')};${q}`;
          });
          return `<td ${mergedAttrs.trim()}>`;
        }
        const trimmedAttrs = tdAttrs.trim();
        return trimmedAttrs
          ? `<td ${trimmedAttrs} style="height: ${cellHeightPx}px; padding: 0 8px;">`
          : `<td style="height: ${cellHeightPx}px; padding: 0 8px;">`;
      };

      let emptyRowsHtml = '';
      if (emptyStyle === 'grid' && missingRows > 0) {
        // Discrete individual empty rows with horizontal dividers
        const perRowHeight = Math.max(24, Math.round(neededFillerHeight / missingRows));
        emptyRowsHtml = Array.from({ length: missingRows })
          .map(() => {
            const cells = fillerCellsHtml.replace(/<td\b([^>]*)>/gi, (_tdTag, tdAttrs) => applyFillerCellHeight(tdAttrs, perRowHeight));
            return `<tr data-filler-row="true" style="background-color: ${rowBgColor}; height: ${perRowHeight}px;">${cells}</tr>`;
          })
          .join('\n');
      } else {
        // Continuous single block with vertical lines extending down (clean open space)
        const cells = fillerCellsHtml.replace(/<td\b([^>]*)>/gi, (_tdTag, tdAttrs) => applyFillerCellHeight(tdAttrs, neededFillerHeight));
        emptyRowsHtml = `<tr data-filler-row="true" style="background-color: ${rowBgColor}; height: ${neededFillerHeight}px;">${cells}</tr>`;
      }

      let updatedInner = tableInnerHtml;
      if (fillerRowMatch) {
        updatedInner = updatedInner.replace(fillerRowMatch[0], emptyRowsHtml);
      } else if (/<\/tbody>/i.test(updatedInner)) {
        updatedInner = updatedInner.replace(/<\/tbody>/i, `${emptyRowsHtml}\n</tbody>`);
      }

      return `${tableOpenTag}${updatedInner}${tableCloseTag}`;
    }
  );

  // Signature asset normalization & visual stamp rendering
  let rawSig = ctx.signature?.image_url || '';
  if (rawSig.startsWith('data:image/svg+xml;utf8,')) {
    const rawSvg = rawSig.replace('data:image/svg+xml;utf8,', '');
    rawSig = `data:image/svg+xml;base64,${Buffer.from(rawSvg).toString('base64')}`;
    if (ctx.signature) ctx.signature.image_url = rawSig;
  }

  // A. Replace inside attribute: src="${signature.image_url}"
  compiled = compiled.replace(/src=["']\$\{signature\.image_url\}["']/g, `src="${escapeHtml(rawSig)}"`);

  // B. Replace freestanding in HTML text: render visual <img> element rather than dumping raw data URI string
  const sigImgHtml = rawSig
    ? `<img src="${escapeHtml(rawSig)}" alt="Authorized Signature" style="max-height: 52px; width: auto; object-fit: contain; display: inline-block; vertical-align: middle;" />`
    : '';
  compiled = compiled.replace(/\$\{signature\.image_url\}/g, sigImgHtml);

  // Strip any accidentally leaked data-qr-token text or attribute from saved canvas HTML before token compilation
  compiled = compiled.replace(/(<img\b[^>]*>)(?:\s|&nbsp;)*(?:data-qr-token\s*=\s*(?:"[^"]*"|'[^']*'))+/gi, '$1');
  compiled = compiled.replace(/\sdata-qr-token\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');

  // 1c. Payment QR Code Merge Fields
  // Rule: If UPI ID (or GPay / QR token) is mentioned in the content we show the QR, otherwise no QR will be shown.
  const hasUpiTokenInContent = /\$\{(?:company\.|document\.)?(?:bank_)?(?:upi(?:_id)?|gpay|vpa)\}/i.test(html) ||
    /\b(?:UPI(?:\s*ID)?|UPI-ID|VPA|Gpay|Google\s*Pay|PhonePe|Paytm|BHIM)\b/i.test(html) ||
    /bank-upi-row/i.test(html) ||
    /[a-zA-Z0-9.\-_]{2,256}@(cbin|okaxis|okhdfcbank|okicici|oksbi|upi|paytm|ybl|ibl|axl)/i.test(html);
  const hasQrTokenInContent = /\$\{(?:company\.|document\.)?(?:payment_qr|payment_qr_code|payment_qr_url|qr_code_url)\}/i.test(html) ||
    /class=["'][^"']*(?:bank-qr-col|payment-qr-img|payment-qr-code)[^"']*["']/i.test(html) ||
    /alt=["']Scan to Pay["']/i.test(html);
  const shouldShowQr = Boolean(hasUpiTokenInContent || hasQrTokenInContent);

  let rawPaymentQr = '';
  if (shouldShowQr) {
    rawPaymentQr = ctx.company?.payment_qr_url || ctx.company?.payment_qr || ctx.company?.payment_qr_code || ctx.company?.qr_code_url || '';
    const rawQrData = ctx.company?.payment_qr_data || ctx.company?.qr_code_data || '';
    const fallbackUpi = (ctx.company?.bank_upi_id || ctx.company?.bank_gpay || '').trim();
    const targetDocAmountRaw =
      ctx.document?.amount_payable ??
      ctx.document?.net_amount ??
      ctx.document?.balance_due ??
      ctx.document?.grand_total ??
      0;
    const targetDocAmount = Number(targetDocAmountRaw);
    const targetAmountStr = !isNaN(targetDocAmount) && targetDocAmount > 0 ? targetDocAmount.toFixed(2) : '';
    const existingUriAmountMatch = rawQrData ? String(rawQrData).match(/[?&]am=([^&]+)/i) : null;
    const existingUriAmount = existingUriAmountMatch ? Number(decodeURIComponent(existingUriAmountMatch[1])).toFixed(2) : '';
    const hasStaleUriAmount = Boolean(
      rawQrData &&
      /^upi:\/\//i.test(rawQrData) &&
      targetAmountStr &&
      existingUriAmount !== targetAmountStr
    );
    const shouldRegenInEngine =
      !ctx.company?._qrGeneratedForAmount &&
      fallbackUpi &&
      (fallbackUpi.includes('@') || /^\d{10}$/.test(fallbackUpi)) &&
      (!rawPaymentQr ||
        rawPaymentQr === '/sample-payment-qr.png' ||
        rawPaymentQr.includes('placeholder-qr') ||
        hasStaleUriAmount);
    if (shouldRegenInEngine) {
      try {
        const dynamicUri = buildUpiUri({
          upiId: fallbackUpi.includes('@') ? fallbackUpi : `${fallbackUpi}@upi`,
          payeeName: ctx.company?.bank_account_holder || ctx.company?.display_name || 'Merchant',
          amount: targetAmountStr || undefined,
          note: `Bill ${ctx.document?.document_number || 'INV'}`,
        });
        const svg = generateQrSvgSync(dynamicUri, 1);
        if (svg) {
          rawPaymentQr = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
          if (ctx.company) {
            ctx.company.payment_qr_url = rawPaymentQr;
            ctx.company.payment_qr_data = dynamicUri;
          }
        }
      } catch (_) { }
    }
    // Clean fallback sample QR code representation so templates and previews never display broken images
    if (!rawPaymentQr) {
      rawPaymentQr = '/sample-payment-qr.png';
      if (ctx.company) ctx.company.payment_qr_url = rawPaymentQr;
    }
  }

  // A. Replace inside attribute: src="${company.payment_qr_url}" or sample placeholder QR src
  compiled = compiled.replace(/src=["']\$\{(?:company|document)\.(?:payment_qr_url|payment_qr_code|payment_qr|qr_code_url)\}["']/gi, `src="${escapeHtml(rawPaymentQr)}"`);
  compiled = compiled.replace(/src=["']\$\{(?:payment_qr_code|payment_qr)\}["']/gi, `src="${escapeHtml(rawPaymentQr)}"`);
  if (rawPaymentQr) {
    compiled = compiled.replace(/src=["']\/?(?:sample-payment-qr|placeholder-qr)\.png["']/gi, `src="${escapeHtml(rawPaymentQr)}"`);
  }

  // B. Replace freestanding in HTML text: render visual <img> element rather than dumping raw data URI string
  const qrImgHtml = rawPaymentQr
    ? `<img src="${escapeHtml(rawPaymentQr)}" alt="Scan to Pay" class="payment-qr-code" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: inline-block; vertical-align: middle;" onerror="this.onerror=null;this.src='/sample-payment-qr.png';" />`
    : '';
  compiled = compiled.replace(/\$\{(?:company|document)\.(?:payment_qr_code|payment_qr_url|payment_qr|qr_code_url)\}/gi, qrImgHtml);
  compiled = compiled.replace(/\$\{(?:payment_qr_code|payment_qr)\}/gi, qrImgHtml);

  // 2. Flatten ctx into dot-notation dictionary
  const flatDict = {};
  function flatten(obj, prefix = '') {
    for (const [key, val] of Object.entries(obj || {})) {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
        flatten(val, fullKey);
      } else if (!Array.isArray(val)) {
        flatDict[fullKey] = val !== null && val !== undefined ? String(val) : '';
      }
    }
  }
  flatten(ctx);

  // Synchronize customer aliases
  const custName = flatDict['customers.customer_name'] || flatDict['customer.name'] || flatDict['customers.name'] || flatDict['customer.customer_name'] || flatDict['customers.display_name'] || 'Customer';
  const custAddress = flatDict['customers.address'] || flatDict['customer.billing_address'] || flatDict['customers.billing_address'] || flatDict['customer.address'] || flatDict['customers.shipping_address'] || flatDict['customer.shipping_address'] || '';
  const custPhone = flatDict['customers.phone'] || flatDict['customer.phone'] || flatDict['customers.contact_phone'] || '';
  const custGstin = flatDict['customers.gstin'] || flatDict['customer.gstin'] || flatDict['customers.customer_gstin'] || '';
  const custEmail = flatDict['customers.email'] || flatDict['customer.email'] || '';
  const custCity = flatDict['customers.city'] || flatDict['customer.city'] || '';
  const custState = flatDict['customers.state_name'] || flatDict['customer.state_name'] || flatDict['customers.state'] || flatDict['customer.state'] || '';
  const custPostal = flatDict['customers.postal_code'] || flatDict['customer.postal_code'] || flatDict['customers.pincode'] || '';
  const custCode = flatDict['customers.customer_code'] || flatDict['customer.customer_code'] || '';

  const customerAliases = {
    'customers.customer_name': custName,
    'customers.name': custName,
    'customer.name': custName,
    'customer.customer_name': custName,
    'Customer.Name': custName,
    'customers.address': custAddress,
    'customer.address': custAddress,
    'customers.billing_address': custAddress,
    'customer.billing_address': custAddress,
    'Customer.Address': custAddress,
    'customers.shipping_address': flatDict['customers.shipping_address'] || custAddress,
    'customer.shipping_address': flatDict['customer.shipping_address'] || custAddress,
    'customers.phone': custPhone,
    'customer.phone': custPhone,
    'Customer.Phone': custPhone,
    'customers.gstin': custGstin,
    'customer.gstin': custGstin,
    'Customer.GSTIN': custGstin,
    'customers.email': custEmail,
    'customer.email': custEmail,
    'Customer.Email': custEmail,
    'customers.city': custCity,
    'customer.city': custCity,
    'customers.state_name': custState,
    'customer.state_name': custState,
    'customers.state': custState,
    'customer.state': custState,
    'customers.postal_code': custPostal,
    'customer.postal_code': custPostal,
    'customers.customer_code': custCode,
    'customer.customer_code': custCode,
  };
  Object.assign(flatDict, customerAliases);

  // Synchronize invoice & document aliases
  const docNum = flatDict['invoices.invoice_number'] || flatDict['document.document_number'] || flatDict['invoices.number'] || flatDict['invoices.invoice_no'] || flatDict['document.invoice_number'] || 'INV-0001';
  const issueDate = flatDict['invoices.issue_date'] || flatDict['document.issue_date'] || flatDict['invoices.date'] || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const dueDate = flatDict['invoices.due_date'] || flatDict['document.due_date'] || flatDict['invoices.payment_due_date'] || issueDate;
  const pos = flatDict['invoices.place_of_supply'] || flatDict['document.place_of_supply'] || '33 - Tamil Nadu';
  let subtotal = flatDict['invoices.subtotal'] || flatDict['document.subtotal'] || '0.00';
  let taxTotal = flatDict['invoices.tax_total'] || flatDict['document.tax_total'] || '0.00';
  let cgstTotal = flatDict['invoices.cgst_total'] || flatDict['document.cgst_total'] || '0.00';
  let sgstTotal = flatDict['invoices.sgst_total'] || flatDict['document.sgst_total'] || '0.00';
  let igstTotal = flatDict['invoices.igst_total'] || flatDict['document.igst_total'] || '0.00';
  let grandTotal = flatDict['invoices.grand_total'] || flatDict['document.grand_total'] || flatDict['invoices.total'] || flatDict['document.total'] || '0.00';
  const discountTotal = flatDict['invoices.discount_total'] || flatDict['document.total_discount'] || flatDict['document.discount_total'] || '0.00';
  const roundOff = flatDict['invoices.round_off'] || flatDict['document.round_off'] || '0.00';

  const gstEnabledVal = flatDict['company.gst_enabled'];
  const regTypeVal = String(flatDict['company.registration_type'] || '').trim().toUpperCase();
  const orgGstEnabled = gstEnabledVal !== undefined && gstEnabledVal !== ''
    ? !['false', '0', 'no'].includes(String(gstEnabledVal).trim().toLowerCase())
    : regTypeVal !== 'UNREGISTERED';

  const toNum = (v) => parseFloat(String(v || '0').replace(/[^\d.-]/g, '')) || 0;
  let numSubtotal = toNum(subtotal);
  let numTax = toNum(taxTotal);
  let numCgst = toNum(cgstTotal);
  let numSgst = toNum(sgstTotal);
  let numIgst = toNum(igstTotal);
  const numRoundOff = toNum(roundOff);
  let numGrand = toNum(grandTotal);
  const ctxLines = hasCallerLines ? (Array.isArray(ctx.lines) ? ctx.lines : []) : [];
  const explicitDiscount = toNum(discountTotal);
  const derivedLineDiscount = ctxLines.reduce((sum, it) => {
    const explicitAmt = toNum(it?.discount_amount ?? it?.discountAmount);
    if (explicitAmt > 0) return sum + explicitAmt;
    const qty = toNum(it?.quantity ?? it?.qty ?? 1);
    const up = toNum(it?.unit_price ?? it?.unitPrice ?? it?.rate ?? it?.selling_price ?? it?.sellingPrice);
    const discPct = toNum(
      it?.discount_percent ??
      it?.discountPercent ??
      (typeof it?.discount === 'string' && it.discount.includes('%') ? it.discount : 0)
    );
    if (discPct > 0 && qty * up > 0) {
      return sum + Math.round(qty * up * (discPct / 100) * 100) / 100;
    }
    return sum;
  }, 0);
  const extraDiscNum = Math.max(0, toNum(
    flatDict['invoices.extra_discount'] ||
    flatDict['document.extra_discount'] ||
    flatDict['Invoices.Extra Discount']
  ));
  const numDiscount = explicitDiscount > 0
    ? explicitDiscount
    : Math.round((derivedLineDiscount + extraDiscNum) * 100) / 100;
  const itemDiscountNum = derivedLineDiscount > 0
    ? Math.round(derivedLineDiscount * 100) / 100
    : (extraDiscNum > 0 && numDiscount >= extraDiscNum
      ? Math.round((numDiscount - extraDiscNum) * 100) / 100
      : numDiscount);
  const numPaid = Math.max(0, toNum(
    flatDict['invoices.amount_paid'] ||
    flatDict['document.amount_paid'] ||
    flatDict['invoices.already_paid'] ||
    flatDict['document.already_paid']
  ));

  if (!orgGstEnabled) {
    // Organization does not have GST enabled: remove GST from tax/grand totals & suppress GSTIN
    if (numTax > 0 && numSubtotal > 0 && Math.abs((numSubtotal - numDiscount + numTax + numRoundOff) - numGrand) < 1) {
      numGrand = Math.max(0, numSubtotal - numDiscount + numRoundOff);
      grandTotal = numGrand.toFixed(2);
    }
    numTax = 0;
    numCgst = 0;
    numSgst = 0;
    numIgst = 0;
    taxTotal = '0.00';
    cgstTotal = '0.00';
    sgstTotal = '0.00';
    igstTotal = '0.00';
    flatDict['company.gstin'] = '';
  } else {
    // Organization has GST enabled: derive GST from line items or tax split if missing from document summary
    if (numTax <= 0 && (numCgst + numSgst + numIgst) > 0) {
      numTax = Math.round((numCgst + numSgst + numIgst) * 100) / 100;
      taxTotal = numTax.toFixed(2);
    } else if (numTax <= 0 && ctxLines.length > 0) {
      let derivedTax = 0;
      let derivedCgst = 0;
      let derivedSgst = 0;
      let derivedIgst = 0;
      let inclusiveTaxTotal = 0;
      let exclusiveTaxTotal = 0;
      const supplierStateHint = String(flatDict['company.gstin'] || flatDict['company.state_name'] || '').trim();
      const supplierPrefix = (supplierStateHint.match(/\b(\d{2})\b/) || [])[1] || '';
      const posPrefix = (String(pos || '').match(/\b(\d{2})\b/) || [])[1] || '';
      const isInterState = Boolean(supplierPrefix && posPrefix && supplierPrefix !== posPrefix);

      for (const it of ctxLines) {
        const lineRate = toNum(it?.tax_rate ?? it?.taxRate ?? it?.taxPercent);
        const lineTaxAmt = toNum(it?.tax_amount ?? it?.taxAmount ?? it?.total_tax ?? it?.totalTax);
        const lineInclusive = Boolean(it?.is_tax_inclusive ?? it?.isTaxInclusive ?? it?.priceInclusive);
        const qty = toNum(it?.quantity ?? it?.qty ?? 1);
        const ratePrice = toNum(it?.unit_price ?? it?.unitPrice ?? it?.rate ?? it?.selling_price ?? it?.sellingPrice);
        const baseVal = toNum(it?.taxable_value ?? it?.taxableValue ?? it?.line_total ?? it?.lineTotal ?? it?.amount) || (qty * ratePrice);
        let computedAmt = 0;
        if (lineTaxAmt > 0) {
          computedAmt = lineTaxAmt;
        } else if (lineRate > 0) {
          if (lineInclusive) {
            const taxablePortion = Math.round((baseVal / (1 + lineRate / 100)) * 100) / 100;
            computedAmt = Math.round((baseVal - taxablePortion) * 100) / 100;
          } else {
            computedAmt = (baseVal * lineRate) / 100;
          }
        }
        if (computedAmt > 0) {
          derivedTax += computedAmt;
          if (lineInclusive) {
            inclusiveTaxTotal += computedAmt;
          } else {
            exclusiveTaxTotal += computedAmt;
          }
          if (isInterState) {
            derivedIgst += computedAmt;
          } else {
            const half = Math.round((computedAmt / 2) * 100) / 100;
            derivedCgst += half;
            derivedSgst += Math.round((computedAmt - half) * 100) / 100;
          }
        }
      }
      if (derivedTax > 0) {
        numTax = Math.round(derivedTax * 100) / 100;
        numCgst = Math.round(derivedCgst * 100) / 100;
        numSgst = Math.round(derivedSgst * 100) / 100;
        numIgst = Math.round(derivedIgst * 100) / 100;
        taxTotal = numTax.toFixed(2);
        cgstTotal = numCgst.toFixed(2);
        sgstTotal = numSgst.toFixed(2);
        igstTotal = numIgst.toFixed(2);
        if (inclusiveTaxTotal > 0 && numSubtotal > 0 && numGrand <= numSubtotal + 0.005) {
          numSubtotal = Math.max(0, Math.round((numSubtotal - inclusiveTaxTotal) * 100) / 100);
          subtotal = numSubtotal.toFixed(2);
        }
        if (exclusiveTaxTotal > 0 && numSubtotal > 0 && numGrand <= numSubtotal + inclusiveTaxTotal + 0.005) {
          numGrand = Math.max(0, numSubtotal - numDiscount + numTax + numRoundOff);
          grandTotal = numGrand.toFixed(2);
        }
      }
    }
    if (numTax > 0 && (numCgst + numSgst + numIgst) <= 0) {
      const supplierStateHint = String(flatDict['company.gstin'] || flatDict['company.state_name'] || '').trim();
      const supplierPrefix = (supplierStateHint.match(/\b(\d{2})\b/) || [])[1] || '';
      const posPrefix = (String(pos || '').match(/\b(\d{2})\b/) || [])[1] || '';
      if (supplierPrefix && posPrefix && supplierPrefix !== posPrefix) {
        numIgst = numTax;
        igstTotal = numIgst.toFixed(2);
      } else {
        numCgst = Math.round((numTax / 2) * 100) / 100;
        numSgst = Math.round((numTax - numCgst) * 100) / 100;
        cgstTotal = numCgst.toFixed(2);
        sgstTotal = numSgst.toFixed(2);
      }
    }
  }

  const formattedDiscount = numDiscount.toFixed(2);
  const formattedItemDiscount = itemDiscountNum.toFixed(2);
  const formattedExtraDiscount = extraDiscNum.toFixed(2);
  const explicitGross = toNum(
    flatDict['invoices.gross_total'] ||
    flatDict['document.gross_total'] ||
    flatDict['invoices.items_gross_total'] ||
    flatDict['document.items_gross_total']
  );
  const derivedLineGross = ctxLines.reduce((sum, it) => {
    const q = toNum(it?.quantity ?? it?.qty ?? 1);
    const up = toNum(it?.unit_price ?? it?.unitPrice ?? it?.rate ?? it?.selling_price ?? it?.sellingPrice);
    return sum + (q * up);
  }, 0);
  const numGross = explicitGross > 0
    ? Math.round(explicitGross * 100) / 100
    : derivedLineGross > 0
      ? Math.round(derivedLineGross * 100) / 100
      : Math.max(0, Math.round((numSubtotal + itemDiscountNum) * 100) / 100);
  const grossTotal = numGross.toFixed(2);

  const hasTaxInclusiveLines =
    ctxLines.some((it) => Boolean(it?.is_tax_inclusive ?? it?.isTaxInclusive ?? it?.priceInclusive)) ||
    String(flatDict['document.has_tax_inclusive_items'] || ctx?.document?.hasTaxInclusiveItems || '').toLowerCase() === 'true';
  const hasAnyExplicitLineInclFlag = ctxLines.some(
    (it) =>
      it &&
      (it.is_tax_inclusive !== undefined || it.isTaxInclusive !== undefined || it.priceInclusive !== undefined)
  );

  const explicitGrossIncl = toNum(
    flatDict['invoices.gross_total_incl_gst'] ||
    flatDict['document.gross_total_incl_gst'] ||
    flatDict['Invoices.Gross Total Incl GST']
  );
  const derivedGrossIncl = ctxLines.reduce((sum, it) => {
    const q = toNum(it?.quantity ?? it?.qty ?? 1);
    const up = toNum(it?.unit_price ?? it?.unitPrice ?? it?.rate ?? it?.selling_price ?? it?.sellingPrice);
    const lineGross = q * up;
    const explicitIncl = Boolean(it?.is_tax_inclusive ?? it?.isTaxInclusive ?? it?.priceInclusive);
    const isIncl = explicitIncl || (hasTaxInclusiveLines && !hasAnyExplicitLineInclFlag) || resolveLineTaxInclusiveFlag(it);
    const rate = orgGstEnabled ? toNum(it?.tax_rate ?? it?.taxRate ?? it?.taxPercent) : 0;
    return sum + (isIncl || rate <= 0 ? lineGross : Math.round((lineGross * (1 + rate / 100)) * 100) / 100);
  }, 0);
  const numGrossInclGst = explicitGrossIncl > 0
    ? Math.round(explicitGrossIncl * 100) / 100
    : derivedGrossIncl > 0
      ? Math.round(derivedGrossIncl * 100) / 100
      : Math.max(0, Math.round((numSubtotal + numTax + numDiscount) * 100) / 100);
  const grossTotalInclGst = numGrossInclGst.toFixed(2);

  const rawGrandInput = flatDict['invoices.grand_total'] || flatDict['document.grand_total'] || flatDict['invoices.total'] || flatDict['document.total'] || '0.00';
  const grandTotalChanged = Math.abs(Number(grandTotal) - toNum(rawGrandInput)) > 0.005;
  const explicitNet = flatDict['invoices.net_amount'] ?? flatDict['document.net_amount'] ?? flatDict['invoices.balance_due'] ?? flatDict['document.balance_due'];
  const hasExplicitNet = explicitNet !== undefined && explicitNet !== null && String(explicitNet).trim() !== '';
  const numNet = (!hasExplicitNet || grandTotalChanged || !orgGstEnabled)
    ? Math.max(0, Math.round((numGrand - numPaid) * 100) / 100)
    : Math.max(0, Math.round(toNum(explicitNet) * 100) / 100);
  const amountPaid = numPaid.toFixed(2);
  const netAmount = numNet.toFixed(2);

  const words = (grandTotalChanged || numPaid > 0 || !orgGstEnabled || !flatDict['document.amount_in_words'])
    ? (netAmount ? numberToWords(netAmount) : '')
    : (flatDict['invoices.amount_in_words'] || flatDict['document.amount_in_words'] || (netAmount ? numberToWords(netAmount) : ''));

  // Synchronize customer notes & terms
  const notes = flatDict['invoices.notes'] || flatDict['document.notes'] || flatDict['customers.notes'] || flatDict['customer.notes'] || flatDict['notes'] || 'Thank you for your business!';
  const terms = flatDict['invoices.terms'] || flatDict['invoices.terms_conditions'] || flatDict['document.terms'] || flatDict['document.terms_conditions'] || notes;

  const invoiceAliases = {
    'invoices.invoice_number': docNum,
    'invoices.invoice_no': docNum,
    'invoices.number': docNum,
    'document.document_number': docNum,
    'document.invoice_number': docNum,
    'Invoices.Invoice Number': docNum,
    'invoices.issue_date': issueDate,
    'invoices.date': issueDate,
    'document.issue_date': issueDate,
    'Invoices.Invoice Date': issueDate,
    'invoices.due_date': dueDate,
    'invoices.payment_due_date': dueDate,
    'document.due_date': dueDate,
    'Invoices.Due Date': dueDate,
    'invoices.place_of_supply': pos,
    'document.place_of_supply': pos,
    'invoices.gross_total': grossTotal,
    'document.gross_total': grossTotal,
    'invoices.gross_total_incl_gst': grossTotalInclGst,
    'document.gross_total_incl_gst': grossTotalInclGst,
    'Invoices.Total Amount Incl GST': grossTotalInclGst,
    'invoices.subtotal': subtotal,
    'document.subtotal': subtotal,
    'invoices.taxable_total': subtotal,
    'document.taxable_total': subtotal,
    'Invoices.Subtotal': subtotal,
    'Invoices.Taxable Total': subtotal,
    'invoices.tax_total': taxTotal,
    'document.tax_total': taxTotal,
    'invoices.cgst_total': cgstTotal,
    'document.cgst_total': cgstTotal,
    'invoices.sgst_total': sgstTotal,
    'document.sgst_total': sgstTotal,
    'invoices.igst_total': igstTotal,
    'document.igst_total': igstTotal,
    'invoices.grand_total': grandTotal,
    'document.grand_total': grandTotal,
    'invoices.total': grandTotal,
    'document.total': grandTotal,
    'invoices.amount_paid': amountPaid,
    'document.amount_paid': amountPaid,
    'invoices.already_paid': amountPaid,
    'document.already_paid': amountPaid,
    'invoices.balance_due': netAmount,
    'document.balance_due': netAmount,
    'invoices.net_amount': netAmount,
    'document.net_amount': netAmount,
    'invoices.amount_payable': netAmount,
    'document.amount_payable': netAmount,
    'Invoices.Grand Total': grandTotal,
    'invoices.discount_total': formattedDiscount,
    'document.total_discount': formattedDiscount,
    'document.discount_total': formattedDiscount,
    'Invoices.Discount': formattedDiscount,
    'invoices.item_discount_total': formattedItemDiscount,
    'document.item_discount_total': formattedItemDiscount,
    'invoices.extra_discount': formattedExtraDiscount,
    'document.extra_discount': formattedExtraDiscount,
    'Invoices.Extra Discount': formattedExtraDiscount,
    'invoices.round_off': roundOff,
    'document.round_off': roundOff,
    'invoices.amount_in_words': words,
    'document.amount_in_words': words,
    'invoices.notes': notes,
    'invoices.customer_notes': notes,
    'document.notes': notes,
    'customers.notes': notes,
    'customer.notes': notes,
    'notes': notes,
    'Invoices.Notes': notes,
    'Invoices.Terms & Conditions': terms,
    'invoices.terms': terms,
    'invoices.terms_conditions': terms,
    'document.terms': terms,
    'document.terms_conditions': terms,
  };
  Object.assign(flatDict, invoiceAliases);

  const SENTINEL = '\u0000';
  const isGstinTokenName = (name) => /^(?:.*?\.)?(?:gstin|tax\s*id)$/i.test(String(name || '').trim());
  const isOmittableContactTokenName = (name) =>
    /^(?:customers?|company)\.(?:address|billing_address|shipping_address|address_line1|address_line2|city|state_name|postal_code|phone|contact_phone)$/i.test(String(name || '').trim())
    || /^Customer\.(?:Billing Address|Shipping Address)$/i.test(String(name || '').trim());
  const isBlankTokenValue = (name) => {
    if (flatDict[name] === undefined || flatDict[name] === null) return true;
    const trimmed = String(flatDict[name]).trim();
    if (!trimmed) return true;
    if (isOmittableContactTokenName(name) && /^address not specified$/i.test(trimmed)) return true;
    return false;
  };

  // 3a. Omit GSTIN labels cleanly when their token value is empty so templates don't print dangling "GSTIN:"
  compiled = compiled.replace(
    /<(strong|b|span)\b[^>]*>\s*(?:GSTIN|GST\s*(?:No\.?|Number)|Tax\s*ID)\s*:?(?:\s|&nbsp;)*\$\{([a-zA-Z0-9_. &/-]+)\}\s*<\/\1>/gi,
    (full, _tag, tokenName) => (isGstinTokenName(tokenName) && isBlankTokenValue(tokenName) ? SENTINEL : full)
  );
  compiled = compiled.replace(
    /(?:<(strong|b|span)\b[^>]*>\s*(?:GSTIN|GST\s*(?:No\.?|Number)|Tax\s*ID)\s*:?\s*<\/\1>|(?:GSTIN|GST\s*(?:No\.?|Number)|Tax\s*ID)\s*:?)(?:\s|&nbsp;)*<(strong|b|span)\b[^>]*>\s*\$\{([a-zA-Z0-9_. &/-]+)\}\s*<\/\2>/gi,
    (full, _tag1, _tag2, tokenName) => (isGstinTokenName(tokenName) && isBlankTokenValue(tokenName) ? SENTINEL : full)
  );
  compiled = compiled.replace(
    /(?:<(strong|b|span)\b[^>]*>\s*(?:GSTIN|GST\s*(?:No\.?|Number)|Tax\s*ID)\s*:?\s*<\/\1>|(?:GSTIN|GST\s*(?:No\.?|Number)|Tax\s*ID)\s*:?)(?:\s|&nbsp;)*\$\{([a-zA-Z0-9_. &/-]+)\}/gi,
    (full, _tag, tokenName) => (isGstinTokenName(tokenName) && isBlankTokenValue(tokenName) ? SENTINEL : full)
  );

  // Mark empty contact/address tokens so their empty line/block collapses without leaving blank gaps or placeholder text
  compiled = compiled.replace(/\$\{([a-zA-Z0-9_. &/-]+)\}/g, (match, tokenName) => {
    if ((isGstinTokenName(tokenName) || isOmittableContactTokenName(tokenName)) && isBlankTokenValue(tokenName)) {
      return SENTINEL;
    }
    if (flatDict[tokenName] !== undefined) {
      return escapeHtml(flatDict[tokenName]);
    }
    // Fail-closed for unknown tokens: render blank or sanitized string
    return '';
  });

  // Clean up separators, <br>, and blocks that only contained omitted contact/GSTIN sentinels
  if (compiled.includes(SENTINEL)) {
    compiled = compiled.replace(/\u0000\s*,/g, SENTINEL);
    compiled = compiled.replace(/,\s*\u0000/g, SENTINEL);
    compiled = compiled.replace(/(\s*\|\s*)(?:\u0000\s*)+(?:\s*\|\s*)/g, '$1');
    compiled = compiled.replace(/\s*\|\s*(?:\u0000\s*)+/g, SENTINEL);
    compiled = compiled.replace(/(?:\u0000\s*)+\s*\|\s*/g, SENTINEL);
    compiled = compiled.replace(
      /<(p|div)\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>|<\/?(?:strong|b|em|i|span)\b[^>]*>|\u0000)*\u0000(?:\s|&nbsp;|<br\s*\/?>|<\/?(?:strong|b|em|i|span)\b[^>]*>|\u0000)*<\/\1>/gi,
      ''
    );
    compiled = compiled.replace(/(<br\s*\/?>)(?:\s|\u0000)+(?=<br\s*\/?>)/gi, '$1');
    compiled = compiled.replace(/<br\s*\/?>\s*(?:\u0000\s*)+(?=$|<\/(?:p|div|td|th|li)>)/gi, '');
    compiled = compiled.replace(/(?:<p\b[^>]*>|<div\b[^>]*>|<td\b[^>]*>)\s*(?:\u0000\s*)+<br\s*\/?>/gi, (m) => m.replace(/(?:\u0000\s*)+<br\s*\/?>/i, ''));
    compiled = compiled.replace(/\u0000/g, '');
  }

  // 3a. Force bank details layout to single clean vertical stack: fix legacy 2-column grid-template-columns
  compiled = compiled.replace(
    /\.bank-subgrid\s*\{[^}]*grid-template-columns:[^;]+;?[^}]*\}/gi,
    `.bank-subgrid { display: flex; flex-direction: column; gap: 2.5px; font-size: 10px; }\n.bank-entry { display: flex; align-items: baseline; gap: 4px; }\n.b-lbl { font-weight: 600; color: #1e293b; min-width: 95px; }\n.b-val { color: #334155; }`
  );

  // 3b. Automatic payment QR code rendering alongside bank details if present
  const qrUrl = ctx.company?.payment_qr_url || ctx.company?.payment_qr || ctx.company?.payment_qr_code || ctx.company?.qr_code_url || rawPaymentQr;
  const finalQrUrl = qrUrl || rawPaymentQr || '/sample-payment-qr.png';
  const hasQr = Boolean(qrUrl || (shouldShowQr && finalQrUrl));
  if (shouldShowQr && hasQr) {
    const safeQrSrc = /^(https?:\/\/|data:image\/|\/)/i.test(String(finalQrUrl || '').trim())
      ? escapeHtml(finalQrUrl)
      : '/sample-payment-qr.png';
    const qrImgBlock = `<div class="bank-qr-col" style="flex-shrink: 0; text-align: center; margin-left: auto;"><img src="${safeQrSrc}" alt="Scan to Pay" class="payment-qr-img" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: block;" /></div>`;

    if (!compiled.includes(qrUrl) && !compiled.includes('bank-qr-col') && !compiled.includes('alt="Scan to Pay"')) {
      if (compiled.includes('bank-subgrid')) {
        const subgridIdx = compiled.indexOf('<div class="bank-subgrid"');
        if (subgridIdx !== -1) {
          let depth = 0;
          let endIdx = -1;
          const tagRegex = /<\/?div\b[^>]*>/gi;
          tagRegex.lastIndex = subgridIdx;
          let match;
          while ((match = tagRegex.exec(compiled)) !== null) {
            if (match[0].startsWith('</')) {
              depth--;
              if (depth === 0) {
                endIdx = match.index + match[0].length;
                break;
              }
            } else {
              depth++;
            }
          }
          if (endIdx !== -1) {
            const fullSubgrid = compiled.slice(subgridIdx, endIdx);
            const wrapped = `<div class="bank-content-flex" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 14px;"><div style="flex: 1; min-width: 0;">${fullSubgrid}</div>${qrImgBlock}</div>`;
            compiled = compiled.slice(0, subgridIdx) + wrapped + compiled.slice(endIdx);
          }
        }
      } else if (compiled.includes('bank-details-box') || compiled.includes('data-block="bank-details"')) {
        compiled = compiled.replace(
          /(<(?:div)\b[^>]*?(?:bank-details-box|data-block=["']bank-details["'])[^>]*>[\s\S]*?)(<\/(?:div)>)/i,
          `$1  ${qrImgBlock}\n$2`
        );
      } else if (compiled.includes('bank-content-flex')) {
        compiled = compiled.replace(
          /(<div\b[^>]*class=["'][^"']*bank-content-flex[^"']*["'][^>]*>[\s\S]*?)(<\/div>)/i,
          `$1  ${qrImgBlock}\n$2`
        );
      } else if (/Bank Details:?/i.test(compiled)) {
        compiled = compiled.replace(
          /(<div\b[^>]*>(?:(?!<\/div>)[\s\S])*?Bank Details:?[\s\S]*?)(<\/div>)/i,
          `$1  ${qrImgBlock}\n$2`
        );
      } else if (/class=["'][^"']*bank-upi-row[^"']*["']/i.test(compiled)) {
        compiled = compiled.replace(
          /(<div\b[^>]*class=["'][^"']*bank-upi-row[^"']*["'][\s\S]*?<\/div>)/i,
          `$1\n${qrImgBlock}`
        );
      }
    }

    // Unhide ANY container or element wrapping the payment QR image
    compiled = compiled.replace(
      /(<div\b[^>]*?style=["'][^"']*?)display\s*:\s*none;?([^"']*["'][^>]*>[\s\S]*?<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?>)/gi,
      '$1$2'
    );
    compiled = compiled.replace(
      /(class=["'][^"']*bank-qr-col[^"']*["'][^>]*style=["'][^"']*?)display\s*:\s*none;?/gi,
      '$1'
    );
    compiled = compiled.replace(
      /(<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?style=["'][^"']*?)display\s*:\s*none;?/gi,
      '$1'
    );
    // Remove any hiding onerror cleanly
    compiled = compiled.replace(/\bonerror\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
    // Update payment QR img src regardless of attribute order (src before or after alt/class)
    compiled = compiled.replace(/<img\b[^>]*>/gi, (imgTag) => {
      if (!/(?:payment-qr|payment_qr|Scan to Pay)/i.test(imgTag)) return imgTag;
      const isPlaceholderSrc =
        !/\bsrc=["'][^"']+["']/i.test(imgTag) ||
        /\bsrc=["'](?:\s*|\/?(?:sample-payment-qr|placeholder-qr)\.png|\$\{[^}]+\})["']/i.test(imgTag);
      const isAuthoritativeDynamicQr = Boolean(finalQrUrl && finalQrUrl !== '/sample-payment-qr.png');
      if (!isAuthoritativeDynamicQr && !isPlaceholderSrc) return imgTag;
      if (/\bsrc=["'][^"']*["']/i.test(imgTag)) {
        return imgTag.replace(/\bsrc=(["'])[^"']*\1/i, `src="${escapeHtml(finalQrUrl)}"`);
      }
      return imgTag.replace(/^<img\b/i, `<img src="${escapeHtml(finalQrUrl)}"`);
    });
  } else if (!shouldShowQr) {
    // Rule: If UPI ID is not mentioned in the content, no QR will be shown
    compiled = compiled.replace(/<div\b[^>]*class=["'][^"']*bank-qr-col[^"']*["'][\s\S]*?<\/div>/gi, '');
    compiled = compiled.replace(/<div\b[^>]*style=["'][^"']*flex-shrink:\s*0[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?>[\s\S]*?<\/div>/gi, '');
    compiled = compiled.replace(/<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?>/gi, '');
  }

  // 3c. Clean up optional bank rows (UPI ID, Account Type, GPay) if their values are empty or duplicate
  const upiVal = (ctx.company?.bank_upi_id || '').trim();
  const gpayVal = (ctx.company?.bank_gpay || '').trim();
  const accTypeVal = (ctx.company?.bank_account_type || '').trim();

  // If template has bank-subgrid but missing UPI ID row, inject it ONLY if upiVal exists, QR is not shown, and UPI is mentioned
  if (upiVal && !hasQr && shouldShowQr && compiled.includes('bank-subgrid') && !compiled.includes('bank-upi-row') && !compiled.includes(upiVal)) {
    compiled = compiled.replace(
      /(<div class=["']bank-subgrid["'][^>]*>[\s\S]*?)(<\/div>)/i,
      `$1  <div class="bank-entry bank-upi-row"><span class="b-lbl">UPI ID:</span> <span class="b-val">${escapeHtml(upiVal)}</span></div>\n$2`
    );
  }

  // If template has bank-subgrid but missing Account Type row, inject it if accTypeVal exists
  if (accTypeVal && compiled.includes('bank-subgrid') && !compiled.includes('bank-type-row') && !compiled.includes(accTypeVal)) {
    compiled = compiled.replace(
      /(<div class=["']bank-subgrid["'][^>]*>[\s\S]*?)(<\/div>)/i,
      `$1  <div class="bank-entry bank-type-row"><span class="b-val" style="font-weight: 500;">${escapeHtml(accTypeVal)}</span></div>\n$2`
    );
  }

  // When QR code is present/generated, there is no need to show the UPI ID value in preview and PDF
  if (hasQr || !upiVal) {
    compiled = compiled.replace(/<div\b[^>]*class=["'][^"']*(?:bank-upi-row)[^"']*["'][\s\S]*?<\/div>/gi, '');
    compiled = compiled.replace(/<div\b[^>]*class=["'][^"']*bank-entry[^"']*["']>\s*<(?:span|strong|b)\b[^>]*>\s*UPI ID:\s*<\/(?:span|strong|b)>[\s\S]*?<\/div>/gi, '');
    compiled = compiled.replace(/<p\b[^>]*>\s*(?:<strong>|<span\b[^>]*>|<b>)?\s*UPI ID:\s*(?:<\/strong>|<\/span>|<\/b>)?[\s\S]*?<\/p>/gi, '');
    compiled = compiled.replace(/<div\b[^>]*>\s*(?:<strong>|<span\b[^>]*>|<b>)?\s*UPI ID:\s*(?:<\/strong>|<\/span>|<\/b>)?[\s\S]*?<\/div>/gi, '');
  }
  if (!accTypeVal) {
    compiled = compiled.replace(/<div\b[^>]*class=["'][^"']*bank-type-row[^"']*["'][\s\S]*?<\/div>/gi, '');
  }
  if (!gpayVal || gpayVal === upiVal) {
    compiled = compiled.replace(/<div\b[^>]*class=["'][^"']*bank-gpay-row[^"']*["'][\s\S]*?<\/div>/gi, '');
  }

  // Remove orphaned QR wrapper whenever QR image src is blank
  compiled = compiled.replace(
    /<div\b[^>]*class=["'][^"']*bank-qr-col[^"']*["'][^>]*>(?:(?!<\/div>)[\s\S])*?<img\b[^>]*src=["']\s*["'][^>]*>(?:(?!<\/div>)[\s\S])*?<\/div>/gi,
    ''
  );
  compiled = compiled.replace(
    /<div\b[^>]*class=["'][^"']*bank-qr-col[^"']*["'][^>]*>(?:(?!<\/div>)[\s\S])*?SCAN TO PAY(?:(?!<\/div>)[\s\S])*?<\/div>/gi,
    (m) => m.replace(/<span\b[^>]*>SCAN TO PAY<\/span>/gi, '')
  );

  // 3c. Clean, modern totals presentation
  // A. Hide zero/empty Already Paid rows (Discount remains visible as part of the Total section)
  if (numPaid <= 0) {
    compiled = compiled.replace(/<div\b(?:(?!<\/?div\b)[\s\S])*?Already\s+Paid:?(?:(?!<\/?div\b)[\s\S])*?<\/div>/gi, '');
    compiled = compiled.replace(/<tr\b(?:(?!<\/?tr\b)[\s\S])*?Already\s+Paid:?(?:(?!<\/?tr\b)[\s\S])*?<\/tr>/gi, '');
  }

  const hasCalcRowCss = /\.calc-row\s*\{/i.test(`${String(css || '')}\n${compiled}`);

  // B. Normalize invoice Totals pane (.right-pane) cleanly (supporting both CSS-grid templates and RichDocumentEditor inline templates)
  const replaceRightPaneTotals = (html, buildInnerHtml) => {
    const openMatch = html.match(/<div\b[^>]*class=["'][^"']*\bright-pane\b[^"']*["'][^>]*>/i);
    if (!openMatch || openMatch.index === undefined) return { replaced: false, html };
    const startIdx = openMatch.index;
    const contentStart = startIdx + openMatch[0].length;
    const tagRegex = /<\/?div\b[^>]*>/gi;
    tagRegex.lastIndex = contentStart;
    let depth = 1;
    let m;
    while ((m = tagRegex.exec(html)) !== null) {
      if (m[0].startsWith('</')) {
        depth -= 1;
        if (depth === 0) {
          const origInner = html.slice(contentStart, m.index);
          const hadWords = /Amount\s+in\s+words/i.test(origInner);
          let openTag = openMatch[0];
          const isGridTemplate = /\.totals-bank-grid/i.test(html) && html.slice(Math.max(0, startIdx - 1200), startIdx).includes('totals-bank-grid');
          if (!isGridTemplate) {
            const styleMatch = openTag.match(/\bstyle=(["'])([\s\S]*?)\1/i);
            const hasExplicitWidth = styleMatch && /(?:^|;)\s*(?:width|flex)\s*:/i.test(styleMatch[2]);
            const rightPaneExtra = hasExplicitWidth
              ? 'margin-left: auto; text-align: left;'
              : 'flex: 0 0 320px; width: 320px; max-width: 100%; margin-left: auto; text-align: left; box-sizing: border-box;';
            if (styleMatch) {
              const cleaned = styleMatch[2]
                .replace(/\bmargin-left\s*:\s*[^;]+;?/gi, '')
                .replace(/\btext-align\s*:\s*[^;]+;?/gi, '')
                .trim();
              const sep = cleaned && !cleaned.endsWith(';') ? '; ' : (cleaned ? ' ' : '');
              openTag = openTag.replace(styleMatch[0], `style=${styleMatch[1]}${cleaned}${sep}${rightPaneExtra}${styleMatch[1]}`);
            } else {
              openTag = openTag.replace(/>$/, ` style="${rightPaneExtra}">`);
            }
          }
          const innerHtml = buildInnerHtml({ hadWords });
          const updated = `${html.slice(0, startIdx)}${openTag}\n      ${innerHtml}\n    ${html.slice(m.index)}`;
          return { replaced: true, html: updated };
        }
      } else {
        depth += 1;
      }
    }
    return { replaced: false, html };
  };

  const explicitCtxTotalsMode = String(ctx?.document?.totals_mode || ctx?.company?.totals_mode || '').toLowerCase();
  const htmlTotalsMode = /data-totals-mode=["']no-gst["']/i.test(compiled)
    || /data-totals-format=["']standard-discount["']/i.test(compiled)
    || /data-gst-mode=["']without-gst["']/i.test(compiled)
    ? 'no-gst'
    : (/data-totals-mode=["']inclusive["']/i.test(compiled) || /data-totals-format=["']inclusive-summary["']/i.test(compiled))
      ? 'inclusive'
      : '';
  const resolvedTotalsMode = explicitCtxTotalsMode || htmlTotalsMode;
  const hideGstInTotalsLayout = resolvedTotalsMode === 'no-gst';
  const useInclusiveTotalsLayout =
    !hideGstInTotalsLayout &&
    orgGstEnabled &&
    (resolvedTotalsMode === 'inclusive' || (resolvedTotalsMode !== 'exclusive' && hasTaxInclusiveLines));

  const buildRightPaneInnerHtml = ({ hadWords = false } = {}) => {
    const inlineRowStyle = hasCalcRowCss
      ? 'display: flex; justify-content: space-between; align-items: center; gap: 12px;'
      : 'display: flex; justify-content: space-between; align-items: center; gap: 16px; width: 100%; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569; box-sizing: border-box;';
    const inlineDiscountRowStyle = hasCalcRowCss
      ? 'display: flex; justify-content: space-between; align-items: center; gap: 12px;'
      : 'display: flex; justify-content: space-between; align-items: center; gap: 16px; width: 100%; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #16a34a; box-sizing: border-box;';
    const inlineFinalRowStyle = hasCalcRowCss
      ? 'display: flex; justify-content: space-between; align-items: center; gap: 12px;'
      : 'display: flex; justify-content: space-between; align-items: center; gap: 16px; width: 100%; padding: 10px 0 4px; border-top: 1.5px solid #0f172a; border-bottom: none; margin-top: 4px; font-size: 14px; font-weight: 700; color: #0f172a; box-sizing: border-box;';
    const valStyle = hasCalcRowCss
      ? 'text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;'
      : 'font-weight: 600; color: #1e293b; text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;';
    const discValStyle = hasCalcRowCss
      ? 'text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;'
      : 'font-weight: 600; color: #16a34a; text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;';
    const finalValStyle = hasCalcRowCss
      ? 'text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;'
      : 'font-size: 15px; font-weight: 700; color: #0f172a; text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;';

    const makeRow = (label, value, { cls = 'calc-row', isDiscount = false, boldLabel = false, boldVal = true, noColon = false } = {}) => {
      const rStyle = isDiscount ? inlineDiscountRowStyle : inlineRowStyle;
      const lStyle = isDiscount
        ? 'font-weight: 500; color: #16a34a;'
        : boldLabel
          ? 'font-weight: 500; color: #475569;'
          : 'color: #475569;';
      const vStyle = isDiscount
        ? discValStyle
        : boldVal
          ? valStyle
          : (hasCalcRowCss ? valStyle : 'font-weight: 500; color: #1e293b; text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;');
      const displayLabel = hasCalcRowCss || noColon ? label : (label.endsWith(':') ? label : `${label}:`);
      return `<div class="${cls}" style="${rStyle}"><span class="calc-label${boldLabel ? ' bold' : ''}" style="${lStyle}">${displayLabel}</span><span class="calc-value${boldVal ? ' bold' : ''}" style="${vStyle}">${value}</span></div>`;
    };

    const makeFinalRow = (label, value) => {
      const displayLabel = hasCalcRowCss ? label : (label.endsWith(':') ? label : `${label}:`);
      return `<div class="calc-row payable-row grand-total-row" style="${inlineFinalRowStyle}"><span class="total-label bold" style="${hasCalcRowCss ? '' : 'font-weight: 700; color: #0f172a;'}">${displayLabel}</span><span class="total-value bold" style="${finalValStyle}">${value}</span></div>`;
    };

    const rows = [];
    const discountValueStr = itemDiscountNum > 0 ? `- ₹${formattedItemDiscount}` : '₹0.00';
    const combinedDiscountValueStr = numDiscount > 0 ? `- ₹${formattedDiscount}` : '₹0.00';
    const extraDiscountValueStr = extraDiscNum > 0 ? `- ₹${formattedExtraDiscount}` : '₹0.00';

    if (hideGstInTotalsLayout) {
      const displayTotalAmt = (hasTaxInclusiveLines || numTax > 0) ? grossTotalInclGst : grossTotal;
      rows.push(makeRow('Total Amount', `₹${displayTotalAmt}`, { boldLabel: true, boldVal: true, noColon: true }));
      rows.push(makeRow('Discount', combinedDiscountValueStr, { cls: 'calc-row discount-row', isDiscount: true }));
      if (numRoundOff !== 0) {
        const roundStr = numRoundOff >= 0 ? `+ ₹${Math.abs(numRoundOff).toFixed(2)}` : `- ₹${Math.abs(numRoundOff).toFixed(2)}`;
        rows.push(makeRow('Round Off', roundStr, { boldVal: false }));
      }
      if (numPaid > 0) {
        rows.push(makeRow('Invoice Total', `₹${grandTotal}`, { boldLabel: true, boldVal: true }));
        rows.push(makeRow('Already Paid', `- ₹${amountPaid}`, { boldVal: true }));
        rows.push(makeFinalRow('Total / Balance Due', `₹${netAmount}`));
      } else {
        rows.push(makeFinalRow('Total', `₹${netAmount}`));
      }
    } else if (useInclusiveTotalsLayout) {
      rows.push(makeRow('Total Amount', `₹${grossTotalInclGst}`, { boldLabel: true, boldVal: true, noColon: true }));
      rows.push(makeRow('Discount', combinedDiscountValueStr, { cls: 'calc-row discount-row', isDiscount: true }));

      const groupRowStyle = 'display: flex; justify-content: space-between; align-items: center; gap: 16px; width: 100%; padding: 2.5px 0; font-size: 11.5px; color: #475569; box-sizing: border-box;';
      const groupValStyle = 'font-weight: 600; color: #1e293b; text-align: right; margin-left: auto; font-variant-numeric: tabular-nums; white-space: nowrap;';
      const makeGroupRow = (label, value) => {
        const displayLabel = label.endsWith(':') ? label : `${label}:`;
        return `<div style="${groupRowStyle}"><span style="color: #475569;">${displayLabel}</span><span style="${groupValStyle}">${value}</span></div>`;
      };
      const splitRows = [
        `<div style="font-size: 10px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; margin-bottom: 3px;">GST Breakup (Post-Discount)</div>`,
        makeGroupRow('Taxable Total', `₹${subtotal}`),
      ];
      if (numIgst > 0) {
        splitRows.push(makeGroupRow('IGST', `₹${igstTotal}`));
      } else {
        splitRows.push(makeGroupRow('CGST', `₹${cgstTotal}`));
        splitRows.push(makeGroupRow('SGST', `₹${sgstTotal}`));
      }
      rows.push(`<div class="gst-breakup-box" data-custom-bg="true" style="margin: 6px 0; padding: 6px 10px; border: 1px solid #e2e8f0; border-radius: 6px; background: rgba(248, 250, 252, 0.75); width: 100%; box-sizing: border-box;">\n        ${splitRows.join('\n        ')}\n      </div>`);
      if (numRoundOff !== 0) {
        const roundStr = numRoundOff >= 0 ? `+ ₹${Math.abs(numRoundOff).toFixed(2)}` : `- ₹${Math.abs(numRoundOff).toFixed(2)}`;
        rows.push(makeRow('Round Off', roundStr, { boldVal: false }));
      }
      if (numPaid > 0) {
        rows.push(makeRow('Invoice Total', `₹${grandTotal}`, { boldLabel: true, boldVal: true }));
        rows.push(makeRow('Already Paid', `- ₹${amountPaid}`, { boldVal: true }));
        rows.push(makeFinalRow('Total / Balance Due', `₹${netAmount}`));
      } else {
        rows.push(makeFinalRow('Total', `₹${netAmount}`));
      }
    } else {
      if (orgGstEnabled) {
        rows.push(makeRow('Grand Total', `₹${grossTotal}`, { boldLabel: true, boldVal: true }));
        rows.push(makeRow('Discount', discountValueStr, { cls: 'calc-row discount-row', isDiscount: true }));
        rows.push(makeRow('Taxable Total', `₹${subtotal}`, { boldLabel: true, boldVal: true }));
        rows.push(makeRow('Extra Discount', extraDiscountValueStr, { cls: 'calc-row extra-discount-row', isDiscount: extraDiscNum > 0 }));
        if (numIgst > 0) {
          rows.push(makeRow('IGST', `₹${igstTotal}`, { boldVal: true }));
        } else {
          rows.push(makeRow('CGST', `₹${cgstTotal}`, { boldVal: true }));
          rows.push(makeRow('SGST', `₹${sgstTotal}`, { boldVal: true }));
        }
      } else {
        rows.push(makeRow('Subtotal', `₹${grossTotal}`, { boldLabel: true, boldVal: true }));
        rows.push(makeRow('Discount', discountValueStr, { cls: 'calc-row discount-row', isDiscount: true }));
        rows.push(makeRow('Extra Discount', extraDiscountValueStr, { cls: 'calc-row extra-discount-row', isDiscount: extraDiscNum > 0 }));
      }
      if (numRoundOff !== 0) {
        const roundStr = numRoundOff >= 0 ? `+ ₹${Math.abs(numRoundOff).toFixed(2)}` : `- ₹${Math.abs(numRoundOff).toFixed(2)}`;
        rows.push(makeRow('Round Off', roundStr, { boldVal: false }));
      }
      if (numPaid > 0) {
        rows.push(makeRow('Already Paid', `- ₹${amountPaid}`, { boldVal: true }));
      }
      rows.push(makeFinalRow('Net Amount', `₹${netAmount}`));
    }

    if (hadWords && words) {
      rows.push(`<div style="font-size: 11px; color: #64748b; margin-top: 8px; line-height: 1.4; text-align: left;"><span style="font-weight: 600; color: #475569;">Amount in words:</span> ${escapeHtml(words)}</div>`);
    }
    return rows.join('\n      ');
  };

  const rightPaneApplied = replaceRightPaneTotals(compiled, buildRightPaneInnerHtml);
  compiled = rightPaneApplied.html;

  // C. Fallback Org-level GST & Already Paid presentation for custom templates without .right-pane
  if (!rightPaneApplied.replaced) {
    const gstRowLabelPattern = '(?:Central GST(?:\\s*\\(CGST\\))?|State GST(?:\\s*\\(SGST\\))?|Integrated GST(?:\\s*\\(IGST(?:\\s*100%)?\\))?|CGST(?:\\s*\\([^)]*\\))?|SGST(?:\\s*\\([^)]*\\))?|IGST(?:\\s*\\([^)]*\\))?|Taxes\\s*\\(GST\\)|Tax\\s*\\(GST\\)|Total\\s+(?:Output\\s+)?(?:GST|Tax)|Output\\s+GST|GST\\s+Tax|Tax\\s+Amount)';
    if (!orgGstEnabled || hideGstInTotalsLayout) {
      // Remove any nested .gst-breakup-box container safely using div nesting depth
      while (true) {
        const boxMatch = compiled.match(/<div\b[^>]*class=["'][^"']*\bgst-breakup-box\b[^"']*["'][^>]*>/i);
        if (!boxMatch || boxMatch.index === undefined) break;
        const boxStart = boxMatch.index;
        const boxTagRegex = /<\/?div\b[^>]*>/gi;
        boxTagRegex.lastIndex = boxStart + boxMatch[0].length;
        let depth = 1;
        let bm;
        let boxEnd = -1;
        while ((bm = boxTagRegex.exec(compiled)) !== null) {
          depth += bm[0].startsWith('</') ? -1 : 1;
          if (depth === 0) {
            boxEnd = bm.index + bm[0].length;
            break;
          }
        }
        if (boxEnd === -1) break;
        compiled = `${compiled.slice(0, boxStart)}${compiled.slice(boxEnd)}`;
      }
      compiled = compiled.replace(
        new RegExp(`<div\\b(?:(?!<\\/?div\\b)[\\s\\S])*?>\\s*(?:<(?:span|strong|b)\\b[^>]*>)?\\s*${gstRowLabelPattern}\\s*:?(?:<\\/(?:span|strong|b)>)?(?:(?!<\\/?div\\b)[\\s\\S])*?<\\/div>`, 'gi'),
        ''
      );
      compiled = compiled.replace(
        new RegExp(`<tr\\b(?:(?!<\\/?tr\\b)[\\s\\S])*?>\\s*<td\\b[^>]*>\\s*${gstRowLabelPattern}\\s*:?\\s*<\\/td>(?:(?!<\\/?tr\\b)[\\s\\S])*?<\\/tr>`, 'gi'),
        ''
      );
      compiled = compiled.replace(/Subtotal\s*\(Taxable\)/gi, 'Subtotal');
      if (/Grand\s+Total|Total\s+Amount|Subtotal/i.test(compiled)) {
        compiled = compiled.replace(
          /<div\b(?:(?!<\/?div\b)[\s\S])*?>\s*(?:<(?:span|strong|b)\b[^>]*>)?\s*Taxable\s+(?:Total|Amount|Value)\s*:?(?:<\/(?:span|strong|b)>)?(?:(?!<\/?div\b)[\s\S])*?<\/div>/gi,
          ''
        );
      }
      compiled = compiled.replace(/Taxable\s+(Subtotal|Amount|Value|Total)/gi, '$1');
    } else if (
      numTax > 0 &&
      !/\b(?:CGST|SGST|IGST)\b|Taxes\s*\(GST\)|Tax\s*\(GST\)|Output\s+GST/i.test(compiled)
    ) {
      const usesCalcRow = /class=["'][^"']*calc-row[^"']*["']/i.test(compiled);
      const makeTaxRow = (label, val) => (
        usesCalcRow
          ? `<div class="calc-row"><span>${label}</span><span>₹${val}</span></div>`
          : `<div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>${label}:</span><span style="font-weight: 600; color: #1e293b;">₹${val}</span></div>`
      );
      const gstRowsHtml = numIgst > 0
        ? makeTaxRow('IGST', igstTotal)
        : (numCgst > 0 || numSgst > 0)
          ? `${makeTaxRow('CGST', cgstTotal)}\n${makeTaxRow('SGST', sgstTotal)}`
          : makeTaxRow('Taxes (GST)', taxTotal);

      const netTotalDivRegex = /(<div\b[^>]*>\s*(?:<(?:span|strong|b)\b[^>]*>)?\s*(?:Net Amount|Net total|Grand Total|Amount Payable|Total Amount)\s*:?\s*(?:<\/(?:span|strong|b)>)?)/i;
      if (netTotalDivRegex.test(compiled)) {
        compiled = compiled.replace(netTotalDivRegex, `${gstRowsHtml}\n$1`);
      } else {
        const trGstRows = numIgst > 0
          ? `<tr><td colspan="2" style="text-align:right;">IGST:</td><td style="text-align:right;">₹${igstTotal}</td></tr>`
          : (numCgst > 0 || numSgst > 0)
            ? `<tr><td colspan="2" style="text-align:right;">CGST:</td><td style="text-align:right;">₹${cgstTotal}</td></tr><tr><td colspan="2" style="text-align:right;">SGST:</td><td style="text-align:right;">₹${sgstTotal}</td></tr>`
            : `<tr><td colspan="2" style="text-align:right;">Taxes (GST):</td><td style="text-align:right;">₹${taxTotal}</td></tr>`;
        compiled = compiled.replace(
          /(<tr\b[^>]*>(?:(?!<\/tr>)[\s\S])*?(?:Net Amount|Net total|Grand Total|Amount Payable|Total Amount)\s*:?)/i,
          `${trGstRows}\n$1`
        );
      }
    }

    if (numPaid > 0 && !/Already\s+Paid/i.test(compiled)) {
      const paidDivRow = `<div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>Already Paid:</span><span style="font-weight: 600; color: #1e293b;">- ₹${amountPaid}</span></div>`;
      const netTotalDivRegex = /(<div\b[^>]*>\s*(?:<(?:span|strong|b)\b[^>]*>)?\s*(?:Net Amount|Net total|Amount Payable|Total Amount)\s*:?\s*(?:<\/(?:span|strong|b)>)?)/i;
      if (netTotalDivRegex.test(compiled)) {
        compiled = compiled.replace(netTotalDivRegex, `${paidDivRow}\n$1`);
      } else {
        compiled = compiled.replace(
          /(<tr\b[^>]*>(?:(?!<\/tr>)[\s\S])*?(?:Net Amount|Net total|Amount Payable|Total Amount)\s*:?)/i,
          `<tr><td colspan="2" style="text-align:right;">Already Paid:</td><td style="text-align:right;">- ₹${amountPaid}</td></tr>\n$1`
        );
      }
    }
  }

  // C. Replace clumsy dashed borders with sleek, subtle solid dividers
  compiled = compiled.replace(/border-bottom:\s*1px\s+dashed\s+(?:#cbd5e1|rgb\(203,\s*213,\s*225\))/gi, 'border-bottom: 1px solid #f1f5f9');

  // D. Normalize Net Total border: clean dark top line, remove double railroad bottom border
  compiled = compiled.replace(/border-top:\s*2px\s+solid\s+[^;]+;\s*border-bottom:\s*2px\s+solid\s+[^;]+/gi, 'border-top: 1.5px solid #0f172a; border-bottom: none');

  // E. Modern Amount in words typography
  compiled = compiled.replace(
    /<p\b[^>]*><em>Amount in words:\s*([\s\S]*?)<\/em><\/p>/gi,
    '<div style="font-size: 11px; color: #64748b; margin-top: 8px; line-height: 1.4;"><span style="font-weight: 600; color: #475569;">Amount in words:</span> $1</div>'
  );

  // F. Ensure clean spacing after Invoice #: label
  compiled = compiled.replace(/(Invoice\s*#:\s*)(?=[A-Z0-9])/gi, 'Invoice #: ');

  // G. Apply robust document layout sanitization so tables stay 100%, columns wrap cleanly, and logos stay bounded
  compiled = sanitizeDocumentHtml(compiled);

  // 4. Wrap in standard printable HTML envelope
  const fullDocument = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Document Printout</title>
  <style>
    @page {
      size: auto;
    }
    *, *:before, *:after { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    [data-component-padding] { box-sizing: border-box !important; }
    ${css || ''}
  </style>
</head>
<body>
  ${compiled}
</body>
</html>`;

  return fullDocument;
}

function formatServerPercentDimension(val, defaultVal = '60%') {
  if (val === undefined || val === null || val === '') return defaultVal;
  const s = String(val).trim();
  if (s.toLowerCase() === 'auto') return 'auto';
  if (s.endsWith('%')) {
    const num = parseFloat(s);
    if (!isNaN(num)) return `${Math.max(1, Math.min(100, Math.round(num)))}%`;
    return s;
  }
  const num = parseFloat(s);
  if (!isNaN(num)) return `${Math.max(1, Math.min(100, Math.round(num)))}%`;
  return defaultVal;
}

/**
 * Generates high-fidelity watermark HTML (Image or Text, with custom styles and placements)
 * for server-side PDF exports and document compilation.
 * Always placed behind document content with transparent opacity.
 */
export function generateServerWatermarkHtml(branding = {}) {
  if (!branding || !branding.showWatermark) return '';
  const type = branding.watermarkType === 'image' ? 'image' : 'text';
  const rawOpacity = branding.watermarkOpacity !== undefined ? Number(branding.watermarkOpacity) : 18;
  const opacity = Math.max(0, Math.min(100, isNaN(rawOpacity) ? 18 : rawOpacity)) / 100;
  const rotation = Number(branding.watermarkRotation !== undefined ? branding.watermarkRotation : -35);
  const posNorm = String(branding.watermarkPosition || 'mid').toLowerCase().trim();
  const zIndex = 15; // Floating transparent watermark overlay with mix-blend-mode multiply

  let topVal = '50%';
  if (posNorm === '10%' || posNorm === '10' || posNorm === 'top-10') {
    topVal = '10%';
  } else if (posNorm === '20%' || posNorm === '20' || posNorm === 'top-20' || posNorm === 'top-center' || posNorm === 'top') {
    topVal = '20%';
  } else if (posNorm === '30%' || posNorm === '30' || posNorm === 'top-30') {
    topVal = '30%';
  } else if (/^\d{1,2}%$/.test(posNorm)) {
    topVal = posNorm;
  } else if (posNorm === 'mid' || posNorm === 'center' || posNorm === '50%') {
    topVal = '50%';
  }

  const posCss = `top: ${topVal}; left: 50%; transform: translate(-50%, -50%) rotate(${rotation}deg); transform-origin: center center;`;

  const widthVal = formatServerPercentDimension(type === 'image' ? (branding.watermarkImageWidth || branding.watermarkWidth) : branding.watermarkWidth, '60%');
  const rawHeight = type === 'image' ? (branding.watermarkImageHeight || branding.watermarkHeight) : branding.watermarkHeight;
  const heightVal = rawHeight && String(rawHeight).toLowerCase() !== 'auto' ? formatServerPercentDimension(rawHeight, 'auto') : 'auto';

  if (type === 'image' && branding.watermarkImageUrl) {
    const grayFilter = branding.watermarkGrayscale ? 'filter: grayscale(100%);' : '';
    return `<div class="watermark-overlay" data-watermark="image" style="position: absolute; pointer-events: none; z-index: ${zIndex}; opacity: ${opacity}; mix-blend-mode: multiply; ${posCss} width: ${widthVal}; height: ${heightVal}; display: flex; align-items: center; justify-content: center; user-select: none;"><img src="${branding.watermarkImageUrl}" style="width: 100%; height: 100%; max-width: 100%; object-fit: contain; display: block; mix-blend-mode: multiply; ${grayFilter}" /></div>`;
  }

  const text = String(branding.watermarkText || 'ORIGINAL');
  const displayText = branding.watermarkUppercase !== false ? text.toUpperCase() : text;
  const color = branding.watermarkColor || '#64748b';
  const font = branding.watermarkFontFamily || 'monospace';
  const weight = branding.watermarkFontWeight || '900';
  const spacing = branding.watermarkLetterSpacing || '8px';
  const safeText = displayText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const aspectStyle = heightVal === 'auto' ? 'aspect-ratio: 1000 / 260;' : '';

  return `<div class="watermark-overlay" data-watermark="text" style="position: absolute; pointer-events: none; z-index: ${zIndex}; opacity: ${opacity}; mix-blend-mode: multiply; ${posCss} width: ${widthVal}; height: ${heightVal}; ${aspectStyle} display: flex; align-items: center; justify-content: center; user-select: none;">
    <svg viewBox="0 0 1000 260" style="width: 100%; height: 100%; overflow: visible;" xmlns="http://www.w3.org/2000/svg">
      <text x="500" y="140" text-anchor="middle" dominant-baseline="middle" fill="${color}" font-family="${font}" font-weight="${weight}" letter-spacing="${spacing}" font-size="140">${safeText}</text>
    </svg>
  </div>`;
}

const PUBLIC_MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

let cachedChromePath;

/**
 * Locates an available Chrome / Chromium binary for high-fidelity HTML-to-PDF rendering.
 */
export function findChromiumExecutable() {
  if (cachedChromePath !== undefined) return cachedChromePath;
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        cachedChromePath = p;
        return cachedChromePath;
      }
    } catch (_) { }
  }
  cachedChromePath = null;
  return null;
}

/**
 * Resolves local public assets (/ak-millet-snacks-logo.png) and DB-backed template image assets
 * (/api/v1/templates/images/:id) into inline base64 data URIs so offline headless rendering
 * has 100% self-contained images without broken links or auth failures.
 */
export async function inlineHtmlAssetsForPdf(html, db = null) {
  let out = String(html || '');
  const assetCache = new Map();

  // 1. Resolve /api/v1/templates/images/:id references from database if db is provided
  const dbAssetRegex = /\/api\/v1\/templates\/images\/([a-zA-Z0-9_.-]+)/g;
  const dbAssetIds = [...new Set([...out.matchAll(dbAssetRegex)].map((m) => m[1]))];
  if (db && dbAssetIds.length > 0) {
    try {
      const res = await db.query(
        `SELECT id, mime_type, image_data FROM template_image_assets WHERE id = ANY($1)`,
        [dbAssetIds]
      );
      for (const row of res.rows || []) {
        if (!row?.image_data) continue;
        let dataUri = null;
        if (isAllowedR2PublicUrl(row.image_data)) {
          dataUri = await fetchR2AssetAsDataUri(row.image_data);
        } else if (!/^https?:\/\//i.test(String(row.image_data))) {
          dataUri = String(row.image_data).startsWith('data:')
            ? row.image_data
            : `data:${row.mime_type || 'image/png'};base64,${row.image_data}`;
        }
        if (dataUri) {
          assetCache.set(`/api/v1/templates/images/${row.id}`, dataUri);
        }
      }
    } catch (_) { }
  }

  // 1b. Resolve direct /api/v1/templates/r2/* proxy references
  const r2ProxyRegex = /\/api\/v1\/templates\/r2\/([a-zA-Z0-9_%./-]+)/g;
  const r2Keys = [...new Set([...out.matchAll(r2ProxyRegex)].map((m) => m[1]))];
  for (const rawKey of r2Keys) {
    try {
      const decodedKey = decodeURIComponent(rawKey);
      const obj = await getObjectFromR2(decodedKey);
      if (obj?.buffer) {
        assetCache.set(`/api/v1/templates/r2/${rawKey}`, `data:${obj.contentType || 'image/png'};base64,${obj.buffer.toString('base64')}`);
      }
    } catch (_) { }
  }

  // 1c. Resolve direct R2_PUBLIC_URL HTTPS image references cleanly
  const httpAssetRegex = /(https?:\/\/[^"')\s>]+)/gi;
  const candidateUrls = [...new Set([...out.matchAll(httpAssetRegex)].map((m) => m[1]))].filter((u) =>
    isAllowedR2PublicUrl(u)
  );
  if (candidateUrls.length > 0) {
    const fetchedPairs = await Promise.all(
      candidateUrls.map(async (u) => [u, await fetchR2AssetAsDataUri(u)])
    );
    for (const [u, uri] of fetchedPairs) {
      if (uri) assetCache.set(u, uri);
    }
  }

  for (const [assetUrl, dataUri] of assetCache.entries()) {
    out = out.split(assetUrl).join(dataUri);
  }

  // 2. Resolve static files inside public/ or dist/ (works locally and in serverless bundles)
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const staticAssetDirs = [
    path.resolve(process.cwd(), 'public'),
    path.resolve(process.cwd(), 'dist'),
    path.resolve(moduleDir, '../../public'),
    path.resolve(moduleDir, '../../dist'),
  ];
  const publicUrlRegex = /(src=|url\()\s*(["']?)(\/(?!api\/|\/)[^"')\s>]+)\2/gi;
  const publicReplacements = new Map();

  for (const m of out.matchAll(publicUrlRegex)) {
    const relUrl = m[3];
    if (publicReplacements.has(relUrl)) continue;
    try {
      const cleanRel = relUrl.split('?')[0].split('#')[0].replace(/^\/+/, '');
      for (const dir of staticAssetDirs) {
        const absPath = path.resolve(dir, cleanRel);
        if (absPath.startsWith(dir + path.sep) && fs.existsSync(absPath)) {
          const ext = path.extname(absPath).toLowerCase();
          const mime = PUBLIC_MIME_MAP[ext] || 'image/png';
          const fileBuf = fs.readFileSync(absPath);
          publicReplacements.set(relUrl, `data:${mime};base64,${fileBuf.toString('base64')}`);
          break;
        }
      }
    } catch (_) { }
  }

  for (const [relUrl, dataUri] of publicReplacements.entries()) {
    out = out.split(relUrl).join(dataUri);
  }

  return out;
}

/**
 * Sanitizes and normalizes document HTML layout markup:
 * 1. Resets fixed desktop table widths (e.g. 1266px) to 100% fixed layout so right page margins are never clipped.
 * 2. Enforces overflow containment on table cells (td, th) so columns never bleed across borders.
 * 3. Removes stray empty toolbar font spans.
 * 4. Sizes and clamps image-text blocks (logo 54x54, text wrapping cleanly with word-break).
 */
function findMatchingDiv(html, startIndex) {
  let depth = 0;
  let i = startIndex;
  const len = html.length;
  while (i < len) {
    if (html.startsWith('<div', i)) {
      depth++;
      i += 4;
    } else if (html.startsWith('</div>', i)) {
      depth--;
      if (depth === 0) {
        return i + 6;
      }
      i += 6;
    } else {
      i++;
    }
  }
  return -1;
}

/**
 * Sanitizes and normalizes document HTML layout markup:
 * 1. Resets fixed desktop table widths (e.g. 1266px) to 100% fixed layout so right page margins are never clipped.
 * 2. Enforces overflow containment on table cells (td, th) so columns never bleed across borders.
 * 3. Removes stray empty toolbar font spans.
 * 4. Sizes and clamps image-text blocks (logo 54x54, text wrapping cleanly with word-break).
 */
export function sanitizeDocumentHtml(rawHtml) {
  let s = String(rawHtml || '');

  // 0. Strip dangerous XSS tags, inline event handlers, and javascript:/vbscript:/data:text/html URIs
  s = s
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<(iframe|object|embed|applet|base|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?:iframe|object|embed|applet|base|meta)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction|xlink:href)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)[\s\S]*?\2/gi, '$1=$2#$2');

  // 1. Sanitize all table elements: force 100% width, table-layout fixed, max-width 100%
  // Preserving borders, backgrounds, margins, padding, and border-radius.
  // Tables with border-radius or explicit separate collapse KEEP border-collapse: separate; border-spacing: 0;
  // so rounded corners and outer table borders are never stripped by Chromium collapse algorithms.
  s = s.replace(/<table\b([^>]*)>/gi, (match, attrs) => {
    const styleMatch = attrs.match(/(?:^|\s)style\s*=\s*(["\x27])([\s\S]*?)\1/i);
    const originalStyle = styleMatch ? styleMatch[2] : '';
    const cleanAttrs = attrs.replace(/(?:^|\s)style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();

    const isSeparateOrRounded = /border-collapse\s*:\s*separate/i.test(originalStyle) || /(?:^|;)\s*border-radius\s*:\s*[1-9]/i.test(originalStyle) || /data-border-radius\s*=\s*["']?[1-9]/i.test(attrs);
    const collapseRule = isSeparateOrRounded ? 'border-collapse: separate; border-spacing: 0;' : 'border-collapse: collapse;';

    let cleanedStyle = originalStyle
      .replace(/(?:^|;)\s*width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*max-width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*table-layout\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*box-sizing\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*border-collapse\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*border-spacing\s*:\s*[^;]+/gi, '');

    if (!/data-custom-bg=["']true["']/i.test(attrs)) {
      cleanedStyle = cleanedStyle.replace(/(?:^|;)\s*background(?:-color)?\s*:\s*(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\)|#f8fafc|rgb\(250,\s*250,\s*250\))\s*(?:!important)?/gi, '; background-color: transparent');
    }

    cleanedStyle = cleanedStyle.trim().replace(/^;+|;+$/g, '');

    if (cleanedStyle) cleanedStyle += '; ';

    const combinedStyle = `width: 100%; max-width: 100%; table-layout: fixed; box-sizing: border-box; ${collapseRule} ${cleanedStyle}`.trim();
    return `<table ${cleanAttrs} style="${combinedStyle}">`;
  });

  // 2. Sanitize td/th cells: ensure overflow: visible (to prevent clipping cell borders) and word-break: break-word
  s = s.replace(/<(td|th)\b([^>]*)>/gi, (match, tag, attrs) => {
    let cleanAttrs = attrs;
    const isCustomBg = /data-custom-bg=["']true["']/i.test(attrs) || /data-alt-row=["']true["']/i.test(attrs);
    if (/(?:^|\s)style\s*=\s*(["\x27])/i.test(cleanAttrs)) {
      cleanAttrs = cleanAttrs.replace(/(?:^|\s)style\s*=\s*(["\x27])([\s\S]*?)\1/i, (m, q, styleBody) => {
        let cleaned = styleBody
          .replace(/overflow\s*:\s*hidden;?/gi, '')
          .replace(/word-break\s*:\s*[^;]+;?/gi, '')
          .replace(/overflow-wrap\s*:\s*[^;]+;?/gi, '');
        if (!isCustomBg) {
          cleaned = cleaned.replace(/(?:^|;)\s*background(?:-color)?\s*:\s*(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\))\s*(?:!important)?/gi, '; background-color: transparent');
        }
        cleaned = cleaned.trim();
        const sep = cleaned && !cleaned.endsWith(';') ? '; ' : (cleaned ? ' ' : '');
        return ` style=${q}${cleaned}${sep}overflow: visible; word-break: break-word; overflow-wrap: break-word; box-sizing: border-box; vertical-align: top;${q}`;
      });
    } else {
      cleanAttrs += ' style="overflow: visible; word-break: break-word; overflow-wrap: break-word; box-sizing: border-box; vertical-align: top;"';
    }
    cleanAttrs = cleanAttrs.trim();
    return `<${tag} ${cleanAttrs}>`;
  });

  // 2b. Sanitize tr rows: ensure transparent background unless marked with data-custom-bg="true" or data-alt-row="true"
  s = s.replace(/<tr\b([^>]*)>/gi, (match, attrs) => {
    if (/data-custom-bg=["']true["']/i.test(attrs) || /data-alt-row=["']true["']/i.test(attrs)) return match;
    let cleanAttrs = attrs;
    if (/(?:^|\s)style\s*=\s*(["\x27])/i.test(cleanAttrs)) {
      cleanAttrs = cleanAttrs.replace(/(?:^|\s)style\s*=\s*(["\x27])([\s\S]*?)\1/i, (_m, q, styleBody) => {
        const cleaned = styleBody
          .replace(/(?:^|;)\s*background(?:-color)?\s*:\s*(?:#ffffff|#fff|white|rgb\(255,\s*255,\s*255\))\s*(?:!important)?/gi, '; background-color: transparent')
          .trim();
        return ` style=${q}${cleaned}${q}`;
      });
      return `<tr ${cleanAttrs.trim()}>`;
    }
    return match;
  });

  // 3. Remove stray empty spans (from font toolbar changes)
  s = s.replace(/<span\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/span>/gi, '');

  // 4. Transform [data-block="image-text"] blocks with structural div boundary isolation
  const marker = 'data-block="image-text"';
  let result = '';
  let curr = 0;

  while (curr < s.length) {
    const idx = s.indexOf(marker, curr);
    if (idx === -1) {
      result += s.slice(curr);
      break;
    }

    const blockStart = s.lastIndexOf('<div', idx);
    if (blockStart === -1) {
      result += s.slice(curr, idx + marker.length);
      curr = idx + marker.length;
      continue;
    }

    result += s.slice(curr, blockStart);

    const blockEnd = findMatchingDiv(s, blockStart);
    if (blockEnd === -1) {
      result += s.slice(blockStart);
      break;
    }

    const blockHtml = s.slice(blockStart, blockEnd);
    const tagEnd = blockHtml.indexOf('>');
    let openTag = blockHtml.slice(0, tagEnd + 1);
    const innerHtml = blockHtml.slice(tagEnd + 1, blockHtml.length - 6);

    const styleMatch = openTag.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
    const originalStyle = styleMatch ? styleMatch[2] : '';
    const padAttrMatch = openTag.match(/data-component-padding\s*=\s*(["\x27])([\s\S]*?)\1/i);
    const attrPad = padAttrMatch ? padAttrMatch[2].trim() : '';

    // Extract any existing padding rules from originalStyle
    let padTop = '';
    let padRight = '';
    let padBottom = '';
    let padLeft = '';
    let padGeneral = '';

    const ptMatch = originalStyle.match(/(?:^|;)\s*padding-top\s*:\s*([^;!]+)/i);
    const prMatch = originalStyle.match(/(?:^|;)\s*padding-right\s*:\s*([^;!]+)/i);
    const pbMatch = originalStyle.match(/(?:^|;)\s*padding-bottom\s*:\s*([^;!]+)/i);
    const plMatch = originalStyle.match(/(?:^|;)\s*padding-left\s*:\s*([^;!]+)/i);
    const padMatch = originalStyle.match(/(?:^|;)\s*padding\s*:\s*([^;!]+)/i);

    if (ptMatch) padTop = ptMatch[1].trim();
    if (prMatch) padRight = prMatch[1].trim();
    if (pbMatch) padBottom = pbMatch[1].trim();
    if (plMatch) padLeft = plMatch[1].trim();
    if (padMatch) padGeneral = padMatch[1].trim();

    // If data-component-padding is provided, it takes authoritative priority
    if (attrPad) {
      const parts = attrPad.split(/\s+/).filter(Boolean);
      if (parts.length === 4) {
        padTop = parts[0];
        padRight = parts[1];
        padBottom = parts[2];
        padLeft = parts[3];
        padGeneral = '';
      } else if (parts.length === 2) {
        padTop = parts[0];
        padRight = parts[1];
        padBottom = parts[0];
        padLeft = parts[1];
        padGeneral = '';
      } else if (parts.length === 1) {
        padGeneral = parts[0];
        padTop = '';
        padRight = '';
        padBottom = '';
        padLeft = '';
      }
    }

    let paddingCss = '';
    if (padTop || padRight || padBottom || padLeft) {
      paddingCss = `padding-top: ${padTop || '0px'} !important; padding-right: ${padRight || '0px'} !important; padding-bottom: ${padBottom || '0px'} !important; padding-left: ${padLeft || '0px'} !important; `;
    } else if (padGeneral) {
      paddingCss = `padding: ${padGeneral} !important; `;
    }

    // Preserve custom styles (background, margin, border, border-radius)
    let preservedStyle = originalStyle
      .replace(/(?:^|;)\s*display\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*flex-direction\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*align-items\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*gap\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*max-width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*min-width\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*box-sizing\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*overflow\s*:\s*[^;]+/gi, '')
      .replace(/(?:^|;)\s*padding(?:-top|-right|-bottom|-left)?\s*:\s*[^;]+/gi, '')
      .trim();
    if (preservedStyle && !preservedStyle.endsWith(';')) preservedStyle += '; ';
    else if (preservedStyle) preservedStyle += ' ';

    let cleanOpen = openTag.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
    if (cleanOpen.endsWith('>')) cleanOpen = cleanOpen.slice(0, -1).trim();
    cleanOpen += ` style="display: flex; flex-direction: row; align-items: flex-start; gap: 10px; width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box !important; overflow: hidden; ${paddingCss}${preservedStyle}">`;

    let cleanInner = innerHtml.replace(/<span\b[^>]*>(?:\s|&nbsp;|<br\s*\/?>)*<\/span>/gi, '');

    // Image container div: match first child div that contains img, preserve custom width/flex or fallback to 54px
    const isCustomResizedBlock = /data-custom-resized\s*=\s*["']true["']/i.test(openTag) || /data-custom-width\s*=/i.test(innerHtml);
    let resolvedImageWidth = '54px';
    cleanInner = cleanInner.replace(/(<div\b)([^>]*)(>[\s\S]*?<img\b)/i, (m2, divStart, attrs, divEnd) => {
      const styleM = attrs.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
      const origStyle = styleM ? styleM[2] : '';
      const wMatch = origStyle.match(/(?:^|;)\s*width\s*:\s*([^;!]+)/i);
      const flexMatch = origStyle.match(/(?:^|;)\s*flex\s*:\s*([^;!]+)/i);

      let colWidth = '54px';
      let colFlex = '0 0 54px';
      if (wMatch && wMatch[1].trim() !== 'auto') {
        colWidth = wMatch[1].trim();
        colFlex = flexMatch ? flexMatch[1].trim() : `0 0 ${colWidth}`;
      } else if (flexMatch) {
        colFlex = flexMatch[1].trim();
        const fParts = colFlex.split(/\s+/);
        if (fParts[2] && fParts[2] !== '0%' && fParts[2] !== 'auto') {
          colWidth = fParts[2];
        }
      }
      resolvedImageWidth = colWidth;

      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      return `${divStart} ${cleanAttrs} data-image-col="true" style="flex: ${colFlex}; width: ${colWidth}; max-width: ${colWidth}; min-width: 0; height: auto; max-height: none; box-sizing: border-box; overflow: hidden; align-self: flex-start;"${divEnd}`;
    });

    // Image tag: preserve user-resized dimensions when set, otherwise clamp safely within column
    cleanInner = cleanInner.replace(/(<img\b)([^>]*)(>)/i, (m2, imgStart, attrs, imgEnd) => {
      const imgStyleM = attrs.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
      const origImgStyle = imgStyleM ? imgStyleM[2] : '';
      const imgW = origImgStyle.match(/(?:^|;)\s*width\s*:\s*([^;!]+)/i)?.[1]?.trim();
      const imgH = origImgStyle.match(/(?:^|;)\s*height\s*:\s*([^;!]+)/i)?.[1]?.trim();
      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      if (isCustomResizedBlock || (imgW && imgW !== 'auto')) {
        return `${imgStart} ${cleanAttrs} style="max-width: 100%; max-height: none; width: ${imgW || '100%'}; height: ${imgH || 'auto'}; object-fit: contain; display: block; margin: 0; float: none;"${imgEnd}`;
      }
      return `${imgStart} ${cleanAttrs} style="max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block; margin: 0; float: none;"${imgEnd}`;
    });

    // Text container div: match the sibling div following the image column, clean old style
    cleanInner = cleanInner.replace(/(<\/div>\s*<\/div>\s*<div\b)([^>]*)(>)/i, (m2, divStart, attrs, divEnd) => {
      let cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/gi, '').trim();
      const textMaxW = isCustomResizedBlock ? `calc(100% - ${resolvedImageWidth} - 12px)` : '100%';
      return `${divStart} ${cleanAttrs} data-text-col="true" style="flex: 1 1 0%; min-width: 0; width: auto; max-width: ${textMaxW}; word-break: break-word; overflow-wrap: break-word; overflow: hidden; box-sizing: border-box;"${divEnd}`;
    });

    // Strip display: inline !important inside text container so text wraps cleanly within column
    cleanInner = cleanInner.replace(/display:\s*inline\s*!important/gi, 'display: inline; word-break: break-word; overflow-wrap: break-word; white-space: normal;');

    result += `${cleanOpen}${cleanInner}</div>`;
    curr = blockEnd;
  }

  s = result;

  // 5. Enforce component-level padding for all elements carrying data-component-padding attribute
  s = s.replace(/<([a-zA-Z0-9_-]+)\b([^>]*data-component-padding\s*=\s*(["\x27])([\s\S]*?)\3[^>]*)>/gi, (match, tag, attrs, _q, padVal) => {
    const rawPad = String(padVal || '').trim();
    if (!rawPad) return match;

    const parts = rawPad.split(/\s+/).filter(Boolean);
    let padStyles = '';
    if (parts.length === 4) {
      padStyles = `padding-top: ${parts[0]} !important; padding-right: ${parts[1]} !important; padding-bottom: ${parts[2]} !important; padding-left: ${parts[3]} !important;`;
    } else if (parts.length === 2) {
      padStyles = `padding-top: ${parts[0]} !important; padding-right: ${parts[1]} !important; padding-bottom: ${parts[0]} !important; padding-left: ${parts[1]} !important;`;
    } else if (parts.length === 1) {
      padStyles = `padding: ${parts[0]} !important;`;
    } else {
      padStyles = `padding: ${rawPad} !important;`;
    }

    const styleMatch = attrs.match(/style\s*=\s*(["\x27])([\s\S]*?)\1/i);
    if (styleMatch) {
      let existingStyle = styleMatch[2]
        .replace(/(?:^|;)\s*padding(?:-top|-right|-bottom|-left)?\s*:\s*[^;]+/gi, '')
        .replace(/(?:^|;)\s*box-sizing\s*:\s*[^;]+/gi, '')
        .trim();
      if (existingStyle && !existingStyle.endsWith(';')) existingStyle += ';';
      const newStyle = `style="${existingStyle ? existingStyle + ' ' : ''}${padStyles} box-sizing: border-box !important;"`;
      const cleanAttrs = attrs.replace(/style\s*=\s*(["\x27])[\s\S]*?\1/i, newStyle);
      return `<${tag} ${cleanAttrs}>`;
    } else {
      return `<${tag} ${attrs} style="${padStyles} box-sizing: border-box !important;">`;
    }
  });

  // Ensure inner elements in company text wrap properly everywhere
  s = s.replace(/display:\s*inline\s*!important/gi, 'display: inline; word-break: break-word; overflow-wrap: break-word; white-space: normal;');

  return s;
}

/**
 * Normalizes HTML markup and print @page geometry so headless PDF export matches Print Preview.
 */
export function prepareHtmlForPdf(renderedHtml, options = {}) {
  const { pageSize = 'A4', orientation = 'PORTRAIT' } = options;
  let raw = sanitizeDocumentHtml(String(renderedHtml || ''));
  const sizeUpper = String(pageSize || 'A4').toUpperCase();
  const orientCss = String(orientation || 'PORTRAIT').toLowerCase() === 'landscape' ? 'landscape' : 'portrait';
  const isThermal = sizeUpper.includes('THERMAL');
  const isSwipeSheet = /swipe-invoice-sheet/i.test(raw);

  let cssPageSize = `A4 ${orientCss}`;
  if (sizeUpper === 'A5') cssPageSize = `A5 ${orientCss}`;
  else if (sizeUpper === 'LETTER') cssPageSize = `Letter ${orientCss}`;
  else if (sizeUpper === 'THERMAL_58MM') cssPageSize = '58mm 200mm';
  else if (sizeUpper === 'THERMAL_80MM') cssPageSize = '80mm 297mm';

  // Honor explicit custom margin if template CSS configured --document-margin or custom @page margin
  let pageMarginCss = isThermal ? '3mm' : isSwipeSheet ? '0' : '24px';
  const docMarginMatch = raw.match(/--document-margin\s*:\s*([^;}\s]+)/i);
  const pageMarginMatch = raw.match(/@page\s*\{[^}]*?margin\s*:\s*([^;}]+)[;}]/i);
  if (docMarginMatch) {
    const val = docMarginMatch[1].trim();
    if (val !== '0' && val !== '0px' && val !== '0mm') {
      pageMarginCss = val;
    }
  } else if (pageMarginMatch) {
    const val = pageMarginMatch[1].trim();
    if (val !== '0' && val !== '0px' && val !== '0mm') {
      pageMarginCss = val;
    }
  }

  // Normalize legacy .td-item font-weight: 600 so unbolded product names stay normal
  raw = raw.replace(/\.td-item\s*\{([^}]*?)font-weight:\s*600;?/gi, '.td-item {$1font-weight: inherit;');

  // Clean up empty spans (inserted by toolbar font changes) that can disrupt CSS layout
  raw = raw.replace(/<span\b[^>]*>\s*<\/span>/gi, '');

  const embeddedFontsStyle = buildEmbeddedTemplateFontCss(raw);

  const pdfPrintCss = `
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Caladea:wght@400;700&family=Carlito:wght@400;700&family=EB+Garamond:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&family=Lato:wght@400;700&family=Libre+Baskerville:wght@400;700&family=Lora:wght@400;500;600;700&family=Manrope:wght@400;500;600;700&family=Merriweather:wght@400;700&family=Montserrat:wght@400;500;600;700&family=Noto+Sans:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&family=Playfair+Display:wght@400;600;700&family=Poppins:wght@400;500;600;700&family=Raleway:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;700&family=Roboto:wght@400;500;700&family=Source+Sans+3:wght@400;500;600;700&display=swap" rel="stylesheet">
    ${embeddedFontsStyle}
    <style id="antigravity-pdf-print-override">
      @page {
        size: ${cssPageSize} !important;
        margin: 0 !important;
      }
      *, *::before, *::after {
        box-sizing: border-box !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        width: 100% !important;
        max-width: 100% !important;
        overflow-x: hidden !important;
      }
      body {
        position: relative !important;
        margin: 0 auto !important;
        padding: ${pageMarginCss} !important;
        background: #ffffff !important;
        width: 100% !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        overflow-x: hidden !important;
      }
      ${isSwipeSheet ? `
      .swipe-invoice-sheet {
        width: 100% !important;
        max-width: 100% !important;
        min-height: 0 !important;
        height: auto !important;
        max-height: 100% !important;
        margin: 0 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: flex-start !important;
        page-break-after: avoid !important;
        break-after: avoid !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .swipe-invoice-sheet .footer-sign-row {
        margin-top: auto !important;
      }
      ` : ''}
      p:not([style*="margin"]),
      h1:not([style*="margin"]),
      h2:not([style*="margin"]),
      h3:not([style*="margin"]),
      h4:not([style*="margin"]) {
        margin: 0;
      }
      p:empty { display: none !important; margin: 0 !important; }
      [data-column-placeholder="true"], [data-block="image-placeholder"] { display: none !important; }
      [data-component-padding] {
        box-sizing: border-box !important;
      }
      table,
      table[data-block="table"],
      table[data-line-items="true"],
      [data-block],
      [data-block="table"],
      [data-block="line-items"],
      [data-block="totals"],
      [data-block="columns"],
      [data-block="image-text"],
      [data-block="text"],
      .items-grid-table,
      .header-grid,
      .totals-bank-grid,
      .footer-sign-row {
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        box-sizing: border-box !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
      }
      table {
        width: 100% !important;
        max-width: 100% !important;
        table-layout: fixed !important;
        box-sizing: border-box !important;
      }
      table:not([data-block="table"]:not([data-line-items="true"])) {
        border-collapse: collapse;
      }
      table[data-block="table"]:not([data-line-items="true"]) {
        border-collapse: collapse;
      }
      table[data-border-radius]:not([data-border-radius="0"]):not([data-border-radius=""]),
      table[style*="border-radius"]:not([style*="border-radius: 0"]):not([style*="border-radius:0"]):not([style*="border-radius: 0px"]):not([style*="border-radius:0px"]) {
        border-collapse: separate !important;
        border-spacing: 0 !important;
        overflow: hidden !important;
      }
      table[data-line-items="true"] {
        border-collapse: collapse !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]),
      table[data-line-items="true"][data-border-style="grid"],
      table[data-line-items="true"][data-border-style="vertical"],
      table[data-line-items="true"][data-border-style="outline"] {
        border-collapse: collapse !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) {
        border-top: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) {
        border-right: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-bottom="false"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-bottom="false"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-bottom="false"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-bottom="false"]) {
        border-bottom: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]),
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]),
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]),
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) {
        border-left: 1.5px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > tbody > tr > td:first-child {
        border-left: 1px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > tbody > tr > td:last-child {
        border-right: 1px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th {
        border-top: 1px solid #94a3b8 !important;
      }
      table[data-line-items="true"][data-outer-border="false"],
      table[data-line-items="true"][data-border-style="horizontal"],
      table[data-line-items="true"][data-border-style="borderless"] {
        border: none !important;
      }
      table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:first-child,
      table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:first-child {
        border-left: none !important;
      }
      table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:last-child,
      table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:last-child {
        border-right: none !important;
      }
      table[data-line-items="true"][data-outer-border="false"] > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="horizontal"] > thead > tr:first-child > th,
      table[data-line-items="true"][data-border-style="borderless"] > thead > tr:first-child > th {
        border-top: none !important;
      }
      table[data-outer-top="false"],
      table[data-line-items="true"][data-outer-top="false"],
      table[data-outer-top="false"] > thead,
      table[data-outer-top="false"] > thead > tr:first-child,
      table[data-outer-top="false"] thead th,
      table[data-line-items="true"][data-outer-top="false"] > thead > tr:first-child > th,
      table[data-outer-top="false"] > tbody:first-child > tr:first-child > td,
      table[data-outer-top="false"] > tbody:first-child > tr:first-child > th,
      table[data-line-items="true"][style*="border-top: none"],
      table[data-line-items="true"][style*="border-top:none"],
      table[data-line-items="true"][style*="border-top: 0"],
      table[data-line-items="true"][style*="border-top: none"] thead th,
      table[data-line-items="true"][style*="border-top:none"] thead th,
      table[data-line-items="true"][style*="border-top: 0"] thead th {
        border-top: none !important;
      }
      table[data-outer-right="false"],
      table[data-line-items="true"][data-outer-right="false"],
      table[data-outer-right="false"] > thead > tr > th:last-child,
      table[data-outer-right="false"] > tbody > tr > td:last-child,
      table[data-line-items="true"][data-outer-right="false"] > thead > tr > th:last-child,
      table[data-line-items="true"][data-outer-right="false"] > tbody > tr > td:last-child {
        border-right: none !important;
      }
      table[data-outer-bottom="false"],
      table[data-line-items="true"][data-outer-bottom="false"] {
        border-bottom: none !important;
      }
      table[data-outer-bottom="false"][data-outer-border="true"] > tbody > tr:last-child > td {
        border-bottom: none !important;
      }
      table[data-outer-left="false"],
      table[data-line-items="true"][data-outer-left="false"],
      table[data-outer-left="false"] > thead > tr > th:first-child,
      table[data-outer-left="false"] > tbody > tr > td:first-child,
      table[data-line-items="true"][data-outer-left="false"] > thead > tr > th:first-child,
      table[data-line-items="true"][data-outer-left="false"] > tbody > tr > td:first-child {
        border-left: none !important;
      }
      .items-grid-table[data-h-lines="false"] td,
      .items-grid-table[data-border-style="vertical"] td,
      .items-grid-table[data-border-style="outline"] td,
      .items-grid-table[data-border-style="borderless"] td,
      table[data-h-lines="false"] tbody td,
      table[data-border-style="vertical"] tbody td,
      table[data-border-style="outline"] tbody td,
      table[data-border-style="borderless"] tbody td {
        border-bottom: none !important;
      }
      table[data-header-line="false"] thead th {
        border-bottom: none !important;
      }
      table[data-v-lines="false"] th:not(:last-child),
      table[data-v-lines="false"] td:not(:last-child),
      table[data-border-style="horizontal"] th:not(:last-child),
      table[data-border-style="horizontal"] td:not(:last-child),
      table[data-border-style="outline"] th:not(:last-child),
      table[data-border-style="outline"] td:not(:last-child),
      table[data-border-style="borderless"] th:not(:last-child),
      table[data-border-style="borderless"] td:not(:last-child) {
        border-right: none !important;
      }
      .items-grid-table {
        width: 100% !important;
        border: 1px solid #000000 !important;
        border-collapse: collapse !important;
      }
      [data-block="totals"] > div:only-child,
      [data-block="totals"] > .right-pane:last-child {
        margin-left: auto !important;
      }
      .right-pane .calc-row,
      .right-pane .grand-total-row {
        display: flex !important;
        justify-content: space-between !important;
        align-items: center !important;
      }
      .items-grid-table th {
        border-bottom: 1.5px solid #000000 !important;
        border-right: 1px solid #000000 !important;
      }
      .items-grid-table th:last-child {
        border-right: none !important;
      }
      .items-grid-table td {
        border-right: 1px solid #000000 !important;
      }
      .items-grid-table td:last-child {
        border-right: none !important;
      }
      .items-grid-table .item-row td {
        border-bottom: 1px solid #cbd5e1 !important;
      }
      .items-grid-table .spacer-fill-row td {
        border-bottom: none !important;
      }
      thead { display: table-header-group; }
      tr { page-break-inside: avoid; break-inside: avoid; }
      td, th {
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        white-space: normal !important;
        overflow: visible !important;
        vertical-align: top;
      }
      th,
      .items-grid-table th,
      table[data-line-items="true"] th,
      thead th {
        white-space: nowrap !important;
        word-break: normal !important;
        overflow-wrap: normal !important;
        vertical-align: middle !important;
      }
      td > *, th > *,
      .grid-col > *,
      [data-col="true"] > *,
      [data-block="columns"] > div > * {
        min-width: 0 !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .grid-col,
      .company-col,
      .customer-col,
      .invoice-meta-col,
      [data-col="true"],
      [data-block="columns"] > div,
      [data-block="image-text"] > div {
        min-width: 0 !important;
        max-width: 100% !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        overflow: hidden !important;
        vertical-align: top;
      }
      .company-col {
        flex: 0 0 35% !important;
        width: 35% !important;
        max-width: 35% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .customer-col {
        flex: 0 0 38% !important;
        width: 38% !important;
        max-width: 38% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .invoice-meta-col {
        flex: 0 0 27% !important;
        width: 27% !important;
        max-width: 27% !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .company-brand,
      [data-block="image-text"] {
        display: flex !important;
        flex-direction: row !important;
        align-items: flex-start !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        gap: 12px !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
      }
      [data-block="image-text"] > span:empty {
        display: none !important;
      }
      .company-logo-wrap,
      [data-block="image-text"]:not([data-custom-resized="true"]) > div[data-image-col="true"],
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:has(img),
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:first-of-type {
        flex: 0 0 54px !important;
        width: 54px !important;
        max-width: 54px !important;
        min-width: 0 !important;
        height: 54px !important;
        max-height: 54px !important;
        min-height: 0 !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      .company-logo-img,
      .company-logo-wrap img,
      [data-block="image-text"]:not([data-custom-resized="true"]) img {
        max-width: 54px !important;
        max-height: 54px !important;
        width: auto !important;
        height: auto !important;
        object-fit: contain !important;
        margin: 0 !important;
        float: none !important;
        display: block !important;
      }
      .company-text,
      [data-block="image-text"]:not([data-custom-resized="true"]) > div[data-text-col="true"],
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:not(:has(img)),
      [data-block="image-text"]:not([data-custom-resized="true"]) > div:last-of-type {
        flex: 1 1 0% !important;
        min-width: 0 !important;
        width: auto !important;
        max-width: calc(100% - 66px) !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        overflow: hidden !important;
      }
      [data-block="image-text"][data-custom-resized="true"] > div[data-image-col="true"],
      [data-block="image-text"][data-custom-resized="true"] > div:first-of-type {
        min-width: 0 !important;
        height: auto !important;
        max-height: none !important;
        box-sizing: border-box !important;
        overflow: hidden !important;
      }
      [data-block="image-text"][data-custom-resized="true"] img {
        max-width: 100% !important;
        max-height: none !important;
        object-fit: contain !important;
        margin: 0 !important;
        float: none !important;
        display: block !important;
      }
      [data-block="image-text"][data-custom-resized="true"] > div[data-text-col="true"],
      [data-block="image-text"][data-custom-resized="true"] > div:last-of-type {
        flex: 1 1 0% !important;
        min-width: 0 !important;
        width: auto !important;
        box-sizing: border-box !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        overflow: hidden !important;
      }
      [data-block="text"] {
        margin-top: 4px !important;
        margin-bottom: 14px !important;
        box-sizing: border-box !important;
      }
      [data-block="line-items"] {
        margin-top: 0 !important;
        margin-bottom: 16px !important;
        box-sizing: border-box !important;
      }
      [data-block="line-items"][data-space-after="0"],
      [data-block="line-items"][data-margin="0"],
      [data-block="line-items"][style*="margin: 0"],
      [data-block="line-items"][style*="margin:0"],
      td [data-block="line-items"],
      th [data-block="line-items"] {
        margin-top: 0 !important;
        margin-bottom: 0 !important;
        margin: 0 !important;
      }
      td:has(> [data-block]),
      th:has(> [data-block]),
      td:has([data-block="line-items"]),
      th:has([data-block="line-items"]),
      td:has([data-block="table"]),
      th:has([data-block="table"]),
      td[data-cell-padding="0"],
      th[data-cell-padding="0"],
      td[style*="padding: 0"],
      td[style*="padding:0"],
      th[style*="padding: 0"],
      th[style*="padding:0"] {
        padding: 0 !important;
      }
      [data-block="totals"],
      .totals-bank-grid {
        margin-top: 16px !important;
        margin-bottom: 0 !important;
        box-sizing: border-box !important;
      }
      [data-block="totals"] > div:first-child:not(:last-child):not([style*="margin-left"]),
      [data-block="bank-details"]:not([style*="margin-left"]),
      .bank-details-box:not([style*="margin-left"]) {
        margin-left: 10px !important;
      }
      [data-block="totals"] > div:last-child:not([style*="margin-right"]),
      .totals-table:not([style*="margin-right"]) {
        margin-right: 10px !important;
      }
      .totals-bank-grid .right-pane .calc-row,
      .totals-bank-grid .right-pane .grand-total-row {
        padding-right: 24px !important;
      }
      [data-block="columns"] {
        margin-top: 16px !important;
        margin-bottom: 16px !important;
        box-sizing: border-box !important;
      }
      .company-name,
      .company-address,
      .company-contact,
      .customer-name,
      .customer-address,
      .customer-phone {
        word-break: break-word !important;
        overflow-wrap: break-word !important;
        box-sizing: border-box !important;
      }
      .td-item {
        font-weight: inherit;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      .bank-subgrid {
        display: grid !important;
        grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
        gap: 3px 12px !important;
        font-size: 10px !important;
      }
      .bank-entry {
        display: flex !important;
        gap: 4px !important;
        overflow: hidden !important;
      }
      .b-lbl {
        font-weight: 600 !important;
        color: #1e293b !important;
        white-space: nowrap !important;
        flex-shrink: 0 !important;
      }
      .b-val {
        color: #334155 !important;
        word-break: break-word !important;
        overflow-wrap: break-word !important;
      }
      img { max-width: 100%; height: auto; }
      img[src=""] { display: none !important; }

      /* Comprehensive Document Watermark Transparency:
         Ensures tables, rows, cells, cards, and containers do not obscure watermarks in PDF */
      .swipe-invoice-sheet,
      table:not([data-custom-bg="true"]),
      thead:not([data-custom-bg="true"]),
      tbody:not([data-custom-bg="true"]),
      tfoot:not([data-custom-bg="true"]),
      tr:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      td:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      th:not([data-custom-bg="true"]):not([data-header-theme]),
      [data-block="table"]:not([data-custom-bg="true"]),
      [data-block="totals"],
      [data-block="totals"] > div:not([data-custom-bg="true"]),
      [data-block="line-items"],
      [data-block="columns"],
      [data-block="columns"] > div:not([data-custom-bg="true"]),
      [data-col="true"]:not([data-custom-bg="true"]),
      [data-block="image-text"],
      .totals-bank-grid,
      .bank-details-box,
      .bank-content-flex,
      .left-pane,
      .right-pane,
      .header-top-bar,
      .header-grid,
      .company-col,
      .customer-col,
      .invoice-meta-col,
      .grand-total-row,
      .calc-row,
      .footer-sign-row,
      .footer-sign-box,
      .footer-left-notes {
        background-color: transparent !important;
        background: transparent !important;
      }

      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: rgb(255,255,255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: #ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:#ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: #ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:#ffffff"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:white"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background: #f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background:#f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color: #f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color:#f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
      *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color: rgb(250, 250, 250)"]:not([data-custom-bg="true"]):not([data-alt-row="true"]) {
        background-color: transparent !important;
        background: transparent !important;
      }

      /* Explicit Alternative Row Color preservation in PDF */
      tr[data-alt-row="true"],
      td[data-alt-row="true"],
      tr[data-custom-bg="true"],
      td[data-custom-bg="true"],
      table[data-zebra="true"] tbody tr:nth-child(even) {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    </style>
  `;

  if (/<\/head>/i.test(raw)) {
    return raw.replace(/<\/head>/i, `${pdfPrintCss}</head>`);
  }
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Document Printout</title>
  ${pdfPrintCss}
</head>
<body>
  ${raw}
</body>
</html>`;
}

export async function renderHtmlWithPuppeteer(fullHtml, options = {}) {
  const chromePath = options.chromePath || findChromiumExecutable();
  return renderHtmlWithPooledPuppeteer(fullHtml, {
    ...options,
    chromePath,
  });
}

async function renderHtmlWithHeadlessChrome(chromePath, fullHtml, timeoutMs = 20000) {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ak-invoice-pdf-'));
  const htmlPath = path.join(tmpDir, 'document.html');
  const pdfPath = path.join(tmpDir, 'document.pdf');
  const profileDir = path.join(tmpDir, 'chrome-profile');
  try {
    await fsp.mkdir(profileDir, { recursive: true });
    await fsp.writeFile(htmlPath, fullHtml, 'utf8');
    await execFileAsync(
      chromePath,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--no-first-run',
        '--no-default-browser-check',
        '--no-pdf-header-footer',
        `--user-data-dir=${profileDir}`,
        `--print-to-pdf=${pdfPath}`,
        `file://${htmlPath}`,
      ],
      { timeout: timeoutMs }
    );
    return await fsp.readFile(pdfPath);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => { });
  }
}

function decodeHtmlEntitiesClean(fragment, { keepRupee = false } = {}) {
  let out = String(fragment || '')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<\/(?:span|td|th|strong|b|em|i|label)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  if (!keepRupee) {
    out = out.replace(/₹/g, 'Rs. ');
  }
  return out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/**
 * Finds balanced top-level `<table ...>...</table>` spans in an HTML fragment so nested tables
 * (e.g. a line-items table inside an outer bordered layout table) are never merged together.
 */
function findBalancedTables(html) {
  const ranges = [];
  const tagRegex = /<(\/?)table\b[^>]*>/gi;
  let depth = 0;
  let start = -1;
  for (const m of html.matchAll(tagRegex)) {
    const isClose = m[1] === '/';
    if (!isClose) {
      if (depth === 0) start = m.index ?? 0;
      depth++;
    } else if (depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        ranges.push({ start, end: (m.index ?? 0) + m[0].length });
        start = -1;
      }
    }
  }
  return ranges;
}

/**
 * Extracts direct top-level `<tr>` elements and their direct `<td>`/`<th>` cells inside a table body,
 * skipping any nested `<tr>`/`<td>` tags belonging to inner `<table>` elements.
 */
function extractTopLevelTableRows(tableHtml, { keepRupee = false } = {}) {
  const openEnd = tableHtml.indexOf('>');
  const closeStart = tableHtml.lastIndexOf('</');
  const inner = openEnd >= 0 && closeStart > openEnd ? tableHtml.slice(openEnd + 1, closeStart) : tableHtml;

  const tokenRegex = /<(\/?)(table|tr|td|th)\b[^>]*>/gi;
  const rows = [];
  let tableDepth = 0;
  let currentRowCells = null;
  let currentRowHeader = false;
  let currentCellTag = null;
  let currentCellStart = -1;

  for (const m of inner.matchAll(tokenRegex)) {
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    const pos = m.index ?? 0;
    const endPos = pos + m[0].length;

    if (tag === 'table') {
      tableDepth += isClose ? -1 : 1;
      if (tableDepth < 0) tableDepth = 0;
      continue;
    }
    if (tableDepth > 0) continue;

    if (tag === 'tr') {
      if (!isClose) {
        currentRowCells = [];
        currentRowHeader = false;
      } else if (currentRowCells) {
        rows.push({ isHeaderRow: currentRowHeader, cells: currentRowCells });
        currentRowCells = null;
      }
      continue;
    }

    if ((tag === 'td' || tag === 'th') && currentRowCells) {
      if (!isClose && !currentCellTag) {
        currentCellTag = tag;
        currentCellStart = endPos;
        if (tag === 'th') currentRowHeader = true;
      } else if (isClose && tag === currentCellTag) {
        const cellInnerHtml = inner.slice(currentCellStart, pos);
        currentRowCells.push({
          tag,
          innerHtml: cellInnerHtml,
          text: decodeHtmlEntitiesClean(cellInnerHtml, { keepRupee }),
        });
        currentCellTag = null;
        currentCellStart = -1;
      }
    }
  }
  return rows;
}

function extractBlocksRecursive(htmlSlice, blocks, opts = {}) {
  const { keepRupee = false } = opts;
  const src = String(htmlSlice || '');
  const tableRanges = findBalancedTables(src);
  let lastIdx = 0;

  for (const range of tableRanges) {
    if (range.start > lastIdx) {
      pushTextLines(src.slice(lastIdx, range.start), blocks, { keepRupee });
    }

    const tableHtml = src.slice(range.start, range.end);
    const directRows = extractTopLevelTableRows(tableHtml, { keepRupee });
    let pendingRows = [];

    const flushPendingRows = () => {
      const nonEmpty = pendingRows.filter((r) => r.cells.some((c) => c.trim().length > 0));
      if (nonEmpty.length > 0) {
        blocks.push({ type: 'table', rows: nonEmpty });
      }
      pendingRows = [];
    };

    for (const row of directRows) {
      const isContainerRow = row.cells.some((cell) =>
        /<table\b|data-block=["'](?:line-items|totals)["']/i.test(cell.innerHtml)
      );
      if (isContainerRow) {
        flushPendingRows();
        for (const cell of row.cells) {
          extractBlocksRecursive(cell.innerHtml, blocks, { keepRupee });
        }
      } else {
        const textCells = row.cells.map((c) => c.text);
        if (textCells.some((c) => c.trim().length > 0)) {
          pendingRows.push({ isHeaderRow: row.isHeaderRow, cells: textCells });
        }
      }
    }
    flushPendingRows();
    lastIdx = range.end;
  }

  if (lastIdx < src.length) {
    pushTextLines(src.slice(lastIdx), blocks, { keepRupee });
  }
}

function extractStructuredBlocksForPdfKit(htmlFragment, opts = {}) {
  // Strip <head>, <title> ("Document Printout"), <style>, <script> completely before parsing body content
  const bodyOnly = String(htmlFragment || '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .replace(/<title[\s\S]*?<\/title>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '');

  const blocks = [];
  extractBlocksRecursive(bodyOnly, blocks, opts);
  return blocks;
}

function pushTextLines(htmlChunk, blocks, { keepRupee = false } = {}) {
  let normalized = String(htmlChunk || '')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/(?:p|div|h[1-6]|li)>/gi, '\n')
    .replace(/<\/(?:span|strong|b|em|i|label|a)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  if (!keepRupee) {
    normalized = normalized.replace(/₹/g, 'Rs. ');
  }
  for (const rawLine of normalized.split(/\r?\n/)) {
    const clean = rawLine.replace(/[ \t]{2,}/g, ' ').trim();
    if (clean) blocks.push({ type: 'text', text: clean });
  }
}

export function extractInlineAssetsForPdfKit(htmlFragment) {
  let logoBuffer = null;
  let qrBuffer = null;
  let signatureBuffer = null;
  const fallbackCandidates = [];
  const srcHtml = String(htmlFragment || '');
  const regex = /<img\b([^>]*?)src=["'](data:image\/(?:png|jpe?g);base64,([^"']+))["']([^>]*?)>/gi;

  for (const m of srcHtml.matchAll(regex)) {
    const idx = m.index ?? 0;
    const attrs = `${m[1]} ${m[4]}`.toLowerCase();
    const contextBefore = srcHtml.slice(Math.max(0, idx - 700), idx).toLowerCase();
    let buf;
    try {
      buf = Buffer.from(m[3], 'base64');
    } catch {
      continue;
    }
    if (!buf || buf.length <= 50) continue;

    // Never reuse watermark image as logo or signature (check enclosing open div up to 700 chars back)
    const lastOpenDiv = contextBefore.lastIndexOf('<div');
    const lastCloseDiv = contextBefore.lastIndexOf('</div>');
    const enclosingDiv = lastOpenDiv > lastCloseDiv ? contextBefore.slice(lastOpenDiv) : '';
    if (
      /data-watermark|watermark-overlay/i.test(attrs) ||
      /data-watermark|watermark-overlay/i.test(enclosingDiv)
    ) {
      continue;
    }

    // 1. Check direct image attributes first
    if (/payment-qr|scan to pay|qr[-_]?code|bank-qr/i.test(attrs)) {
      if (!qrBuffer) qrBuffer = buf;
      continue;
    }
    if (/signature|auth-sign|signature_url/i.test(attrs)) {
      if (!signatureBuffer) signatureBuffer = buf;
      continue;
    }
    if (/logo|brand|avatar|company/i.test(attrs)) {
      if (!logoBuffer) logoBuffer = buf;
      continue;
    }

    // 2. Fall back to closest enclosing container hint in contextBefore
    const lastIndexOfPattern = (re) => {
      let last = -1;
      for (const cm of contextBefore.matchAll(re)) last = cm.index ?? last;
      return last;
    };
    const qrPos = lastIndexOfPattern(/bank-qr-col|bank-details|scan to pay/gi);
    const sigPos = lastIndexOfPattern(/footer-sign|authorized|authori[sz]ed by/gi);
    const logoPos = lastIndexOfPattern(/company-logo|company-brand|image-text/gi);
    const maxPos = Math.max(qrPos, sigPos, logoPos);

    if (maxPos >= 0) {
      if (maxPos === qrPos) {
        if (!qrBuffer) qrBuffer = buf;
        continue;
      }
      if (maxPos === sigPos) {
        if (!signatureBuffer) signatureBuffer = buf;
        continue;
      }
      if (maxPos === logoPos) {
        if (!logoBuffer) logoBuffer = buf;
        continue;
      }
    }

    fallbackCandidates.push({ buf, idx });
  }

  if (!logoBuffer && fallbackCandidates.length > 0) {
    logoBuffer = fallbackCandidates[0].buf;
  }

  return { logoBuffer, qrBuffer, signatureBuffer };
}

function renderStructuredPdfKitFallback(renderedHtml, options = {}) {
  const {
    pageSize = 'A4',
    orientation = 'PORTRAIT',
    documentNumber = 'DOC-0001',
    companyName = 'AK Millet Snacks',
  } = options;

  return new Promise((resolve, reject) => {
    let size = 'A4';
    let isThermal = false;

    if (pageSize === 'A5') size = 'A5';
    else if (pageSize === 'LETTER') size = 'LETTER';
    else if (pageSize === 'THERMAL_58MM') {
      size = [164.4, 600];
      isThermal = true;
    } else if (pageSize === 'THERMAL_80MM') {
      size = [226.77, 842];
      isThermal = true;
    }

    const margin = isThermal ? 10 : 32;
    const doc = new PDFDocument({
      size,
      layout: orientation.toLowerCase() === 'landscape' ? 'landscape' : 'portrait',
      margin,
      bufferPages: true,
      info: {
        Title: `${companyName} - ${documentNumber}`,
        Author: companyName,
        Creator: 'Antigravity Document PDF Engine',
      },
    });

    const pdfFonts = resolvePdfKitFontsForHtml(renderedHtml);
    let FONT_REG = pdfFonts.regular;
    let FONT_BOLD = pdfFonts.bold;
    if (pdfFonts.paths) {
      try {
        doc.registerFont('DocRegular', pdfFonts.paths.regular);
        doc.registerFont('DocBold', pdfFonts.paths.bold);
      } catch {
        FONT_REG = 'Helvetica';
        FONT_BOLD = 'Helvetica-Bold';
      }
    }
    let keepRupee = false;
    try {
      doc.font(FONT_REG);
      keepRupee = Boolean(doc._font?.font?.hasGlyphForCodePoint?.(0x20B9));
    } catch {
      keepRupee = false;
    }

    const buffers = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', (err) => reject(err));

    const contentWidth = doc.page.width - margin * 2;
    const ensureSpace = (needed = 24) => {
      if (doc.y + needed > doc.page.height - margin) {
        doc.addPage();
      }
    };

    const { logoBuffer, qrBuffer, signatureBuffer } = extractInlineAssetsForPdfKit(renderedHtml);

    // Strip orphaned SCAN TO PAY without QR before extracting blocks
    const cleanedHtml = String(renderedHtml || '').replace(
      /<div\b[^>]*>(?:(?!<\/div>)[\s\S])*?<img\b[^>]*src=["']\s*["'][^>]*>(?:(?!<\/div>)[\s\S])*?SCAN TO PAY(?:(?!<\/div>)[\s\S])*?<\/div>/gi,
      ''
    );
    const hasExplicitDarkHeader = /<th[^>]*style=["'][^"']*background(?:-color)?\s*:\s*(?:#334155|#1e293b|#0f172a|rgb\(\s*(?:15|30|51))/i.test(cleanedHtml);
    const blocks = extractStructuredBlocksForPdfKit(cleanedHtml, { keepRupee });
    const fontSize = isThermal ? 7 : 8.5;

    // Find the primary line items table (contains description or product columns)
    const lineItemsTableIdx = blocks.findIndex(
      (b) => b.type === 'table' && b.rows.some((r) => r.cells.some((c) => /item\s*description|description|product/i.test(c)))
    );

    // Render blocks up to and including the line items table
    const preAndTableBlocks = lineItemsTableIdx >= 0 ? blocks.slice(0, lineItemsTableIdx + 1) : blocks;
    const postBlocks = lineItemsTableIdx >= 0 ? blocks.slice(lineItemsTableIdx + 1) : [];

    // Only draw the synthetic fallback banner when compiled HTML doesn't already render its own title/header block
    const hasSelfContainedHeader = preAndTableBlocks.some(
      (b) =>
        (b.type === 'text' && /\b(?:TAX INVOICE|INVOICE|QUOTATION|CREDIT NOTE|ESTIMATE)\b/i.test(b.text)) ||
        (b.type === 'table' &&
          !b.rows.some((r) => r.cells.some((c) => /item\s*description|description|product/i.test(c))) &&
          b.rows.some((r) => r.cells.some((c) => /Billed To|Invoice\s*#|Invoice Date/i.test(c))))
    );

    const hasThreeColHeaderGrid = preAndTableBlocks.some((b) => {
      if (b.type !== 'table') return false;
      const isLineItems = b.rows.some((r) => r.cells.some((c) => /item\s*description|description|product/i.test(c)));
      const cols = Math.max(...b.rows.map((r) => r.cells.length), 1);
      return !isLineItems && cols === 3 && b.rows.some((r) => r.cells.some((c) => /Billed To|Invoice\s*#|Document\s*#/i.test(c)));
    });

    let logoRenderedInBody = false;
    if (!hasSelfContainedHeader) {
      const startY = doc.y;
      let textX = margin;
      if (logoBuffer && !isThermal) {
        try {
          doc.image(logoBuffer, margin, startY, { fit: [42, 42] });
          textX = margin + 52;
          logoRenderedInBody = true;
        } catch (_) { }
      }

      doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(isThermal ? 10 : 14).text(companyName, textX, startY, {
        width: contentWidth - (textX - margin),
      });
      doc.fillColor('#475569').font(FONT_REG).fontSize(isThermal ? 7.5 : 9).text(`Document #: ${documentNumber}`, textX, doc.y + 2);
      const dividerY = Math.max(doc.y + 6, logoBuffer && !isThermal ? startY + 48 : doc.y + 6);
      doc.moveTo(margin, dividerY).lineTo(margin + contentWidth, dividerY).strokeColor('#cbd5e1').lineWidth(0.75).stroke();
      doc.y = dividerY + 10;
    } else if (!hasThreeColHeaderGrid && logoBuffer && !isThermal) {
      try {
        doc.image(logoBuffer, margin, doc.y, { fit: [38, 38] });
        doc.y += 42;
        logoRenderedInBody = true;
      } catch (_) { }
    }

    for (const block of preAndTableBlocks) {
      if (block.type === 'table') {
        const headerRow = block.rows.find((r) => r.isHeaderRow) || block.rows[0];
        const colCount = Math.max(...block.rows.map((r) => r.cells.length), 1);
        const isLineItems = block.rows.some((r) => r.cells.some((c) => /item\s*description|description|product/i.test(c)));
        const isHeaderGrid = !isLineItems && !isThermal && colCount === 3 && block.rows.some((r) =>
          r.cells.some((c) => /Billed To|Invoice\s*#|Document\s*#/i.test(c))
        );

        // Calculate proportional column widths
        const colWidths = [];
        if (isLineItems && colCount >= 5 && !isThermal) {
          const headerCells = headerRow.cells;
          let flexColIdx = 1;
          let allocated = 0;
          for (let cIdx = 0; cIdx < colCount; cIdx++) {
            const hTxt = (headerCells[cIdx] || '').toLowerCase();
            let w = contentWidth / colCount;
            if (cIdx === 0 && (hTxt.includes('#') || hTxt.includes('s.no') || hTxt.length <= 3)) {
              w = 32;
            } else if (hTxt.includes('item') || hTxt.includes('description') || hTxt.includes('product')) {
              flexColIdx = cIdx;
              w = 0; // will be resolved from flex remainder
            } else if (hTxt.includes('qty') || hTxt.includes('quantity')) {
              w = Math.round(contentWidth * 0.10);
            } else if (hTxt.includes('rate') || hTxt.includes('price')) {
              w = Math.round(contentWidth * 0.13);
            } else if (hTxt.includes('disc')) {
              w = Math.round(contentWidth * 0.10);
            } else if (hTxt.includes('gst') || hTxt.includes('tax')) {
              w = Math.round(contentWidth * 0.10);
            } else if (hTxt.includes('net') || hTxt.includes('total') || hTxt.includes('amount')) {
              w = Math.round(contentWidth * 0.15);
            } else {
              w = Math.round(contentWidth * 0.11);
            }
            if (cIdx !== flexColIdx) allocated += w;
            colWidths.push(w);
          }
          colWidths[flexColIdx] = Math.max(80, contentWidth - allocated);
        } else if (isHeaderGrid) {
          const w0 = Math.round(contentWidth * 0.40);
          const w1 = Math.round(contentWidth * 0.34);
          colWidths.push(w0, w1, contentWidth - w0 - w1);
        } else {
          const uniformW = contentWidth / colCount;
          for (let cIdx = 0; cIdx < colCount; cIdx++) colWidths.push(uniformW);
        }

        doc.y += 4;
        for (let rIdx = 0; rIdx < block.rows.length; rIdx++) {
          const row = block.rows[rIdx];
          let maxCellH = isThermal ? 14 : 18;
          doc.font(row.isHeaderRow ? FONT_BOLD : FONT_REG).fontSize(fontSize);
          const rowHasLogo = isHeaderGrid && rIdx === 0 && logoBuffer && !logoRenderedInBody;
          for (let cIdx = 0; cIdx < colCount; cIdx++) {
            const cellTxt = row.cells[cIdx] || '';
            const cWidth = colWidths[cIdx] || (contentWidth / colCount);
            const logoOffset = rowHasLogo && cIdx === 0 ? 48 : 0;
            const availW = Math.max(16, cWidth - 12 - logoOffset);
            let h = 10;
            if (isHeaderGrid) {
              const cellLines = cellTxt.split('\n').map((l) => l.trim()).filter(Boolean);
              for (let li = 0; li < cellLines.length; li++) {
                const isLead = li === 0 && (cIdx === 0 || /^(?:Billed To|Bill To|Customer Details|Shipped To|Ship To)\s*:?/i.test(cellLines[li]));
                doc.font(isLead ? FONT_BOLD : FONT_REG).fontSize(isLead && cIdx === 0 ? fontSize + 1 : fontSize);
                h += doc.heightOfString(cellLines[li], { width: availW }) + 2;
              }
              h += 4;
            } else {
              h = doc.heightOfString(cellTxt, { width: availW }) + 10;
            }
            if (h > maxCellH) maxCellH = h;
          }
          if (rowHasLogo && maxCellH < 54) maxCellH = 54;
          ensureSpace(maxCellH + 4);
          const rowY = doc.y;
          const useDarkHeader = row.isHeaderRow && isLineItems && hasExplicitDarkHeader;
          const bgFill = useDarkHeader
            ? '#334155'
            : row.isHeaderRow
              ? '#f1f5f9'
              : '#ffffff';
          const borderStroke = useDarkHeader ? '#1e293b' : '#cbd5e1';

          doc.rect(margin, rowY, contentWidth, maxCellH).fillAndStroke(bgFill, borderStroke);
          let colX = margin;
          for (let cIdx = 0; cIdx < colCount; cIdx++) {
            const cWidth = colWidths[cIdx] || (contentWidth / colCount);
            if (cIdx > 0) {
              const divStroke = useDarkHeader ? '#475569' : '#cbd5e1';
              doc.moveTo(colX, rowY).lineTo(colX, rowY + maxCellH).strokeColor(divStroke).lineWidth(0.5).stroke();
            }
            const cellTxt = row.cells[cIdx] || '';
            const trimmedCell = cellTxt.trim();
            let textOffset = 0;
            if (rowHasLogo && cIdx === 0) {
              try {
                doc.image(logoBuffer, colX + 6, rowY + 6, { fit: [40, 40] });
                logoRenderedInBody = true;
                textOffset = 48;
              } catch (_) { }
            }
            const isNumeric = /^(?:Rs\.|₹|\d|%)/.test(trimmedCell) && cIdx > 0 && isLineItems;
            const isRightMetaCol = isHeaderGrid && cIdx === 2 && /Invoice\s*#|Document\s*#|Date\s*:/i.test(trimmedCell);
            const cellInnerW = Math.max(12, cWidth - 12 - textOffset);
            if (isHeaderGrid) {
              const cellLines = cellTxt.split('\n').map((l) => l.trim()).filter(Boolean);
              let lineY = rowY + 6;
              for (let li = 0; li < cellLines.length; li++) {
                const ln = cellLines[li];
                const isLeadBold =
                  li === 0 &&
                  (cIdx === 0 || /^(?:Billed To|Bill To|Customer Details|Shipped To|Ship To)\s*:?/i.test(ln));
                const isPrefixBold = !isLeadBold && cIdx === 0 && /^(?:Ph|Phone|Mob|Mobile|GSTIN|Email)\s*:/i.test(ln);
                const drawFontSize = isLeadBold && cIdx === 0 ? fontSize + 1 : fontSize;
                if (isPrefixBold) {
                  const colonAt = ln.indexOf(':');
                  const prefix = ln.slice(0, colonAt + 1);
                  const rest = ln.slice(colonAt + 1);
                  doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(drawFontSize).text(prefix, colX + 6 + textOffset, lineY, { continued: true, width: cellInnerW });
                  doc.fillColor('#334155').font(FONT_REG).fontSize(drawFontSize).text(rest, { align: 'left' });
                } else {
                  doc
                    .fillColor(isLeadBold ? '#0f172a' : '#334155')
                    .font(isLeadBold ? FONT_BOLD : FONT_REG)
                    .fontSize(drawFontSize)
                    .text(ln, colX + 6 + textOffset, lineY, {
                      width: cellInnerW,
                      align: isRightMetaCol ? 'right' : 'left',
                    });
                }
                doc.font(isLeadBold ? FONT_BOLD : FONT_REG).fontSize(drawFontSize);
                lineY += doc.heightOfString(ln, { width: cellInnerW }) + 2;
              }
            } else {
              doc
                .fillColor(useDarkHeader ? '#ffffff' : row.isHeaderRow ? '#0f172a' : '#1e293b')
                .font(row.isHeaderRow ? FONT_BOLD : FONT_REG)
                .fontSize(fontSize)
                .text(cellTxt, colX + 6 + textOffset, rowY + 5, {
                  width: cellInnerW,
                  align: isNumeric && colCount >= 4 ? 'right' : 'left',
                });
            }
            colX += cWidth;
          }
          doc.y = rowY + maxCellH;
        }
        doc.y += isHeaderGrid ? 2 : 6;
      } else {
        const isMainDocTitle = /^(?:TAX INVOICE|INVOICE|QUOTATION|CREDIT NOTE|ESTIMATE|PROFORMA INVOICE|BILL OF SUPPLY)$/i.test(block.text.trim());
        ensureSpace(isMainDocTitle ? 26 : 16);
        if (isMainDocTitle && !isThermal) {
          doc
            .fillColor('#334155')
            .font(FONT_BOLD)
            .fontSize(16)
            .text(block.text.trim(), margin, doc.y, { width: contentWidth, align: 'center' });
          doc.y += 4;
        } else {
          const isBoldLine = /^(?:INVOICE|Total|Net total|Bank Details|Customer Details|Amount Payable|Invoice #)/i.test(block.text);
          doc
            .fillColor(isBoldLine ? '#0f172a' : '#334155')
            .font(isBoldLine ? FONT_BOLD : FONT_REG)
            .fontSize(isThermal ? 7.5 : isBoldLine ? 9.5 : 8.5)
            .text(block.text, margin, doc.y, { width: contentWidth });
        }
      }
    }

    // Now process bottom sections: group into dual columns (Bank Details + QR on Left, Totals on Right)
    if (postBlocks.length > 0 || qrBuffer) {
      const bankLines = [];
      const totalsLines = [];
      const notesLines = [];
      const signatoryLines = [];
      const miscLines = [];
      let amountInWordsLine = '';

      for (const b of postBlocks) {
        if (b.type === 'table') {
          // Handle 2-column footer table rows (Notes/Declaration on left, Authorized Signatory on right)
          for (const row of b.rows) {
            const nonEmptyCells = row.cells.map((c) => c.trim()).filter(Boolean);
            if (nonEmptyCells.length === 2 && /Authori[sz]ed|Signatory|^For /i.test(nonEmptyCells[1])) {
              for (const ln of nonEmptyCells[0].split(/\r?\n/)) {
                const trimmedLn = ln.trim();
                if (trimmedLn) notesLines.push(trimmedLn);
              }
              for (const ln of nonEmptyCells[1].split(/\r?\n/)) {
                const trimmedLn = ln.trim();
                if (trimmedLn) signatoryLines.push(trimmedLn);
              }
            } else {
              for (const cell of nonEmptyCells) {
                for (const ln of cell.split(/\r?\n/)) {
                  const trimmedLn = ln.trim();
                  if (!trimmedLn) continue;
                  if (/Authori[sz]ed|Signatory|^For /i.test(trimmedLn)) signatoryLines.push(trimmedLn);
                  else notesLines.push(trimmedLn);
                }
              }
            }
          }
          continue;
        }
        if (b.type !== 'text') {
          miscLines.push(b);
          continue;
        }
        const t = b.text.trim();
        if (!t || /^SCAN TO PAY$/i.test(t)) continue;

        if (/^(?:Bank Details|Bank Name|Bank\s*:|Account (?:No|#|Number|Name)|Current Account|Savings Account|IFSC|Branch\s*:|A\/C|Account Holder|Gpay|UPI|Paytm|PhonePe|Name\s*:)/i.test(t)) {
          bankLines.push(t);
        } else if (/^(?:Amount in words|In words)\s*:/i.test(t)) {
          amountInWordsLine = t;
        } else if (/^(?:Total\s*:|Total Amount|Total Items|Total amount|Subtotal|Discount\s*:|Taxes|GST Breakup|GST\s*:|Taxable Total|Taxable Value|CGST|SGST|IGST|UTGST|Cess|Net total\s*:|Invoice Total|Grand Total|Amount Payable\s*:|Already Paid|Total\s*\/\s*Balance Due|Balance Due|Round Off\s*:)/i.test(t)) {
          totalsLines.push(t);
        } else if (/^(?:Notes & Terms|Terms & Conditions|Thank you|GST will be paid|Payment Terms|Declaration|Subject to)/i.test(t)) {
          notesLines.push(t);
        } else if (/^(?:For |Authorized Signatory|Authorized By|Authorised Signatory)/i.test(t)) {
          signatoryLines.push(t);
        } else {
          miscLines.push(t);
        }
      }

      if (bankLines.length > 0 || totalsLines.length > 0 || qrBuffer || amountInWordsLine) {
        const leftW = isThermal ? contentWidth : Math.round(contentWidth * 0.52);
        const rightW = isThermal ? contentWidth : Math.round(contentWidth * 0.44);
        const rightX = isThermal ? margin : margin + contentWidth - rightW;

        const qrDrawSize = qrBuffer && !isThermal ? 58 : 0;
        const qrReserveW = qrDrawSize ? qrDrawSize + 14 : 0;
        const bankTextW = Math.max(80, leftW - 20 - qrReserveW);
        const bankContentLines = bankLines.filter((l) => !/^Bank Details\s*:?$/i.test(l));

        let bankContentH = 22;
        doc.font(FONT_REG).fontSize(8);
        for (const line of bankContentLines) {
          const colonIdx = line.indexOf(':');
          if (colonIdx > 0) {
            const lbl = line.slice(0, colonIdx + 1).trim();
            const val = line.slice(colonIdx + 1).trim();
            doc.font(FONT_BOLD).fontSize(8);
            const lblW = doc.widthOfString(lbl) + 4;
            doc.font(FONT_REG).fontSize(8);
            const valH = doc.heightOfString(val || ' ', { width: Math.max(40, bankTextW - lblW) });
            bankContentH += Math.max(13, valH + 3);
          } else {
            const lineH = doc.heightOfString(line, { width: bankTextW });
            bankContentH += Math.max(13, lineH + 3);
          }
        }
        const bankBoxH = Math.max(qrDrawSize ? qrDrawSize + 24 : 54, bankContentH + 8);

        let totalsContentH = 12;
        for (let tIdx = 0; tIdx < totalsLines.length; tIdx++) {
          const line = totalsLines[tIdx];
          const isLastTotalLine = tIdx === totalsLines.length - 1 && totalsLines.length > 1;
          if (/Net total|Grand Total|Amount Payable|Invoice Total|Total\s*\/\s*Balance Due/i.test(line) || (isLastTotalLine && /^Total\s*:/i.test(line))) {
            totalsContentH += 28;
          } else if (/^GST Breakup/i.test(line)) {
            totalsContentH += 32;
          } else {
            totalsContentH += 14;
          }
        }
        if (amountInWordsLine) {
          doc.font(FONT_REG).fontSize(7.5);
          totalsContentH += doc.heightOfString(amountInWordsLine, { width: rightW }) + 12;
        }
        const totalsBoxH = Math.max(54, totalsContentH + 12);
        const dualH = Math.max(bankBoxH, totalsBoxH);

        ensureSpace(dualH + 28);
        const dualStartY = doc.y + 10;

        // Render Bank Details Card + QR on LEFT
        if ((bankLines.length > 0 || qrBuffer) && !isThermal) {
          doc.roundedRect(margin, dualStartY, leftW, bankBoxH, 4).fillAndStroke('#ffffff', '#cbd5e1');
          doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(9).text('Bank Details:', margin + 10, dualStartY + 8);
          let bY = dualStartY + 23;
          for (const line of bankContentLines) {
            const colonIdx = line.indexOf(':');
            if (colonIdx > 0) {
              const lbl = line.slice(0, colonIdx + 1).trim();
              const val = line.slice(colonIdx + 1).trim();
              doc.font(FONT_BOLD).fontSize(8);
              const lblW = doc.widthOfString(lbl) + 4;
              doc.fillColor('#1e293b').font(FONT_BOLD).fontSize(8).text(lbl, margin + 10, bY);
              doc.fillColor('#334155').font(FONT_REG).fontSize(8).text(val, margin + 10 + lblW, bY, {
                width: Math.max(40, bankTextW - lblW),
              });
              const valH = doc.heightOfString(val || ' ', { width: Math.max(40, bankTextW - lblW) });
              bY += Math.max(13, valH + 3);
            } else {
              doc.fillColor('#334155').font(FONT_REG).fontSize(8).text(line, margin + 10, bY, { width: bankTextW });
              const lineH = doc.heightOfString(line, { width: bankTextW });
              bY += Math.max(13, lineH + 3);
            }
          }
          if (qrBuffer && qrDrawSize > 0) {
            try {
              const qrX = margin + leftW - qrDrawSize - 10;
              const qrY = dualStartY + Math.max(10, Math.round((bankBoxH - qrDrawSize) / 2));
              doc.image(qrBuffer, qrX, qrY, { fit: [qrDrawSize, qrDrawSize] });
            } catch (_) { }
          }
        }

        // Render Totals Summary on RIGHT
        let totalsEndY = dualStartY + bankBoxH;
        if (totalsLines.length > 0 || amountInWordsLine) {
          let tY = dualStartY + (isThermal ? bankBoxH + 8 : 4);
          let tIdx = 0;
          const splitTotalLine = (line) => {
            const colonIdx = line.indexOf(':');
            if (colonIdx > 0) {
              return { lbl: line.slice(0, colonIdx + 1).trim(), val: line.slice(colonIdx + 1).trim() };
            }
            const noColonMatch = line.match(/^(.+?)\s+([-+]?\s*(?:Rs\.?|₹|\$|€|£)?\s*[\d,]+(?:\.\d+)?(?:\s*\([^)]*\))?)$/i);
            if (noColonMatch) {
              return { lbl: noColonMatch[1].trim(), val: noColonMatch[2].trim() };
            }
            return { lbl: line, val: '' };
          };

          while (tIdx < totalsLines.length) {
            const line = totalsLines[tIdx];
            const isLastTotalLine = tIdx === totalsLines.length - 1 && totalsLines.length > 1;
            const isNetTotal =
              /Net total|Grand Total|Amount Payable|Invoice Total|Total\s*\/\s*Balance Due/i.test(line) ||
              (isLastTotalLine && /^Total\s*:/i.test(line));
            const isBreakupHeading = /^GST Breakup/i.test(line);

            if (isBreakupHeading) {
              const cardRows = [];
              let j = tIdx + 1;
              while (j < totalsLines.length && /^(?:Taxable|CGST|SGST|IGST|UTGST|Cess|Tax Total|Total Tax)\b/i.test(totalsLines[j])) {
                cardRows.push(totalsLines[j]);
                j++;
              }
              const cardY = tY + 2;
              const cardH = 18 + cardRows.length * 14 + 4;
              doc.roundedRect(rightX, cardY, rightW, cardH, 4).fillAndStroke('#f8fafc', '#e2e8f0');
              doc.fillColor('#64748b').font(FONT_BOLD).fontSize(7.5).text(line.toUpperCase(), rightX + 8, cardY + 6, { width: rightW - 16 });
              let innerY = cardY + 18;
              for (const cLine of cardRows) {
                const { lbl, val } = splitTotalLine(cLine);
                doc.fillColor('#475569').font(FONT_REG).fontSize(8).text(lbl, rightX + 8, innerY);
                if (val) {
                  doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(8).text(val, rightX + 8, innerY, { width: rightW - 16, align: 'right' });
                }
                innerY += 14;
              }
              tY = cardY + cardH + 6;
              tIdx = j;
              continue;
            }

            const { lbl, val } = splitTotalLine(line);
            if (isNetTotal) {
              tY += 4;
              doc.moveTo(rightX, tY).lineTo(rightX + rightW, tY).strokeColor('#0f172a').lineWidth(1).stroke();
              tY += 6;
              doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(10.5).text(lbl, rightX, tY);
              if (val) {
                doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(11).text(val, rightX, tY, { width: rightW, align: 'right' });
              }
              tY += 18;
            } else {
              const isGreenDiscount = /^Discount/i.test(lbl) && val.includes('-');
              doc.fillColor(isGreenDiscount ? '#16a34a' : '#475569').font(FONT_REG).fontSize(8.5).text(lbl, rightX, tY);
              if (val) {
                doc.fillColor(isGreenDiscount ? '#16a34a' : '#1e293b').font(FONT_BOLD).fontSize(8.5).text(val, rightX, tY, { width: rightW, align: 'right' });
              }
              tY += 14;
            }
            tIdx++;
          }
          if (amountInWordsLine) {
            tY += 4;
            doc.fillColor('#475569').font(FONT_REG).fontSize(7.5).text(amountInWordsLine, rightX, tY, { width: rightW });
            tY += doc.heightOfString(amountInWordsLine, { width: rightW }) + 6;
          }
          totalsEndY = tY;
        }

        doc.y = Math.max(dualStartY + bankBoxH, dualStartY + totalsBoxH, totalsEndY) + 16;
      }

      // Render Notes and Signature Footer
      if (notesLines.length > 0 || signatoryLines.length > 0 || signatureBuffer) {
        ensureSpace(48);
        const footerY = doc.y;

        // Notes on left
        if (notesLines.length > 0) {
          const hasExplicitNotesHeading = notesLines.some((l) => /^(?:Notes|Terms)/i.test(l));
          const notesBodyLines = notesLines.filter((l) => !/^(?:Notes & Terms|Terms & Conditions)\s*:?$/i.test(l));
          if (hasExplicitNotesHeading) {
            doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(8.5).text('Notes & Terms:', margin, footerY);
            doc.fillColor('#475569').font(FONT_REG).fontSize(8).text(notesBodyLines.join('\n'), margin, footerY + 12, {
              width: Math.round(contentWidth * 0.55),
            });
          } else {
            doc.fillColor('#475569').font(FONT_REG).fontSize(8).text(notesBodyLines.join('\n'), margin, footerY + 4, {
              width: Math.round(contentWidth * 0.55),
            });
          }
        }

        // Signatory on right
        const signW = Math.round(contentWidth * 0.40);
        const signX = margin + contentWidth - signW;
        const forLine = signatoryLines.find((l) => /^For /i.test(l));
        const authLine = signatoryLines.find((l) => /Authori[sz]ed/i.test(l)) || 'Authorized Signatory';
        const signerNameLines = signatoryLines.filter(
          (l) => l !== forLine && l !== authLine
        );
        let signBottomY = footerY;
        if (forLine) {
          doc.fillColor('#475569').font(FONT_REG).fontSize(8).text(forLine, signX, signBottomY, {
            width: signW,
            align: 'right',
          });
          signBottomY += 14;
        }
        if (authLine && signerNameLines.length > 0) {
          doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(8.5).text(authLine, signX, signBottomY, {
            width: signW,
            align: 'right',
          });
          signBottomY += 12;
        }
        if (signatureBuffer) {
          try {
            doc.image(signatureBuffer, margin + contentWidth - 90, signBottomY, { fit: [90, 30] });
            signBottomY += 34;
          } catch (_) { }
        } else if (signerNameLines.length === 0) {
          signBottomY += 24;
        }

        if (signerNameLines.length > 0) {
          doc.fillColor('#1e293b').font(FONT_REG).fontSize(8.5).text(signerNameLines.join(' '), signX, signBottomY, {
            width: signW,
            align: 'right',
          });
          signBottomY += 14;
        } else {
          doc.fillColor('#0f172a').font(FONT_BOLD).fontSize(8.5).text(authLine, signX, signBottomY, {
            width: signW,
            align: 'right',
          });
        }
        doc.y = signBottomY + 16;
      }

      // Any remaining misc lines
      for (const m of miscLines) {
        if (typeof m === 'string' || m.text) {
          const txt = m.text || m;
          ensureSpace(14);
          doc.fillColor('#475569').font(FONT_REG).fontSize(fontSize).text(txt, margin, doc.y, { width: contentWidth });
        }
      }
    }

    // Draw watermark onto every generated page if present in compiled HTML
    const wmMatch = String(renderedHtml || '').match(
      /<div[^>]*?(?:data-watermark=["'](image|text)["']|class=["'][^"']*watermark-overlay[^"']*["'])[^>]*>([\s\S]*?)<\/div>/i
    );
    if (wmMatch) {
      const wmTag = wmMatch[0];
      const wmKind = (wmMatch[1] || '').toLowerCase();
      const wmInner = wmMatch[2] || '';
      const opMatch = wmTag.match(/opacity\s*:\s*([0-9.]+)/i);
      const rotMatch = wmTag.match(/rotate\(\s*([-+]?\d*\.?\d+)deg\s*\)/i);
      const topMatch = wmTag.match(/top\s*:\s*(\d+(?:\.\d+)?)%/i);
      const opacityVal = opMatch ? Math.max(0.05, Math.min(0.13, parseFloat(opMatch[1]))) : 0.11;
      const rotVal = rotMatch ? parseFloat(rotMatch[1]) : -35;
      const topPct = topMatch ? parseFloat(topMatch[1]) / 100 : 0.5;

      const imgSrcMatch = wmInner.match(/<img[^>]*src=["']([^"']+)["']/i);
      let wmImgBuffer = null;
      if ((wmKind === 'image' || imgSrcMatch) && imgSrcMatch?.[1]) {
        const b64Match = imgSrcMatch[1].match(/^data:image\/(?:png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/i);
        if (b64Match) {
          try {
            wmImgBuffer = Buffer.from(b64Match[1], 'base64');
          } catch (_) { }
        }
      }

      const textMatch = wmInner.match(/<text[^>]*>([\s\S]*?)<\/text>/i);
      const colorMatch = wmInner.match(/fill=["']([^"']+)["']/i);
      const wmText = textMatch
        ? textMatch[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim()
        : wmInner.replace(/<[^>]+>/g, '').trim();
      const wmColor = colorMatch ? colorMatch[1] : '#64748b';

      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const cx = doc.page.width / 2;
        const cy = doc.page.height * topPct;
        doc.save();
        doc.opacity(opacityVal);
        doc.rotate(rotVal, { origin: [cx, cy] });
        if (wmImgBuffer) {
          try {
            const fitW = Math.round(doc.page.width * 0.6);
            const fitH = Math.round(doc.page.height * 0.45);
            doc.image(wmImgBuffer, cx - fitW / 2, cy - fitH / 2, { fit: [fitW, fitH], align: 'center', valign: 'center' });
          } catch (_) { }
        } else if (wmText) {
          doc.fillColor(wmColor).font(FONT_BOLD).fontSize(isThermal ? 22 : 52).text(wmText, 24, cy - 28, {
            width: doc.page.width - 48,
            align: 'center',
          });
        }
        doc.restore();
      }
    }

    doc.end();
  });
}

/**
 * Generates high-fidelity PDF bytes + renderer metadata ('chromium' or 'pdfkit-fallback')
 * from compiled template HTML.
 */
export async function generatePdfResult(renderedHtml, options = {}) {
  const { db = null, forceHtmlPdf = false } = options;
  const htmlWithAssets = await inlineHtmlAssetsForPdf(renderedHtml, db);

  const shouldUseBrowser = !process.env.VITEST || forceHtmlPdf;
  if (shouldUseBrowser) {
    const printableHtml = prepareHtmlForPdf(htmlWithAssets, options);

    // 1. Try Puppeteer first (best vector quality, waits for fonts & assets, respects @page CSS)
    try {
      const puppeteerBuffer = await renderHtmlWithPuppeteer(printableHtml, options);
      if (puppeteerBuffer && puppeteerBuffer.length > 0) {
        return { buffer: puppeteerBuffer, renderer: 'chromium' };
      }
    } catch (puppeteerErr) {
      console.warn('[PDF Engine] Puppeteer PDF rendering failed, attempting CLI Chrome fallback:', puppeteerErr?.message);
    }

    // 2. Fall back to Headless Chrome CLI if Puppeteer fails
    const chromePath = findChromiumExecutable();
    if (chromePath) {
      try {
        const buffer = await renderHtmlWithHeadlessChrome(chromePath, printableHtml);
        return { buffer, renderer: 'chromium' };
      } catch (chromeErr) {
        console.warn('[PDF Engine] Headless Chrome CLI PDF rendering failed, falling back to PDFKit:', chromeErr?.message);
      }
    }
  }

  const buffer = await renderStructuredPdfKitFallback(htmlWithAssets, options);
  return { buffer, renderer: 'pdfkit-fallback' };
}

/**
 * Generates high-fidelity PDF document buffer directly from compiled template HTML
 * using Headless Chromium so downloaded PDFs match Print Preview accurately,
 * with a structured PDFKit fallback if Chromium is unavailable.
 */
export async function generatePdfBuffer(renderedHtml, options = {}) {
  const result = await generatePdfResult(renderedHtml, options);
  return result.buffer;
}
