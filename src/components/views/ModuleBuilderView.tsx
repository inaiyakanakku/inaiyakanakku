import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Layers,
  Plus,
  Search,
  Settings2,
  Trash2,
  Edit2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Hash,
  Eye,
  EyeOff,
  Sliders,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Cpu,
  Clock,
  Tag,
  Boxes,
  FileCode,
  X,
  Check,
  ChevronRight,
  HelpCircle,
  Type,
  AlignLeft,
  Mail,
  Phone,
  ListFilter,
  Tags,
  Calendar,
  IndianRupee,
  CheckSquare,
  Link2,
  Calculator,
  User,
  Paperclip,
  Image as ImageIcon,
  Sigma,
  CircleDot,
  Table as TableIcon,
  PlusSquare,
  GitBranch,
  MoreHorizontal,
  FolderKanban,
  LayoutTemplate,
  ToggleLeft,
  ToggleRight,
  Columns,
  Maximize2,
  Copy,
  ChevronDown,
  Info,
  ExternalLink,
  ChevronUp,
  GripVertical,
  SlidersHorizontal,
  Bookmark,
  Share2,
  Pencil,
  AlertTriangle,
  Receipt,
  Users,
  Package,
  CreditCard,
  Building2,
  ShoppingBag,
  FileSpreadsheet,
  Lock,
  Save,
} from 'lucide-react';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { ModuleOrderOrganizer } from '@/components/common/ModuleOrderOrganizer';
import {
  DEFAULT_MODULE_NAV_CONFIG,
  normalizeModuleNavigationConfig,
  type CustomModuleSummary,
  type ModuleNavigationConfig,
} from '@/lib/modulesConfig';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appPrompt } from '@/lib/appDialog';

export type ModuleViewMode = 'create' | 'quick-create' | 'detail-view' | 'quick-view' | 'canvas-free-flow';

export interface CustomFieldOption {
  id?: string;
  label: string;
  value: string;
  displayOrder?: number;
  isDefault?: boolean;
}

export interface CustomField {
  id: string;
  api_name: string;
  label: string;
  field_type: string;
  is_required: boolean;
  is_unique?: boolean;
  is_custom?: boolean;
  default_value?: string;
  help_text?: string;
  display_order: number;
  colSpan?: 1 | 2 | 3;
  section?: string;
  status?: 'ACTIVE' | 'DEPRECATED' | 'ARCHIVED';
  options?: CustomFieldOption[];
  placeholder?: string;
  currency_symbol?: string;
  min_value?: number;
  max_value?: number;
  auto_number_prefix?: string;
  auto_number_starting?: number;
  auto_number_digits?: number;
  date_default_today?: boolean;
  checkbox_default?: boolean;
  lookup_target_module?: string;
}

export interface CustomSection {
  id: string;
  title: string;
  description?: string;
  isCollapsible?: boolean;
  columns?: 1 | 2 | 3;
}

export interface SubformBlock {
  id: string;
  title: string;
  fields: { key: string; label: string; type: string; width?: string }[];
}

export interface CanvasSlot {
  id: string;
  widget: 'STAT_CARD' | 'KEY_VALUE' | 'ITEMS_TABLE' | 'BADGE' | 'CARD_PANEL' | 'TEXTAREA_BLOCK' | 'FIELD';
  title?: string;
  fieldKey?: string;
  fieldId?: string;
  fieldLabel?: string;
  fieldType?: string;
  colSpan?: number;
  widthPercent?: number;
}

export interface CanvasRow {
  id: string;
  title: string;
  layout: '1-col' | '2-col' | '3-col' | 'asymmetric' | 'custom';
  slots: CanvasSlot[];
}

export interface CustomModule {
  id: string;
  api_name: string;
  label_singular: string;
  label_plural: string;
  description?: string;
  icon: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  version: number;
  is_system?: boolean;
  module_type?: 'SYSTEM' | 'CUSTOM';
  shared_to?: string;
  last_modified?: string;
  last_modified_by?: string;
  avatar_url?: string;
  has_owner?: boolean;
  has_auto_number?: boolean;
  auto_number_prefix?: string;
  auto_number_width?: number;
  has_image?: boolean;
  has_timeline?: boolean;
  has_attachments?: boolean;
  field_count?: string | number;
  record_count?: string | number;
  fields?: CustomField[];
  sections?: CustomSection[];
  subforms?: SubformBlock[];
  canvasRows?: CanvasRow[];
}

interface ModuleBuilderViewProps {
  token: string;
  companyId: string;
  permissions?: string[];
  mode?: 'list' | 'builder';
  onModeChange?: (mode: 'list' | 'builder') => void;
  hideInnerBackButton?: boolean;
  initialModuleId?: string;
  initialCreate?: boolean;
  initialEdit?: boolean;
  moduleNavigationConfig?: ModuleNavigationConfig;
  onUpdateModuleNavigationConfig?: (config: ModuleNavigationConfig) => void;
  customModules?: CustomModuleSummary[];
  onPermanentDeleteCustomModule?: (mod: CustomModuleSummary) => Promise<void> | void;
  onModulesChanged?: () => void;
}

// 23 curated field types grouped by functional domain
export const PALETTE_CATEGORIES = [
  {
    name: 'Basic Text & Contact',
    items: [
      { type: 'SINGLE_LINE', label: 'Single Line', icon: Type, defaultLabel: 'Short Text' },
      { type: 'MULTI_LINE', label: 'Multi-Line', icon: AlignLeft, defaultLabel: 'Description / Notes' },
      { type: 'EMAIL', label: 'Email', icon: Mail, defaultLabel: 'Contact Email' },
      { type: 'PHONE', label: 'Phone', icon: Phone, defaultLabel: 'Phone Number' },
    ],
  },
  {
    name: 'Choices & Selection',
    items: [
      { type: 'PICK_LIST', label: 'Pick List', icon: ListFilter, defaultLabel: 'Select Option' },
      { type: 'MULTI_SELECT', label: 'Multi-Select', icon: Tags, defaultLabel: 'Tag Selections' },
      { type: 'CHECKBOX', label: 'Checkbox', icon: CheckSquare, defaultLabel: 'Verified Checkbox' },
      { type: 'RADIO_BUTTON', label: 'Radio Button', icon: CircleDot, defaultLabel: 'Choice Radio' },
    ],
  },
  {
    name: 'Date & Time',
    items: [
      { type: 'DATE', label: 'Date', icon: Calendar, defaultLabel: 'Calendar Date' },
      { type: 'DATE_TIME', label: 'Date/Time', icon: Clock, defaultLabel: 'Timestamp' },
    ],
  },
  {
    name: 'Numeric & Commercial',
    items: [
      { type: 'NUMBER', label: 'Number', icon: Hash, defaultLabel: 'Quantity' },
      { type: 'AUTO_NUMBER', label: 'Auto-Number', icon: Hash, defaultLabel: 'Reference Sequence' },
      { type: 'CURRENCY', label: 'Currency', icon: IndianRupee, defaultLabel: 'Amount (₹)' },
      { type: 'DECIMAL', label: 'Decimal', icon: Hash, defaultLabel: 'Precise Decimal' },
      { type: 'PERCENT', label: 'Percent', icon: Hash, defaultLabel: 'Discount / Rate %' },
      { type: 'LONG_INTEGER', label: 'Long Integer', icon: Hash, defaultLabel: 'Big Integer' },
    ],
  },
  {
    name: 'Advanced & System Links',
    items: [
      { type: 'LOOKUP', label: 'Lookup Relation', icon: Search, defaultLabel: 'Linked Record' },
      { type: 'USER', label: 'User / Staff', icon: User, defaultLabel: 'Assigned User' },
      { type: 'FORMULA', label: 'Formula Calculation', icon: Calculator, defaultLabel: 'Computed Total' },
      { type: 'URL', label: 'Web URL', icon: Link2, defaultLabel: 'Portal / Link' },
      { type: 'FILE_UPLOAD', label: 'File Attachment', icon: Paperclip, defaultLabel: 'Document PDF' },
      { type: 'IMAGE_UPLOAD', label: 'Image Upload', icon: ImageIcon, defaultLabel: 'Inspection Photo' },
      { type: 'ROLLUP_SUMMARY', label: 'Rollup Summary', icon: Sigma, defaultLabel: 'Subtotal Rollup' },
    ],
  },
];

const ALL_PALETTE_FIELDS = PALETTE_CATEGORIES.flatMap((c) => c.items);

// 6 Core System Modules Catalog
export const SYSTEM_MODULES_CATALOG: CustomModule[] = [
  {
    id: 'sys-invoices',
    api_name: 'invoices',
    label_singular: 'Invoice',
    label_plural: 'Invoices',
    description: 'Counter billing terminal, sales quotations, and tax invoices.',
    icon: 'Receipt',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 10,
    fields: [
      { id: 'inv-1', api_name: 'invoice_number', label: 'Invoice Number', field_type: 'AUTO_NUMBER', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'inv-2', api_name: 'customer_id', label: 'Customer Name', field_type: 'LOOKUP', is_required: true, display_order: 2, colSpan: 1 },
      { id: 'inv-3', api_name: 'issue_date', label: 'Invoice Date', field_type: 'DATE', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'inv-4', api_name: 'due_date', label: 'Payment Due Date', field_type: 'DATE', is_required: false, display_order: 4, colSpan: 1 },
      { id: 'inv-5', api_name: 'payment_terms', label: 'Payment Terms', field_type: 'PICK_LIST', is_required: false, display_order: 5, colSpan: 1 },
      { id: 'inv-6', api_name: 'currency', label: 'Billing Currency', field_type: 'PICK_LIST', is_required: true, display_order: 6, colSpan: 1 },
      { id: 'inv-7', api_name: 'subtotal', label: 'Subtotal Amount', field_type: 'CURRENCY', is_required: true, display_order: 7, colSpan: 1 },
      { id: 'inv-8', api_name: 'tax_amount', label: 'GST Tax Total', field_type: 'CURRENCY', is_required: true, display_order: 8, colSpan: 1 },
      { id: 'inv-9', api_name: 'total', label: 'Total Payable', field_type: 'CURRENCY', is_required: true, display_order: 9, colSpan: 1 },
      { id: 'inv-10', api_name: 'notes', label: 'Customer Notes & Terms', field_type: 'MULTI_LINE', is_required: false, display_order: 10, colSpan: 2 },
    ],
  },
  {
    id: 'sys-customers',
    api_name: 'customers',
    label_singular: 'Customer',
    label_plural: 'Customers',
    description: 'Directory of retail and wholesale customer accounts, contacts, and GST profiles.',
    icon: 'Users',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 9,
    fields: [
      { id: 'cust-1', api_name: 'display_name', label: 'Customer / Trade Name', field_type: 'SINGLE_LINE', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'cust-2', api_name: 'contact_person', label: 'Contact Person', field_type: 'SINGLE_LINE', is_required: false, display_order: 2, colSpan: 1 },
      { id: 'cust-3', api_name: 'phone', label: 'Phone Number', field_type: 'PHONE', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'cust-4', api_name: 'email', label: 'Email Address', field_type: 'EMAIL', is_required: false, display_order: 4, colSpan: 1 },
      { id: 'cust-5', api_name: 'gstin', label: 'GSTIN Registration', field_type: 'SINGLE_LINE', is_required: false, display_order: 5, colSpan: 1 },
      { id: 'cust-6', api_name: 'pan', label: 'PAN Number', field_type: 'SINGLE_LINE', is_required: false, display_order: 6, colSpan: 1 },
      { id: 'cust-7', api_name: 'billing_address', label: 'Billing Address', field_type: 'MULTI_LINE', is_required: false, display_order: 7, colSpan: 1 },
      { id: 'cust-8', api_name: 'shipping_address', label: 'Shipping Address', field_type: 'MULTI_LINE', is_required: false, display_order: 8, colSpan: 1 },
      { id: 'cust-9', api_name: 'credit_limit', label: 'Credit Limit', field_type: 'CURRENCY', is_required: false, display_order: 9, colSpan: 1 },
    ],
  },
  {
    id: 'sys-products',
    api_name: 'products',
    label_singular: 'Product',
    label_plural: 'Products',
    description: 'Catalog items, measurement units, price profiles and SKU inventory.',
    icon: 'Package',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 9,
    fields: [
      { id: 'prod-1', api_name: 'name', label: 'Product / Item Name', field_type: 'SINGLE_LINE', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'prod-2', api_name: 'sku', label: 'SKU / Barcode', field_type: 'SINGLE_LINE', is_required: false, display_order: 2, colSpan: 1 },
      { id: 'prod-3', api_name: 'hsn_code', label: 'HSN / SAC Code', field_type: 'SINGLE_LINE', is_required: false, display_order: 3, colSpan: 1 },
      { id: 'prod-4', api_name: 'category', label: 'Product Category', field_type: 'PICK_LIST', is_required: false, display_order: 4, colSpan: 1 },
      { id: 'prod-5', api_name: 'unit_price', label: 'Selling Price (MRP)', field_type: 'CURRENCY', is_required: true, display_order: 5, colSpan: 1 },
      { id: 'prod-6', api_name: 'cost_price', label: 'Purchase Cost', field_type: 'CURRENCY', is_required: false, display_order: 6, colSpan: 1 },
      { id: 'prod-7', api_name: 'tax_rate', label: 'GST Tax Rate (%)', field_type: 'PERCENT', is_required: true, display_order: 7, colSpan: 1 },
      { id: 'prod-8', api_name: 'unit', label: 'Unit of Measure', field_type: 'PICK_LIST', is_required: true, display_order: 8, colSpan: 1 },
      { id: 'prod-9', api_name: 'stock_quantity', label: 'Opening Stock', field_type: 'NUMBER', is_required: false, display_order: 9, colSpan: 1 },
    ],
  },
  {
    id: 'sys-payments',
    api_name: 'payments',
    label_singular: 'Payment',
    label_plural: 'Payments',
    description: 'Payment collections, receipts, bank accounts, UPI settlements, and ledger.',
    icon: 'CreditCard',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 8,
    fields: [
      { id: 'pay-1', api_name: 'payment_number', label: 'Receipt #', field_type: 'AUTO_NUMBER', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'pay-2', api_name: 'customer_id', label: 'Received From', field_type: 'LOOKUP', is_required: true, display_order: 2, colSpan: 1 },
      { id: 'pay-3', api_name: 'payment_date', label: 'Collection Date', field_type: 'DATE', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'pay-4', api_name: 'amount', label: 'Amount Paid', field_type: 'CURRENCY', is_required: true, display_order: 4, colSpan: 1 },
      { id: 'pay-5', api_name: 'payment_mode', label: 'Payment Mode', field_type: 'PICK_LIST', is_required: true, display_order: 5, colSpan: 1 },
      { id: 'pay-6', api_name: 'reference_number', label: 'Transaction UTR / Ref', field_type: 'SINGLE_LINE', is_required: false, display_order: 6, colSpan: 1 },
      { id: 'pay-7', api_name: 'deposit_to', label: 'Deposit Account', field_type: 'PICK_LIST', is_required: true, display_order: 7, colSpan: 1 },
      { id: 'pay-8', api_name: 'notes', label: 'Payment Memo', field_type: 'MULTI_LINE', is_required: false, display_order: 8, colSpan: 1 },
    ],
  },
  {
    id: 'sys-accounts',
    api_name: 'accounts',
    label_singular: 'Account',
    label_plural: 'Accounts',
    description: 'Chart of accounts, customer balances, receivables, payables, and ledger summaries.',
    icon: 'Building2',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 7,
    fields: [
      { id: 'acc-1', api_name: 'account_code', label: 'Account Code', field_type: 'SINGLE_LINE', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'acc-2', api_name: 'account_name', label: 'Account Name', field_type: 'SINGLE_LINE', is_required: true, display_order: 2, colSpan: 1 },
      { id: 'acc-3', api_name: 'account_type', label: 'Account Type', field_type: 'PICK_LIST', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'acc-4', api_name: 'classification', label: 'Classification', field_type: 'PICK_LIST', is_required: true, display_order: 4, colSpan: 1 },
      { id: 'acc-5', api_name: 'currency', label: 'Account Currency', field_type: 'PICK_LIST', is_required: true, display_order: 5, colSpan: 1 },
      { id: 'acc-6', api_name: 'balance', label: 'Opening Balance', field_type: 'CURRENCY', is_required: false, display_order: 6, colSpan: 1 },
      { id: 'acc-7', api_name: 'description', label: 'Account Purpose', field_type: 'MULTI_LINE', is_required: false, display_order: 7, colSpan: 1 },
    ],
  },
  {
    id: 'sys-orders',
    api_name: 'orders',
    label_singular: 'Order',
    label_plural: 'Orders',
    description: 'Sales orders, fulfillment tracking, order items, and status conversions.',
    icon: 'ShoppingBag',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 7,
    fields: [
      { id: 'ord-1', api_name: 'order_number', label: 'Order #', field_type: 'AUTO_NUMBER', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'ord-2', api_name: 'customer_id', label: 'Customer', field_type: 'LOOKUP', is_required: true, display_order: 2, colSpan: 1 },
      { id: 'ord-3', api_name: 'order_date', label: 'Order Date', field_type: 'DATE', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'ord-4', api_name: 'expected_delivery', label: 'Delivery Date', field_type: 'DATE', is_required: false, display_order: 4, colSpan: 1 },
      { id: 'ord-5', api_name: 'status', label: 'Order Status', field_type: 'PICK_LIST', is_required: true, display_order: 5, colSpan: 1 },
      { id: 'ord-6', api_name: 'total_amount', label: 'Order Total', field_type: 'CURRENCY', is_required: true, display_order: 6, colSpan: 1 },
      { id: 'ord-7', api_name: 'shipping_notes', label: 'Dispatch Notes', field_type: 'MULTI_LINE', is_required: false, display_order: 7, colSpan: 1 },
    ],
  },
  {
    id: 'sys-quotations',
    api_name: 'quotations',
    label_singular: 'Quotation',
    label_plural: 'Quotations',
    description: 'Sales estimates, customer quotes, validity tracking, and 1-click invoice conversion.',
    icon: 'FileSpreadsheet',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 6,
    fields: [
      { id: 'quo-1', api_name: 'quote_number', label: 'Quote #', field_type: 'AUTO_NUMBER', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'quo-2', api_name: 'customer_id', label: 'Customer', field_type: 'LOOKUP', is_required: true, display_order: 2, colSpan: 1 },
      { id: 'quo-3', api_name: 'quote_date', label: 'Quote Date', field_type: 'DATE', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'quo-4', api_name: 'valid_until', label: 'Valid Until', field_type: 'DATE', is_required: false, display_order: 4, colSpan: 1 },
      { id: 'quo-5', api_name: 'total_amount', label: 'Quote Total', field_type: 'CURRENCY', is_required: true, display_order: 5, colSpan: 1 },
      { id: 'quo-6', api_name: 'notes', label: 'Terms & Notes', field_type: 'MULTI_LINE', is_required: false, display_order: 6, colSpan: 2 },
    ],
  },
  {
    id: 'sys-expenses',
    api_name: 'expenses',
    label_singular: 'Expense',
    label_plural: 'Expenses',
    description: 'Bills, vendor payouts, GST input expenses, and operating overheads.',
    icon: 'Receipt',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 6,
    fields: [
      { id: 'exp-1', api_name: 'expense_number', label: 'Expense #', field_type: 'AUTO_NUMBER', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'exp-2', api_name: 'category', label: 'Category', field_type: 'PICK_LIST', is_required: true, display_order: 2, colSpan: 1 },
      { id: 'exp-3', api_name: 'expense_date', label: 'Expense Date', field_type: 'DATE', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'exp-4', api_name: 'amount', label: 'Amount', field_type: 'CURRENCY', is_required: true, display_order: 4, colSpan: 1 },
      { id: 'exp-5', api_name: 'vendor_name', label: 'Vendor / Payee', field_type: 'SINGLE_LINE', is_required: false, display_order: 5, colSpan: 1 },
      { id: 'exp-6', api_name: 'notes', label: 'Memo', field_type: 'MULTI_LINE', is_required: false, display_order: 6, colSpan: 2 },
    ],
  },
  {
    id: 'sys-inventory',
    api_name: 'inventory',
    label_singular: 'Inventory Item',
    label_plural: 'Inventory',
    description: 'Stock quantities, low-stock thresholds, adjustments, and warehouse movement ledger.',
    icon: 'Boxes',
    status: 'ACTIVE',
    version: 1,
    is_system: true,
    module_type: 'SYSTEM',
    shared_to: 'All Profiles',
    last_modified: 'Core System',
    last_modified_by: 'System Core',
    field_count: 5,
    fields: [
      { id: 'st-1', api_name: 'product_id', label: 'Product', field_type: 'LOOKUP', is_required: true, display_order: 1, colSpan: 1 },
      { id: 'st-2', api_name: 'sku', label: 'SKU', field_type: 'SINGLE_LINE', is_required: false, display_order: 2, colSpan: 1 },
      { id: 'st-3', api_name: 'quantity_on_hand', label: 'Quantity On Hand', field_type: 'NUMBER', is_required: true, display_order: 3, colSpan: 1 },
      { id: 'st-4', api_name: 'reorder_level', label: 'Reorder Level', field_type: 'NUMBER', is_required: false, display_order: 4, colSpan: 1 },
      { id: 'st-5', api_name: 'notes', label: 'Adjustment Notes', field_type: 'MULTI_LINE', is_required: false, display_order: 5, colSpan: 2 },
    ],
  },
];

