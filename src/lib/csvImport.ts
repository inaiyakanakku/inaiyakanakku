// `xlsx` (~400KB) is loaded on-demand only when parsing/generating Excel workbooks.

export interface ImportFieldSpec {
  key: string;
  label: string;
  required: boolean;
  autoPopulated?: boolean;
  autoPopulatedHint?: string;
  fieldType?: string;
  synonyms: string[];
}

export interface ParsedCsvData {
  headers: string[];
  rows: Record<string, string>[];
}

export interface ImportTargetModuleOption {
  id: string; // e.g., 'CUSTOMERS', 'PRODUCTS', 'EXPENSES', 'ACCOUNTS', or 'custom:<api_name>'
  label: string;
  isSystem: boolean;
  customApiName?: string;
  description: string;
}

export const SYSTEM_IMPORT_TARGETS: ImportTargetModuleOption[] = [
  {
    id: 'CUSTOMERS',
    label: 'Customers',
    isSystem: true,
    description: 'Import retail, wholesale, and GST-registered customer accounts',
  },
  {
    id: 'PRODUCTS',
    label: 'Products',
    isSystem: true,
    description: 'Import catalog items, HSN/SAC codes, pricing, and opening stock',
  },
  {
    id: 'EXPENSES',
    label: 'Expenses',
    isSystem: true,
    description: 'Import vendor bills, expense categories, tax amounts, and payouts',
  },
  {
    id: 'ACCOUNTS',
    label: 'Accounts',
    isSystem: true,
    description: 'Import chart of accounts ledgers and opening balances',
  },
  {
    id: 'INVOICES',
    label: 'Invoices',
    isSystem: true,
    description: 'Import sales invoices with customer matching, dates, tax, and totals',
  },
];

