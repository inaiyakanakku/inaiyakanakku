/**
 * Invoice Download File Name Formula Engine
 * Enables customizable formula syntax with token interpolation and date formatting.
 */

export interface FormulaVariable {
  key: string;
  token: string;
  label: string;
  description: string;
  sampleValue: string;
}

export const FORMULA_VARIABLES: FormulaVariable[] = [
  {
    key: 'customer_name',
    token: '{customer_name}',
    label: 'Customer Name',
    description: 'Billed customer name or organization',
    sampleValue: 'Swayam Organic',
  },
  {
    key: 'invoice_number',
    token: '{invoice_number}',
    label: 'Invoice # / Bill #',
    description: 'Official invoice identifier',
    sampleValue: 'InvoiceNo-105',
  },
  {
    key: 'company_name',
    token: '{company_name}',
    label: 'Company Name',
    description: 'Issuing company trade or legal name',
    sampleValue: 'AK ENTERPRISES',
  },
  {
    key: 'date',
    token: '{date}',
    label: 'Invoice Date',
    description: 'Issue date formatted per defined format',
    sampleValue: '21-10-2026',
  },
  {
    key: 'due_date',
    token: '{due_date}',
    label: 'Due Date',
    description: 'Payment due date formatted per defined format',
    sampleValue: '21-10-2026',
  },
  {
    key: 'grand_total',
    token: '{grand_total}',
    label: 'Total Amount',
    description: 'Grand total invoice amount (numeric)',
    sampleValue: '744',
  },
  {
    key: 'doc_type',
    token: '{doc_type}',
    label: 'Copy / Document Type',
    description: 'Recipient copy (Customer, Transport, Supplier, DeliveryChallan)',
    sampleValue: 'Customer',
  },
];

export interface DateFormatOption {
  key: string;
  label: string;
  sample: string;
  format: (date: Date) => string;
}

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export const DATE_FORMAT_OPTIONS: DateFormatOption[] = [
  {
    key: 'DD-MM-YYYY',
    label: 'DD-MM-YYYY',
    sample: '21-10-2026',
    format: (d) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}-${mm}-${yyyy}`;
    },
  },
  {
    key: 'YYYY-MM-DD',
    label: 'YYYY-MM-DD',
    sample: '2026-10-21',
    format: (d) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${yyyy}-${mm}-${dd}`;
    },
  },
  {
    key: 'DD_MMM_YYYY',
    label: 'DD_MMM_YYYY',
    sample: '21_Oct_2026',
    format: (d) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mmm = MONTH_NAMES_SHORT[d.getMonth()] || 'Oct';
      const yyyy = d.getFullYear();
      return `${dd}_${mmm}_${yyyy}`;
    },
  },
  {
    key: 'DD MMM YYYY',
    label: 'DD MMM YYYY',
    sample: '21 Oct 2026',
    format: (d) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mmm = MONTH_NAMES_SHORT[d.getMonth()] || 'Oct';
      const yyyy = d.getFullYear();
      return `${dd} ${mmm} ${yyyy}`;
    },
  },
  {
    key: 'YYYYMMDD',
    label: 'YYYYMMDD (Compact)',
    sample: '20261021',
    format: (d) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${yyyy}${mm}${dd}`;
    },
  },
  {
    key: 'DDMMYYYY',
    label: 'DDMMYYYY (Compact)',
    sample: '21102026',
    format: (d) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}${mm}${yyyy}`;
    },
  },
];

export interface FormulaPreset {
  id: string;
  name: string;
  formula: string;
  dateFormat: string;
  description: string;
}

export const FORMULA_PRESETS: FormulaPreset[] = [
  {
    id: 'name_date',
    name: 'Name + Date',
    formula: '{customer_name}_{date}',
    dateFormat: 'DD-MM-YYYY',
    description: 'e.g. Swayam Organic_21-10-2026',
  },
  {
    id: 'bill_company',
    name: 'Bill # + Company Name',
    formula: '{invoice_number}_{company_name}',
    dateFormat: 'DD-MM-YYYY',
    description: 'e.g. InvoiceNo-105_AK ENTERPRISES',
  },
  {
    id: 'name_bill_date',
    name: 'Name + Bill # + Date',
    formula: '{customer_name}_{invoice_number}_{date}',
    dateFormat: 'DD-MM-YYYY',
    description: 'e.g. Swayam Organic_InvoiceNo-105_21-10-2026',
  },
  {
    id: 'bill_date',
    name: 'Bill # + Date',
    formula: '{invoice_number}_{date}',
    dateFormat: 'YYYY-MM-DD',
    description: 'e.g. InvoiceNo-105_2026-10-21',
  },
  {
    id: 'company_bill',
    name: 'Company + Bill #',
    formula: '{company_name}_{invoice_number}',
    dateFormat: 'DD-MM-YYYY',
    description: 'e.g. AK ENTERPRISES_InvoiceNo-105',
  },
  {
    id: 'name_bill',
    name: 'Name + Bill #',
    formula: '{customer_name}_{invoice_number}',
    dateFormat: 'DD-MM-YYYY',
    description: 'e.g. Swayam Organic_InvoiceNo-105',
  },
];

