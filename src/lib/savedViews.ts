export type CriteriaOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'greater_than'
  | 'greater_than_or_equal'
  | 'less_than'
  | 'less_than_or_equal'
  | 'is_empty'
  | 'is_not_empty'
  | 'in';

export interface FilterCondition {
  field: string;
  operator: CriteriaOperator;
  value?: any;
}

export interface ViewCriteria {
  match: 'AND' | 'OR';
  conditions: FilterCondition[];
}

export type ViewVisibility = 'PUBLIC' | 'ADMIN_ONLY' | 'SPECIFIC_ROLES' | 'PRIVATE';

export interface SavedView {
  id: string;
  company_id: string;
  entity_type: string;
  name: string;
  description?: string;
  criteria: ViewCriteria;
  visible_columns?: string[];
  sort_field?: string;
  sort_direction?: 'asc' | 'desc';
  visibility: ViewVisibility;
  allowed_roles?: string[];
  is_default: boolean;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: { value: string; label: string }[];
  aliases?: string[];
}

export const MODULE_VIEW_FIELDS: Record<string, FieldDefinition[]> = {
  INVOICES: [
    { key: 'total', label: 'Invoice Total (₹)', type: 'number', aliases: ['grand_total', 'amount', 'total_amount'] },
    {
      key: 'status',
      label: 'Invoice Status',
      type: 'select',
      options: [
        { value: 'DRAFT', label: 'Draft' },
        { value: 'ISSUED', label: 'Issued' },
        { value: 'PAID', label: 'Paid' },
        { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
        { value: 'OVERDUE', label: 'Overdue' },
        { value: 'UNPAID', label: 'Unpaid' },
        { value: 'CANCELLED', label: 'Cancelled' },
      ],
    },
    { key: 'customer_name', label: 'Customer Name', type: 'text', aliases: ['customer', 'client_name'] },
    { key: 'invoice_number', label: 'Invoice #', type: 'text', aliases: ['bill_no', 'doc_number'] },
    { key: 'balance_due', label: 'Balance Due (₹)', type: 'number', aliases: ['balance'] },
    { key: 'issue_date', label: 'Issue Date', type: 'date', aliases: ['date', 'created_at'] },
    { key: 'due_date', label: 'Due Date', type: 'date' },
    {
      key: 'payment_mode',
      label: 'Payment Method',
      type: 'select',
      aliases: ['payment_method', 'mode'],
      options: [
        { value: 'CASH', label: 'Cash' },
        { value: 'UPI', label: 'UPI / QR' },
        { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
        { value: 'CARD', label: 'Card' },
        { value: 'CHEQUE', label: 'Cheque' },
      ],
    },
  ],
  QUOTATIONS: [
    { key: 'total', label: 'Total Value (₹)', type: 'number', aliases: ['grand_total', 'amount'] },
    {
      key: 'status',
      label: 'Proposal Status',
      type: 'select',
      options: [
        { value: 'draft', label: 'Draft' },
        { value: 'sent', label: 'Sent' },
        { value: 'accepted', label: 'Accepted' },
        { value: 'rejected', label: 'Rejected' },
        { value: 'expired', label: 'Expired' },
      ],
    },
    { key: 'customer_name', label: 'Customer Name', type: 'text', aliases: ['customer'] },
    { key: 'quotation_number', label: 'Quotation #', type: 'text' },
    { key: 'issue_date', label: 'Quote Date', type: 'date' },
    { key: 'valid_until', label: 'Valid Until', type: 'date' },
  ],
  ORDERS: [
    { key: 'total', label: 'Order Total (₹)', type: 'number', aliases: ['grand_total', 'amount'] },
    {
      key: 'status',
      label: 'Order Status',
      type: 'select',
      options: [
        { value: 'pending', label: 'Pending' },
        { value: 'confirmed', label: 'Confirmed' },
        { value: 'processing', label: 'Processing' },
        { value: 'shipped', label: 'Shipped' },
        { value: 'delivered', label: 'Delivered' },
        { value: 'cancelled', label: 'Cancelled' },
      ],
    },
    { key: 'customer_name', label: 'Customer Name', type: 'text', aliases: ['customer'] },
    { key: 'order_number', label: 'Order #', type: 'text' },
  ],
  PAYMENTS: [
    { key: 'amount', label: 'Settlement Amount (₹)', type: 'number', aliases: ['total'] },
    {
      key: 'payment_method',
      label: 'Payment Mode',
      type: 'select',
      options: [
        { value: 'cash', label: 'Cash' },
        { value: 'upi', label: 'UPI / QR' },
        { value: 'bank_transfer', label: 'Bank Transfer' },
        { value: 'card', label: 'Card' },
        { value: 'cheque', label: 'Cheque' },
      ],
    },
    { key: 'customer_name', label: 'Customer / Payer', type: 'text', aliases: ['customer'] },
    { key: 'payment_number', label: 'Payment #', type: 'text', aliases: ['receipt_number'] },
    { key: 'payment_date', label: 'Payment Date', type: 'date' },
  ],
  EXPENSES: [
    { key: 'amount', label: 'Expense Amount (₹)', type: 'number', aliases: ['total'] },
    { key: 'category', label: 'Expense Category', type: 'text' },
    { key: 'vendor_name', label: 'Vendor / Payee', type: 'text', aliases: ['vendor'] },
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { value: 'approved', label: 'Approved' },
        { value: 'pending', label: 'Pending' },
        { value: 'reimbursed', label: 'Reimbursed' },
      ],
    },
    { key: 'expense_date', label: 'Expense Date', type: 'date' },
  ],
  CUSTOMERS: [
    { key: 'display_name', label: 'Customer Name', type: 'text', aliases: ['name'] },
    { key: 'email', label: 'Email', type: 'text' },
    { key: 'phone', label: 'Phone', type: 'text' },
    { key: 'city', label: 'City', type: 'text' },
    { key: 'state', label: 'State', type: 'text' },
    { key: 'gstin', label: 'GSTIN', type: 'text' },
    { key: 'credit_limit', label: 'Credit Limit (₹)', type: 'number' },
    { key: 'status', label: 'Status', type: 'select', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }] },
  ],
  PRODUCTS: [
    { key: 'name', label: 'Product Name', type: 'text' },
    { key: 'sku', label: 'SKU / Code', type: 'text' },
    { key: 'category', label: 'Category', type: 'text' },
    { key: 'unit_price', label: 'Selling Price (₹)', type: 'number', aliases: ['price', 'selling_price'] },
    { key: 'purchase_price', label: 'Cost Price (₹)', type: 'number' },
    { key: 'stock_quantity', label: 'Stock Quantity', type: 'number', aliases: ['stock'] },
  ],
};