export const SYSTEM_IMPORT_FIELDS: Record<string, ImportFieldSpec[]> = {
  CUSTOMERS: [
    {
      key: 'displayName',
      label: 'Customer / Trade Name',
      required: true,
      synonyms: ['customer name', 'display name', 'display_name', 'name', 'party name', 'buyer', 'client name'],
    },
    {
      key: 'customerCode',
      label: 'Customer Code',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Auto-generated as CUST-IMP-... if left unmapped',
      synonyms: ['customer code', 'customer_code', 'code', 'cust code', 'account code'],
    },
    {
      key: 'customerType',
      label: 'Customer Type (RETAIL / WHOLESALE / CORPORATE)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to RETAIL',
      synonyms: ['customer type', 'customer_type', 'type', 'segment'],
    },
    {
      key: 'phone',
      label: 'Phone Number',
      required: false,
      synonyms: ['phone', 'mobile', 'phone number', 'mobile number', 'contact no', 'telephone'],
    },
    {
      key: 'email',
      label: 'Email Address',
      required: false,
      synonyms: ['email', 'email address', 'e-mail', 'mail'],
    },
    {
      key: 'gstin',
      label: 'GSTIN (15-char)',
      required: false,
      synonyms: ['gstin', 'gst', 'gst number', 'gst no', 'gst_no', 'tax id'],
    },
    {
      key: 'legalName',
      label: 'Legal Name',
      required: false,
      synonyms: ['legal name', 'legal_name', 'company name', 'business name'],
    },
    {
      key: 'billingAddress',
      label: 'Billing Street / Full Address',
      required: false,
      synonyms: ['billing address', 'billing_address', 'address', 'billing street'],
    },
    {
      key: 'billingAddressLine1',
      label: 'Billing Address Line 1',
      required: false,
      synonyms: ['billing address line 1', 'billing_address_line1', 'billing line 1', 'address line 1', 'street line 1'],
    },
    {
      key: 'billingAddressLine2',
      label: 'Billing Address Line 2',
      required: false,
      synonyms: ['billing address line 2', 'billing_address_line2', 'billing line 2', 'address line 2', 'street line 2'],
    },
    {
      key: 'billingCity',
      label: 'Billing City',
      required: false,
      synonyms: ['billing city', 'billing_city', 'city', 'town'],
    },
    {
      key: 'billingState',
      label: 'Billing State',
      required: false,
      synonyms: ['billing state', 'billing_state', 'state', 'province', 'region'],
    },
    {
      key: 'billingPincode',
      label: 'Billing Pin / Postal Code',
      required: false,
      synonyms: ['billing pin', 'billing pincode', 'billing_pincode', 'billing postal code', 'pin', 'pin code', 'pincode', 'postal code', 'zip', 'zip code'],
    },
    {
      key: 'billingCountry',
      label: 'Billing Country',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to India if left unmapped',
      synonyms: ['billing country', 'billing_country', 'country'],
    },
    {
      key: 'shippingAddress',
      label: 'Shipping Street / Full Address',
      required: false,
      synonyms: ['shipping address', 'shipping_address', 'delivery address', 'shipping street'],
    },
    {
      key: 'shippingAddressLine1',
      label: 'Shipping Address Line 1',
      required: false,
      synonyms: ['shipping address line 1', 'shipping_address_line1', 'shipping line 1'],
    },
    {
      key: 'shippingAddressLine2',
      label: 'Shipping Address Line 2',
      required: false,
      synonyms: ['shipping address line 2', 'shipping_address_line2', 'shipping line 2'],
    },
    {
      key: 'shippingCity',
      label: 'Shipping City',
      required: false,
      synonyms: ['shipping city', 'shipping_city', 'delivery city'],
    },
    {
      key: 'shippingState',
      label: 'Shipping State',
      required: false,
      synonyms: ['shipping state', 'shipping_state', 'delivery state'],
    },
    {
      key: 'shippingPincode',
      label: 'Shipping Pin / Postal Code',
      required: false,
      synonyms: ['shipping pin', 'shipping pincode', 'shipping_pincode', 'shipping postal code', 'shipping zip', 'delivery pin'],
    },
    {
      key: 'shippingCountry',
      label: 'Shipping Country',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to Billing Country if unmapped',
      synonyms: ['shipping country', 'shipping_country', 'delivery country'],
    },
    {
      key: 'notes',
      label: 'Notes',
      required: false,
      synonyms: ['notes', 'remarks', 'comments'],
    },
  ],
  PRODUCTS: [
    {
      key: 'name',
      label: 'Product / Item Name',
      required: true,
      synonyms: ['product name', 'item name', 'name', 'title', 'product', 'item'],
    },
    {
      key: 'sku',
      label: 'SKU / Barcode',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Auto-generated as SKU-IMP-... if left unmapped',
      synonyms: ['sku', 'barcode', 'item code', 'product code', 'code'],
    },
    {
      key: 'hsnSac',
      label: 'HSN / SAC Code',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 1904 if unmapped',
      synonyms: ['hsn', 'hsn code', 'hsn_sac', 'hsn/sac', 'sac'],
    },
    {
      key: 'sellingPrice',
      label: 'Selling Price (Unit Rate)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 100 if unmapped',
      synonyms: ['selling price', 'selling_price', 'price', 'rate', 'unit rate', 'mrp', 'unit_price'],
    },
    {
      key: 'taxRate',
      label: 'GST Tax Rate (%)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 5% if unmapped',
      synonyms: ['tax rate', 'tax_rate', 'gst %', 'gst rate', 'tax'],
    },
    {
      key: 'measurementType',
      label: 'Measurement Type (QUANTITY / WEIGHT / VOLUME)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to QUANTITY',
      synonyms: ['measurement type', 'measurement_type', 'measurement', 'unit type'],
    },
    {
      key: 'stockQuantity',
      label: 'Opening Stock Quantity',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 0 if unmapped',
      synonyms: ['stock quantity', 'stock_quantity', 'opening stock', 'stock', 'qty', 'quantity'],
    },
    {
      key: 'description',
      label: 'Description',
      required: false,
      synonyms: ['description', 'desc', 'details', 'notes'],
    },
  ],
  EXPENSES: [
    {
      key: 'categoryName',
      label: 'Expense Category',
      required: true,
      synonyms: ['category', 'category name', 'category_name', 'expense category', 'head'],
    },
    {
      key: 'amount',
      label: 'Base Amount',
      required: true,
      synonyms: ['amount', 'base amount', 'net amount', 'subtotal', 'value'],
    },
    {
      key: 'expenseNumber',
      label: 'Expense #',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Auto-generated as EXP-IMP-... if left unmapped',
      synonyms: ['expense number', 'expense_number', 'expense #', 'bill no', 'voucher no'],
    },
    {
      key: 'vendorName',
      label: 'Vendor / Payee Name',
      required: false,
      synonyms: ['vendor', 'vendor name', 'vendor_name', 'payee', 'supplier', 'party'],
    },
    {
      key: 'taxAmount',
      label: 'GST / Tax Amount',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 0 if unmapped',
      synonyms: ['tax amount', 'tax_amount', 'tax', 'gst', 'gst amount'],
    },
    {
      key: 'paymentMethod',
      label: 'Payment Method (BANK_TRANSFER / CASH / UPI / CARD)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to BANK_TRANSFER',
      synonyms: ['payment method', 'payment_method', 'mode', 'payment mode'],
    },
    {
      key: 'expenseDate',
      label: 'Expense Date (YYYY-MM-DD)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to today’s date',
      synonyms: ['expense date', 'expense_date', 'date', 'bill date'],
    },
    {
      key: 'referenceNumber',
      label: 'Reference / Invoice #',
      required: false,
      synonyms: ['reference number', 'reference_number', 'reference', 'ref', 'utr'],
    },
    {
      key: 'notes',
      label: 'Notes / Memo',
      required: false,
      synonyms: ['notes', 'memo', 'description', 'remarks'],
    },
  ],
  ACCOUNTS: [
    {
      key: 'accountCode',
      label: 'Account Code',
      required: true,
      synonyms: ['account code', 'account_code', 'code', 'ledger code'],
    },
    {
      key: 'accountName',
      label: 'Account Name',
      required: true,
      synonyms: ['account name', 'account_name', 'name', 'ledger name', 'title'],
    },
    {
      key: 'accountType',
      label: 'Account Type (ASSET / LIABILITY / EQUITY / REVENUE / EXPENSE)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to ASSET',
      synonyms: ['account type', 'account_type', 'type'],
    },
    {
      key: 'classification',
      label: 'Classification',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to CURRENT_ASSET',
      synonyms: ['classification', 'group', 'sub group', 'category'],
    },
    {
      key: 'balance',
      label: 'Opening Balance',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 0.00',
      synonyms: ['balance', 'opening balance', 'initial balance', 'amount'],
    },
    {
      key: 'currency',
      label: 'Currency',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to INR',
      synonyms: ['currency', 'curr'],
    },
  ],
  INVOICES: [
    {
      key: 'invoiceNumber',
      label: 'Invoice Number',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Auto-generated if blank',
      synonyms: ['invoice number', 'invoice_number', 'invoice no', 'bill number', 'number', 'inv no'],
    },
    {
      key: 'customerName',
      label: 'Customer Name',
      required: true,
      synonyms: ['customer name', 'customer_name', 'customer', 'party name', 'buyer', 'client name'],
    },
    {
      key: 'issueDate',
      label: 'Invoice Date (YYYY-MM-DD)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to today',
      synonyms: ['issue date', 'issue_date', 'invoice date', 'date'],
    },
    {
      key: 'dueDate',
      label: 'Due Date (YYYY-MM-DD)',
      required: false,
      synonyms: ['due date', 'due_date'],
    },
    {
      key: 'status',
      label: 'Status (DRAFT / ISSUED / PAID / PARTIALLY_PAID / OVERDUE)',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to ISSUED',
      synonyms: ['status', 'invoice status'],
    },
    {
      key: 'subtotal',
      label: 'Subtotal / Taxable Value',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to Grand Total minus Tax',
      synonyms: ['subtotal', 'sub total', 'taxable value', 'base amount'],
    },
    {
      key: 'taxTotal',
      label: 'Tax / GST Total',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 0.00',
      synonyms: ['tax total', 'tax_total', 'tax', 'gst', 'gst amount'],
    },
    {
      key: 'grandTotal',
      label: 'Grand Total',
      required: true,
      synonyms: ['grand total', 'grand_total', 'total', 'total amount', 'invoice total', 'amount'],
    },
    {
      key: 'amountPaid',
      label: 'Amount Paid',
      required: false,
      autoPopulated: true,
      autoPopulatedHint: 'Defaults to 0 (or Grand Total if PAID)',
      synonyms: ['amount paid', 'amount_paid', 'paid', 'received'],
    },
    {
      key: 'notes',
      label: 'Notes / Remarks',
      required: false,
      synonyms: ['notes', 'memo', 'remarks'],
    },
  ],
};