export const DEFAULT_FORMULA = '{invoice_number}_{company_name}';
export const DEFAULT_DATE_FORMAT = 'DD-MM-YYYY';

export interface InvoiceContext {
  invoiceNumber?: string;
  customerName?: string;
  companyName?: string;
  issueDate?: string | Date;
  dueDate?: string | Date;
  grandTotal?: number | string;
  docType?: string;
}

/**
 * Format date string or object according to chosen format key
 */
export function formatFormulaDate(dateInput: string | Date | undefined, formatKey: string = 'DD-MM-YYYY'): string {
  if (!dateInput) return '';
  let dateObj: Date;
  if (typeof dateInput === 'string') {
    dateObj = new Date(dateInput);
    if (isNaN(dateObj.getTime())) {
      return dateInput;
    }
  } else {
    dateObj = dateInput;
  }

  const formatter = DATE_FORMAT_OPTIONS.find((f) => f.key === formatKey) || DATE_FORMAT_OPTIONS[0];
  return formatter.format(dateObj);
}

/**
 * Sanitize string for valid file naming across Windows, macOS, and Linux
 */
export function sanitizeFilename(name: string): string {
  return name
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
}

/**
 * Evaluates the filename formula with the provided invoice context.
 * Returns the final filename WITHOUT extension.
 */
export function evaluateFilenameFormula(
  formula: string = DEFAULT_FORMULA,
  context: InvoiceContext = {},
  dateFormat: string = DEFAULT_DATE_FORMAT
): string {
  if (!formula || !formula.trim()) {
    formula = DEFAULT_FORMULA;
  }

  const formattedDate = formatFormulaDate(context.issueDate || new Date(), dateFormat);
  const formattedDueDate = formatFormulaDate(context.dueDate || context.issueDate || new Date(), dateFormat);

  const totalNum = Number(context.grandTotal ?? 0);
  const formattedTotal = isNaN(totalNum) ? '0' : String(Math.round(totalNum));

  // Map variable replacements
  const replacements: Record<string, string> = {
    '{customer_name}': context.customerName?.trim() || 'Customer',
    '{invoice_number}': context.invoiceNumber?.trim() || 'Invoice',
    '{company_name}': context.companyName?.trim() || 'AK ENTERPRISES',
    '{date}': formattedDate,
    '{due_date}': formattedDueDate,
    '{grand_total}': formattedTotal,
    '{doc_type}': context.docType?.trim() || 'Customer',
    // Support bracket syntax as well [Customer Name], [Date], etc.
    '[customer_name]': context.customerName?.trim() || 'Customer',
    '[invoice_number]': context.invoiceNumber?.trim() || 'Invoice',
    '[company_name]': context.companyName?.trim() || 'AK ENTERPRISES',
    '[date]': formattedDate,
    '[due_date]': formattedDueDate,
    '[grand_total]': formattedTotal,
    '[doc_type]': context.docType?.trim() || 'Customer',
  };

  let resolved = formula;
  for (const [token, val] of Object.entries(replacements)) {
    // Case-insensitive token replacement
    const regex = new RegExp(token.replace(/[[\]{}]/g, '\\$&'), 'gi');
    resolved = resolved.replace(regex, val);
  }

  const cleaned = sanitizeFilename(resolved);
  return cleaned || 'Invoice';
}

/**
 * Storage helpers for persisting formula configuration in localStorage and company_settings
 */
const STORAGE_FORMULA_KEY = 'billing_invoice_filename_formula';
const STORAGE_DATE_FORMAT_KEY = 'billing_invoice_filename_date_format';

export function getSavedFilenameFormula(): string {
  try {
    const saved = localStorage.getItem(STORAGE_FORMULA_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {}
  return DEFAULT_FORMULA;
}

export function getSavedDateFormat(): string {
  try {
    const saved = localStorage.getItem(STORAGE_DATE_FORMAT_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {}
  return DEFAULT_DATE_FORMAT;
}

export function saveFilenameFormulaSettings(formula: string, dateFormat: string): void {
  try {
    localStorage.setItem(STORAGE_FORMULA_KEY, formula);
    localStorage.setItem(STORAGE_DATE_FORMAT_KEY, dateFormat);
  } catch {}
}