/**
 * Extracts property from record matching target field or its known aliases
 */
function extractFieldValue(record: any, fieldKey: string, entityType?: string): any {
  if (!record || typeof record !== 'object') return undefined;

  // Direct check
  if (record[fieldKey] !== undefined) return record[fieldKey];

  // Lowercase / trimmed check
  const lowerKey = fieldKey.toLowerCase();
  for (const k of Object.keys(record)) {
    if (k.toLowerCase() === lowerKey) return record[k];
  }

  // Lookup aliases from field definition
  if (entityType && MODULE_VIEW_FIELDS[entityType]) {
    const def = MODULE_VIEW_FIELDS[entityType].find(f => f.key === fieldKey || (f.aliases && f.aliases.includes(fieldKey)));
    if (def) {
      if (record[def.key] !== undefined) return record[def.key];
      if (def.aliases) {
        for (const alias of def.aliases) {
          if (record[alias] !== undefined) return record[alias];
        }
      }
    }
  }

  // Common fallbacks
  if (fieldKey === 'total' || fieldKey === 'amount') {
    return record.grand_total ?? record.total ?? record.amount ?? record.total_amount;
  }
  if (fieldKey === 'customer_name' || fieldKey === 'customer') {
    return record.customer_name ?? record.customer ?? record.client_name ?? record.name;
  }
  if (fieldKey === 'payment_mode' || fieldKey === 'payment_method') {
    return record.payment_mode ?? record.payment_method ?? record.mode;
  }
  if (fieldKey === 'unit_price') {
    return record.unit_price ?? record.price ?? record.selling_price;
  }

  return undefined;
}

/**
 * Evaluates single condition against record value
 */
export function evaluateCondition(recordVal: any, operator: CriteriaOperator, targetVal: any): boolean {
  if (operator === 'is_empty') {
    return recordVal === undefined || recordVal === null || String(recordVal).trim() === '';
  }
  if (operator === 'is_not_empty') {
    return recordVal !== undefined && recordVal !== null && String(recordVal).trim() !== '';
  }

  // If record value is null/undefined for non-empty checks, it's false
  if (recordVal === undefined || recordVal === null) {
    return false;
  }

  // Numeric comparisons
  const isTargetNum = typeof targetVal === 'number' || (!isNaN(Number(targetVal)) && targetVal !== '' && targetVal !== null);
  const isRecordNum = typeof recordVal === 'number' || (!isNaN(Number(recordVal)) && recordVal !== '' && recordVal !== null);

  if (isTargetNum && isRecordNum) {
    const numR = Number(recordVal);
    const numT = Number(targetVal);
    switch (operator) {
      case 'equals': return numR === numT;
      case 'not_equals': return numR !== numT;
      case 'greater_than': return numR > numT;
      case 'greater_than_or_equal': return numR >= numT;
      case 'less_than': return numR < numT;
      case 'less_than_or_equal': return numR <= numT;
      default: break;
    }
  }

  // String comparisons
  const strR = String(recordVal).trim().toLowerCase();
  const strT = String(targetVal ?? '').trim().toLowerCase();

  switch (operator) {
    case 'equals':
      return strR === strT;
    case 'not_equals':
      return strR !== strT;
    case 'contains':
      return strR.includes(strT);
    case 'not_contains':
      return !strR.includes(strT);
    case 'starts_with':
      return strR.startsWith(strT);
    case 'greater_than':
      return strR > strT;
    case 'greater_than_or_equal':
      return strR >= strT;
    case 'less_than':
      return strR < strT;
    case 'less_than_or_equal':
      return strR <= strT;
    case 'in': {
      if (Array.isArray(targetVal)) {
        return targetVal.map(v => String(v).toLowerCase()).includes(strR);
      }
      const parts = String(targetVal).split(',').map(s => s.trim().toLowerCase());
      return parts.includes(strR);
    }
    default:
      return true;
  }
}

/**
 * Evaluates record against full ViewCriteria (AND/OR logic)
 */
export function evaluateRecordAgainstCriteria(
  record: any,
  criteria?: ViewCriteria | null,
  entityType?: string
): boolean {
  if (!criteria || !criteria.conditions || !Array.isArray(criteria.conditions) || criteria.conditions.length === 0) {
    return true;
  }

  const match = (criteria.match || 'AND').toUpperCase();

  if (match === 'OR') {
    return criteria.conditions.some(cond => {
      const val = extractFieldValue(record, cond.field, entityType);
      return evaluateCondition(val, cond.operator, cond.value);
    });
  }

  // Default is 'AND'
  return criteria.conditions.every(cond => {
    const val = extractFieldValue(record, cond.field, entityType);
    return evaluateCondition(val, cond.operator, cond.value);
  });
}