/** RFC-4180 CSV parser returning headers and row objects indexed by header name. */
export function parseCsvText(csvText: string): ParsedCsvData {
  if (!csvText || typeof csvText !== 'string' || !csvText.trim()) {
    return { headers: [], rows: [] };
  }
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (ch === '"') {
      if (insideQuotes && next === '"') {
        currentField += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (ch === ',' && !insideQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((ch === '\r' || ch === '\n') && !insideQuotes) {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      matrix.push(currentRow);
    }
  }

  if (matrix.length === 0) return { headers: [], rows: [] };

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const headers = matrix[0].map((h, idx) => {
    const clean = h.trim();
    return clean && !FORBIDDEN_KEYS.has(clean) ? clean : `Column_${idx + 1}`;
  });
  const rows = matrix.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (!FORBIDDEN_KEYS.has(h)) {
        record[h] = cells[idx] !== undefined ? cells[idx] : '';
      }
    });
    return record;
  });

  return { headers, rows };
}

function normalizeToken(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Automatically maps module target fields to detected CSV header names based on
 * exact name match, api_name match, or known synonyms. Returns { [fieldKey]: csvHeader }.
 */
export function autoMapCsvColumns(
  csvHeaders: string[],
  fields: ImportFieldSpec[]
): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();
  const normalizedHeaders = csvHeaders.map((h) => ({
    raw: h,
    norm: normalizeToken(h),
    compact: normalizeToken(h).replace(/\s+/g, ''),
  }));

  const prioritized = [...fields.filter((f) => f.required), ...fields.filter((f) => !f.required)];

  // Pass 1: exact normalized match across all fields before partial matching
  for (const field of prioritized) {
    const candidates = [field.key, field.label, ...(field.synonyms || [])];
    for (const c of candidates) {
      const nc = normalizeToken(c);
      const cc = nc.replace(/\s+/g, '');
      const found = normalizedHeaders.find(
        (h) => !usedHeaders.has(h.raw) && (h.norm === nc || h.compact === cc)
      );
      if (found) {
        mapping[field.key] = found.raw;
        usedHeaders.add(found.raw);
        break;
      }
    }
  }

  // Pass 2: partial word containment for remaining unmapped fields
  for (const field of prioritized) {
    if (mapping[field.key]) continue;
    const candidates = [field.key, field.label, ...(field.synonyms || [])];
    for (const c of candidates) {
      const nc = normalizeToken(c);
      if (nc.length < 3) continue;
      const found = normalizedHeaders.find(
        (h) => !usedHeaders.has(h.raw) && (h.norm.includes(nc) || nc.includes(h.norm))
      );
      if (found) {
        mapping[field.key] = found.raw;
        usedHeaders.add(found.raw);
        break;
      }
    }
  }

  return mapping;
}