export function ModuleBuilderView({
  token,
  companyId,
  mode,
  onModeChange,
  hideInnerBackButton,
  initialModuleId,
  initialCreate,
  initialEdit,
  moduleNavigationConfig = DEFAULT_MODULE_NAV_CONFIG,
  onUpdateModuleNavigationConfig,
  customModules,
  onPermanentDeleteCustomModule,
  onModulesChanged,
}: ModuleBuilderViewProps) {
  useUserDateTimePreferences();
  const shouldHideBack = hideInnerBackButton ?? (onModeChange !== undefined);
  const [directoryTab, setDirectoryTab] = useState<'list' | 'organize'>('list');

  // Modules directory & active studio state
  const [modules, setModules] = useState<CustomModule[]>([]);
  const [selectedModule, setSelectedModule] = useState<CustomModule | null>(null);

  // Deletion inline pop confirmation state
  const [moduleToDelete, setModuleToDelete] = useState<CustomModule | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;
  const prevModeRef = useRef(mode);

  // Sync mode with parent SettingsView only when parent prop transitions to 'list'
  useEffect(() => {
    if (mode !== prevModeRef.current) {
      prevModeRef.current = mode;
      if (mode === 'list') {
        setSelectedModule(null);
      }
    }
  }, [mode]);

  useEffect(() => {
    onModeChangeRef.current?.(selectedModule ? 'builder' : 'list');
  }, [selectedModule]);

  const handleCloseStudio = () => {
    setSelectedModule(null);
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings');
      const listHash = isSettings ? '#/settings/modules' : '#/custom-modules';
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.history.replaceState({ tab: 'modules' }, '', listHash);
      }
    }
  };

  const [viewMode, setViewMode] = useState<ModuleViewMode>('create');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [moduleTypeFilter, setModuleTypeFilter] = useState<'ALL' | 'SYSTEM' | 'CUSTOM'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [isLivePreview, setIsLivePreview] = useState(false);

  // Field Palette filter & Available Fields inside Studio
  const [leftSidebarTab, setLeftSidebarTab] = useState<'available' | 'palette'>('available');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [availableSearch, setAvailableSearch] = useState('');

  // Master list of all fields defined for this module
  const [allModuleFields, setAllModuleFields] = useState<CustomField[]>([]);

  // Drag and Drop active states
  const [draggingFieldId, setDraggingFieldId] = useState<string | null>(null);
  const [dragOverFieldId, setDragOverFieldId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);
  const [dropPlacement, setDropPlacement] = useState<'before' | 'after' | null>(null);
  const dragItemRef = useRef<{
    source: 'PALETTE' | 'AVAILABLE_FIELD' | 'CANVAS_REORDER';
    item?: (typeof ALL_PALETTE_FIELDS)[number];
    field?: CustomField;
    fieldId?: string;
    sourceView?: string;
  } | null>(null);
  const dragOverTargetRef = useRef<{
    sectionId?: string | null;
    fieldId?: string | null;
    placement?: 'before' | 'after' | null;
  }>({});

  // Unsaved changes alert when switching between views
  const [pendingViewTarget, setPendingViewTarget] = useState<ModuleViewMode | null>(null);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);

  // Active module Singular & Plural configuration
  const [activeSingularName, setActiveSingularName] = useState('Record');
  const [activePluralName, setActivePluralName] = useState('Records');
  const [activeTitle, setActiveTitle] = useState('Untitled');

  // New Custom Module Modal state
  const [showNewModuleModal, setShowNewModuleModal] = useState(false);
  const [newModSingular, setNewModSingular] = useState('');
  const [newModPlural, setNewModPlural] = useState('');
  const [newModApiName, setNewModApiName] = useState('');

  // Separate customizable states for EACH VIEW
  const [createSections, setCreateSections] = useState<CustomSection[]>([
    { id: 'sec-main', title: 'Primary Record Details', columns: 3 },
  ]);
  const [createFields, setCreateFields] = useState<CustomField[]>([]);
  const [hasImageUpload, setHasImageUpload] = useState(true);
  const [activeSubforms, setActiveSubforms] = useState<SubformBlock[]>([]);

  // Quick Create separate fields and columns
  const [quickCreateFields, setQuickCreateFields] = useState<CustomField[]>([]);
  const [quickCreateColumns, setQuickCreateColumns] = useState<1 | 2 | 3>(2);

  // Detail View separate sections and fields
  const [detailSections, setDetailSections] = useState<CustomSection[]>([
    { id: 'sec-detail-overview', title: 'Record Highlights & Metrics', columns: 3 },
  ]);
  const [detailFields, setDetailFields] = useState<CustomField[]>([]);

  // Quick View separate fields
  const [quickViewFields, setQuickViewFields] = useState<CustomField[]>([]);

  // Canvas Free Flow separate rows
  const [canvasRows, setCanvasRows] = useState<CanvasRow[]>([
    {
      id: 'row-1',
      title: 'Top Performance KPIs',
      layout: '3-col',
      slots: [
        { id: 'slot-1', widget: 'STAT_CARD', title: 'Active Volume', fieldKey: 'active_count', widthPercent: 33 },
        { id: 'slot-2', widget: 'STAT_CARD', title: 'Compliance Rate', fieldKey: 'sla_pct', widthPercent: 33 },
        { id: 'slot-3', widget: 'BADGE', title: 'Lifecycle Phase', fieldKey: 'status', widthPercent: 34 },
      ],
    },
    {
      id: 'row-2',
      title: 'Core Record Attributes',
      layout: '2-col',
      slots: [
        { id: 'slot-4', widget: 'KEY_VALUE', title: 'Standard Information', colSpan: 1, widthPercent: 50 },
        { id: 'slot-5', widget: 'TEXTAREA_BLOCK', title: 'Memos & Audit Trail', colSpan: 1, widthPercent: 50 },
      ],
    },
  ]);

  // Active fields for current view
  const activeFieldsForView = useMemo(() => {
    if (viewMode === 'create') return createFields;
    if (viewMode === 'quick-create') return quickCreateFields;
    if (viewMode === 'detail-view') return detailFields;
    if (viewMode === 'quick-view') return quickViewFields;
    return [];
  }, [viewMode, createFields, quickCreateFields, detailFields, quickViewFields]);

  const activeFieldIds = useMemo(() => {
    if (viewMode === 'canvas-free-flow') {
      const ids = new Set<string>();
      canvasRows.forEach((r) => r.slots.forEach((s) => s.fieldId && ids.add(s.fieldId)));
      return ids;
    }
    return new Set(activeFieldsForView.map((f) => f.id));
  }, [viewMode, activeFieldsForView, canvasRows]);

  const availableModuleFields = useMemo(() => {
    return allModuleFields.filter((f) => {
      if (activeFieldIds.has(f.id)) return false;
      if (!availableSearch.trim()) return true;
      const q = availableSearch.toLowerCase();
      return f.label.toLowerCase().includes(q) || f.api_name.toLowerCase().includes(q);
    });
  }, [allModuleFields, activeFieldIds, availableSearch]);

  // Snapshots for each view mode for dirty tracking
  const [initialSnapshots, setInitialSnapshots] = useState<Record<ModuleViewMode, string>>({
    create: '',
    'quick-create': '',
    'detail-view': '',
    'quick-view': '',
    'canvas-free-flow': '',
  });

  // Calculate current snapshot for each view
  const currentViewSnapshot = useMemo(() => {
    switch (viewMode) {
      case 'create':
        return JSON.stringify({
          title: activeTitle,
          singularName: activeSingularName,
          pluralName: activePluralName,
          hasImage: hasImageUpload,
          sections: createSections,
          fields: createFields,
          subforms: activeSubforms,
        });
      case 'quick-create':
        return JSON.stringify({
          fields: quickCreateFields,
          columns: quickCreateColumns,
        });
      case 'detail-view':
        return JSON.stringify({
          sections: detailSections,
          fields: detailFields,
        });
      case 'quick-view':
        return JSON.stringify({
          fields: quickViewFields,
        });
      case 'canvas-free-flow':
        return JSON.stringify({
          rows: canvasRows,
        });
      default:
        return '';
    }
  }, [
    viewMode,
    activeTitle,
    activeSingularName,
    activePluralName,
    hasImageUpload,
    createSections,
    createFields,
    activeSubforms,
    quickCreateFields,
    quickCreateColumns,
    detailSections,
    detailFields,
    quickViewFields,
    canvasRows,
  ]);

  const isCurrentViewDirty = Boolean(initialSnapshots[viewMode]) && currentViewSnapshot !== initialSnapshots[viewMode];

  // Helper labels
  const getViewModeLabel = (vm: ModuleViewMode | null) => {
    switch (vm) {
      case 'create':
        return 'Create Form';
      case 'quick-create':
        return 'Quick Create Drawer';
      case 'detail-view':
        return 'Detail View 360°';
      case 'quick-view':
        return 'Quick View Peek';
      case 'canvas-free-flow':
        return 'Canvas Free Flow';
      default:
        return 'View';
    }
  };

  // Field Popover & Inline Editing State
  const [fieldActionMenuId, setFieldActionMenuId] = useState<string | null>(null);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editFieldLabel, setEditFieldLabel] = useState('');

  // Field Properties Modal State
  const [editingPropertiesField, setEditingPropertiesField] = useState<CustomField | null>(null);
  const [propertiesForm, setPropertiesForm] = useState<Partial<CustomField>>({});
  const [newOptionInput, setNewOptionInput] = useState('');

  // Close open action menus when clicking outside
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('.field-action-menu-container')
      ) {
        return;
      }
      setFieldActionMenuId(null);
    };
    document.addEventListener('click', handleDocumentClick);
    return () => document.removeEventListener('click', handleDocumentClick);
  }, []);

  // Load user-created custom modules from PostgreSQL API and combine with System Core Form Modules
  const loadModules = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/custom-modules?status=ALL', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      const customList = res.ok && Array.isArray(data.data) ? data.data : [];

      const backendMods: CustomModule[] = customList.map((m: any) => ({
        ...m,
        is_system: false,
        module_type: 'CUSTOM',
        shared_to: m.shared_to || 'All Profiles',
        last_modified_by: m.last_modified_by || m.creator_name || 'Admin',
        last_modified: m.updated_at
          ? formatAppDate(m.updated_at)
          : 'Today',
      }));

      setModules([...SYSTEM_MODULES_CATALOG, ...backendMods]);
    } catch {
      setModules([...SYSTEM_MODULES_CATALOG]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModules();
  }, []);

  // Filtered module list for Directory View
  const filteredModules = useMemo(() => {
    return modules.filter((m) => {
      if (moduleTypeFilter === 'SYSTEM' && !m.is_system) return false;
      if (moduleTypeFilter === 'CUSTOM' && m.is_system) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        m.label_plural.toLowerCase().includes(q) ||
        m.label_singular.toLowerCase().includes(q) ||
        m.api_name.toLowerCase().includes(q) ||
        (m.description && m.description.toLowerCase().includes(q))
      );
    });
  }, [modules, search, moduleTypeFilter, statusFilter]);

  // Open Studio for a specific module
  const handleOpenStudio = (mod: CustomModule) => {
    setSelectedModule(mod);
    const modSlug = mod.api_name || (mod as any).org_record_id || mod.id;
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings');
      const targetHash = isSettings ? `#/settings/modules/${modSlug}/edit` : `#/custom-modules/${modSlug}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'modules', moduleId: modSlug }, '', targetHash);
      }
    }
    const singTitle = mod.label_singular || mod.label_plural || 'Record';
    const plurTitle = mod.label_plural || `${singTitle}s`;
    setActiveSingularName(singTitle);
    setActivePluralName(plurTitle);
    setActiveTitle(plurTitle);
    setViewMode('create');

    const defaultCreateSecId = 'sec-main';
    const initialCreateSections: CustomSection[] = [
      { id: defaultCreateSecId, title: `${singTitle} Information`, columns: 2 },
    ];
    setCreateSections(initialCreateSections);

    const rawFields: CustomField[] = (mod.fields && mod.fields.length > 0)
      ? mod.fields
      : [
          { id: 'f-1', api_name: `${mod.api_name}_name`, label: `${singTitle} Title`, field_type: 'SINGLE_LINE', is_required: true, display_order: 1, colSpan: 1, section: defaultCreateSecId },
          { id: 'f-2', api_name: `${mod.api_name}_owner`, label: `${singTitle} Owner`, field_type: 'USER', is_required: false, display_order: 2, colSpan: 1, section: defaultCreateSecId },
          { id: 'f-3', api_name: 'contact_email', label: 'Contact Email', field_type: 'EMAIL', is_required: false, display_order: 3, colSpan: 1, section: defaultCreateSecId },
          { id: 'f-4', api_name: 'effective_date', label: 'Effective Date', field_type: 'DATE', is_required: false, display_order: 4, colSpan: 1, section: defaultCreateSecId },
          { id: 'f-5', api_name: 'total_amount', label: 'Commercial Value', field_type: 'CURRENCY', is_required: false, display_order: 5, colSpan: 1, section: defaultCreateSecId },
          { id: 'f-6', api_name: 'reference_code', label: 'Reference Number', field_type: 'AUTO_NUMBER', is_required: false, display_order: 6, colSpan: 1, section: defaultCreateSecId },
          { id: 'f-7', api_name: 'is_verified', label: 'Status Verified', field_type: 'CHECKBOX', is_required: false, display_order: 7, colSpan: 1, section: defaultCreateSecId },
        ];

    const baseFields = rawFields.map((f) => ({
      ...f,
      section: f.section || defaultCreateSecId,
    }));

    // Master fields list
    setAllModuleFields(baseFields);

    // Populate Create View
    setCreateFields(baseFields);

    // Populate Quick Create View (curated subset)
    const qcFields = baseFields.filter((f, idx) => f.is_required || idx < 4);
    setQuickCreateFields(qcFields);
    setQuickCreateColumns(2);

    // Populate Detail View (structured sections)
    const initialDetailSections: CustomSection[] = [
      { id: 'sec-detail-overview', title: `${singTitle} Overview & Status`, columns: 2 },
      { id: 'sec-detail-specs', title: 'Technical & Commercial Specifications', columns: 2 },
    ];
    setDetailSections(initialDetailSections);
    const detailFieldsList = baseFields.map((f, idx) => ({
      ...f,
      section: idx < 4 ? 'sec-detail-overview' : 'sec-detail-specs',
    }));
    setDetailFields(detailFieldsList);

    // Populate Quick View (peek card 4 fields)
    setQuickViewFields(baseFields.slice(0, 4));

    // Initialize Snapshots for each view
    setInitialSnapshots({
      create: JSON.stringify({
        title: plurTitle,
        singularName: singTitle,
        pluralName: plurTitle,
        hasImage: hasImageUpload,
        sections: initialCreateSections,
        fields: baseFields,
        subforms: activeSubforms,
      }),
      'quick-create': JSON.stringify({
        fields: qcFields,
        columns: 2,
      }),
      'detail-view': JSON.stringify({
        sections: initialDetailSections,
        fields: baseFields,
      }),
      'quick-view': JSON.stringify({
        fields: baseFields.slice(0, 4),
      }),
      'canvas-free-flow': JSON.stringify({
        rows: canvasRows,
      }),
    });
  };

  // Restore and sync selected module from URL permalink upon load or history navigation
  useEffect(() => {
    if (typeof window === 'undefined' || modules.length === 0) return;

    const syncModuleFromUrl = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      const isSettings = first === 'settings' && parts[1]?.toLowerCase() === 'modules';
      const isDirect = first === 'custom-modules' || first === 'custom-module' || first === 'module-builder' || first === 'modules';

      if (!isSettings && !isDirect) return;

      const isCreate = initialCreate || parts.includes('create') || parts.includes('new');
      let targetId = initialModuleId;

      if (!targetId) {
        const idSegment = isSettings ? parts[2] : parts[1];
        if (idSegment && idSegment !== 'create' && idSegment !== 'new' && idSegment !== 'edit') {
          targetId = idSegment;
        }
      }

      if (targetId && targetId !== 'edit' && targetId !== 'create' && targetId !== 'new') {
        const match = modules.find(
          (m) =>
            m.api_name === targetId ||
            String(m.id) === String(targetId) ||
            String((m as any).org_record_id) === String(targetId) ||
            String((m as any).public_id) === String(targetId)
        );
        if (match && selectedModule?.id !== match.id && selectedModule?.api_name !== match.api_name) {
          handleOpenStudio(match);
        }
      } else if (isCreate) {
        handleOpenCreateModuleModal();
      } else if (selectedModule !== null && mode !== 'builder') {
        setSelectedModule(null);
      }
    };

    syncModuleFromUrl();
    window.addEventListener('popstate', syncModuleFromUrl);
    window.addEventListener('hashchange', syncModuleFromUrl);
    return () => {
      window.removeEventListener('popstate', syncModuleFromUrl);
      window.removeEventListener('hashchange', syncModuleFromUrl);
    };
  }, [modules, initialModuleId, initialCreate, initialEdit, selectedModule?.id, mode]);

  // Open New Custom Module Modal
  const handleOpenCreateModuleModal = () => {
    setNewModPlural('');
    setNewModSingular('');
    setNewModApiName('');
    setShowNewModuleModal(true);
    if (typeof window !== 'undefined') {
      const isSettings = window.location.hash.startsWith('#/settings');
      const targetHash = isSettings ? '#/settings/modules/create' : '#/custom-modules/create';
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'modules', isCreate: true }, '', targetHash);
      }
    }
  };

  // Confirm Create Custom Module (persist in PostgreSQL before adding to directory)
  const handleConfirmCreateNewModule = async () => {
    const plural = newModPlural.trim();
    const singular = newModSingular.trim() || plural;
    if (!plural) {
      notifyError('Please enter a plural module name.');
      return;
    }
    const slug = (newModApiName.trim() || plural.toLowerCase().replace(/[^a-z0-9]/g, '_'))
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!token) {
      notifyError('Authentication required to create a custom module.');
      return;
    }

    try {
      const res = await fetch('/api/v1/custom-modules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          apiName: slug,
          labelSingular: singular,
          labelPlural: plural,
          icon: 'FolderKanban',
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notifyError(json?.error?.message || json?.message || 'Failed to create custom module.');
        return;
      }

      const created = json?.data || {};
      const persistedMod: CustomModule = {
        ...created,
        id: created.id || slug,
        api_name: created.api_name || slug,
        label_singular: created.label_singular || singular,
        label_plural: created.label_plural || plural,
        icon: created.icon || 'FolderKanban',
        status: created.status || 'ACTIVE',
        version: created.version || 1,
        is_system: false,
        module_type: 'CUSTOM',
        shared_to: 'All Profiles',
        last_modified: 'Just now',
        field_count: 0,
      };

      setModules((prev) => [...prev.filter((m) => m.api_name !== persistedMod.api_name), persistedMod]);
      setShowNewModuleModal(false);
      handleOpenStudio(persistedMod);
      notifySuccess(`Created custom module '${persistedMod.label_plural}'`);
      onModulesChanged?.();
      loadModules();
    } catch (e: any) {
      notifyError(e?.message || 'Failed to persist custom module.');
    }
  };

  // Deprecated legacy handler for backwards compat
  const handleCreateNewModule = handleOpenCreateModuleModal;

  // Toggle Module Status (for custom modules only)
  const handleToggleModuleStatus = async (mod: CustomModule, e: React.MouseEvent) => {
    e.stopPropagation();
    if (mod.is_system) {
      notifyError('System modules cannot be deactivated here. Use Remove / Add Back to hide from sidebar.');
      return;
    }
    const prevStatus = mod.status;
    const newStatus = mod.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setModules((prev) =>
      prev.map((m) => (m.id === mod.id ? { ...m, status: newStatus } : m))
    );

    try {
      const targetId = mod.id || mod.api_name;
      const res = await fetch(`/api/v1/custom-modules/${encodeURIComponent(targetId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || json?.message || 'Failed to update module status.');
      }
      notifySuccess(`Custom module status updated to ${newStatus}`);
      onModulesChanged?.();
    } catch (err: any) {
      setModules((prev) =>
        prev.map((m) => (m.id === mod.id ? { ...m, status: prevStatus } : m))
      );
      notifyError(err?.message || 'Failed to persist status change');
    }
  };

  // Permanent Delete Custom Module
  const handleDeleteModule = async () => {
    if (!moduleToDelete) return;
    if (moduleToDelete.is_system) {
      notifyError('System modules cannot be permanently deleted. Use Remove to hide them from the sidebar.');
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const targetId = moduleToDelete.id || moduleToDelete.api_name;
      const res = await fetch(`/api/v1/custom-modules/${encodeURIComponent(targetId)}?force=true`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to delete module.');
      }
      const deletedId = moduleToDelete.id;
      const deletedApi = moduleToDelete.api_name;
      setModules((prev) => prev.filter((m) => m.id !== deletedId && m.api_name !== deletedApi));
      notifySuccess(`Custom module '${moduleToDelete.label_plural}' permanently deleted.`);
      setModuleToDelete(null);
      onModulesChanged?.();
      await loadModules();
    } catch (err: any) {
      const msg = err.message || 'Failed to delete module.';
      setDeleteError(msg);
      notifyError(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  // -------------------------------------------------------------
  // PER-VIEW DIRTY CHECKING & ALERT MODAL
  // -------------------------------------------------------------
  const handleSelectViewTab = (targetMode: ModuleViewMode) => {
    if (targetMode === viewMode) return;
    if (isCurrentViewDirty) {
      setPendingViewTarget(targetMode);
      setShowUnsavedDialog(true);
    } else {
      setViewMode(targetMode);
    }
  };

  const handleSaveAndSwitch = async () => {
    await handleSaveCurrentView();
    if (pendingViewTarget) {
      setViewMode(pendingViewTarget);
      setPendingViewTarget(null);
    }
    setShowUnsavedDialog(false);
  };

  const handleDiscardAndSwitch = () => {
    // Revert current view to snapshot
    try {
      const snap = initialSnapshots[viewMode];
      if (snap) {
        const parsed = JSON.parse(snap);
        if (viewMode === 'create') {
          setCreateFields(parsed.fields || []);
          setCreateSections(parsed.sections || []);
          setHasImageUpload(parsed.hasImage ?? true);
        } else if (viewMode === 'quick-create') {
          setQuickCreateFields(parsed.fields || []);
          setQuickCreateColumns(parsed.columns || 2);
        } else if (viewMode === 'detail-view') {
          setDetailFields(parsed.fields || []);
          setDetailSections(parsed.sections || []);
        } else if (viewMode === 'quick-view') {
          setQuickViewFields(parsed.fields || []);
        } else if (viewMode === 'canvas-free-flow') {
          setCanvasRows(parsed.rows || []);
        }
      }
    } catch (e) {
      console.error('Error discarding snapshot:', e);
    }

    if (pendingViewTarget) {
      setViewMode(pendingViewTarget);
      setPendingViewTarget(null);
    }
    setShowUnsavedDialog(false);
  };

  const handleCancelSwitch = () => {
    setPendingViewTarget(null);
    setShowUnsavedDialog(false);
  };

  // -------------------------------------------------------------
  // PER-VIEW SAVE HANDLER
  // -------------------------------------------------------------
  const handleSaveCurrentView = async () => {
    setSaving(true);
    try {
      const dbLayoutType =
        viewMode === 'detail-view'
          ? 'DETAILED_VIEW'
          : viewMode === 'quick-create'
          ? 'QUICK_CREATE'
          : viewMode === 'quick-view'
          ? 'QUICK_VIEW'
          : 'CREATE';

      let currentFields: CustomField[] = [];
      let currentSections: CustomSection[] = [];
      let currentSettings: any = {};

      if (viewMode === 'create') {
        currentFields = createFields;
        currentSections = createSections;
        currentSettings = { hasImageUpload, subforms: activeSubforms };
      } else if (viewMode === 'quick-create') {
        currentFields = quickCreateFields;
        currentSettings = { columns: quickCreateColumns };
      } else if (viewMode === 'detail-view') {
        currentFields = detailFields;
        currentSections = detailSections;
      } else if (viewMode === 'quick-view') {
        currentFields = quickViewFields;
      } else if (viewMode === 'canvas-free-flow') {
        currentSettings = { canvasRows };
      }

      // 1. Save to /api/v1/layouts
      await fetch('/api/v1/layouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entityType: selectedModule?.api_name?.toUpperCase() || 'CUSTOM_MODULE',
          layoutType: dbLayoutType,
          name: `${activeTitle} ${getViewModeLabel(viewMode)}`,
          fields: currentFields.map((f, idx) => ({
            key: f.api_name,
            label: f.label,
            type: f.field_type,
            required: f.is_required,
            visible: true,
            order: idx + 1,
            colSpan: f.colSpan || 1,
          })),
          sections: currentSections,
          settings: currentSettings,
        }),
      });

      // 2. If Custom Module, sync custom fields definition & singular/plural configuration
      if (!selectedModule?.is_system) {
        try {
          await fetch(`/api/v1/custom-modules/${selectedModule?.api_name}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              label_singular: activeSingularName,
              label_plural: activePluralName,
              fields: allModuleFields,
              sections: createSections,
            }),
          });
        } catch (e) {
          console.error('Failed to sync custom module:', e);
        }

        setSelectedModule((prev) => (prev ? {
          ...prev,
          label_singular: activeSingularName,
          label_plural: activePluralName,
        } : null));

        setModules((prev) => prev.map((m) => (m.id === selectedModule?.id ? {
          ...m,
          label_singular: activeSingularName,
          label_plural: activePluralName,
        } : m)));
      }

      // Update snapshot for this specific view
      setInitialSnapshots((prev) => ({
        ...prev,
        [viewMode]: currentViewSnapshot,
      }));

      notifySuccess(`${getViewModeLabel(viewMode)} for '${activeTitle}' saved successfully!`);
    } catch (err: any) {
      notifyError(err.message || 'Failed to save layout');
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------------
  // DRAG & DROP HANDLERS (Palette / Available -> Canvas & Reorder in Canvas)
  // -------------------------------------------------------------
  // Helper to retrieve the list of fields for currently active view
  const getActiveFieldList = (): CustomField[] => {
    switch (viewMode) {
      case 'create':
        return createFields;
      case 'quick-create':
        return quickCreateFields;
      case 'detail-view':
        return detailFields;
      case 'quick-view':
        return quickViewFields;
      default:
        return [];
    }
  };

  const createFieldFromPalette = (
    paletteItem: (typeof ALL_PALETTE_FIELDS)[number],
    targetSectionId?: string
  ): CustomField => {
    const activeList = getActiveFieldList();
    const baseLabel = paletteItem.defaultLabel || paletteItem.label;
    let finalLabel = baseLabel;
    let counter = 2;
    while (activeList.some((f) => f.label.toLowerCase() === finalLabel.toLowerCase())) {
      finalLabel = `${baseLabel} ${counter}`;
      counter++;
    }

    const newFieldId = `f-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newApiSlug = finalLabel.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const newField: CustomField = {
      id: newFieldId,
      api_name: newApiSlug,
      label: finalLabel,
      field_type: paletteItem.type,
      is_required: false,
      display_order: 99,
      colSpan: 1,
      section: targetSectionId || (createSections[0]?.id || 'sec-main'),
    };
    // Keep master module fields in sync
    setAllModuleFields((prev) => [...prev, newField]);

    // Focus label input for immediate inline rename like Zoho CRM in Loom video
    setEditingFieldId(newFieldId);
    setEditFieldLabel(finalLabel);

    return newField;
  };

  const insertFieldAtIndex = (field: CustomField, targetIndex?: number) => {
    const updateList = (prev: CustomField[]) => {
      // If already in list, do not duplicate
      if (prev.some((f) => f.id === field.id)) return prev;
      const copy = [...prev];
      const idx =
        targetIndex !== undefined && targetIndex >= 0 && targetIndex <= copy.length
          ? targetIndex
          : copy.length;
      copy.splice(idx, 0, field);
      return copy.map((f, i) => ({ ...f, display_order: i + 1 }));
    };

    if (viewMode === 'create') {
      setCreateFields(updateList);
      notifySuccess(`Added '${field.label}' to Create Form`);
    } else if (viewMode === 'quick-create') {
      setQuickCreateFields(updateList);
      notifySuccess(`Added '${field.label}' to Quick Create Drawer`);
    } else if (viewMode === 'detail-view') {
      setDetailFields(updateList);
      notifySuccess(`Added '${field.label}' to Detail View`);
    } else if (viewMode === 'quick-view') {
      setQuickViewFields(updateList);
      notifySuccess(`Added '${field.label}' to Quick View Peek Card`);
    }
  };

  const handleAddPaletteFieldToActiveView = (
    paletteItem: (typeof ALL_PALETTE_FIELDS)[number],
    targetSectionId?: string,
    targetIndex?: number
  ) => {
    const newField = createFieldFromPalette(paletteItem, targetSectionId);
    if (viewMode === 'canvas-free-flow') {
      // Add as widget slot to first row with default 25% width
      setCanvasRows((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        copy[0] = {
          ...copy[0],
          slots: [
            ...copy[0].slots,
            {
              id: `slot-${Date.now()}`,
              widget: 'FIELD',
              title: newField.label,
              fieldKey: newField.api_name,
              fieldId: newField.id,
              fieldLabel: newField.label,
              fieldType: newField.field_type,
              widthPercent: 25,
            },
          ],
        };
        return copy;
      });
      notifySuccess(`Added '${newField.label}' to Canvas Row`);
    } else {
      insertFieldAtIndex(newField, targetIndex);
    }
  };

  const handleAddAvailableFieldToActiveView = (field: CustomField, targetIndex?: number) => {
    if (viewMode === 'canvas-free-flow') {
      setCanvasRows((prev) => {
        if (prev.length === 0) return prev;
        const copy = [...prev];
        copy[0] = {
          ...copy[0],
          slots: [
            ...copy[0].slots,
            {
              id: `slot-${Date.now()}`,
              widget: 'FIELD',
              title: field.label,
              fieldKey: field.api_name,
              fieldId: field.id,
              fieldLabel: field.label,
              fieldType: field.field_type,
              widthPercent: 25,
            },
          ],
        };
        return copy;
      });
      notifySuccess(`Added '${field.label}' to Canvas Row`);
    } else {
      insertFieldAtIndex(field, targetIndex);
    }
  };

  const handleDragStartFromPalette = (e: React.DragEvent, item: (typeof ALL_PALETTE_FIELDS)[number]) => {
    dragItemRef.current = { source: 'PALETTE', item };
    const payload = JSON.stringify({ source: 'PALETTE', item });
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragStartFromAvailable = (e: React.DragEvent, field: CustomField) => {
    dragItemRef.current = { source: 'AVAILABLE_FIELD', field };
    const payload = JSON.stringify({ source: 'AVAILABLE_FIELD', field });
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragStartFromCanvasField = (e: React.DragEvent, fieldId: string) => {
    dragItemRef.current = { source: 'CANVAS_REORDER', fieldId, sourceView: viewMode };
    const payload = JSON.stringify({ source: 'CANVAS_REORDER', fieldId, sourceView: viewMode });
    e.dataTransfer.setData('application/json', payload);
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'copyMove';
    setDraggingFieldId(fieldId);
  };

  const cleanupDragState = () => {
    dragItemRef.current = null;
    dragOverTargetRef.current = {};
    setDraggingFieldId(null);
    setDragOverFieldId(null);
    setDragOverSectionId(null);
    setDropPlacement(null);
  };

  const handleDragEnd = () => {
    cleanupDragState();
  };

  const handleFieldCardDragOver = (e: React.DragEvent, fieldId: string, sectionId?: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';

    // Never target self when dragging
    if (draggingFieldId === fieldId) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relY = e.clientY - rect.top;
    const isAfter = relY > rect.height / 2;
    const placement = isAfter ? 'after' : 'before';

    setDragOverFieldId(fieldId);
    setDropPlacement(placement);
    if (sectionId) setDragOverSectionId(sectionId);

    dragOverTargetRef.current = {
      sectionId: sectionId || dragOverSectionId,
      fieldId,
      placement,
    };
  };

  const reorderField = (
    sourceFieldId: string,
    targetFieldId: string,
    placement: 'before' | 'after',
    targetSectionId?: string
  ) => {
    const updateList = (prev: CustomField[]) => {
      const fromIndex = prev.findIndex((f) => f.id === sourceFieldId);
      const toIndex = prev.findIndex((f) => f.id === targetFieldId);
      if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return prev;

      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);

      if (targetSectionId) {
        moved.section = targetSectionId;
      } else {
        const targetItem = copy.find((f) => f.id === targetFieldId);
        if (targetItem?.section) {
          moved.section = targetItem.section;
        }
      }

      const newTargetIndex = copy.findIndex((f) => f.id === targetFieldId);
      if (newTargetIndex === -1) return prev;

      const insertAt = placement === 'before' ? newTargetIndex : newTargetIndex + 1;
      const safeIndex = Math.max(0, Math.min(copy.length, insertAt));
      copy.splice(safeIndex, 0, moved);
      return copy.map((f, i) => ({ ...f, display_order: i + 1 }));
    };

    if (viewMode === 'create') setCreateFields(updateList);
    else if (viewMode === 'quick-create') setQuickCreateFields(updateList);
    else if (viewMode === 'detail-view') setDetailFields(updateList);
    else if (viewMode === 'quick-view') setQuickViewFields(updateList);
    notifySuccess('Field reordered successfully');
  };

  const reorderFieldToSectionEnd = (
    sourceFieldId: string,
    targetSectionId: string,
    targetIdx: number
  ) => {
    const updateList = (prev: CustomField[]) => {
      const fromIndex = prev.findIndex((f) => f.id === sourceFieldId);
      if (fromIndex === -1) return prev;

      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      moved.section = targetSectionId;

      const adjustedIdx = fromIndex < targetIdx ? targetIdx - 1 : targetIdx;
      const safeIndex = Math.max(0, Math.min(copy.length, adjustedIdx));
      copy.splice(safeIndex, 0, moved);
      return copy.map((f, i) => ({ ...f, display_order: i + 1 }));
    };

    if (viewMode === 'create') setCreateFields(updateList);
    else if (viewMode === 'quick-create') setQuickCreateFields(updateList);
    else if (viewMode === 'detail-view') setDetailFields(updateList);
    else if (viewMode === 'quick-view') setQuickViewFields(updateList);
    notifySuccess('Field moved to section');
  };

  const handleDropOnFieldCard = (
    e: React.DragEvent,
    targetFieldId: string,
    forcedPlacement?: 'before' | 'after',
    sectionId?: string
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const placement = forcedPlacement || dropPlacement || 'after';

    let data = dragItemRef.current;
    if (!data) {
      try {
        const raw = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
        if (raw) data = JSON.parse(raw);
      } catch (err) {
        console.error('Reorder data parse error:', err);
      }
    }

    cleanupDragState();
    if (!data) return;

    const activeList = getActiveFieldList();
    const cardIdx = activeList.findIndex((f) => f.id === targetFieldId);
    if (cardIdx === -1) return;

    const targetField = activeList[cardIdx];
    const effectiveSectionId = sectionId || targetField.section || (createSections[0]?.id || 'sec-main');
    const targetIdx = placement === 'after' ? cardIdx + 1 : cardIdx;

    if (data.source === 'PALETTE' && data.item) {
      handleAddPaletteFieldToActiveView(data.item, effectiveSectionId, targetIdx);
      return;
    }

    if (data.source === 'AVAILABLE_FIELD' && data.field) {
      const fieldWithSec: CustomField = {
        ...data.field,
        section: effectiveSectionId,
      };
      handleAddAvailableFieldToActiveView(fieldWithSec, targetIdx);
      return;
    }

    if (data.source === 'CANVAS_REORDER' && data.fieldId) {
      if (data.fieldId === targetFieldId) return;
      reorderField(data.fieldId, targetFieldId, placement, effectiveSectionId);
    }
  };

  const handleDropOnSectionEnd = (e: React.DragEvent, sectionId: string) => {
    e.preventDefault();
    e.stopPropagation();

    let data = dragItemRef.current;
    if (!data) {
      try {
        const raw = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
        if (raw) data = JSON.parse(raw);
      } catch (err) {}
    }

    cleanupDragState();
    if (!data) return;

    const activeList = getActiveFieldList();
    const isMainSec =
      sectionId === (createSections[0]?.id || 'sec-main') ||
      sectionId === (detailSections[0]?.id || 'sec-detail-overview');
    const secFields = activeList.filter((f) =>
      f.section ? f.section === sectionId : isMainSec
    );

    let targetIdx = activeList.length;
    if (secFields.length > 0) {
      const lastField = secFields[secFields.length - 1];
      const lastIdx = activeList.findIndex((f) => f.id === lastField.id);
      if (lastIdx !== -1) {
        targetIdx = lastIdx + 1;
      }
    } else {
      const secList = viewMode === 'detail-view' ? detailSections : createSections;
      const secIdx = secList.findIndex((s) => s.id === sectionId);
      if (secIdx > 0) {
        const prevSec = secList[secIdx - 1];
        const isPrevMain =
          prevSec.id === (createSections[0]?.id || 'sec-main') ||
          prevSec.id === (detailSections[0]?.id || 'sec-detail-overview');
        const prevFields = activeList.filter((f) =>
          f.section ? f.section === prevSec.id : isPrevMain
        );
        if (prevFields.length > 0) {
          const lastPrev = prevFields[prevFields.length - 1];
          const pIdx = activeList.findIndex((f) => f.id === lastPrev.id);
          if (pIdx !== -1) targetIdx = pIdx + 1;
        }
      } else {
        targetIdx = 0;
      }
    }

    if (data.source === 'PALETTE' && data.item) {
      handleAddPaletteFieldToActiveView(data.item, sectionId, targetIdx);
      return;
    }

    if (data.source === 'AVAILABLE_FIELD' && data.field) {
      const fieldWithSec: CustomField = {
        ...data.field,
        section: sectionId,
      };
      handleAddAvailableFieldToActiveView(fieldWithSec, targetIdx);
      return;
    }

    if (data.source === 'CANVAS_REORDER' && data.fieldId) {
      reorderFieldToSectionEnd(data.fieldId, sectionId, targetIdx);
    }
  };

  const handleDropOnSection = (e: React.DragEvent, sectionId: string) => {
    e.preventDefault();
    e.stopPropagation();

    const targetFieldId = dragOverTargetRef.current.fieldId || dragOverFieldId;
    const placement = dragOverTargetRef.current.placement || dropPlacement || 'after';

    if (targetFieldId) {
      handleDropOnFieldCard(e, targetFieldId, placement, sectionId);
      return;
    }

    handleDropOnSectionEnd(e, sectionId);
  };

  // Row-wise column change: 1 = 1/3 (3 fields/row), 2 = 1/2 (2 fields/row), 3 = Full (1 field/row)
  const handleChangeFieldWidth = (fieldId: string, span: 1 | 2 | 3) => {
    const updateCol = (f: CustomField) => {
      if (f.id !== fieldId) return f;
      return { ...f, colSpan: span };
    };

    if (viewMode === 'create') setCreateFields((prev) => prev.map(updateCol));
    else if (viewMode === 'quick-create') setQuickCreateFields((prev) => prev.map(updateCol));
    else if (viewMode === 'detail-view') setDetailFields((prev) => prev.map(updateCol));
    else if (viewMode === 'quick-view') setQuickViewFields((prev) => prev.map(updateCol));
  };

  // Canvas View Custom Slot Width and Item Handlers
  const handleSetSlotWidth = (rowId: string, slotId: string, widthPercent: number) => {
    const clamped = (widthPercent as any) === '' || isNaN(widthPercent) ? ('' as any) : Math.min(100, Math.max(5, widthPercent));
    setCanvasRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        return {
          ...r,
          slots: r.slots.map((s) => (s.id === slotId ? { ...s, widthPercent: clamped } : s)),
        };
      })
    );
  };

  const handleAddFieldToCanvasRow = (rowId: string, field: CustomField) => {
    setCanvasRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        const newSlot: CanvasSlot = {
          id: `slot-${Date.now()}-${Math.floor(Math.random() * 100)}`,
          widget: 'FIELD',
          title: field.label,
          fieldKey: field.api_name,
          fieldId: field.id,
          fieldLabel: field.label,
          fieldType: field.field_type,
          widthPercent: 25,
        };
        return {
          ...r,
          slots: [...r.slots, newSlot],
        };
      })
    );
    notifySuccess(`Added '${field.label}' to Canvas Row`);
  };

  const handleDeleteSlotFromCanvasRow = (rowId: string, slotId: string) => {
    setCanvasRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        return {
          ...r,
          slots: r.slots.filter((s) => s.id !== slotId),
        };
      })
    );
  };

  // -------------------------------------------------------------
  // FIELD CONTROLS (Rename, ColSpan, Required, Delete)
  // -------------------------------------------------------------
  const handleToggleColSpan = (fieldId: string, maxCols: 1 | 2 | 3 = 3) => {
    const updateCol = (f: CustomField) => {
      if (f.id !== fieldId) return f;
      const cur = f.colSpan || 1;
      let next: 1 | 2 | 3 = 1;
      if (maxCols === 3) {
        next = cur === 1 ? 2 : cur === 2 ? 3 : 1;
      } else if (maxCols === 2) {
        next = cur === 1 ? 2 : 1;
      }
      return { ...f, colSpan: next };
    };

    if (viewMode === 'create') setCreateFields((prev) => prev.map(updateCol));
    else if (viewMode === 'quick-create') setQuickCreateFields((prev) => prev.map(updateCol));
    else if (viewMode === 'detail-view') setDetailFields((prev) => prev.map(updateCol));
    setFieldActionMenuId(null);
  };

  const handleToggleMandatory = (fieldId: string) => {
    const toggleReq = (f: CustomField) => (f.id === fieldId ? { ...f, is_required: !f.is_required } : f);
    if (viewMode === 'create') setCreateFields((prev) => prev.map(toggleReq));
    else if (viewMode === 'quick-create') setQuickCreateFields((prev) => prev.map(toggleReq));
    else if (viewMode === 'detail-view') setDetailFields((prev) => prev.map(toggleReq));
    else if (viewMode === 'quick-view') setQuickViewFields((prev) => prev.map(toggleReq));
    setAllModuleFields((prev) => prev.map(toggleReq));
    setFieldActionMenuId(null);
    notifySuccess('Field mandatory status updated');
  };

  const handleOpenFieldProperties = (field: CustomField) => {
    setEditingPropertiesField(field);
    setPropertiesForm({
      ...field,
      options: field.options ? field.options.map((o) => ({ ...o })) : [],
    });
    setNewOptionInput('');
    setFieldActionMenuId(null);
  };

  const handleSaveFieldProperties = () => {
    if (!editingPropertiesField) return;

    const trimmedLabel = (propertiesForm.label || '').trim() || editingPropertiesField.label;
    const finalApiSlug = (propertiesForm.api_name || '').trim() || editingPropertiesField.api_name;

    const updatedField: CustomField = {
      ...editingPropertiesField,
      ...propertiesForm,
      label: trimmedLabel,
      api_name: finalApiSlug,
    };

    const updateInList = (list: CustomField[]) =>
      list.map((f) => (f.id === updatedField.id ? updatedField : f));

    if (viewMode === 'create') setCreateFields(updateInList);
    else if (viewMode === 'quick-create') setQuickCreateFields(updateInList);
    else if (viewMode === 'detail-view') setDetailFields(updateInList);
    else if (viewMode === 'quick-view') setQuickViewFields(updateInList);

    setAllModuleFields(updateInList);

    setEditingPropertiesField(null);
    setPropertiesForm({});
    notifySuccess(`Field properties saved for "${updatedField.label}"`);
  };

  const handleRemoveFieldFromModal = () => {
    if (!editingPropertiesField) return;
    handleDeleteFieldFromActiveView(editingPropertiesField.id);
    setEditingPropertiesField(null);
    setPropertiesForm({});
  };

  const handleAddOptionToField = () => {
    const trimmed = newOptionInput.trim();
    if (!trimmed) return;
    const currentOptions = propertiesForm.options || [];
    const valSlug = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const newOpt: CustomFieldOption = {
      id: `opt-${Date.now()}`,
      label: trimmed,
      value: valSlug,
      displayOrder: currentOptions.length + 1,
      isDefault: currentOptions.length === 0,
    };
    setPropertiesForm((prev) => ({
      ...prev,
      options: [...currentOptions, newOpt],
    }));
    setNewOptionInput('');
  };

  const handleRemoveOptionFromField = (optIndex: number) => {
    setPropertiesForm((prev) => ({
      ...prev,
      options: (prev.options || []).filter((_, idx) => idx !== optIndex),
    }));
  };

  const handleSetDefaultOption = (optIndex: number) => {
    setPropertiesForm((prev) => ({
      ...prev,
      options: (prev.options || []).map((opt, idx) => ({
        ...opt,
        isDefault: idx === optIndex,
      })),
    }));
  };

  // Reusable 3-dot dropdown menu for field cards across all studio views
  const renderFieldActionMenu = (field: CustomField) => {
    const isMandatory = field.is_required;
    const span = field.colSpan || 1;
    const isOpen = fieldActionMenuId === field.id;

    return (
      <div className="relative field-action-menu-container">
        {/* Three dots button */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFieldActionMenuId((prev) => (prev === field.id ? null : field.id));
          }}
          className={`p-1 rounded-md transition-all cursor-pointer ${
            isOpen
              ? 'bg-muted text-foreground ring-1 ring-border'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted'
          }`}
          title="Field options & properties"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>

        {/* Dropdown Menu */}
        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-1 w-52 bg-card border border-border rounded-xl shadow-xl py-1 z-40 text-xs animate-in fade-in zoom-in-95"
          >
            {/* 1. Field Properties Modal Trigger */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenFieldProperties(field);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-muted text-foreground flex items-center gap-2 cursor-pointer font-medium"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Field Properties</span>
            </button>

            {/* 2. Mandatory / Optional Quick Toggle */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleMandatory(field.id);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between text-foreground cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${isMandatory ? 'bg-red-500' : 'bg-muted-foreground/30'}`} />
                <span>{isMandatory ? 'Make Optional' : 'Mark Mandatory'}</span>
              </span>
              {isMandatory && <Check className="h-3.5 w-3.5 text-red-500 shrink-0" />}
            </button>

            {/* 3. Column Width Quick Toggle */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleColSpan(field.id, 3);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-muted text-foreground flex items-center gap-2 cursor-pointer"
            >
              <Columns className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span>
                Width: {span === 1 ? '1 Col' : span === 2 ? '2 Cols' : 'Full (Row)'}
              </span>
            </button>

            {/* 4. Rename Field */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleStartRename(field);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-muted text-foreground flex items-center gap-2 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span>Rename Field</span>
            </button>

            <div className="border-t border-border/60 my-1" />

            {/* 5. Remove Field from View */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteFieldFromActiveView(field.id);
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-destructive/10 text-destructive flex items-center gap-2 cursor-pointer font-medium"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>Remove Field</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  const handleDeleteFieldFromActiveView = (fieldId: string) => {
    if (viewMode === 'create') setCreateFields((prev) => prev.filter((f) => f.id !== fieldId));
    else if (viewMode === 'quick-create') setQuickCreateFields((prev) => prev.filter((f) => f.id !== fieldId));
    else if (viewMode === 'detail-view') setDetailFields((prev) => prev.filter((f) => f.id !== fieldId));
    else if (viewMode === 'quick-view') setQuickViewFields((prev) => prev.filter((f) => f.id !== fieldId));
    setFieldActionMenuId(null);
    notifySuccess('Field removed from view layout');
  };

  const handleStartRename = (field: CustomField) => {
    setEditingFieldId(field.id);
    setEditFieldLabel(field.label);
    setFieldActionMenuId(null);
  };

  const handleSaveRename = (fieldId: string) => {
    if (!editFieldLabel.trim()) return;
    const renameFn = (f: CustomField) => (f.id === fieldId ? { ...f, label: editFieldLabel.trim() } : f);
    if (viewMode === 'create') setCreateFields((prev) => prev.map(renameFn));
    else if (viewMode === 'quick-create') setQuickCreateFields((prev) => prev.map(renameFn));
    else if (viewMode === 'detail-view') setDetailFields((prev) => prev.map(renameFn));
    else if (viewMode === 'quick-view') setQuickViewFields((prev) => prev.map(renameFn));
    setEditingFieldId(null);
    setEditFieldLabel('');
  };

  // Section Block management
  const handleAddNewSection = () => {
    const newSecId = `sec-${Date.now()}`;
    const newSection: CustomSection = {
      id: newSecId,
      title: `Section Block ${createSections.length + 1}`,
      columns: 3,
    };
    if (viewMode === 'create') {
      setCreateSections((prev) => [...prev, newSection]);
    } else if (viewMode === 'detail-view') {
      setDetailSections((prev) => [...prev, newSection]);
    }
    notifySuccess('Added new section block');
  };

  const handleSetSectionColumns = (secId: string, cols: 1 | 2 | 3) => {
    const updateSec = (s: CustomSection) => (s.id === secId ? { ...s, columns: cols } : s);
    if (viewMode === 'create') setCreateSections((prev) => prev.map(updateSec));
    else if (viewMode === 'detail-view') setDetailSections((prev) => prev.map(updateSec));
  };

  // Subform management
  const handleAddSubform = () => {
    const subId = `sub-${Date.now()}`;
    const newSub: SubformBlock = {
      id: subId,
      title: 'Itemized Line Entries',
      fields: [
        { key: 'item_description', label: 'Item & Details', type: 'TEXT' },
        { key: 'quantity', label: 'Qty', type: 'NUMBER' },
        { key: 'unit_price', label: 'Rate (₹)', type: 'CURRENCY' },
        { key: 'line_total', label: 'Amount (₹)', type: 'CURRENCY' },
      ],
    };
    setActiveSubforms((prev) => [...prev, newSub]);
    notifySuccess('Added Subform Line Table block');
  };

  // Helper icon renderer for field cards
  const renderFieldIcon = (fieldType: string) => {
    switch (fieldType) {
      case 'SINGLE_LINE':
        return <Type className="h-4 w-4 text-muted-foreground" />;
      case 'MULTI_LINE':
        return <AlignLeft className="h-4 w-4 text-muted-foreground" />;
      case 'EMAIL':
        return <Mail className="h-4 w-4 text-muted-foreground" />;
      case 'PHONE':
        return <Phone className="h-4 w-4 text-muted-foreground" />;
      case 'PICK_LIST':
        return <ListFilter className="h-4 w-4 text-muted-foreground" />;
      case 'MULTI_SELECT':
        return <Tags className="h-4 w-4 text-muted-foreground" />;
      case 'DATE':
        return <Calendar className="h-4 w-4 text-muted-foreground" />;
      case 'DATE_TIME':
        return <Clock className="h-4 w-4 text-muted-foreground" />;
      case 'NUMBER':
      case 'AUTO_NUMBER':
      case 'DECIMAL':
      case 'PERCENT':
      case 'LONG_INTEGER':
        return <Hash className="h-4 w-4 text-muted-foreground" />;
      case 'CURRENCY':
        return <IndianRupee className="h-4 w-4 text-muted-foreground" />;
      case 'CHECKBOX':
        return <CheckSquare className="h-4 w-4 text-muted-foreground" />;
      case 'URL':
        return <Link2 className="h-4 w-4 text-muted-foreground" />;
      case 'LOOKUP':
        return <Search className="h-4 w-4 text-muted-foreground" />;
      case 'FORMULA':
        return <Calculator className="h-4 w-4 text-muted-foreground" />;
      case 'USER':
        return <User className="h-4 w-4 text-muted-foreground" />;
      case 'FILE_UPLOAD':
        return <Paperclip className="h-4 w-4 text-muted-foreground" />;
      case 'IMAGE_UPLOAD':
        return <ImageIcon className="h-4 w-4 text-muted-foreground" />;
      case 'ROLLUP_SUMMARY':
        return <Sigma className="h-4 w-4 text-muted-foreground" />;
      case 'RADIO_BUTTON':
        return <CircleDot className="h-4 w-4 text-muted-foreground" />;
      default:
        return <Type className="h-4 w-4 text-muted-foreground" />;
    }
  };

  // Helper to render a module icon
  const renderModuleIcon = (iconName: string) => {
    switch (iconName) {
      case 'Receipt':
        return <Receipt className="h-4.5 w-4.5" />;
      case 'Users':
        return <Users className="h-4.5 w-4.5" />;
      case 'Package':
        return <Package className="h-4.5 w-4.5" />;
      case 'CreditCard':
        return <CreditCard className="h-4.5 w-4.5" />;
      case 'Building2':
        return <Building2 className="h-4.5 w-4.5" />;
      case 'ShoppingBag':
        return <ShoppingBag className="h-4.5 w-4.5" />;
      case 'FileSpreadsheet':
        return <FileSpreadsheet className="h-4.5 w-4.5" />;
      case 'Boxes':
        return <Boxes className="h-4.5 w-4.5" />;
      default:
        return <FolderKanban className="h-4.5 w-4.5" />;
    }
  };

  // -------------------------------------------------------------
  // VIEW 1: MODULES DIRECTORY (LIST ALL SYSTEM & CUSTOM MODULES)
  // -------------------------------------------------------------
  if (!selectedModule) {
    return (
      <div className="flex-1 min-w-0 h-full flex flex-col bg-background overflow-hidden">
        {/* FIXED HEADER: Matches Company Details canonical design */}
        <div className="shrink-0 bg-background/95 backdrop-blur-xs border-b border-border px-4 sm:px-6 lg:px-8 py-4 z-20 shadow-2xs">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
                  <Boxes className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  Modules
                </h1>
                <Badge tone="outline" className="font-mono text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/40">
                  Architecture
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure system modules and custom business entities, customize fields, and design view layouts.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onUpdateModuleNavigationConfig && (
                <Button
                  type="button"
                  variant={directoryTab === 'organize' ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setDirectoryTab((prev) => (prev === 'organize' ? 'list' : 'organize'))}
                  className="text-xs h-8 gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{directoryTab === 'organize' ? 'Back to Modules' : 'Order & Remove Modules'}</span>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={loadModules}
                className="text-xs h-8 gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
              <Button
                variant="save"
                size="sm"
                onClick={handleCreateNewModule}
                className="btn-save flex items-center gap-1.5 h-8 text-xs font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Custom Module</span>
              </Button>
            </div>
          </div>
        </div>

        {/* INDEPENDENT SCROLLABLE BODY */}
        <div className="flex-1 min-w-0 overflow-y-auto bg-background">
          <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 pb-20 animate-in fade-in duration-200">
            {directoryTab === 'organize' && onUpdateModuleNavigationConfig ? (
              <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
                <ModuleOrderOrganizer
                  config={moduleNavigationConfig}
                  onChange={onUpdateModuleNavigationConfig}
                  customModules={
                    customModules ||
                    modules
                      .filter((m) => !m.is_system && !String(m.id).startsWith('mod-'))
                      .map((m) => ({
                        id: m.id,
                        api_name: m.api_name,
                        label_plural: m.label_plural,
                        label_singular: m.label_singular,
                        description: m.description,
                        icon: m.icon,
                        status: m.status,
                      }))
                  }
                  onPermanentDeleteCustomModule={async (mod) => {
                    if (onPermanentDeleteCustomModule) {
                      await onPermanentDeleteCustomModule(mod);
                    } else {
                      const res = await fetch(
                        `/api/v1/custom-modules/${encodeURIComponent(mod.id || mod.api_name)}?force=true`,
                        {
                          method: 'DELETE',
                          headers: { Authorization: `Bearer ${token}` },
                        }
                      );
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok && res.status !== 404) {
                        notifyError(data.error?.message || 'Failed to delete custom module.');
                        return;
                      }
                      notifySuccess(`Custom module '${mod.label_plural}' permanently deleted.`);
                    }
                    await loadModules();
                    onModulesChanged?.();
                  }}
                />
              </div>
            ) : (
            <>
            {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card border border-border rounded-xl p-3 shadow-2xs">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search modules by name, API slug..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg shadow-2xs focus:outline-hidden focus:ring-1 focus:ring-primary text-foreground placeholder:text-muted-foreground"
              />
            </div>

            {/* Type Filter: ALL | SYSTEM | CUSTOM */}
            <div className="flex items-center rounded-lg bg-muted/60 p-0.5 border border-border/60 text-xs">
              {(['ALL', 'SYSTEM', 'CUSTOM'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setModuleTypeFilter(t)}
                  className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    moduleTypeFilter === t
                      ? 'pill-active-theme shadow-xs font-bold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  {t === 'ALL' ? 'All Modules' : t === 'SYSTEM' ? 'System Modules' : 'Custom Modules'}
                </button>
              ))}
            </div>

            {/* Status Filter: ALL | ACTIVE | INACTIVE */}
            <div className="flex items-center rounded-lg bg-muted/60 p-0.5 border border-border/60 text-xs">
              {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setStatusFilter(mode)}
                  className={`px-3 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                    statusFilter === mode
                      ? 'pill-active-theme shadow-xs font-bold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                  }`}
                >
                  {mode === 'ALL' ? 'All Status' : mode === 'ACTIVE' ? 'Active' : 'Inactive'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span>Showing <strong className="text-foreground">{filteredModules.length}</strong> modules</span>
          </div>
        </div>

        {/* Modules Directory Table */}
        <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs font-semibold text-muted-foreground bg-muted/30">
                  <th className="py-2.5 px-5">Module Name</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Fields</th>
                  <th className="py-2.5 px-4">Shared To</th>
                  <th className="py-2.5 px-4 font-bold text-foreground">Last Modified By</th>
                  <th className="py-2.5 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-xs">
                {filteredModules.map((mod) => (
                  <tr
                    key={mod.id}
                    onClick={() => handleOpenStudio(mod)}
                    className="hover:bg-muted/40 transition-colors cursor-pointer group"
                  >
                    {/* Module Name */}
                    <td className="py-2 px-5">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            mod.is_system
                              ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-400 group-hover:border-indigo-500/40'
                              : 'bg-primary/10 border-primary/20 text-primary group-hover:border-primary/40'
                          }`}
                        >
                          {renderModuleIcon(mod.icon)}
                        </div>
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="font-semibold text-foreground text-sm block truncate"
                            title={`API Identifier: ${mod.api_name}`}
                          >
                            {mod.label_plural}
                          </span>
                          <span
                            title={`API Identifier: ${mod.api_name}`}
                            className="text-muted-foreground/40 hover:text-muted-foreground cursor-help transition-colors shrink-0"
                          >
                            <Info className="h-3 w-3" />
                          </span>

                          {/* Three-dot Action Menu after name */}
                          <RowActionMenu
                            onEdit={() => handleOpenStudio(mod)}
                            editLabel="Edit / Customize"
                            onDelete={!mod.is_system ? () => { setDeleteError(null); setModuleToDelete(mod); } : undefined}
                            deleteLabel="Delete Module"
                            align="left"
                            buttonClassName="p-1 rounded-md text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-all cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100"
                          />
                        </div>
                      </div>
                    </td>

                    {/* Type Badge */}
                    <td className="py-2 px-4">
                      {mod.is_system ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          <Lock className="h-3 w-3" />
                          <span>System</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-primary/10 text-primary border border-primary/20">
                          <Tag className="h-3 w-3" />
                          <span>Custom</span>
                        </span>
                      )}
                    </td>

                    {/* Fields Count */}
                    <td className="py-2 px-4">
                      <Badge tone="neutral" size="sm">
                        {mod.fields?.length || mod.field_count || 8} fields
                      </Badge>
                    </td>

                    {/* Shared To */}
                    <td className="py-2 px-4 text-muted-foreground">
                      {mod.shared_to || 'All Profiles'}
                    </td>

                    {/* Last Modified By */}
                    <td className="py-2 px-4 text-xs text-muted-foreground">
                      <div className="font-medium text-foreground">
                        {mod.last_modified_by || (mod.is_system ? 'System Core' : 'Admin')}
                      </div>
                      <div className="text-[11px] text-muted-foreground/70">
                        {mod.last_modified || 'Recent'}
                      </div>
                    </td>

                    {/* Status Toggle Switch */}
                    <td className="py-2 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                      {mod.is_system ? (
                        onUpdateModuleNavigationConfig ? (() => {
                          const norm = normalizeModuleNavigationConfig(moduleNavigationConfig);
                          const navKey = mod.api_name === 'invoices' || mod.api_name === 'customers' || mod.api_name === 'products' || mod.api_name === 'quotations' || mod.api_name === 'payments' || mod.api_name === 'expenses' || mod.api_name === 'inventory' || mod.api_name === 'accounts' || mod.api_name === 'orders'
                            ? mod.api_name
                            : null;
                          const isHidden = navKey ? norm.hidden.includes(navKey) : false;
                          return navKey ? (
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateModuleNavigationConfig({
                                  order: norm.order,
                                  hidden: isHidden
                                    ? norm.hidden.filter((k) => k !== navKey)
                                    : [...norm.hidden, navKey],
                                });
                              }}
                              title={isHidden ? 'Add module back to sidebar menu' : 'Remove module from sidebar menu'}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border cursor-pointer transition-colors ${
                                isHidden
                                  ? 'bg-muted text-muted-foreground border-border hover:bg-primary/10 hover:text-primary'
                                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                              }`}
                            >
                              {isHidden ? <EyeOff className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                              <span>{isHidden ? 'Hidden (Add Back)' : 'Visible'}</span>
                            </button>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              title="System modules are permanently active"
                            >
                              <Check className="h-3 w-3" />
                              <span>Active</span>
                            </span>
                          );
                        })() : (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                            title="System modules are permanently active"
                          >
                            <Check className="h-3 w-3" />
                            <span>Active</span>
                          </span>
                        )
                      ) : (
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={(e) => handleToggleModuleStatus(mod, e)}
                            title={mod.status === 'ACTIVE' ? 'Deactivate custom module' : 'Activate custom module'}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                              mod.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                                mod.status === 'ACTIVE' ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteError(null);
                              setModuleToDelete(mod);
                            }}
                            title="Permanently delete custom module"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10.5px] font-medium cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
            </>
            )}
          </div>
        </div>

        {/* INLINE CONFIRMATION MODAL: DELETE MODULE */}
        {moduleToDelete && (
          <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                    <Trash2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-foreground">
                      Delete Module &ldquo;{moduleToDelete.label_plural}&rdquo;?
                    </h3>
                    <p className="text-[11px] text-muted-foreground font-mono">
                      API slug: {moduleToDelete.api_name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModuleToDelete(null)}
                  className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-foreground">{moduleToDelete.label_plural}</strong>? This
                  will remove all associated custom fields, page layout designs, and schema definitions.
                </p>

                <div className="p-3 bg-destructive/5 border border-destructive/20 rounded-xl text-xs text-destructive flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    This action is permanent and cannot be undone. All custom fields, page layouts,
                    and records in this custom module will be permanently deleted.
                  </span>
                </div>

                {deleteError && (
                  <div className="p-2.5 bg-rose-50 dark:bg-rose-950/80 border border-rose-300 dark:border-rose-800 rounded-lg text-xs text-rose-900 dark:text-rose-200">
                    {deleteError}
                  </div>
                )}
              </div>

              {/* Action Buttons: Delete first, Cancel next */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleDeleteModule}
                  disabled={isDeleting}
                  className="bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold cursor-pointer shadow-xs gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isDeleting ? 'Deleting...' : 'Delete Permanently'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModuleToDelete(null)}
                  disabled={isDeleting}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: CREATE NEW CUSTOM MODULE (SINGULAR & PLURAL CONFIG) */}
        {showNewModuleModal && (
          <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
              <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Boxes className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-foreground">
                      Create Custom Module
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Configure singular and plural entity names for the module.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewModuleModal(false)}
                  className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    Plural Module Name <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={newModPlural}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewModPlural(val);
                      if (!newModSingular || newModSingular === newModPlural.slice(0, -1)) {
                        setNewModSingular(val.endsWith('s') ? val.slice(0, -1) : val);
                      }
                      if (!newModApiName) {
                        setNewModApiName(val.toLowerCase().replace(/[^a-z0-9]/g, '_'));
                      }
                    }}
                    placeholder="e.g. Delivery Notes, Vendor Contracts, Assets"
                    className="text-xs"
                    autoFocus
                  />
                  <p className="text-[10.5px] text-muted-foreground mt-1">Used for tab menus, table views, and directory listings.</p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    Singular Module Name <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={newModSingular}
                    onChange={(e) => setNewModSingular(e.target.value)}
                    placeholder="e.g. Delivery Note, Vendor Contract, Asset"
                    className="text-xs"
                  />
                  <p className="text-[10.5px] text-muted-foreground mt-1">Used for record creation headers, detail views, and singular actions.</p>
                </div>

                <div>
                  <label className="text-xs font-semibold text-foreground block mb-1">
                    API Identifier (Slug)
                  </label>
                  <Input
                    type="text"
                    value={newModApiName}
                    onChange={(e) => setNewModApiName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                    placeholder="e.g. delivery_notes"
                    className="text-xs font-mono"
                  />
                  <p className="text-[10.5px] text-muted-foreground mt-1">Immutable system schema slug used for database queries and API routing.</p>
                </div>
              </div>

              {/* ACTION BUTTONS: SAVE FIRST, CANCEL NEXT */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="button"
                  size="sm"
                  onClick={handleConfirmCreateNewModule}
                  className="btn-save h-8 px-4 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Module</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowNewModuleModal(false)}
                  className="h-8 px-3 text-xs cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------
  // VIEW 2: VISUAL STUDIO (MULTI-VIEW, DRAG & DROP, 3-COL LAYOUT)
  // -------------------------------------------------------------
  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-foreground">
      {/* Studio Header Bar: NO Save and Close, Clean per-view save with dirty indicator */}
      <header className="h-14 bg-card text-foreground px-4 sm:px-5 flex items-center justify-between shrink-0 border-b border-border shadow-2xs select-none z-20">
        {/* Left: Back button (hidden when driven by parent settings view which has its own back bar) + Plural/Singular Configuration + System/Custom indicator */}
        <div className="flex items-center gap-3">
          {!shouldHideBack && (
            <>
              <button
                onClick={handleCloseStudio}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Modules</span>
              </button>
              <div className="h-4 w-px bg-border" />
            </>
          )}

          <div className="flex items-center gap-2">
            {/* Symbol representing System vs Custom module */}
            {selectedModule.is_system ? (
              <div
                className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800/80 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 shadow-2xs"
                title="System Module (Core Protected)"
              >
                <Lock className="h-3.5 w-3.5" />
              </div>
            ) : (
              <div
                className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-2xs"
                title="Custom Module"
              >
                <Tag className="h-3.5 w-3.5" />
              </div>
            )}

            <input
              type="text"
              value={activeTitle}
              onChange={(e) => {
                const val = e.target.value;
                setActiveTitle(val);
                setActivePluralName(val);
                if (!activeSingularName || activeSingularName === activePluralName.slice(0, -1)) {
                  setActiveSingularName(val.endsWith('s') ? val.slice(0, -1) : val);
                }
              }}
              disabled={selectedModule.is_system}
              className={`text-sm font-bold bg-transparent border-b border-transparent text-foreground px-1 py-0.5 rounded-sm transition-all ${
                selectedModule.is_system
                  ? 'cursor-default font-extrabold'
                  : 'hover:border-border focus:border-primary focus:outline-hidden'
              }`}
              placeholder="Module Name"
            />
          </div>
        </div>

        {/* Center: 5 View Mode Segmented Tabs with Dirty Dots */}
        <div className="hidden md:flex items-center bg-muted/70 p-1 rounded-xl border border-border/80 text-xs font-medium">
          {[
            { id: 'create', label: 'Create' },
            { id: 'quick-create', label: 'Quick Create' },
            { id: 'detail-view', label: 'Detail View' },
            { id: 'quick-view', label: 'Quick View' },
            { id: 'canvas-free-flow', label: 'Canvas Free Flow View' },
          ].map((tab) => {
            const isActive = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleSelectViewTab(tab.id as ModuleViewMode)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'pill-active-theme shadow-xs font-bold'
                    : 'text-muted-foreground hover:text-primary hover:bg-primary/10'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: SAVE FIRST, CANCEL NEXT, then Preview */}
        <div className="flex items-center gap-2">
          {isCurrentViewDirty && (
            <span className="text-xs text-amber-600 dark:text-amber-400 font-medium animate-pulse hidden sm:inline mr-2">
              Unsaved changes
            </span>
          )}

          {/* Save button specific to the active view - ALWAYS FIRST */}
          <Button
            type="button"
            variant="save"
            size="sm"
            onClick={handleSaveCurrentView}
            disabled={saving || !isCurrentViewDirty}
            className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title={isCurrentViewDirty ? `Save ${getViewModeLabel(viewMode)} layout` : 'No unsaved modifications in current view'}
          >
            {saving ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </Button>

          {/* Cancel button - ALWAYS NEXT */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCloseStudio}
            className="h-8 text-xs gap-1.5 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
          </Button>

          {/* Live Preview Toggle */}
          <Button
            type="button"
            variant={isLivePreview ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setIsLivePreview(!isLivePreview)}
            title={isLivePreview ? 'Back to Editor Canvas' : 'Preview Interactive Form'}
            className={`h-8 w-8 p-0 cursor-pointer ${
              isLivePreview
                ? 'bg-primary text-primary-foreground border-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      {/* Main Studio Body: Left Field Palette + Center Canvas */}
      <div className="flex flex-1 overflow-hidden bg-background">
        {/* Left Palette & Available Fields: Draggable Items & Studio Action Blocks */}
        <aside className="w-68 bg-card text-foreground border-r border-border flex flex-col shrink-0 overflow-hidden select-none p-3 space-y-3">
          {/* Segmented Tab: Available Fields vs New Field Types */}
          <div className="flex items-center bg-muted/60 p-0.5 rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setLeftSidebarTab('available')}
              className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                leftSidebarTab === 'available'
                  ? 'pill-active-theme shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>Available</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-primary/20 text-primary font-mono">
                {availableModuleFields.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLeftSidebarTab('palette')}
              className={`flex-1 py-1 px-2 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                leftSidebarTab === 'palette'
                  ? 'pill-active-theme shadow-xs font-bold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              New Fields
            </button>
          </div>

          {/* TAB 1: AVAILABLE MODULE FIELDS (Defined for this module, not yet added to active view) */}
          {leftSidebarTab === 'available' && (
            <div className="flex-1 flex flex-col min-h-0 space-y-2">
              <div className="relative shrink-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <input
                  type="text"
                  value={availableSearch}
                  onChange={(e) => setAvailableSearch(e.target.value)}
                  placeholder="Search available fields..."
                  className="w-full pl-8 pr-2.5 py-1 text-[11px] bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="flex-1 overflow-y-auto pr-1 space-y-1.5">
                {availableModuleFields
                  .filter((f) =>
                    availableSearch.trim() === ''
                      ? true
                      : f.label.toLowerCase().includes(availableSearch.toLowerCase()) ||
                        f.api_name.toLowerCase().includes(availableSearch.toLowerCase())
                  )
                  .map((field) => (
                    <div
                      key={field.id}
                      draggable={true}
                      onDragStart={(e) => handleDragStartFromAvailable(e, field)}
                      onDragEnd={handleDragEnd}
                      className="flex items-center justify-between p-2 rounded-lg bg-background hover:bg-muted/70 hover:border-primary/40 border border-border/80 text-left text-xs font-medium text-foreground transition-all cursor-grab active:cursor-grabbing group shadow-2xs hover:shadow-xs"
                      title="Drag into layout or click + Add"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <GripVertical className="h-3 w-3 text-muted-foreground/50 group-hover:text-muted-foreground shrink-0" />
                        <div className="shrink-0">{renderFieldIcon(field.field_type)}</div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-semibold text-foreground">
                            {field.label}
                          </div>
                          <div className="text-[9.5px] font-mono text-muted-foreground truncate">
                            {field.field_type.toLowerCase()}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddAvailableFieldToActiveView(field)}
                        className="shrink-0 px-2 py-0.5 text-[10px] font-semibold rounded-md bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                        title="Add to active view"
                      >
                        + Add
                      </button>
                    </div>
                  ))}

                {availableModuleFields.length === 0 && (
                  <div className="py-8 px-3 text-center border border-dashed border-border rounded-lg bg-muted/20">
                    <Check className="h-5 w-5 text-emerald-500 mx-auto mb-1.5" />
                    <p className="text-xs font-semibold text-foreground">All Fields Placed</p>
                    <p className="text-[10px] text-muted-foreground mt-1">
                      All {allModuleFields.length} defined fields for {activeTitle} are placed in this view.
                    </p>
                    <button
                      type="button"
                      onClick={() => setLeftSidebarTab('palette')}
                      className="mt-3 text-[10.5px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Browse New Field Types &rarr;
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PALETTE (NEW FIELD TYPES) */}
          {leftSidebarTab === 'palette' && (
            <div className="flex-1 flex flex-col min-h-0 space-y-2">
              <div className="relative shrink-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <input
                  type="text"
                  value={paletteSearch}
                  onChange={(e) => setPaletteSearch(e.target.value)}
                  placeholder="Search 23 field types..."
                  className="w-full pl-8 pr-2.5 py-1 text-[11px] bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-primary"
                />
              </div>

              {/* Categorized Field Types Grid (Draggable) */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-3">
                {PALETTE_CATEGORIES.map((cat, cIdx) => {
                  const visibleItems = cat.items.filter((item) =>
                    paletteSearch.trim() === ''
                      ? true
                      : item.label.toLowerCase().includes(paletteSearch.toLowerCase()) ||
                        item.defaultLabel.toLowerCase().includes(paletteSearch.toLowerCase())
                  );

                  if (visibleItems.length === 0) return null;

                  return (
                    <div key={cIdx} className="space-y-1.5">
                      <span className="text-[10px] font-bold text-muted-foreground/80 uppercase tracking-wider block px-0.5">
                        {cat.name}
                      </span>

                      <div className="grid grid-cols-2 gap-1.5">
                        {visibleItems.map((field) => {
                          const IconComp = field.icon;
                          return (
                            <button
                              key={field.type}
                              draggable={true}
                              onDragStart={(e) => handleDragStartFromPalette(e, field)}
                              onDragEnd={handleDragEnd}
                              onClick={() => handleAddPaletteFieldToActiveView(field)}
                              className="flex items-center gap-1.5 p-1.5 rounded-lg bg-background hover:bg-muted/70 hover:border-primary/40 border border-border/80 text-left text-xs font-medium text-foreground transition-all cursor-grab active:cursor-grabbing group shadow-2xs hover:shadow-xs"
                              title="Drag into canvas or click to add"
                            >
                              <div className="h-5.5 w-5.5 rounded-md bg-muted/60 flex items-center justify-center shrink-0 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                <IconComp className="h-3 w-3 text-muted-foreground group-hover:text-primary" />
                              </div>
                              <span className="truncate text-[11px]">{field.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Studio Canvas Action Blocks */}
          <div className="space-y-1.5 pt-2.5 border-t border-border shrink-0">
            <button
              onClick={handleAddSubform}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-background hover:bg-muted border border-border text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-2xs"
            >
              <TableIcon className="h-3.5 w-3.5 text-primary" />
              <span>+ Add Subform Line Items</span>
            </button>

            <button
              onClick={handleAddNewSection}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-background hover:bg-muted border border-border text-xs font-semibold text-foreground transition-colors cursor-pointer shadow-2xs"
            >
              <PlusSquare className="h-3.5 w-3.5 text-primary" />
              <span>+ Add Section Block</span>
            </button>
          </div>

          {/* Quota Progress Meter */}
          <div className="pt-2 border-t border-border space-y-1 shrink-0">
            <div className="flex items-center justify-between text-[10.5px] font-medium text-muted-foreground">
              <span>View Field Count</span>
              <span className="font-semibold text-foreground">
                {viewMode === 'create'
                  ? createFields.length
                  : viewMode === 'quick-create'
                  ? quickCreateFields.length
                  : viewMode === 'detail-view'
                  ? detailFields.length
                  : viewMode === 'quick-view'
                  ? quickViewFields.length
                  : canvasRows.length}{' '}
                / 512
              </span>
            </div>
            <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    ((viewMode === 'create' ? createFields.length : quickCreateFields.length) / 512) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        </aside>

        {/* Center Canvas Area: High Density & Drag Drop Support */}
        <main className="flex-1 overflow-y-scroll p-3 sm:p-4 lg:p-5 flex justify-center bg-muted/20">
          <div className="w-full max-w-5xl space-y-3">
            {/* ------------------------------------------------------------- */}
            {/* VIEW MODE 1: CREATE FORM BUILDER (3-COL LAYOUT SUPPORT) */}
            {/* ------------------------------------------------------------- */}
            {viewMode === 'create' && (
              <>
                {/* Module Image Upload Slot Card */}
                <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-bold text-foreground">
                        {activeTitle} Image & Avatar Slot
                      </h3>
                      <span className="text-[11px] text-muted-foreground hidden sm:inline">
                        — Attach a photo or cover when creating records
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setHasImageUpload(!hasImageUpload)}
                      className={`relative inline-flex h-4.5 w-8 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        hasImageUpload ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          hasImageUpload ? 'translate-x-3.5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {hasImageUpload && (
                    <div className="relative h-16 w-16 rounded-md border border-dashed border-border flex flex-col items-center justify-center text-muted-foreground bg-muted/30 group">
                      <ImageIcon className="h-5 w-5 text-muted-foreground/60 group-hover:text-muted-foreground transition-colors" />
                      <span className="text-[9px] text-muted-foreground mt-0.5">Photo</span>
                    </div>
                  )}
                </div>

                {/* Sections with Three Field (3-Column) Layout Selector */}
                {createSections.map((sec) => {
                  const sectionCols = sec.columns || 2;
                  const isDragOverSec = dragOverSectionId === sec.id;
                  const isMainSec = sec.id === (createSections[0]?.id || 'sec-main');
                  const sectionFields = createFields.filter((f) =>
                    f.section ? f.section === sec.id : isMainSec
                  );

                  return (
                    <div
                      key={sec.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setDragOverSectionId(sec.id);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          if (dragOverSectionId === sec.id) setDragOverSectionId(null);
                        }
                      }}
                      onDrop={(e) => handleDropOnSection(e, sec.id)}
                      className={`bg-card border rounded-lg p-3 sm:p-3.5 shadow-2xs space-y-2.5 transition-all ${
                        isDragOverSec
                          ? 'border-primary ring-2 ring-primary/20 bg-primary/5'
                          : 'border-border'
                      }`}
                    >
                      {/* Section Header with 3-Column Layout Toggle */}
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                          <h3 className="text-xs font-bold text-foreground">
                            {sec.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Column Layout Selector: 1 Col | 2 Col | 3 Col */}
                          <div className="flex items-center bg-muted/70 rounded-md p-0.5 border border-border/60 text-[10px]">
                            {([1, 2, 3] as const).map((colVal) => (
                              <button
                                key={colVal}
                                type="button"
                                onClick={() => handleSetSectionColumns(sec.id, colVal)}
                                className={`px-2.5 py-0.5 rounded font-semibold transition-all cursor-pointer ${
                                  sectionCols === colVal
                                    ? 'pill-active-theme shadow-xs font-bold'
                                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                                }`}
                                title={`${colVal} Field${colVal > 1 ? 's' : ''} per row layout`}
                              >
                                {colVal} {colVal === 1 ? 'Col' : 'Cols'}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              const newName = await appPrompt({
                                title: 'Rename Section',
                                message: 'Enter new section name:',
                                defaultValue: sec.title,
                                placeholder: 'Section title',
                                confirmLabel: 'Rename',
                              });
                              if (newName) {
                                setCreateSections((prev) =>
                                  prev.map((s) => (s.id === sec.id ? { ...s, title: newName } : s))
                                );
                              }
                            }}
                            className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>Rename</span>
                          </button>
                        </div>
                      </div>

                      {/* Responsive Grid matching sectionCols (1, 2, or 3 columns) */}
                      <div
                        className={`grid gap-2.5 ${
                          sectionCols === 1
                            ? 'grid-cols-1'
                            : sectionCols === 2
                            ? 'grid-cols-1 md:grid-cols-2'
                            : 'grid-cols-1 md:grid-cols-3'
                        }`}
                      >
                        {sectionFields.map((field) => {
                          const isMandatory = field.is_required;
                          const span = field.colSpan || 1;
                          const isDragTarget = dragOverFieldId === field.id && draggingFieldId !== field.id;
                          const isBeingDragged = draggingFieldId === field.id;
                          const spanClass =
                            span === 3 || span === sectionCols
                              ? 'col-span-full'
                              : 'col-span-1';

                          return (
                            <React.Fragment key={field.id}>
                              {/* Drop placeholder before card */}
                              {isDragTarget && dropPlacement === 'before' && (
                                <div
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    e.dataTransfer.dropEffect = 'copy';
                                    setDragOverFieldId(field.id);
                                    setDropPlacement('before');
                                    setDragOverSectionId(sec.id);
                                    dragOverTargetRef.current = { sectionId: sec.id, fieldId: field.id, placement: 'before' };
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDropOnFieldCard(e, field.id, 'before', sec.id);
                                  }}
                                  className={`${spanClass} h-[42px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer`}
                                >
                                  + Drop here to insert above &quot;{field.label}&quot;
                                </div>
                              )}

                              <div
                                draggable={true}
                                onDragStart={(e) => handleDragStartFromCanvasField(e, field.id)}
                                onDragEnd={handleDragEnd}
                                onDragOver={(e) => handleFieldCardDragOver(e, field.id, sec.id)}
                                onDrop={(e) => handleDropOnFieldCard(e, field.id, dropPlacement || 'after', sec.id)}
                                onDoubleClick={() => handleOpenFieldProperties(field)}
                                className={`relative bg-card hover:bg-muted/40 border rounded-md px-2.5 py-1.5 sm:py-2 flex items-center justify-between transition-all group shadow-2xs ${spanClass} ${
                                  isBeingDragged ? 'opacity-30 scale-95' : ''
                                } ${
                                  isDragTarget
                                    ? dropPlacement === 'before'
                                      ? 'ring-2 ring-primary border-primary bg-primary/10'
                                      : 'ring-2 ring-primary border-primary bg-primary/10'
                                    : isMandatory
                                    ? 'border-border border-l-[3px] border-l-red-500'
                                    : 'border-border'
                                }`}
                              >
                                {/* Drag Handle & Field Icon & Label */}
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                  <GripVertical className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-muted-foreground cursor-grab active:cursor-grabbing shrink-0" />
                                  <div className="shrink-0">{renderFieldIcon(field.field_type)}</div>

                                  {editingFieldId === field.id ? (
                                    <input
                                      type="text"
                                      value={editFieldLabel}
                                      onChange={(e) => setEditFieldLabel(e.target.value)}
                                      onBlur={() => handleSaveRename(field.id)}
                                      onKeyDown={(e) => e.key === 'Enter' && handleSaveRename(field.id)}
                                      autoFocus
                                      className="text-xs font-medium text-foreground bg-muted px-2 py-0.5 rounded-sm border border-primary focus:outline-hidden"
                                    />
                                  ) : (
                                    <div
                                      onClick={() => handleOpenFieldProperties(field)}
                                      className="flex items-center gap-1.5 truncate cursor-pointer hover:opacity-80 transition-opacity"
                                      title="Click to view & edit field properties"
                                    >
                                      <span className="text-xs font-medium text-foreground truncate">
                                        {field.label}
                                      </span>
                                      {isMandatory && (
                                        <span className="text-red-500 text-xs font-bold leading-none">*</span>
                                      )}
                                      <span className="text-[10px] font-mono text-muted-foreground/70 ml-0.5">
                                        ({field.field_type.toLowerCase()})
                                      </span>
                                    </div>
                                  )}
                                </div>

                                {/* Row-wise Column Width Buttons & Menu */}
                                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                  {/* Quick Row Width Selector: 1/3, 1/2, Full */}
                                  <div className="hidden sm:flex items-center bg-muted/60 p-0.5 rounded-md border border-border text-[9.5px]">
                                    <button
                                      type="button"
                                      onClick={() => handleChangeFieldWidth(field.id, 1)}
                                      className={`px-1.5 py-0.5 rounded font-semibold transition-all cursor-pointer ${
                                        span === 1
                                          ? 'bg-primary text-primary-foreground font-bold shadow-2xs'
                                          : 'text-muted-foreground hover:text-foreground'
                                      }`}
                                      title="1 Column Width"
                                    >
                                      1 Col
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleChangeFieldWidth(field.id, 2)}
                                      className={`px-1.5 py-0.5 rounded font-semibold transition-all cursor-pointer ${
                                        span === 2
                                          ? 'bg-primary text-primary-foreground font-bold shadow-2xs'
                                          : 'text-muted-foreground hover:text-foreground'
                                      }`}
                                      title="2 Columns Width"
                                    >
                                      2 Cols
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleChangeFieldWidth(field.id, 3)}
                                      className={`px-1.5 py-0.5 rounded font-semibold transition-all cursor-pointer ${
                                        span === 3
                                          ? 'bg-primary text-primary-foreground font-bold shadow-2xs'
                                          : 'text-muted-foreground hover:text-foreground'
                                      }`}
                                      title="Full Row (All Columns)"
                                    >
                                      Full
                                    </button>
                                  </div>

                                  {/* Reusable Options Button & Menu (...) */}
                                  {renderFieldActionMenu(field)}
                                </div>
                              </div>

                              {/* Drop placeholder after card */}
                              {isDragTarget && dropPlacement === 'after' && (
                                <div
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    e.dataTransfer.dropEffect = 'copy';
                                    setDragOverFieldId(field.id);
                                    setDropPlacement('after');
                                    setDragOverSectionId(sec.id);
                                    dragOverTargetRef.current = { sectionId: sec.id, fieldId: field.id, placement: 'after' };
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDropOnFieldCard(e, field.id, 'after', sec.id);
                                  }}
                                  className={`${spanClass} h-[42px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer`}
                                >
                                  + Drop here to insert below &quot;{field.label}&quot;
                                </div>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>

                      {/* Drop Zone Placeholder at End of Section */}
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          e.dataTransfer.dropEffect = 'copy';
                          setDragOverSectionId(sec.id);
                          setDragOverFieldId(null);
                          setDropPlacement('after');
                          dragOverTargetRef.current = { sectionId: sec.id, fieldId: null, placement: 'after' };
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnSectionEnd(e, sec.id);
                        }}
                        className="py-2.5 border border-dashed border-border/80 rounded-md text-center text-xs text-muted-foreground/80 hover:text-primary hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer font-medium"
                      >
                        + Drop field here to place at end of &quot;{sec.title}&quot;
                      </div>
                    </div>
                  );
                })}

                {/* Subforms Section */}
                {activeSubforms.map((subform) => (
                  <div
                    key={subform.id}
                    className="bg-card border border-border rounded-lg p-3 sm:p-3.5 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-border/60 pb-2">
                      <div className="flex items-center gap-1.5">
                        <TableIcon className="h-3.5 w-3.5 text-primary" />
                        <h3 className="text-xs font-bold text-foreground">
                          {subform.title}
                        </h3>
                      </div>
                      <button
                        onClick={() =>
                          setActiveSubforms((prev) => prev.filter((s) => s.id !== subform.id))
                        }
                        className="text-xs text-destructive hover:underline cursor-pointer"
                      >
                        Remove Subform
                      </button>
                    </div>

                    <div className="border border-border rounded-md overflow-hidden text-xs">
                      <div className="bg-muted/40 grid grid-cols-4 font-semibold text-foreground p-2 border-b border-border">
                        {subform.fields.map((f) => (
                          <div key={f.key}>{f.label}</div>
                        ))}
                      </div>
                      <div className="p-2 text-muted-foreground text-center italic text-xs">
                        Subform line rows dynamically entered by users during record creation.
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* ------------------------------------------------------------- */}
            {/* VIEW MODE 2: QUICK CREATE DRAWER (CUSTOMIZABLE FIELDS) */}
            {/* ------------------------------------------------------------- */}
            {viewMode === 'quick-create' && (
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="border-b border-border pb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      Quick Create Slide-Over Drawer Designer
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Configure specific compact fields shown when quickly creating a {activeTitle} from table lists.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center bg-muted/70 rounded-md p-0.5 border border-border/60 text-[10px]">
                      {([1, 2, 3] as const).map((colVal) => (
                        <button
                          key={colVal}
                          type="button"
                          onClick={() => setQuickCreateColumns(colVal)}
                          className={`px-2.5 py-0.5 rounded font-semibold transition-all cursor-pointer ${
                            quickCreateColumns === colVal
                              ? 'pill-active-theme shadow-xs font-bold'
                              : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                          }`}
                        >
                          {colVal} Col
                        </button>
                      ))}
                    </div>
                    <Badge tone="neutral" size="sm">Drawer Preview</Badge>
                  </div>
                </div>

                {/* Quick Create Fields Drag & Drop Grid */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropOnSection(e, 'quick-create');
                  }}
                  className="bg-muted/15 border border-border rounded-lg p-3 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      Fields in Quick Create ({quickCreateFields.length})
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Drag fields from palette or reorder below
                    </span>
                  </div>

                  <div
                    className={`grid gap-2 ${
                      quickCreateColumns === 1
                        ? 'grid-cols-1'
                        : quickCreateColumns === 2
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {quickCreateFields.map((field) => {
                      const isDragTarget = dragOverFieldId === field.id && draggingFieldId !== field.id;
                      const isBeingDragged = draggingFieldId === field.id;

                      return (
                        <React.Fragment key={field.id}>
                          {isDragTarget && dropPlacement === 'before' && (
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'copy';
                                setDragOverFieldId(field.id);
                                setDropPlacement('before');
                                dragOverTargetRef.current = { sectionId: 'quick-create', fieldId: field.id, placement: 'before' };
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropOnFieldCard(e, field.id, 'before');
                              }}
                              className="col-span-full h-[38px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer"
                            >
                              + Drop here to insert above &quot;{field.label}&quot;
                            </div>
                          )}

                          <div
                            draggable={true}
                            onDragStart={(e) => handleDragStartFromCanvasField(e, field.id)}
                            onDragEnd={handleDragEnd}
                            onDragOver={(e) => handleFieldCardDragOver(e, field.id, 'quick-create')}
                            onDrop={(e) => handleDropOnFieldCard(e, field.id, dropPlacement || 'after')}
                            onDoubleClick={() => handleOpenFieldProperties(field)}
                            className={`bg-card hover:bg-muted/40 border border-border rounded-md px-2.5 py-1.5 flex items-center justify-between text-xs shadow-2xs transition-all ${
                              isBeingDragged ? 'opacity-30 scale-95' : ''
                            } ${
                              isDragTarget
                                ? 'ring-2 ring-primary border-primary bg-primary/10'
                                : ''
                            }`}
                          >
                            <div
                              onClick={() => handleOpenFieldProperties(field)}
                              className="flex items-center gap-2 truncate cursor-pointer hover:opacity-80 transition-opacity"
                              title="Click to view & edit field properties"
                            >
                              <GripVertical className="h-3.5 w-3.5 text-muted-foreground/40 cursor-grab shrink-0" />
                              <span className="font-medium truncate">{field.label}</span>
                              {field.is_required && <span className="text-red-500 font-bold">*</span>}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {renderFieldActionMenu(field)}
                            </div>
                          </div>

                          {isDragTarget && dropPlacement === 'after' && (
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'copy';
                                setDragOverFieldId(field.id);
                                setDropPlacement('after');
                                dragOverTargetRef.current = { sectionId: 'quick-create', fieldId: field.id, placement: 'after' };
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropOnFieldCard(e, field.id, 'after');
                              }}
                              className="col-span-full h-[38px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer"
                            >
                              + Drop here to insert below &quot;{field.label}&quot;
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'copy';
                      setDragOverSectionId('quick-create');
                      setDragOverFieldId(null);
                      setDropPlacement('after');
                      dragOverTargetRef.current = { sectionId: 'quick-create', fieldId: null, placement: 'after' };
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropOnSectionEnd(e, 'quick-create');
                    }}
                    className="py-2.5 border border-dashed border-border rounded-md text-center text-xs text-muted-foreground/80 hover:text-primary hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer font-medium"
                  >
                    + Drop fields here to add to Quick Create drawer
                  </div>
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* VIEW MODE 3: DETAIL VIEW 360° (CUSTOMIZABLE FIELDS & 3-COLS) */}
            {/* ------------------------------------------------------------- */}
            {viewMode === 'detail-view' && (
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
                {/* Header Banner */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-border pb-3.5">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      {renderModuleIcon(selectedModule.icon)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-bold text-foreground">
                          {activeTitle} 360° Detail Layout
                        </h2>
                        <Badge tone="success" size="sm" dot>Active</Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Customize detail display attributes, key-value grids, and 3-column field groupings.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleAddNewSection}
                      className="btn-save flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Section</span>
                    </button>
                  </div>
                </div>

                {/* Detail View Sections Supporting 2 or 3 Columns */}
                {detailSections.map((sec) => {
                  const secCols = sec.columns || 2;
                  const isMainSec = sec.id === (detailSections[0]?.id || 'sec-detail-overview');
                  const sectionFields = detailFields.filter((f) =>
                    f.section ? f.section === sec.id : isMainSec
                  );

                  return (
                    <div
                      key={sec.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setDragOverSectionId(sec.id);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          if (dragOverSectionId === sec.id) setDragOverSectionId(null);
                        }
                      }}
                      onDrop={(e) => handleDropOnSection(e, sec.id)}
                      className="bg-muted/15 border border-border rounded-lg p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-border/60 pb-2">
                        <span className="font-bold text-xs text-foreground">{sec.title}</span>
                        <div className="flex items-center bg-muted/70 rounded-md p-0.5 border border-border/60 text-[10px]">
                          {([1, 2, 3] as const).map((cVal) => (
                            <button
                              key={cVal}
                              type="button"
                              onClick={() => handleSetSectionColumns(sec.id, cVal)}
                              className={`px-2.5 py-0.5 rounded font-semibold transition-all cursor-pointer ${
                                secCols === cVal
                                  ? 'pill-active-theme shadow-xs font-bold'
                                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                              }`}
                            >
                              {cVal} Col
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Responsive Detail Grid Supporting 1, 2, or 3 Columns */}
                      <div
                        className={`grid gap-2.5 ${
                          secCols === 1
                            ? 'grid-cols-1'
                            : secCols === 2
                            ? 'grid-cols-1 md:grid-cols-2'
                            : 'grid-cols-1 md:grid-cols-3'
                        }`}
                      >
                        {sectionFields.map((field) => {
                          const span = field.colSpan || 1;
                          const isDragTarget = dragOverFieldId === field.id && draggingFieldId !== field.id;
                          const isBeingDragged = draggingFieldId === field.id;
                          const spanClass =
                            span === 3 || span === secCols ? 'col-span-full' : 'col-span-1';

                          return (
                            <React.Fragment key={field.id}>
                              {/* Drop placeholder before card */}
                              {isDragTarget && dropPlacement === 'before' && (
                                <div
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    e.dataTransfer.dropEffect = 'copy';
                                    setDragOverFieldId(field.id);
                                    setDropPlacement('before');
                                    setDragOverSectionId(sec.id);
                                    dragOverTargetRef.current = { sectionId: sec.id, fieldId: field.id, placement: 'before' };
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDropOnFieldCard(e, field.id, 'before', sec.id);
                                  }}
                                  className={`${spanClass} h-[42px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer`}
                                >
                                  + Drop here to insert above &quot;{field.label}&quot;
                                </div>
                              )}

                              <div
                                draggable={true}
                                onDragStart={(e) => handleDragStartFromCanvasField(e, field.id)}
                                onDragEnd={handleDragEnd}
                                onDragOver={(e) => handleFieldCardDragOver(e, field.id, sec.id)}
                                onDrop={(e) => handleDropOnFieldCard(e, field.id, dropPlacement || 'after', sec.id)}
                                onDoubleClick={() => handleOpenFieldProperties(field)}
                                className={`bg-card hover:bg-muted/40 border border-border rounded-lg p-2.5 space-y-1.5 shadow-2xs transition-all ${spanClass} ${
                                  isBeingDragged ? 'opacity-30 scale-95' : ''
                                } ${
                                  isDragTarget
                                    ? 'ring-2 ring-primary border-primary bg-primary/10'
                                    : ''
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div
                                    onClick={() => handleOpenFieldProperties(field)}
                                    className="flex items-center gap-1.5 min-w-0 cursor-pointer hover:opacity-80 transition-opacity"
                                    title="Click to view & edit field properties"
                                  >
                                    <GripVertical className="h-3 w-3 text-muted-foreground/40 cursor-grab shrink-0" />
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">
                                      {field.label}
                                    </span>
                                    {field.is_required && <span className="text-red-500 font-bold">*</span>}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {/* Quick Width Selector */}
                                    <div className="flex items-center bg-muted/60 p-0.5 rounded border border-border text-[9px]">
                                      <button
                                        type="button"
                                        onClick={() => handleChangeFieldWidth(field.id, 1)}
                                        className={`px-1 py-0.2 rounded font-semibold cursor-pointer ${
                                          span === 1 ? 'bg-primary text-primary-foreground font-bold' : 'text-muted-foreground'
                                        }`}
                                        title="1 Column Width"
                                      >
                                        1 Col
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleChangeFieldWidth(field.id, 2)}
                                        className={`px-1 py-0.2 rounded font-semibold cursor-pointer ${
                                          span === 2 ? 'bg-primary text-primary-foreground font-bold' : 'text-muted-foreground'
                                        }`}
                                        title="2 Columns Width"
                                      >
                                        2 Cols
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleChangeFieldWidth(field.id, 3)}
                                        className={`px-1 py-0.2 rounded font-semibold cursor-pointer ${
                                          span === 3 ? 'bg-primary text-primary-foreground font-bold' : 'text-muted-foreground'
                                        }`}
                                        title="Full Row"
                                      >
                                        Full
                                      </button>
                                    </div>

                                    {/* Field Action Menu */}
                                    {renderFieldActionMenu(field)}
                                  </div>
                                </div>

                                <div className="text-xs font-semibold text-foreground truncate bg-muted/30 px-2 py-1 rounded border border-border/40">
                                  Sample Value ({field.field_type.toLowerCase()})
                                </div>
                              </div>

                              {/* Drop placeholder after card */}
                              {isDragTarget && dropPlacement === 'after' && (
                                <div
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    e.dataTransfer.dropEffect = 'copy';
                                    setDragOverFieldId(field.id);
                                    setDropPlacement('after');
                                    setDragOverSectionId(sec.id);
                                    dragOverTargetRef.current = { sectionId: sec.id, fieldId: field.id, placement: 'after' };
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDropOnFieldCard(e, field.id, 'after', sec.id);
                                  }}
                                  className={`${spanClass} h-[42px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer`}
                                >
                                  + Drop here to insert below &quot;{field.label}&quot;
                                </div>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>

                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          e.dataTransfer.dropEffect = 'copy';
                          setDragOverSectionId(sec.id);
                          setDragOverFieldId(null);
                          setDropPlacement('after');
                          dragOverTargetRef.current = { sectionId: sec.id, fieldId: null, placement: 'after' };
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnSectionEnd(e, sec.id);
                        }}
                        className="py-2.5 border border-dashed border-border/80 rounded-md text-center text-xs text-muted-foreground/80 hover:text-primary hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer font-medium"
                      >
                        + Drop fields here from Available or New Fields to add into &quot;{sec.title}&quot;
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* VIEW MODE 4: QUICK VIEW HOVER PEEK (CUSTOMIZABLE) */}
            {/* ------------------------------------------------------------- */}
            {viewMode === 'quick-view' && (
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="border-b border-border pb-3">
                  <h2 className="text-sm font-bold text-foreground">
                    Quick View Hover Peek Card Designer
                  </h2>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Customize which primary attributes appear when users hover or peek at a {activeTitle} record.
                  </p>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropOnSection(e, 'quick-view');
                  }}
                  className="max-w-md mx-auto bg-card border border-border rounded-xl p-4 shadow-lg space-y-3"
                >
                  <div className="flex items-center gap-2.5 border-b border-border pb-2.5">
                    <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                      {renderModuleIcon(selectedModule.icon)}
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-foreground">
                        {activeTitle} #Record Preview
                      </h4>
                      <span className="text-[10px] text-muted-foreground">Peek Card Summary</span>
                    </div>
                  </div>

                  <div className="divide-y divide-border text-xs">
                    {quickViewFields.map((f) => {
                      const isDragTarget = dragOverFieldId === f.id && draggingFieldId !== f.id;
                      const isBeingDragged = draggingFieldId === f.id;

                      return (
                        <React.Fragment key={f.id}>
                          {isDragTarget && dropPlacement === 'before' && (
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'copy';
                                setDragOverFieldId(f.id);
                                setDropPlacement('before');
                                dragOverTargetRef.current = { sectionId: 'quick-view', fieldId: f.id, placement: 'before' };
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropOnFieldCard(e, f.id, 'before');
                              }}
                              className="h-[36px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer"
                            >
                              + Drop here to insert above &quot;{f.label}&quot;
                            </div>
                          )}

                          <div
                            draggable={true}
                            onDragStart={(e) => handleDragStartFromCanvasField(e, f.id)}
                            onDragEnd={handleDragEnd}
                            onDragOver={(e) => handleFieldCardDragOver(e, f.id, 'quick-view')}
                            onDrop={(e) => handleDropOnFieldCard(e, f.id, dropPlacement || 'after')}
                            onDoubleClick={() => handleOpenFieldProperties(f)}
                            className={`py-1.5 px-2 rounded-lg hover:bg-muted/40 flex items-center justify-between group transition-all ${
                              isBeingDragged ? 'opacity-30' : ''
                            } ${
                              isDragTarget
                                ? 'bg-primary/10 ring-1 ring-primary rounded px-1'
                                : ''
                            }`}
                          >
                            <div
                              onClick={() => handleOpenFieldProperties(f)}
                              className="flex items-center gap-1.5 truncate cursor-pointer hover:opacity-80 transition-opacity"
                              title="Click to view & edit field properties"
                            >
                              <GripVertical className="h-3 w-3 text-muted-foreground/40 cursor-grab" />
                              <span className="text-muted-foreground font-medium">{f.label}</span>
                              {f.is_required && <span className="text-red-500 font-bold">*</span>}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground text-xs">Sample Entry</span>
                              {renderFieldActionMenu(f)}
                            </div>
                          </div>

                          {isDragTarget && dropPlacement === 'after' && (
                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                e.dataTransfer.dropEffect = 'copy';
                                setDragOverFieldId(f.id);
                                setDropPlacement('after');
                                dragOverTargetRef.current = { sectionId: 'quick-view', fieldId: f.id, placement: 'after' };
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                handleDropOnFieldCard(e, f.id, 'after');
                              }}
                              className="h-[36px] border-2 border-dashed border-primary bg-primary/10 rounded-md px-3 flex items-center justify-center text-xs font-semibold text-primary transition-all cursor-pointer"
                            >
                              + Drop here to insert below &quot;{f.label}&quot;
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'copy';
                      setDragOverSectionId('quick-view');
                      setDragOverFieldId(null);
                      setDropPlacement('after');
                      dragOverTargetRef.current = { sectionId: 'quick-view', fieldId: null, placement: 'after' };
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropOnSectionEnd(e, 'quick-view');
                    }}
                    className="py-2.5 border border-dashed border-border rounded-md text-center text-xs text-muted-foreground/80 hover:text-primary hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer font-medium"
                  >
                    + Drop fields here to add to peek card
                  </div>
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* VIEW MODE 5: CANVAS FREE FLOW VIEW */}
            {/* ------------------------------------------------------------- */}
            {viewMode === 'canvas-free-flow' && (
              <div className="bg-card border border-border rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      Canvas Free Flow Visual Grid Designer
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Freely compose modular rows, multi-column slots, stat cards, and dynamic widgets with custom % widths (e.g. 10%, 30%, 20%, 40%).
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const newRow: CanvasRow = {
                          id: `row-${Date.now()}`,
                          title: `Row ${canvasRows.length + 1}`,
                          layout: 'custom',
                          slots: [
                            { id: `s-${Date.now()}-1`, widget: 'STAT_CARD', title: 'Metric 1', widthPercent: 25 },
                            { id: `s-${Date.now()}-2`, widget: 'STAT_CARD', title: 'Metric 2', widthPercent: 25 },
                            { id: `s-${Date.now()}-3`, widget: 'KEY_VALUE', title: 'Key Highlights', widthPercent: 50 },
                          ],
                        };
                        setCanvasRows((prev) => [...prev, newRow]);
                        notifySuccess('Added new canvas row');
                      }}
                      className="btn-save flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Row</span>
                    </button>
                  </div>
                </div>

                {/* Canvas Rows */}
                <div className="space-y-4">
                  {canvasRows.map((row, rIdx) => {
                    const totalWidth = row.slots.reduce((sum, s) => sum + (s.widthPercent || 25), 0);
                    return (
                      <div
                        key={row.id}
                        className="border border-border rounded-xl p-3.5 bg-muted/20 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-border/70 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-foreground">
                              Row {rIdx + 1}: {row.title}
                            </span>
                            <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-semibold">
                              {row.slots.length} slots • Total: {totalWidth}%
                            </span>
                            {totalWidth > 100 && (
                              <span className="text-[10px] text-amber-500 font-medium">
                                (wraps to next line)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const newSlot: CanvasSlot = {
                                  id: `s-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                                  widget: 'STAT_CARD',
                                  title: `Slot ${row.slots.length + 1}`,
                                  widthPercent: 25,
                                };
                                setCanvasRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, slots: [...r.slots, newSlot] } : r))
                                );
                              }}
                              className="px-2 py-1 text-[11px] font-semibold rounded-md border border-border bg-background hover:bg-muted text-foreground cursor-pointer flex items-center gap-1"
                            >
                              <Plus className="h-3 w-3 text-primary" />
                              <span>Add Slot</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setCanvasRows((prev) => prev.filter((r) => r.id !== row.id))}
                              className="text-destructive hover:bg-destructive/10 p-1 rounded cursor-pointer"
                              title="Delete Row"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Flex-wrap Slots Container with Drag & Drop */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            try {
                              let data = dragItemRef.current;
                              if (!data) {
                                const dataStr = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
                                if (dataStr) data = JSON.parse(dataStr);
                              }
                              dragItemRef.current = null;
                              if (!data) return;
                              if (data.source === 'AVAILABLE_FIELD' && data.field) {
                                handleAddFieldToCanvasRow(row.id, data.field);
                              } else if (data.source === 'PALETTE' && data.item) {
                                const dummyField: CustomField = {
                                  id: `f-${Date.now()}`,
                                  api_name: data.item.defaultLabel.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                                  label: data.item.label,
                                  field_type: data.item.type,
                                  is_required: false,
                                  is_custom: true,
                                  display_order: 1,
                                };
                                handleAddFieldToCanvasRow(row.id, dummyField);
                              }
                            } catch (err) {
                              console.error(err);
                            }
                          }}
                          className="flex flex-wrap gap-2.5 items-stretch min-h-[110px] p-2 border border-dashed border-border/80 rounded-lg bg-card/60"
                        >
                          {row.slots.map((slot) => {
                            const widthPct = slot.widthPercent ?? 25;
                            const effectivePct = Number(widthPct) || 25;
                            return (
                              <div
                                key={slot.id}
                                style={{ flex: `0 0 calc(${effectivePct}% - 10px)`, minWidth: '140px' }}
                                className="bg-card border border-border rounded-lg p-2.5 flex flex-col justify-between shadow-2xs space-y-2 group hover:border-primary/50 transition-all"
                              >
                                <div className="flex items-center justify-between pb-1.5 border-b border-border/60 text-xs">
                                  <div className="flex items-center gap-1.5 truncate">
                                    {slot.fieldType && renderFieldIcon(slot.fieldType)}
                                    <span className="font-bold text-foreground truncate text-[11px]">
                                      {slot.title || slot.fieldLabel || slot.widget}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <Badge tone="primary" size="sm" className="text-[9px]">
                                      {effectivePct}%
                                    </Badge>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSlotFromCanvasRow(row.id, slot.id)}
                                      className="text-muted-foreground hover:text-destructive p-0.5 cursor-pointer"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>

                                <div className="py-2 px-1 text-center text-[11px] text-muted-foreground bg-muted/20 rounded border border-border/40">
                                  {slot.widget === 'FIELD' ? (
                                    <div className="space-y-0.5">
                                      <span className="font-semibold text-foreground text-xs block truncate">
                                        {slot.fieldLabel || slot.title}
                                      </span>
                                      <span className="text-[10px] text-muted-foreground font-mono">
                                        Type: {slot.fieldType || 'custom'}
                                      </span>
                                    </div>
                                  ) : (
                                    <span>Widget: {slot.widget}</span>
                                  )}
                                </div>

                                {/* Custom Width Configuration: % Input + Quick Presets */}
                                <div className="pt-1.5 border-t border-border/60 space-y-1">
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="font-medium text-muted-foreground">Width:</span>
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        min={5}
                                        max={100}
                                        value={widthPct}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          handleSetSlotWidth(row.id, slot.id, val === '' ? ('' as any) : parseInt(val, 10));
                                        }}
                                        className="w-12 px-1 py-0.5 text-center text-[10.5px] font-bold bg-background border border-border rounded font-mono"
                                      />
                                      <span className="font-mono text-muted-foreground">%</span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                    {[10, 20, 25, 30, 40, 50, 100].map((preset) => (
                                      <button
                                        key={preset}
                                        type="button"
                                        onClick={() => handleSetSlotWidth(row.id, slot.id, preset)}
                                        className={`px-1 py-0.2 text-[9px] rounded font-semibold cursor-pointer transition-all ${
                                          widthPct === preset
                                            ? 'bg-primary text-primary-foreground font-bold shadow-2xs'
                                            : 'bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground'
                                        }`}
                                      >
                                        {preset}%
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          {row.slots.length === 0 && (
                            <div className="w-full py-4 text-center text-xs text-muted-foreground border border-dashed border-border rounded-md">
                              Drag fields here from Available/Palette or click &quot;+ Add Slot&quot; above
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* =========================================================================
          FIELD PROPERTIES MODAL: Configure Mandatory, Type-Specific Properties,
          Options, Width, Placeholder, Default Value, and Field Removal
      ========================================================================= */}
      {editingPropertiesField && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-xl w-full flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-border flex items-center justify-between shrink-0 bg-muted/20">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  {renderFieldIcon(propertiesForm.field_type || editingPropertiesField.field_type)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-foreground truncate">
                      Field Properties: {propertiesForm.label || editingPropertiesField.label}
                    </h3>
                    {propertiesForm.is_required && (
                      <span className="text-red-500 font-bold text-sm leading-none" title="Mandatory Field">*</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                    <span className="font-mono bg-muted px-1.5 py-0.2 rounded text-[11px]">
                      api: {propertiesForm.api_name || editingPropertiesField.api_name}
                    </span>
                    <span>•</span>
                    <Badge tone="outline" className="text-[10px] uppercase font-semibold">
                      {propertiesForm.field_type || editingPropertiesField.field_type}
                    </Badge>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEditingPropertiesField(null);
                  setPropertiesForm({});
                }}
                className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-muted transition-colors cursor-pointer"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs text-foreground">
              {/* General Properties Grid */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Field Label */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground flex items-center justify-between">
                      <span>Field Label <span className="text-red-500">*</span></span>
                    </label>
                    <input
                      type="text"
                      value={propertiesForm.label || ''}
                      onChange={(e) => setPropertiesForm((prev) => ({ ...prev, label: e.target.value }))}
                      placeholder="e.g. Purchase Order Number"
                      className="w-full h-8 px-3 rounded-lg border border-input bg-background text-xs font-medium focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>

                  {/* API Slug */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">
                      API Field Slug
                    </label>
                    <input
                      type="text"
                      value={propertiesForm.api_name || ''}
                      onChange={(e) => setPropertiesForm((prev) => ({ ...prev, api_name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') }))}
                      placeholder="e.g. purchase_order_number"
                      className="w-full h-8 px-3 rounded-lg border border-input bg-background font-mono text-xs text-muted-foreground focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Field Type Selector */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">
                      Field Data Type
                    </label>
                    <select
                      value={propertiesForm.field_type || 'TEXT'}
                      onChange={(e) => setPropertiesForm((prev) => ({ ...prev, field_type: e.target.value }))}
                      className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-medium cursor-pointer focus:ring-1 focus:ring-primary focus:outline-none"
                    >
                      <option value="TEXT">Single Line Text</option>
                      <option value="TEXTAREA">Multi-line Text (Textarea)</option>
                      <option value="NUMBER">Number / Integer</option>
                      <option value="DECIMAL">Decimal Number</option>
                      <option value="CURRENCY">Currency Amount (₹)</option>
                      <option value="PERCENT">Percentage (%)</option>
                      <option value="DATE">Date</option>
                      <option value="DATE_TIME">Date & Time</option>
                      <option value="CHECKBOX">Checkbox (Boolean)</option>
                      <option value="PICK_LIST">Pick List (Single Select)</option>
                      <option value="MULTI_PICK_LIST">Multi-Select Pick List</option>
                      <option value="EMAIL">Email Address</option>
                      <option value="PHONE">Phone Number</option>
                      <option value="URL">Web URL / Link</option>
                      <option value="AUTO_NUMBER">Auto-Generated Sequence</option>
                      <option value="LOOKUP">Lookup Relationship</option>
                      <option value="USER">User / Staff Member</option>
                    </select>
                  </div>

                  {/* Column Width / Span */}
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">
                      Layout Column Span
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 bg-muted/50 p-1 rounded-lg border border-border">
                      <button
                        type="button"
                        onClick={() => setPropertiesForm((prev) => ({ ...prev, colSpan: 1 }))}
                        className={`py-1 rounded text-center font-medium transition-all cursor-pointer ${
                          (propertiesForm.colSpan || 1) === 1
                            ? 'bg-background shadow-xs text-primary font-bold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        1 Col (33%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPropertiesForm((prev) => ({ ...prev, colSpan: 2 }))}
                        className={`py-1 rounded text-center font-medium transition-all cursor-pointer ${
                          propertiesForm.colSpan === 2
                            ? 'bg-background shadow-xs text-primary font-bold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        2 Cols (66%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPropertiesForm((prev) => ({ ...prev, colSpan: 3 }))}
                        className={`py-1 rounded text-center font-medium transition-all cursor-pointer ${
                          propertiesForm.colSpan === 3
                            ? 'bg-background shadow-xs text-primary font-bold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Full (100%)
                      </button>
                    </div>
                  </div>
                </div>

                {/* Mandatory / Required Toggle Card */}
                <label className="flex items-start gap-3 p-3 rounded-xl border border-border bg-card/60 hover:bg-muted/40 transition-colors cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!!propertiesForm.is_required}
                    onChange={(e) => setPropertiesForm((prev) => ({ ...prev, is_required: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 rounded border-border text-primary cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-foreground flex items-center gap-1.5">
                      <span>Mandatory Field</span>
                      <span className="text-red-500 font-bold">*</span>
                      {propertiesForm.is_required ? (
                        <span className="text-[10px] font-semibold text-red-600 bg-red-50 dark:bg-red-950/60 px-1.5 py-0.2 rounded border border-red-200 dark:border-red-800">Required</span>
                      ) : (
                        <span className="text-[10px] font-normal text-muted-foreground bg-muted px-1.5 py-0.2 rounded">Optional</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require users to fill this field before submitting or saving the form.
                    </p>
                  </div>
                </label>

                {/* Placeholder & Help Text */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">Placeholder Text</label>
                    <input
                      type="text"
                      value={propertiesForm.placeholder || ''}
                      onChange={(e) => setPropertiesForm((prev) => ({ ...prev, placeholder: e.target.value }))}
                      placeholder="e.g. Enter PO number..."
                      className="w-full h-8 px-3 rounded-lg border border-input bg-background text-xs font-medium focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold text-foreground">Help Text / Tooltip</label>
                    <input
                      type="text"
                      value={propertiesForm.help_text || ''}
                      onChange={(e) => setPropertiesForm((prev) => ({ ...prev, help_text: e.target.value }))}
                      placeholder="e.g. 10-digit alphanumeric code"
                      className="w-full h-8 px-3 rounded-lg border border-input bg-background text-xs font-medium focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                  </div>
                </div>

                {/* Default Value */}
                <div className="space-y-1.5">
                  <label className="font-semibold text-foreground">Default Value</label>
                  <input
                    type="text"
                    value={propertiesForm.default_value || ''}
                    onChange={(e) => setPropertiesForm((prev) => ({ ...prev, default_value: e.target.value }))}
                    placeholder="Initial value pre-filled for new records"
                    className="w-full h-8 px-3 rounded-lg border border-input bg-background text-xs font-medium focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* ============================================================= */}
              {/* FIELD-TYPE SPECIFIC PROPERTIES */}
              {/* ============================================================= */}

              {/* 1. PICK_LIST / MULTI_PICK_LIST Options Editor */}
              {(propertiesForm.field_type === 'PICK_LIST' || propertiesForm.field_type === 'MULTI_PICK_LIST') && (
                <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 dark:bg-primary/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-foreground">
                      <ListFilter className="h-4 w-4 text-primary" />
                      <span>Picklist Options (Dropdown Choices)</span>
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      {(propertiesForm.options || []).length} choices defined
                    </span>
                  </div>

                  {/* Add Option Row */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newOptionInput}
                      onChange={(e) => setNewOptionInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddOptionToField())}
                      placeholder="Type option name and press Enter or Add..."
                      className="flex-1 h-8 px-3 rounded-lg border border-input bg-background text-xs font-medium focus:ring-1 focus:ring-primary focus:outline-none"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddOptionToField}
                      disabled={!newOptionInput.trim()}
                      className="h-8 px-3 text-xs font-semibold gap-1 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Option</span>
                    </Button>
                  </div>

                  {/* Options List */}
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {(propertiesForm.options || []).length === 0 ? (
                      <div className="text-center py-4 text-xs text-muted-foreground italic border border-dashed border-border/80 rounded-lg bg-background/50">
                        No choices added yet. Type an option above to add it.
                      </div>
                    ) : (
                      (propertiesForm.options || []).map((opt, idx) => (
                        <div
                          key={opt.id || idx}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-background border border-border text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-muted-foreground font-mono text-[10px] w-4 text-right">
                              {idx + 1}.
                            </span>
                            <span className="font-semibold text-foreground truncate">{opt.label}</span>
                            <span className="font-mono text-[10px] text-muted-foreground/70">
                              ({opt.value})
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSetDefaultOption(idx)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                                opt.isDefault
                                  ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 font-bold'
                                  : 'text-muted-foreground hover:text-foreground'
                              }`}
                              title={opt.isDefault ? 'Default Option' : 'Click to make Default'}
                            >
                              {opt.isDefault ? '✓ Default' : 'Make Default'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveOptionFromField(idx)}
                              className="text-muted-foreground hover:text-destructive p-1 rounded hover:bg-destructive/10 transition-colors cursor-pointer"
                              title="Delete option"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* 2. Numeric / Currency / Percent Constraints */}
              {['NUMBER', 'DECIMAL', 'CURRENCY', 'PERCENT', 'LONG_INTEGER'].includes(propertiesForm.field_type || '') && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-foreground">
                    <Hash className="h-4 w-4 text-primary" />
                    <span>Number & Precision Settings</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">Currency / Unit Symbol</label>
                      <input
                        type="text"
                        value={propertiesForm.currency_symbol || (propertiesForm.field_type === 'CURRENCY' ? '₹' : propertiesForm.field_type === 'PERCENT' ? '%' : '')}
                        onChange={(e) => setPropertiesForm((prev) => ({ ...prev, currency_symbol: e.target.value }))}
                        placeholder="e.g. ₹, $, %"
                        className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">Minimum Allowed</label>
                      <input
                        type="number"
                        value={propertiesForm.min_value ?? ''}
                        onChange={(e) => setPropertiesForm((prev) => ({ ...prev, min_value: e.target.value === '' ? undefined : Number(e.target.value) }))}
                        placeholder="No limit"
                        className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">Maximum Allowed</label>
                      <input
                        type="number"
                        value={propertiesForm.max_value ?? ''}
                        onChange={(e) => setPropertiesForm((prev) => ({ ...prev, max_value: e.target.value === '' ? undefined : Number(e.target.value) }))}
                        placeholder="No limit"
                        className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 3. AUTO_NUMBER Sequence Settings */}
              {propertiesForm.field_type === 'AUTO_NUMBER' && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-3">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-foreground">
                    <Tag className="h-4 w-4 text-primary" />
                    <span>Auto-Number Sequence Format</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">Prefix</label>
                      <input
                        type="text"
                        value={propertiesForm.auto_number_prefix ?? ''}
                        onChange={(e) => setPropertiesForm((prev) => ({ ...prev, auto_number_prefix: e.target.value }))}
                        placeholder="e.g. INV-, REC-"
                        className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-mono font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">Starting Number</label>
                      <input
                        type="number"
                        value={propertiesForm.auto_number_starting ?? ''}
                        onChange={(e) => setPropertiesForm((prev) => ({ ...prev, auto_number_starting: e.target.value === '' ? ('' as any) : Number(e.target.value) }))}
                        placeholder="1001"
                        className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">Digit Width</label>
                      <input
                        type="number"
                        value={propertiesForm.auto_number_digits ?? ''}
                        onChange={(e) => setPropertiesForm((prev) => ({ ...prev, auto_number_digits: e.target.value === '' ? ('' as any) : Number(e.target.value) }))}
                        placeholder="5 (00001)"
                        className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 4. DATE / DATE_TIME Default Setting */}
              {(propertiesForm.field_type === 'DATE' || propertiesForm.field_type === 'DATE_TIME') && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/20 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!propertiesForm.date_default_today}
                    onChange={(e) => setPropertiesForm((prev) => ({ ...prev, date_default_today: e.target.checked }))}
                    className="h-4 w-4 rounded border-border text-primary cursor-pointer"
                  />
                  <div>
                    <span className="font-semibold text-foreground text-xs block">Default to Current Date/Time</span>
                    <span className="text-[11px] text-muted-foreground">Automatically pre-fills today&apos;s date when creating a new record.</span>
                  </div>
                </label>
              )}

              {/* 5. CHECKBOX Default Setting */}
              {propertiesForm.field_type === 'CHECKBOX' && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl border border-border bg-muted/20 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!propertiesForm.checkbox_default}
                    onChange={(e) => setPropertiesForm((prev) => ({ ...prev, checkbox_default: e.target.checked }))}
                    className="h-4 w-4 rounded border-border text-primary cursor-pointer"
                  />
                  <div>
                    <span className="font-semibold text-foreground text-xs block">Checked by Default</span>
                    <span className="text-[11px] text-muted-foreground">New records will start with this checkbox checked.</span>
                  </div>
                </label>
              )}

              {/* 6. LOOKUP Target Module */}
              {propertiesForm.field_type === 'LOOKUP' && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
                  <label className="font-semibold text-xs text-foreground block">Linked Target Module</label>
                  <select
                    value={propertiesForm.lookup_target_module || 'customers'}
                    onChange={(e) => setPropertiesForm((prev) => ({ ...prev, lookup_target_module: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-lg border border-input bg-background text-xs font-medium cursor-pointer"
                  >
                    <option value="customers">Customers Directory</option>
                    <option value="products">Products & Pricing Catalog</option>
                    <option value="invoices">Invoices & Bills</option>
                    <option value="payments">Payment Receipts</option>
                    <option value="orders">Sales Orders Queue</option>
                    <option value="accounts">Chart of Accounts</option>
                    {modules.map((cm) => (
                      <option key={cm.id} value={cm.api_name}>{cm.label_plural || cm.label_singular}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-border bg-muted/20 flex items-center justify-between shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRemoveFieldFromModal}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/20 gap-1.5 cursor-pointer text-xs"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Field</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingPropertiesField(null);
                    setPropertiesForm({});
                  }}
                  className="cursor-pointer text-xs"
                >
                  Cancel
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveFieldProperties}
                  className="btn-save cursor-pointer text-xs font-semibold shadow-xs gap-1.5"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save Properties</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UNSAVED CHANGES ALERT MODAL: PROMPT BEFORE SWITCHING VIEWS */}
      {showUnsavedDialog && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-foreground">
                    Save Changes in {getViewModeLabel(viewMode)}?
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    You have unsaved layout modifications
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelSwitch}
                className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              You modified the <strong className="text-foreground">{getViewModeLabel(viewMode)}</strong> layout.
              Would you like to save your changes before switching to{' '}
              <strong className="text-foreground">{getViewModeLabel(pendingViewTarget)}</strong>?
            </p>

            {/* ACTION BUTTONS: SAVE FIRST, DISCARD NEXT, STAY HERE/CANCEL LAST */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveAndSwitch}
                className="w-full sm:w-auto btn-save font-semibold cursor-pointer shadow-xs gap-1.5"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save & Continue</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDiscardAndSwitch}
                className="w-full sm:w-auto text-destructive border-destructive/30 hover:bg-destructive/10 cursor-pointer"
              >
                Discard & Switch
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancelSwitch}
                className="w-full sm:w-auto cursor-pointer"
              >
                Stay Here
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