export function buildCustomModuleImportFields(rawFields: any[]): ImportFieldSpec[] {
  if (!Array.isArray(rawFields)) return [];
  return rawFields.map((f) => {
    const isAutoNumber = f.field_type === 'AUTO_NUMBER';
    const hasDefault = f.default_value !== undefined && f.default_value !== null && String(f.default_value).trim() !== '';
    return {
      key: f.api_name,
      label: f.label || f.api_name,
      required: Boolean(f.is_required) && !isAutoNumber,
      autoPopulated: isAutoNumber || hasDefault,
      autoPopulatedHint: isAutoNumber
        ? 'System Auto-Number generated automatically'
        : hasDefault
        ? `Defaults to "${f.default_value}"`
        : undefined,
      fieldType: f.field_type,
      synonyms: [f.api_name, f.label || f.api_name],
    };
  });
}

export interface ParsedSpreadsheetData extends ParsedCsvData {
  sheetNames: string[];
  activeSheet: string;
}

function formatCellValue(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
    return cell.toISOString().slice(0, 10);
  }
  return String(cell).trim();
}

/**
 * Parses an Excel (.xlsx / .xls) workbook buffer into headers, row objects, and sheet list.
 */
export async function parseSpreadsheetBuffer(
  buffer: ArrayBuffer | Uint8Array,
  preferredSheetName?: string
): Promise<ParsedSpreadsheetData> {
  const XLSX = await import('xlsx');
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const workbook = XLSX.read(bytes, { type: 'array', cellDates: true });
  const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
  if (sheetNames.length === 0) {
    return { headers: [], rows: [], sheetNames: [], activeSheet: '' };
  }

  const activeSheet =
    preferredSheetName && sheetNames.includes(preferredSheetName)
      ? preferredSheetName
      : sheetNames[0];
  const worksheet = workbook.Sheets[activeSheet];
  if (!worksheet) {
    return { headers: [], rows: [], sheetNames, activeSheet };
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  const nonEmptyRows = matrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => formatCellValue(cell).length > 0)
  );
  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [], sheetNames, activeSheet };
  }

  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const headers = nonEmptyRows[0].map((cell, idx) => {
    const label = formatCellValue(cell);
    return label && !FORBIDDEN_KEYS.has(label) ? label : `Column_${idx + 1}`;
  });

  const rows = nonEmptyRows.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (!FORBIDDEN_KEYS.has(header)) {
        record[header] = formatCellValue(cells[idx]);
      }
    });
    return record;
  });

  return { headers, rows, sheetNames, activeSheet };
}

export function isExcelFileName(fileName: string): boolean {
  const lower = String(fileName || '').toLowerCase();
  return lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

export async function parseSpreadsheetFile(
  file: File,
  preferredSheetName?: string
): Promise<ParsedSpreadsheetData> {
  if (isExcelFileName(file.name)) {
    const buffer = await file.arrayBuffer();
    return parseSpreadsheetBuffer(buffer, preferredSheetName);
  }
  const text = await file.text();
  const parsed = parseCsvText(text);
  return {
    ...parsed,
    sheetNames: [],
    activeSheet: '',
  };
}

function getSampleRowValues(targetId: string, fields: ImportFieldSpec[]): string[] {
  const sampleValues: Record<string, Record<string, string>> = {
    CUSTOMERS: {
      displayName: 'Green Valley Organics',
      customerCode: 'CUST-101',
      customerType: 'WHOLESALE',
      phone: '9876543210',
      email: 'orders@greenvalley.in',
      gstin: '33AABCG1234F1Z5',
      legalName: 'Green Valley Organics Pvt Ltd',
      billingAddress: '42 Anna Salai',
      billingAddressLine1: '42 Anna Salai',
      billingAddressLine2: 'Mount Road',
      billingCity: 'Chennai',
      billingState: 'Tamil Nadu',
      billingPincode: '600002',
      billingCountry: 'India',
      shippingAddress: '42 Anna Salai',
      shippingAddressLine1: '42 Anna Salai',
      shippingAddressLine2: 'Mount Road',
      shippingCity: 'Chennai',
      shippingState: 'Tamil Nadu',
      shippingPincode: '600002',
      shippingCountry: 'India',
      notes: 'Preferred wholesale buyer',
    },
    PRODUCTS: {
      name: 'Foxtail Millet 1kg',
      sku: 'MIL-FX-1KG',
      hsnSac: '1008',
      sellingPrice: '140',
      taxRate: '5',
      measurementType: 'QUANTITY',
      stockQuantity: '120',
      description: 'Unpolished organic foxtail millet pack',
    },
    EXPENSES: {
      categoryName: 'Logistics & Freight',
      amount: '2500',
      expenseNumber: 'EXP-101',
      vendorName: 'BlueDart Express',
      taxAmount: '450',
      paymentMethod: 'BANK_TRANSFER',
      expenseDate: new Date().toISOString().slice(0, 10),
      referenceNumber: 'UTR998877',
      notes: 'Monthly dispatch freight bill',
    },
    ACCOUNTS: {
      accountCode: '1050',
      accountName: 'HDFC Current Account',
      accountType: 'ASSET',
      classification: 'CURRENT_ASSET',
      balance: '150000',
      currency: 'INR',
    },
  };

  return fields.map((f) => {
    const preset = sampleValues[targetId]?.[f.key];
    return preset !== undefined ? preset : f.required ? `Sample ${f.label}` : '';
  });
}

export function buildSampleCsvForModule(targetId: string, fields: ImportFieldSpec[]): string {
  const headers = fields.map((f) => `"${f.label.replace(/"/g, '""')}"`);
  const sampleRow = getSampleRowValues(targetId, fields).map(
    (val) => `"${String(val).replace(/"/g, '""')}"`
  );

  return `${headers.join(',')}\n${sampleRow.join(',')}\n`;
}

export async function buildSampleXlsxForModule(
  targetId: string,
  fields: ImportFieldSpec[],
  sheetName = 'Import Template'
): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const headers = fields.map((f) => f.label);
  const sampleRow = getSampleRowValues(targetId, fields);
  const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
  const wb = XLSX.utils.book_new();
  const cleanSheetName = String(sheetName || 'Import Template').slice(0, 31).replace(/[\\/*?:[\]]/g, '');
  XLSX.utils.book_append_sheet(wb, ws, cleanSheetName || 'Import Template');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
