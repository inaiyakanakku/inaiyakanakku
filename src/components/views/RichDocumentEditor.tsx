import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Link,
  Image as ImageIcon,
  Eraser,
  Code,
  Maximize2,
  Minimize2,
  Undo,
  Redo,
  PaintBucket,
  Highlighter,
  Table,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Tag,
  Search,
  Check,
  Plus,
  Palette,
  FileText,
  Receipt,
  Sliders,
  Type,
  X,
  Building2,
  Users,
  Package,
  ShieldCheck,
  User,
  Hash,
  CornerDownLeft,
  ArrowRight,
  ExternalLink,
  CreditCard,
  Landmark,
  ShoppingBag,
  Columns,
  MoveHorizontal,
  MoveVertical,
  FileSpreadsheet,
  HelpCircle,
  Scissors,
  FilePlus,
  Eye,
  Upload,
  Trash2,
  Rows,
  Grid,
  RectangleHorizontal,
  MousePointerClick,
  PanelLeftClose,
  PanelLeftOpen,
  Layers,
  Copy,
  ArrowUp,
  ArrowDown,
  Ban,
  GripVertical,
  ArrowLeft,
  Split,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  ArrowUpToLine,
  FoldVertical,
  SquareDashed,
  LayoutGrid,
  Move,
  Settings,
  Crop,
  Lock,
  Unlock,
  RotateCcw,
  Minus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { MergeFieldGroup } from './TemplateBuilderView';

interface RichDocumentEditorProps {
  initialHtml: string;
  initialCss: string;
  pageSize: string;
  orientation: string;
  currentModule?: string;
  mergeGroups: MergeFieldGroup[];
  onChange: (html: string, css: string) => void;
  onSave?: () => void;
  isSaving?: boolean;
  templateName?: string;
  onNameChange?: (name: string) => void;
  onCancel?: () => void;
  onPdfPreview?: () => void;
  showAllComponentsSidebar?: boolean;
  hideTopBar?: boolean;
  token?: string;
}

export interface TokenDefinition {
  token: string;
  field: string;
  label: string;
  example: string;
}

export interface TokenModuleGroup {
  id: string;
  name: string;
  desc: string;
  icon: React.ReactNode;
  tokens: TokenDefinition[];
}

export interface LineItemColumnConfig {
  id: string;
  label: string;
  token: string;
  enabled: boolean;
  align: 'left' | 'center' | 'right';
  width: string;
  sampleValue: string;
}

export const DEFAULT_LINE_ITEM_COLUMNS: LineItemColumnConfig[] = [
  { id: 'item_number', label: '#', token: '${lines.item_number}', enabled: true, align: 'center', width: '6%', sampleValue: '1' },
  { id: 'product_name', label: 'Item Description', token: '${lines.product_name}', enabled: true, align: 'left', width: '34%', sampleValue: 'Organic Barnyard Millet Flakes 500g' },
  { id: 'hsn_code', label: 'HSN/SAC', token: '${lines.hsn_code}', enabled: true, align: 'center', width: '12%', sampleValue: '19041090' },
  { id: 'quantity', label: 'Qty', token: '${lines.quantity}', enabled: true, align: 'right', width: '10%', sampleValue: '10' },
  { id: 'unit_price', label: 'Rate (₹)', token: '${lines.unit_price}', enabled: true, align: 'right', width: '12%', sampleValue: '80.00' },
  { id: 'discount', label: 'Discount', token: '${lines.discount}', enabled: false, align: 'right', width: '10%', sampleValue: '5%' },
  { id: 'tax_rate', label: 'GST (%)', token: '${lines.tax_rate}', enabled: true, align: 'right', width: '10%', sampleValue: '5%' },
  { id: 'tax_amount', label: 'Tax Amt (₹)', token: '${lines.tax_amount}', enabled: false, align: 'right', width: '10%', sampleValue: '40.00' },
  { id: 'line_total', label: 'Total (₹)', token: '${lines.line_total}', enabled: true, align: 'right', width: '16%', sampleValue: '840.00' },
];

export type LineItemsBorderPreset = 'vertical' | 'grid' | 'horizontal' | 'outline' | 'borderless' | 'custom';
export type LineItemsHeaderThemeId = 'slate' | 'classic' | 'navy' | 'blue' | 'emerald' | 'dark' | 'minimal';

export const LINE_ITEMS_THEME_STYLES: Record<
  LineItemsHeaderThemeId,
  { name: string; bg: string; color: string; border: string }
> = {
  slate: { name: 'Slate Light', bg: '#f1f5f9', color: '#0f172a', border: '#cbd5e1' },
  classic: { name: 'Crisp White', bg: '#ffffff', color: '#0f172a', border: '#0f172a' },
  navy: { name: 'Executive Navy', bg: '#1e3a8a', color: '#ffffff', border: '#172554' },
  blue: { name: 'Brand Blue', bg: '#2563eb', color: '#ffffff', border: '#1d4ed8' },
  emerald: { name: 'Forest Emerald', bg: '#065f46', color: '#ffffff', border: '#047857' },
  dark: { name: 'Obsidian Dark', bg: '#0f172a', color: '#ffffff', border: '#020617' },
  minimal: { name: 'Clean Minimal', bg: 'transparent', color: '#0f172a', border: '#e2e8f0' },
};

export const LINE_ITEMS_BORDER_PRESETS: Record<
  Exclude<LineItemsBorderPreset, 'custom'>,
  {
    label: string;
    desc: string;
    showOuterBorder: boolean;
    showHorizontalLines: boolean;
    showVerticalLines: boolean;
    showHeaderBottomBorder: boolean;
  }
> = {
  vertical: {
    label: 'Vertical Only',
    desc: 'No row lines',
    showOuterBorder: true,
    showHorizontalLines: false,
    showVerticalLines: true,
    showHeaderBottomBorder: true,
  },
  grid: {
    label: 'Full Grid',
    desc: 'All borders',
    showOuterBorder: true,
    showHorizontalLines: true,
    showVerticalLines: true,
    showHeaderBottomBorder: true,
  },
  horizontal: {
    label: 'Horizontal',
    desc: 'Rows only',
    showOuterBorder: false,
    showHorizontalLines: true,
    showVerticalLines: false,
    showHeaderBottomBorder: true,
  },
  outline: {
    label: 'Outer Box',
    desc: 'No inner lines',
    showOuterBorder: true,
    showHorizontalLines: false,
    showVerticalLines: false,
    showHeaderBottomBorder: true,
  },
  borderless: {
    label: 'Borderless',
    desc: 'Clean open',
    showOuterBorder: false,
    showHorizontalLines: false,
    showVerticalLines: false,
    showHeaderBottomBorder: true,
  },
};

export interface LineItemsBorderStyleOpts {
  headerTheme: string;
  showOuterBorder: boolean;
  showHorizontalLines: boolean;
  showVerticalLines: boolean;
  showHeaderBottomBorder: boolean;
  borderColor: string;
  headerBgColor?: string;
  headerTextColor?: string;
}

export interface CellBorderProps {
  borderTop: string;
  borderBottom: string;
  borderLeft: string;
  borderRight: string;
}

export function resolveBorderPresetFromFlags(flags: {
  showOuterBorder: boolean;
  showHorizontalLines: boolean;
  showVerticalLines: boolean;
  showHeaderBottomBorder: boolean;
}): LineItemsBorderPreset {
  for (const [key, val] of Object.entries(LINE_ITEMS_BORDER_PRESETS)) {
    if (
      val.showOuterBorder === flags.showOuterBorder &&
      val.showHorizontalLines === flags.showHorizontalLines &&
      val.showVerticalLines === flags.showVerticalLines &&
      val.showHeaderBottomBorder === flags.showHeaderBottomBorder
    ) {
      return key as LineItemsBorderPreset;
    }
  }
  return 'custom';
}

/**
 * Computes consistent cell and outer borders for Line Items tables,
 * supporting vertical-only dividers (no row lines in between), horizontal-only,
 * full grid, outer frame only, and borderless styles.
 */
export function buildLineItemsTableBorders(opts: LineItemsBorderStyleOpts) {
  const baseTheme = LINE_ITEMS_THEME_STYLES[opts.headerTheme as LineItemsHeaderThemeId] || LINE_ITEMS_THEME_STYLES.slate;
  const curTheme = {
    ...baseTheme,
    bg: opts.headerBgColor || baseTheme.bg,
    color: opts.headerTextColor || baseTheme.color,
    border: opts.borderColor || baseTheme.border,
  };
  const isLightHeader = curTheme.bg === 'transparent' || curTheme.bg === '#ffffff' || opts.headerTheme === 'slate';
  const lineColor = opts.borderColor || (isLightHeader ? '#94a3b8' : curTheme.border);
  const headerBottomColor = isLightHeader ? lineColor : curTheme.border;
  const headerVBorderColor = isLightHeader ? lineColor : curTheme.border;

  const tableBorderCss = opts.showOuterBorder ? `1px solid ${lineColor}` : 'none';

  const getThBorder = (colIdx: number, totalCols: number): CellBorderProps => ({
    borderTop: 'none',
    borderBottom: opts.showHeaderBottomBorder ? `1px solid ${headerBottomColor}` : 'none',
    borderLeft: 'none',
    borderRight: opts.showVerticalLines && colIdx < totalCols - 1 ? `1px solid ${headerVBorderColor}` : 'none',
  });

  const getTdBorder = (colIdx: number, totalCols: number, isFiller = false): CellBorderProps => ({
    borderTop: 'none',
    borderBottom: !isFiller && opts.showHorizontalLines ? `1px solid ${lineColor}` : 'none',
    borderLeft: 'none',
    borderRight: opts.showVerticalLines && colIdx < totalCols - 1 ? `1px solid ${lineColor}` : 'none',
  });

  const toCssStr = (b: CellBorderProps) =>
    `border-top: ${b.borderTop}; border-bottom: ${b.borderBottom}; border-left: ${b.borderLeft}; border-right: ${b.borderRight};`;

  return {
    curTheme,
    lineColor,
    tableBorderCss,
    getThBorder,
    getTdBorder,
    toCssStr,
  };
}

export const TOKEN_MODULES_BASE: TokenModuleGroup[] = [
  {
    id: 'invoices',
    name: 'Invoices',
    desc: 'Tax invoice numbers, billing dates, subtotal, tax breakdown & grand total',
    icon: <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
    tokens: [
      { token: '${invoices.invoice_number}', field: 'invoice_number', label: 'Invoice Number', example: 'INV-2026-0048' },
      { token: '${document.document_number}', field: 'document_number', label: 'Doc Number (Alias)', example: 'INV-2026-0048' },
      { token: '${invoices.issue_date}', field: 'issue_date', label: 'Invoice Issue Date', example: '2026-10-25' },
      { token: '${invoices.due_date}', field: 'due_date', label: 'Payment Due Date', example: '2026-11-09' },
      { token: '${invoices.place_of_supply}', field: 'place_of_supply', label: 'Place of Supply', example: '33 - Tamil Nadu' },
      { token: '${invoices.subtotal}', field: 'subtotal', label: 'Taxable Subtotal (₹)', example: '1,200.00' },
      { token: '${invoices.cgst_total}', field: 'cgst_total', label: 'CGST Total (₹)', example: '108.00' },
      { token: '${invoices.sgst_total}', field: 'sgst_total', label: 'SGST Total (₹)', example: '108.00' },
      { token: '${invoices.igst_total}', field: 'igst_total', label: 'IGST Total (₹)', example: '0.00' },
      { token: '${invoices.tax_total}', field: 'tax_total', label: 'Total GST Amount (₹)', example: '216.00' },
      { token: '${invoices.grand_total}', field: 'grand_total', label: 'Grand Total Amount (₹)', example: '1,416.00' },
      { token: '${invoices.amount_in_words}', field: 'amount_in_words', label: 'Amount in Words', example: 'Rupees One Thousand Four Hundred Sixteen Only' },
      { token: '${invoices.notes}', field: 'notes', label: 'Invoice Terms / Notes', example: 'Subject to Madurai jurisdiction.' },
      { token: '${document.total_items}', field: 'total_items', label: 'Total Items Count', example: '7' },
      { token: '${document.total_qty}', field: 'total_qty', label: 'Total Quantity Sum', example: '10' },
      { token: '${document.copy_title}', field: 'copy_title', label: 'Copy Designation', example: 'ORIGINAL FOR RECIPIENT' },
    ],
  },
  {
    id: 'customers',
    name: 'Customers',
    desc: 'Customer party details, billing & shipping address, and GSTIN',
    icon: <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />,
    tokens: [
      { token: '${customers.customer_name}', field: 'customer_name', label: 'Customer Full Name', example: 'Acme Retailers Pvt Ltd' },
      { token: '${customers.customer_code}', field: 'customer_code', label: 'Customer Code', example: 'CUST-0021' },
      { token: '${customers.contact_person}', field: 'contact_person', label: 'Contact Person', example: 'Ramesh Kumar' },
      { token: '${customers.email}', field: 'email', label: 'Customer Email', example: 'accounts@acme.com' },
      { token: '${customers.phone}', field: 'phone', label: 'Customer Phone', example: '+91 98410 11223' },
      { token: '${customers.address}', field: 'address', label: 'Billing Address', example: '12, GST Road, Guindy, Chennai' },
      { token: '${customers.shipping_address}', field: 'shipping_address', label: 'Shipping Address', example: 'Warehouse 4, Ambattur IE' },
      { token: '${customers.gstin}', field: 'gstin', label: 'Customer GSTIN', example: '33AABCT9988D1Z4' },
      { token: '${customers.city}', field: 'city', label: 'Customer City', example: 'Chennai' },
      { token: '${customers.state}', field: 'state', label: 'Customer State', example: 'Tamil Nadu' },
      { token: '${customers.postal_code}', field: 'postal_code', label: 'Postal Code', example: '600032' },
    ],
  },
  {
    id: 'lines',
    name: 'Line Items (Table Rows)',
    desc: 'Repeating item description, HSN code, qty, rate, and amount',
    icon: <Package className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
    tokens: [
      { token: '${lines.item_number}', field: 'item_number', label: 'Item Row Number', example: '1' },
      { token: '${lines.product_name}', field: 'product_name', label: 'Product Name', example: 'Organic Barnyard Millet Flakes 500g' },
      { token: '${lines.description}', field: 'description', label: 'Item Description', example: 'Roasted flakes with vacuum seal' },
      { token: '${lines.hsn_code}', field: 'hsn_code', label: 'HSN / SAC Code', example: '19041090' },
      { token: '${lines.quantity}', field: 'quantity', label: 'Quantity', example: '10' },
      { token: '${lines.uom}', field: 'uom', label: 'Unit of Measure', example: 'PKT' },
      { token: '${lines.unit_price}', field: 'unit_price', label: 'Unit Rate (₹)', example: '80.00' },
      { token: '${lines.tax_rate}', field: 'tax_rate', label: 'GST Rate (%)', example: '5' },
      { token: '${lines.discount}', field: 'discount', label: 'Line Discount', example: '5%' },
      { token: '${lines.tax_amount}', field: 'tax_amount', label: 'Line Tax Amount', example: '40.00' },
      { token: '${lines.line_total}', field: 'line_total', label: 'Line Net Total', example: '840.00' },
    ],
  },
  {
    id: 'company',
    name: 'Organization (Company & Bank)',
    desc: 'Business legal name, address, GSTIN and bank details',
    icon: <Building2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    tokens: [
      { token: '${company.legal_name}', field: 'legal_name', label: 'Legal Business Name', example: 'AK Millet Snacks Private Limited' },
      { token: '${company.display_name}', field: 'display_name', label: 'Display Brand Name', example: 'AK Millet Snacks' },
      { token: '${company.logo_url}', field: 'logo_url', label: 'Company Logo Asset', example: 'https://...' },
      { token: '${company.gstin}', field: 'gstin', label: 'GSTIN Number', example: '33AABCA1234F1Z8' },
      { token: '${company.address_line1}', field: 'address_line1', label: 'Address Line 1', example: 'Plot 42, SIDCO Industrial Estate' },
      { token: '${company.address_line2}', field: 'address_line2', label: 'Address Line 2', example: 'Kappalur' },
      { token: '${company.city}', field: 'city', label: 'City', example: 'Madurai' },
      { token: '${company.state_name}', field: 'state_name', label: 'State Name', example: 'Tamil Nadu' },
      { token: '${company.postal_code}', field: 'postal_code', label: 'Postal/PIN Code', example: '625008' },
      { token: '${company.contact_phone}', field: 'contact_phone', label: 'Support Phone', example: '+91 98421 54321' },
      { token: '${company.contact_email}', field: 'contact_email', label: 'Official Billing Email', example: 'billing@akmillets.com' },
      { token: '${company.website}', field: 'website', label: 'Website', example: 'https://akmillets.com' },
      { token: '${company.bank_name}', field: 'bank_name', label: 'Bank Name', example: 'HDFC Bank' },
      { token: '${company.bank_account_holder}', field: 'bank_account_holder', label: 'Bank Account Holder', example: 'Karunakaran Srinivasan' },
      { token: '${company.bank_person_name}', field: 'bank_person_name', label: 'Person Name / Account Holder', example: 'Sundar' },
      { token: '${company.bank_account_no}', field: 'bank_account_no', label: 'Bank Account Number', example: '50200012345678' },
      { token: '${company.bank_ifsc}', field: 'bank_ifsc', label: 'Bank IFSC Code', example: 'HDFC0001234' },
      { token: '${company.bank_branch}', field: 'bank_branch', label: 'Bank Branch', example: 'Anna Nagar' },
      { token: '${company.bank_gpay}', field: 'bank_gpay', label: 'GPay Number', example: '9841788855' },
      { token: '${company.payment_qr_url}', field: 'payment_qr_url', label: 'Payment QR Code URL', example: 'data:image/png;base64,...' },
    ],
  },
  {
    id: 'current_user',
    name: 'Current User (Staff)',
    desc: 'Logged-in user who issued the document',
    icon: <User className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />,
    tokens: [
      { token: '${current_user.display_name}', field: 'display_name', label: 'Staff Member Name', example: 'Sundharesan' },
      { token: '${current_user.email}', field: 'email', label: 'Staff Email', example: 'admin@akmillets.com' },
    ],
  },
  {
    id: 'signature',
    name: 'Signatures & Verification',
    desc: 'Digital signature image, signer designation, and hash',
    icon: <ShieldCheck className="h-4 w-4 text-purple-600 dark:text-purple-400" />,
    tokens: [
      { token: '${signature.image_url}', field: 'image_url', label: 'Authorized Signature Stamp', example: 'data:image/svg+xml;...' },
      { token: '${signature.signer_name}', field: 'signer_name', label: 'Signer Full Name', example: 'Sundharesan Admin' },
      { token: '${signature.designation}', field: 'designation', label: 'Signer Designation', example: 'Managing Director' },
      { token: '${signature.signed_at}', field: 'signed_at', label: 'Verification Timestamp', example: '2026-10-25 15:30:00' },
      { token: '${signature.checksum_sha256}', field: 'checksum_sha256', label: 'Document SHA-256 Hash', example: 'e3b0c44298fc1c149af...' },
    ],
  },
  {
    id: 'orders',
    name: 'Orders',
    desc: 'Sales orders, dispatch fulfillment, customer booking details and order totals',
    icon: <ShoppingBag className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    tokens: [
      { token: '${orders.order_number}', field: 'order_number', label: 'Sales Order #', example: 'ORD-2026-0092' },
      { token: '${orders.order_date}', field: 'order_date', label: 'Booking Date', example: '2026-10-24' },
      { token: '${orders.delivery_date}', field: 'delivery_date', label: 'Delivery Date', example: '2026-10-28' },
      { token: '${orders.customer_name}', field: 'customer_name', label: 'Customer Name', example: 'Acme Retailers Pvt Ltd' },
      { token: '${orders.status}', field: 'status', label: 'Fulfillment Status', example: 'CONFIRMED' },
      { token: '${orders.subtotal}', field: 'subtotal', label: 'Order Subtotal (₹)', example: '2,400.00' },
      { token: '${orders.tax_total}', field: 'tax_total', label: 'Tax Total Amount (₹)', example: '120.00' },
      { token: '${orders.total_amount}', field: 'total_amount', label: 'Order Total (₹)', example: '2,832.00' },
      { token: '${orders.amount_in_words}', field: 'amount_in_words', label: 'Amount in Words', example: 'Rupees Two Thousand Eight Hundred Thirty Two Only' },
      { token: '${orders.shipping_address}', field: 'shipping_address', label: 'Delivery Destination', example: 'Warehouse 4, Ambattur IE' },
      { token: '${orders.notes}', field: 'notes', label: 'Order Remarks', example: 'Priority shipment' },
    ],
  },
  {
    id: 'products',
    name: 'Products',
    desc: 'Item catalogue, SKU, HSN codes, pricing, GST rates and inventory',
    icon: <Package className="h-4 w-4 text-amber-600 dark:text-amber-400" />,
    tokens: [
      { token: '${products.product_name}', field: 'product_name', label: 'Product Name', example: 'Organic Barnyard Millet Flakes 500g' },
      { token: '${products.sku}', field: 'sku', label: 'Product SKU', example: 'SKU-MIL-001' },
      { token: '${products.hsn_code}', field: 'hsn_code', label: 'HSN / SAC Code', example: '19041090' },
      { token: '${products.category}', field: 'category', label: 'Category', example: 'Millet Snacks' },
      { token: '${products.unit_price}', field: 'unit_price', label: 'Unit Selling Price (₹)', example: '85.00' },
      { token: '${products.tax_rate}', field: 'tax_rate', label: 'Tax Rate (%)', example: '5' },
      { token: '${products.uom}', field: 'uom', label: 'Unit of Measure', example: 'PKT' },
      { token: '${products.stock_quantity}', field: 'stock_quantity', label: 'Available Stock', example: '120' },
      { token: '${products.description}', field: 'description', label: 'Product Description', example: 'Healthy breakfast flakes roasted with natural spices' },
    ],
  },
  {
    id: 'payments',
    name: 'Payments',
    desc: 'Settlement receipts, UPI collections, bank transaction refs and amounts',
    icon: <CreditCard className="h-4 w-4 text-violet-600 dark:text-violet-400" />,
    tokens: [
      { token: '${payments.payment_number}', field: 'payment_number', label: 'Receipt / Payment #', example: 'PAY-2026-0031' },
      { token: '${payments.payment_date}', field: 'payment_date', label: 'Settlement Date', example: '2026-10-25' },
      { token: '${payments.payment_mode}', field: 'payment_mode', label: 'Payment Mode', example: 'UPI' },
      { token: '${payments.amount}', field: 'amount', label: 'Amount Paid (₹)', example: '1,416.00' },
      { token: '${payments.reference_number}', field: 'reference_number', label: 'Bank UTR / Transaction Ref', example: 'UTR8839201948' },
      { token: '${payments.status}', field: 'status', label: 'Payment Status', example: 'COMPLETED' },
      { token: '${payments.notes}', field: 'notes', label: 'Payment Remarks', example: 'Settlement against INV-2026-0048' },
    ],
  },
  {
    id: 'accounts',
    name: 'Accounts',
    desc: 'Chart of accounts, customer trade debtor balances, ledgers and bank codes',
    icon: <Landmark className="h-4 w-4 text-purple-600 dark:text-purple-400" />,
    tokens: [
      { token: '${accounts.account_name}', field: 'account_name', label: 'Ledger Account Name', example: 'Trade Debtors - Retail' },
      { token: '${accounts.account_code}', field: 'account_code', label: 'Account Code', example: 'ACC-1010' },
      { token: '${accounts.account_type}', field: 'account_type', label: 'Account Type', example: 'ASSET' },
      { token: '${accounts.balance}', field: 'balance', label: 'Current Balance (₹)', example: '42,500.00' },
      { token: '${accounts.currency}', field: 'currency', label: 'Currency', example: 'INR' },
      { token: '${accounts.bank_name}', field: 'bank_name', label: 'Linked Bank', example: 'HDFC Bank Ltd' },
      { token: '${accounts.account_number}', field: 'account_number', label: 'Bank Account #', example: '50200088991122' },
    ],
  },
];

export interface BackgroundThemePreset {
  id: string;
  name: string;
  category: 'minimal' | 'geometric' | 'holiday' | 'texture' | 'playful';
  style: {
    backgroundColor: string;
    backgroundImage?: string;
    backgroundSize?: string;
    backgroundPosition?: string;
    backgroundRepeat?: string;
  };
}

/**
 * 24 Curated Background Pattern & Texture Themes matching Zoho / Builder templates
 * (Horizontal stripes, dotted matrix, mosaic, parchment, argyle, graph, snowflakes, chevrons, etc.)
 */
export const BACKGROUND_THEME_PRESETS: BackgroundThemePreset[] = [
  {
    id: 'horizontal-stripes',
    name: 'Horizontal Stripes',
    category: 'minimal',
    style: {
      backgroundColor: '#ffffff',
      backgroundImage: 'repeating-linear-gradient(to bottom, #ffffff, #ffffff 14px, #f1f5f9 14px, #f1f5f9 28px)',
    },
  },
  {
    id: 'dotted-matrix',
    name: 'Dotted Matrix',
    category: 'minimal',
    style: {
      backgroundColor: '#ffffff',
      backgroundImage: 'radial-gradient(#94a3b8 1.5px, transparent 1.5px), linear-gradient(to right, #f8fafc 1px, transparent 1px), linear-gradient(to bottom, #f8fafc 1px, #ffffff 1px)',
      backgroundSize: '16px 16px',
    },
  },
  {
    id: 'slate-mosaic',
    name: 'Slate Mosaic',
    category: 'minimal',
    style: {
      backgroundColor: '#f1f5f9',
      backgroundImage: 'repeating-conic-gradient(#e2e8f0 0% 25%, #f1f5f9 0% 50%)',
      backgroundSize: '16px 16px',
    },
  },
  {
    id: 'textured-paper',
    name: 'Paper Parchment',
    category: 'texture',
    style: {
      backgroundColor: '#fafaf9',
      backgroundImage: 'radial-gradient(#e7e5e4 15%, transparent 16%), radial-gradient(#e7e5e4 15%, transparent 16%)',
      backgroundSize: '8px 8px',
      backgroundPosition: '0 0, 4px 4px',
    },
  },
  {
    id: 'diamond-lattice',
    name: 'Diamond Lattice',
    category: 'geometric',
    style: {
      backgroundColor: '#ffffff',
      backgroundImage: 'linear-gradient(135deg, #f1f5f9 25%, transparent 25%), linear-gradient(225deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(315deg, #f1f5f9 25%, #ffffff 25%)',
      backgroundPosition: '10px 0, 10px 0, 0 0, 0 0',
      backgroundSize: '20px 20px',
      backgroundRepeat: 'repeat',
    },
  },
  {
    id: 'graph-blueprint',
    name: 'Graph Grid',
    category: 'geometric',
    style: {
      backgroundColor: '#ffffff',
      backgroundImage: 'linear-gradient(to right, #e2e8f0 1px, transparent 1px), linear-gradient(to bottom, #e2e8f0 1px, transparent 1px)',
      backgroundSize: '20px 20px',
    },
  },
  {
    id: 'coral-lattice-dots',
    name: 'Coral Polka Lattice',
    category: 'geometric',
    style: {
      backgroundColor: '#fff7f5',
      backgroundImage: 'radial-gradient(#fb7185 2px, transparent 2px), linear-gradient(to right, #fecdd3 1px, transparent 1px), linear-gradient(to bottom, #fecdd3 1px, transparent 1px)',
      backgroundSize: '20px 20px',
    },
  },
  {
    id: 'retro-cyan-grid',
    name: 'Retro Cyan Squares',
    category: 'geometric',
    style: {
      backgroundColor: '#ffffff',
      backgroundImage: 'radial-gradient(#38bdf8 1.5px, transparent 1.5px), linear-gradient(to right, #bae6fd 1px, transparent 1px), linear-gradient(to bottom, #bae6fd 1px, transparent 1px)',
      backgroundSize: '14px 14px',
    },
  },
  {
    id: 'golden-snowflake',
    name: 'Golden Snowflake',
    category: 'holiday',
    style: {
      backgroundColor: '#fef3c7',
      backgroundImage: 'radial-gradient(circle at center, rgba(255,255,255,0.85) 0%, rgba(254,243,199,0.3) 60%), radial-gradient(#d97706 1px, transparent 1px)',
      backgroundSize: '100% 100%, 20px 20px',
    },
  },
  {
    id: 'cream-quatrefoil',
    name: 'Cream Quatrefoil',
    category: 'geometric',
    style: {
      backgroundColor: '#fefce8',
      backgroundImage: 'radial-gradient(#ca8a04 2px, transparent 2px), radial-gradient(#ca8a04 2px, transparent 2px)',
      backgroundSize: '28px 28px',
      backgroundPosition: '0 0, 14px 14px',
    },
  },
  {
    id: 'cyan-chevron',
    name: 'Cyan Chevron Waves',
    category: 'geometric',
    style: {
      backgroundColor: '#e0f2fe',
      backgroundImage: 'linear-gradient(135deg, #7dd3fc 25%, transparent 25%), linear-gradient(225deg, #7dd3fc 25%, transparent 25%), linear-gradient(45deg, #7dd3fc 25%, transparent 25%), linear-gradient(315deg, #7dd3fc 25%, #e0f2fe 25%)',
      backgroundPosition: '12px 0, 12px 0, 0 0, 0 0',
      backgroundSize: '24px 24px',
    },
  },
  {
    id: 'rose-chevron',
    name: 'Rose Chevron Waves',
    category: 'geometric',
    style: {
      backgroundColor: '#fdf2f8',
      backgroundImage: 'linear-gradient(135deg, #f472b6 25%, transparent 25%), linear-gradient(225deg, #f472b6 25%, transparent 25%), linear-gradient(45deg, #f472b6 25%, transparent 25%), linear-gradient(315deg, #f472b6 25%, #fdf2f8 25%)',
      backgroundPosition: '12px 0, 12px 0, 0 0, 0 0',
      backgroundSize: '24px 24px',
    },
  },
  {
    id: 'blue-sky-gradient',
    name: 'Soft Blue Sky',
    category: 'minimal',
    style: {
      backgroundColor: '#60a5fa',
      backgroundImage: 'radial-gradient(circle at 80% 20%, #bfdbfe, #60a5fa 65%, #3b82f6)',
    },
  },
  {
    id: 'kraft-cork',
    name: 'Kraft Cork Texture',
    category: 'texture',
    style: {
      backgroundColor: '#d97706',
      backgroundImage: 'radial-gradient(rgba(180, 83, 9, 0.4) 1px, transparent 1px), radial-gradient(rgba(254, 243, 199, 0.3) 1px, transparent 1px)',
      backgroundSize: '6px 6px, 10px 10px',
      backgroundPosition: '0 0, 3px 3px',
    },
  },
  {
    id: 'cyan-crosshatch',
    name: 'Cyan Crosshatch',
    category: 'geometric',
    style: {
      backgroundColor: '#38bdf8',
      backgroundImage: 'linear-gradient(45deg, #0284c7 12%, transparent 12%, transparent 88%, #0284c7 88%), linear-gradient(-45deg, #0284c7 12%, transparent 12%, transparent 88%, #0284c7 88%)',
      backgroundSize: '18px 18px',
    },
  },
  {
    id: 'turquoise-swirl',
    name: 'Turquoise Swirl',
    category: 'playful',
    style: {
      backgroundColor: '#06b6d4',
      backgroundImage: 'radial-gradient(circle at 35% 45%, #67e8f9 0%, #0891b2 70%)',
    },
  },
  {
    id: 'soft-heart-watermark',
    name: 'Soft Heart Aura',
    category: 'playful',
    style: {
      backgroundColor: '#e0f2fe',
      backgroundImage: 'radial-gradient(circle at center, rgba(255,255,255,0.9) 0%, rgba(224,242,254,0.4) 70%), radial-gradient(#38bdf8 1px, transparent 1px)',
      backgroundSize: '100% 100%, 20px 20px',
    },
  },
  {
    id: 'pink-hearts-confetti',
    name: 'Pink Floating Hearts',
    category: 'playful',
    style: {
      backgroundColor: '#fdf2f8',
      backgroundImage: 'radial-gradient(#ec4899 2px, transparent 2px), radial-gradient(#f43f5e 1.5px, transparent 1.5px)',
      backgroundSize: '24px 24px, 16px 16px',
      backgroundPosition: '0 0, 8px 8px',
    },
  },
  {
    id: 'peach-hearts',
    name: 'Warm Peach Hearts',
    category: 'playful',
    style: {
      backgroundColor: '#fff7ed',
      backgroundImage: 'radial-gradient(circle at 30% 40%, rgba(251, 146, 60, 0.25) 0%, transparent 60%), radial-gradient(#fb923c 1px, transparent 1px)',
      backgroundSize: '100% 100%, 20px 20px',
    },
  },
  {
    id: 'green-diagonal-stripes',
    name: 'Green Diagonal Stripes',
    category: 'minimal',
    style: {
      backgroundColor: '#22c55e',
      backgroundImage: 'repeating-linear-gradient(45deg, #16a34a, #16a34a 8px, #22c55e 8px, #22c55e 16px)',
    },
  },
  {
    id: 'botanical-grass',
    name: 'Botanical Grass Meadow',
    category: 'texture',
    style: {
      backgroundColor: '#15803d',
      backgroundImage: 'radial-gradient(#4ade80 1px, transparent 1px), radial-gradient(#86efac 1px, transparent 1px)',
      backgroundSize: '8px 8px, 12px 12px',
      backgroundPosition: '0 0, 4px 4px',
    },
  },
  {
    id: 'deep-teal-tiles',
    name: 'Deep Teal Ceramic Tiles',
    category: 'minimal',
    style: {
      backgroundColor: '#134e4a',
      backgroundImage: 'linear-gradient(to right, #0f766e 1px, transparent 1px), linear-gradient(to bottom, #0f766e 1px, transparent 1px)',
      backgroundSize: '16px 16px',
    },
  },
  {
    id: 'ruby-heart-glow',
    name: 'Ruby Heart Glow',
    category: 'playful',
    style: {
      backgroundColor: '#991b1b',
      backgroundImage: 'radial-gradient(circle at center, #dc2626 0%, #7f1d1d 80%)',
    },
  },
  {
    id: 'midnight-stars',
    name: 'Midnight Stars',
    category: 'playful',
    style: {
      backgroundColor: '#0f172a',
      backgroundImage: 'radial-gradient(#f8fafc 1px, transparent 1px), radial-gradient(#94a3b8 1px, transparent 1px)',
      backgroundSize: '20px 20px, 14px 14px',
      backgroundPosition: '0 0, 7px 7px',
    },
  },
];

export const BLOCK_BORDER_STYLES = ['none', 'solid', 'dashed', 'dotted'] as const;
export const BLOCK_BORDER_WIDTHS = [1, 2, 3, 4] as const;
export const BLOCK_BORDER_RADII = ['0px', '6px', '12px', '20px'] as const;

/**
 * Scales the opacity of all color stops inside a CSS background-image gradient string.
 * Supports rgba(), rgb(), and hex colors (#ffffff, #fff) within radial-gradient,
 * linear-gradient, repeating-linear-gradient, and conic-gradient definitions.
 * When opacityPercent is 0, returns 'none'. When 100, returns original bgImage.
 */
export function scalePatternOpacity(bgImage: string, opacityPercent: number): string {
  if (!bgImage || bgImage === 'none') return 'none';
  if (opacityPercent <= 0) return 'none';
  if (opacityPercent >= 100) return bgImage;

  const factor = Math.max(0, Math.min(1, opacityPercent / 100));

  // 1. Scale existing rgba(r, g, b, a) -> rgba(r, g, b, a * factor)
  let scaled = bgImage.replace(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9]*\.?[0-9]+)\s*\)/gi, (_, r, g, b, a) => {
    const originalAlpha = parseFloat(a);
    const newA = Math.round(originalAlpha * factor * 1000) / 1000;
    return `rgba(${r}, ${g}, ${b}, ${newA})`;
  });

  // 2. Convert rgb(r, g, b) -> rgba(r, g, b, factor)
  scaled = scaled.replace(/\brgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi, (_, r, g, b) => {
    const newA = Math.round(factor * 1000) / 1000;
    return `rgba(${r}, ${g}, ${b}, ${newA})`;
  });

  // 3. Convert hex (#ffffff or #fff) -> rgba(r, g, b, factor)
  scaled = scaled.replace(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g, (_, hexVal) => {
    let hex = hexVal;
    if (hex.length === 3) {
      hex = hex.split('').map((c: string) => c + c).join('');
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const newA = Math.round(factor * 1000) / 1000;
    return `rgba(${r}, ${g}, ${b}, ${newA})`;
  });

  return scaled;
}

/**
 * Blends a color (hex, rgb, or rgba) with a white (#ffffff) background given an opacity percentage (0-100).
 * Produces crisp, watermark-style pastel shades on document paper without exposing underlying grey workspace canvas.
 */
export function blendColorWithWhite(color: string, opacityPercent: number): string {
  if (!color || color === 'transparent') return '#ffffff';
  const factor = Math.max(0, Math.min(1, opacityPercent / 100));
  if (factor <= 0) return '#ffffff';

  let r = 255;
  let g = 255;
  let b = 255;

  const rgbaMatch = color.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i);
  const rgbMatch = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);

  if (rgbaMatch) {
    r = parseInt(rgbaMatch[1], 10);
    g = parseInt(rgbaMatch[2], 10);
    b = parseInt(rgbaMatch[3], 10);
  } else if (rgbMatch) {
    r = parseInt(rgbMatch[1], 10);
    g = parseInt(rgbMatch[2], 10);
    b = parseInt(rgbMatch[3], 10);
  } else {
    let hex = color.trim().replace(/^#/, '');
    if (hex.length === 3) {
      hex = hex.split('').map((c) => c + c).join('');
    }
    if (hex.length === 6) {
      const parsedR = parseInt(hex.slice(0, 2), 16);
      const parsedG = parseInt(hex.slice(2, 4), 16);
      const parsedB = parseInt(hex.slice(4, 6), 16);
      if (!isNaN(parsedR) && !isNaN(parsedG) && !isNaN(parsedB)) {
        r = parsedR;
        g = parsedG;
        b = parsedB;
      }
    }
  }

  if (factor >= 1) {
    return `rgb(${r}, ${g}, ${b})`;
  }

  const blendedR = Math.round(r * factor + 255 * (1 - factor));
  const blendedG = Math.round(g * factor + 255 * (1 - factor));
  const blendedB = Math.round(b * factor + 255 * (1 - factor));

  return `rgb(${blendedR}, ${blendedG}, ${blendedB})`;
}

/**
 * Converts a hex, rgb, or rgba color string to an rgba string with custom opacity percentage (0-100).
 */
export function colorWithOpacity(color: string, opacityPercent: number): string {
  if (!color || color === 'transparent') return 'transparent';
  const alpha = Math.max(0, Math.min(1, opacityPercent / 100));

  // If already rgba
  const rgbaMatch = color.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i);
  if (rgbaMatch) {
    return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${alpha.toFixed(2)})`;
  }

  // If rgb
  const rgbMatch = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha.toFixed(2)})`;
  }

  // If hex (#ffffff or #fff)
  let hex = color.trim().replace(/^#/, '');
  if (hex.length === 3) {
    hex = hex.split('').map((c) => c + c).join('');
  }
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
      if (alpha === 1) {
        return `#${hex}`;
      }
      return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
    }
  }

  return color;
}

/**
 * Generates an interactive, compact image placeholder block matching user's photo artwork (Image 2).
 * Features a clean rounded card with soft sky-blue background, golden sun, two green mountain peaks, and a centered (+) button.
 * Absolutely no text labels ("Remove texts and all in placeholder").
 */
export function getImagePlaceholderSnippet(): string {
  return '<div data-block="image-placeholder" contenteditable="false" style="display: inline-block; width: 90px; height: 90px; aspect-ratio: 1 / 1; max-width: 100%; margin: 6px 12px 6px 0; vertical-align: middle; user-select: none; box-sizing: border-box;"><div data-image-uploader="true" style="position: relative; width: 100%; height: 100%; aspect-ratio: 1 / 1; border-radius: 14px; overflow: hidden; background-color: #cbe4f6; cursor: pointer; box-sizing: border-box; transition: all 0.2s ease;"><svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display: block; width: 100%; height: 100%;" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="14" fill="#cbe4f6"/><circle cx="27" cy="27" r="13" fill="#f6ba43"/><path d="M 36 68 L 59 28 C 61.5 24 66.5 24 69 28 L 105 88 L 105 100 L 36 100 Z" fill="#1ba365"/><path d="M -5 96 L 23 50 C 25.5 46 30 46 32.5 50 L 59 96 C 61 100 58 100 55 100 L -5 100 Z" fill="#61ba84"/></svg><div class="uploader-plus-circle" data-upload-trigger="plus" title="Click + to upload image" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 30px; height: 30px; border-radius: 50%; background-color: #ffffff; border: 2.5px solid #2563eb; display: flex; align-items: center; justify-content: center; color: #2563eb; font-size: 20px; font-weight: 700; line-height: 1; box-shadow: 0 2px 6px rgba(0,0,0,0.18); cursor: pointer; transition: transform 0.15s ease;">+</div></div></div>';
}

/**
 * Generates an interactive, clear drop placeholder area for a column in a multi-column row.
 * Gives each column a dedicated drop target for images, image+text, or custom content,
 * or allows the user to click to immediately type.
 */
export function getColumnPlaceholderHtml(colNum?: number): string {
  const title = colNum ? `Column ${colNum} Drop Area` : 'Column Drop Area';
  return `<div data-column-placeholder="true" contenteditable="false" style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 22px 14px; border: 1.5px dashed #cbd5e1; border-radius: 8px; background-color: #f8fafc; color: #64748b; text-align: center; cursor: pointer; user-select: none; min-height: 80px; box-sizing: border-box; transition: all 0.2s ease;"><div style="width: 26px; height: 26px; border-radius: 50%; background-color: #eff6ff; border: 1.5px solid #3b82f6; display: flex; align-items: center; justify-content: center; color: #2563eb; font-size: 15px; font-weight: bold; margin-bottom: 5px; line-height: 1;">+</div><div style="font-size: 12px; font-weight: 600; color: #334155;">${title}</div><div style="font-size: 10px; color: #94a3b8; margin-top: 2px;">Drop image, text, or click to edit</div></div>`;
}

export interface HistorySnapshot {
  html: string;
  css: string;
}

export class EditorHistoryStack {
  private stack: HistorySnapshot[] = [];
  private currentIndex: number = 0;
  private maxDepth: number = 50;

  constructor(initialSnapshot: HistorySnapshot, maxDepth: number = 50) {
    this.stack = [initialSnapshot];
    this.currentIndex = 0;
    this.maxDepth = maxDepth;
  }

  public push(snapshot: HistorySnapshot): boolean {
    const current = this.stack[this.currentIndex];
    if (current && current.html === snapshot.html && current.css === snapshot.css) {
      return false;
    }
    this.stack = this.stack.slice(0, this.currentIndex + 1);
    this.stack.push(snapshot);
    if (this.stack.length > this.maxDepth) {
      this.stack.shift();
    }
    this.currentIndex = this.stack.length - 1;
    return true;
  }

  public undo(): HistorySnapshot | null {
    if (this.currentIndex > 0) {
      this.currentIndex -= 1;
      return this.stack[this.currentIndex];
    }
    return null;
  }

  public redo(): HistorySnapshot | null {
    if (this.currentIndex < this.stack.length - 1) {
      this.currentIndex += 1;
      return this.stack[this.currentIndex];
    }
    return null;
  }

  public canUndo(): boolean {
    return this.currentIndex > 0;
  }

  public canRedo(): boolean {
    return this.currentIndex < this.stack.length - 1;
  }

  public getCurrent(): HistorySnapshot {
    return this.stack[this.currentIndex];
  }

  public reset(snapshot: HistorySnapshot) {
    this.stack = [snapshot];
    this.currentIndex = 0;
  }
}

/**
 * Strips temporary selection outlines and editing attributes from cloned DOM tree
 * so that clean, pristine HTML is saved to history and output.
 */
export function getCleanHtml(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[data-selected-button]').forEach((e) => e.removeAttribute('data-selected-button'));
  clone.querySelectorAll('[data-selected-spacer]').forEach((e) => e.removeAttribute('data-selected-spacer'));
  clone.querySelectorAll('[data-selected-block]').forEach((e) => e.removeAttribute('data-selected-block'));
  let html = clone.innerHTML;
  html = html.replace(
    /(?:<p\b[^>]*>)?(?:\s|&nbsp;|<br\s*\/?>)*\{\{#(?:lines|items)\}\}(?:\s|&nbsp;|<br\s*\/?>)*\{\{\/(?:lines|items)\}\}(?:\s|&nbsp;|<br\s*\/?>)*(?:<\/p>)?/gi,
    ''
  );
  return html;
}

/**
 * Helper to check if a 2D canvas contains transparent alpha pixels.
 * Uses sampled pixel stepping for blazing fast performance.
 */
export function canvasHasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const imgData = ctx.getImageData(0, 0, width, height).data;
    // Step by 16 bytes (every 4th pixel) for blazing fast sampling
    for (let i = 3; i < imgData.length; i += 16) {
      if (imgData[i] < 250) {
        return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

/**
 * Detects whether an image string is raw Base64 without data URI prefix,
 * and normalizes it to a proper browser-decodable data URI.
 */
export function normalizeImageSource(src: string): string {
  if (!src || typeof src !== 'string') return '';
  const trimmed = src.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  // Raw base64 payload detection
  if (trimmed.startsWith('/9j/')) {
    return `data:image/jpeg;base64,${trimmed}`;
  }
  if (trimmed.startsWith('iVBORw0KGgo') || trimmed.startsWith('iVBOR')) {
    return `data:image/png;base64,${trimmed}`;
  }
  if (trimmed.startsWith('R0lGOD')) {
    return `data:image/gif;base64,${trimmed}`;
  }
  if (trimmed.startsWith('UklGR')) {
    return `data:image/webp;base64,${trimmed}`;
  }
  if (trimmed.startsWith('PHN2Zy') || trimmed.includes('<svg')) {
    return `data:image/svg+xml;base64,${trimmed}`;
  }
  // Generic raw Base64 fallback (alphanumeric string > 60 chars)
  if (/^[A-Za-z0-9+/=]+$/.test(trimmed.slice(0, 80)) && trimmed.length > 50) {
    return `data:image/png;base64,${trimmed}`;
  }
  return trimmed;
}

/**
 * Optimizes an image data URL string to keep template HTML lightweight (< 60KB per image).
 * 1. Restricts max dimension to 600px (standard A4 width is 794px, so 600px provides crisp 2x retina clarity).
 * 2. If the image has no transparency, converts to JPEG (0.75 quality), which yields 20KB-40KB instead of 2MB+.
 * 3. If transparent PNG, downscales dimensions until data URL length is < 80KB.
 */
export function compressDataUrl(
  dataUrl: string,
  maxDimension = 600,
  quality = 0.75
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return Promise.resolve('');
  const normalized = normalizeImageSource(dataUrl);

  // SVG vectors or external URLs are already compact
  if (!normalized.startsWith('data:image/') || normalized.startsWith('data:image/svg+xml')) {
    return Promise.resolve(normalized);
  }
  // If already under 35KB (~45,000 chars), no need to compress further
  if (normalized.length < 45000) {
    return Promise.resolve(normalized);
  }

  return new Promise((resolve) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(normalized);
      }
    }, 4000);

    const done = (val: string) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeoutId);
        resolve(val);
      }
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let { width, height } = img;
      if (width <= 0 || height <= 0) return done(normalized);

      let targetW = width;
      let targetH = height;
      if (targetW > maxDimension || targetH > maxDimension) {
        if (targetW > targetH) {
          targetH = Math.round((targetH * maxDimension) / targetW);
          targetW = maxDimension;
        } else {
          targetW = Math.round((targetW * maxDimension) / targetH);
          targetH = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, targetW);
      canvas.height = Math.max(1, targetH);
      const ctx = canvas.getContext('2d');
      if (!ctx) return done(normalized);

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const hasAlpha = canvasHasTransparency(ctx, targetW, targetH);

      let compressed = '';
      if (!hasAlpha) {
        // No transparency: JPEG at 0.75 quality produces tiny file sizes (15KB - 35KB)
        compressed = canvas.toDataURL('image/jpeg', quality);
      } else {
        // Has transparency: export as PNG
        compressed = canvas.toDataURL('image/png');
        // If transparent PNG is still > 80KB (~100,000 chars), scale down further to 400px
        if (compressed.length > 100000 && (targetW > 400 || targetH > 400)) {
          const scaledW = Math.round(targetW * 0.7);
          const scaledH = Math.round(targetH * 0.7);
          const sCanvas = document.createElement('canvas');
          sCanvas.width = Math.max(1, scaledW);
          sCanvas.height = Math.max(1, scaledH);
          const sCtx = sCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, scaledW, scaledH);
            const smallerPng = sCanvas.toDataURL('image/png');
            if (smallerPng.length < compressed.length) {
              compressed = smallerPng;
            }
          }
        }
      }

      done(compressed && compressed.length < normalized.length ? compressed : normalized);
    };
    img.onerror = () => done(normalized);
    img.src = normalized;
  });
}

/**
 * Automatically downsizes and compresses dropped/uploaded raster images.
 * Constrains dimensions to max 600px and converts non-transparent images to JPEG (quality 0.75),
 * shrinking multi-megabyte photos to ~20-40KB without any visible loss in template/PDF output.
 */
export function compressImageFile(file: File, maxDimension = 600, quality = 0.75): Promise<string> {
  return new Promise((resolve) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = e.target?.result as string;
      if (!rawDataUrl) return resolve('');

      compressDataUrl(rawDataUrl, maxDimension, quality).then(resolve);
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

/**
 * Retrieves stored authentication bearer token across all standard local storage keys.
 */
export function getStoredAuthToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (
      localStorage.getItem('auth_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      sessionStorage.getItem('auth_token') ||
      sessionStorage.getItem('token') ||
      ''
    );
  } catch {
    return '';
  }
}

/**
 * Uploads an image asset to the server (/api/v1/templates/images) so the template HTML
 * only contains a clean, compact server URL (/api/v1/templates/images/img_...) instead of
 * massive inlined Base64 data URIs.
 */
export async function uploadTemplateImageAsset(
  fileOrDataUrl: File | string,
  filename?: string,
  authToken?: string
): Promise<{ url: string; id: string } | null> {
  try {
    const token = authToken || getStoredAuthToken();

    let dataUrl = '';
    let resolvedFilename = filename || 'template-image.png';
    let mimeType = 'image/png';

    if (typeof fileOrDataUrl === 'string') {
      dataUrl = normalizeImageSource(fileOrDataUrl);
      if (dataUrl.startsWith('data:image/')) {
        const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,/);
        if (match) mimeType = match[1];
      }
    } else {
      resolvedFilename = fileOrDataUrl.name;
      mimeType = fileOrDataUrl.type || 'image/png';
      dataUrl = (await compressImageFile(fileOrDataUrl, 800, 0.8)) || '';
    }

    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      if (typeof fileOrDataUrl === 'string' && (fileOrDataUrl.startsWith('http') || fileOrDataUrl.startsWith('/'))) {
        return { url: fileOrDataUrl, id: '' };
      }
      return null;
    }

    const res = await fetch('/api/v1/templates/images', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        image_data: dataUrl,
        original_filename: resolvedFilename,
        mime_type: mimeType,
      }),
    });

    if (!res.ok) {
      console.warn('[uploadTemplateImageAsset] Server upload returned status', res.status);
      return { url: dataUrl, id: '' };
    }

    const json = await res.json();
    if (json.data?.url) {
      return { url: json.data.url, id: json.data.id || '' };
    }
    return { url: dataUrl, id: '' };
  } catch (err) {
    console.warn('[uploadTemplateImageAsset] Failed to upload image asset:', err);
    return typeof fileOrDataUrl === 'string' ? { url: fileOrDataUrl, id: '' } : null;
  }
}

/**
 * Automatically inspects all <img> tags and background-image declarations in an HTML template string.
 * Any inlined base64 data URI is automatically uploaded to the server asset store and replaced with
 * a clean server URL (/api/v1/templates/images/img_...) to keep the total document HTML lightweight.
 */
export async function optimizeHtmlImages(
  html: string,
  maxDimension = 600,
  quality = 0.75,
  token?: string
): Promise<string> {
  if (!html || typeof html !== 'string') return html || '';
  if (!html.includes('data:image/') && !html.includes('base64')) return html;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const images = Array.from(doc.querySelectorAll('img'));

    let changed = false;
    for (const img of images) {
      let src = (img.getAttribute('src') || '').trim();
      const normalized = normalizeImageSource(src);
      if (normalized.startsWith('data:image/') && !normalized.startsWith('data:image/svg+xml')) {
        const alt = img.getAttribute('alt') || 'template-image.png';
        const compressed = await compressDataUrl(normalized, maxDimension, quality);
        const uploaded = await uploadTemplateImageAsset(compressed || normalized, alt, token);
        if (uploaded?.url && uploaded.url.startsWith('/api/v1/templates/images/')) {
          img.setAttribute('src', uploaded.url);
          changed = true;
        } else if (compressed && compressed !== src) {
          img.setAttribute('src', compressed);
          changed = true;
        }
      }
    }

    // Also inspect any element with inline background-image data URI
    const bgElements = Array.from(doc.querySelectorAll('[style*="data:image/"]')) as HTMLElement[];
    for (const el of bgElements) {
      const style = el.getAttribute('style') || '';
      const match = style.match(/url\(['"]?(data:image\/[^'")]+)['"]?\)/);
      if (match && match[1] && !match[1].startsWith('data:image/svg+xml')) {
        const compressed = await compressDataUrl(match[1], maxDimension, quality);
        const uploaded = await uploadTemplateImageAsset(compressed || match[1], 'background.png', token);
        if (uploaded?.url && uploaded.url.startsWith('/api/v1/templates/images/')) {
          el.setAttribute('style', style.replace(match[0], `url("${uploaded.url}")`));
          changed = true;
        } else if (compressed && compressed.length < match[1].length) {
          el.setAttribute('style', style.replace(match[1], compressed));
          changed = true;
        }
      }
    }

    if (changed) {
      return doc.body.innerHTML;
    }
  } catch (err) {
    console.warn('[optimizeHtmlImages] Non-fatal image optimization warning:', err);
  }

  return html;
}

/**
 * Combines two blocks side-by-side into a single multi-column flex row container.
 * Supports keeping any combination of image, text, and table in the same row.
 * Intelligently defaults to proportional ratio (25%/75% for logo/image + header/text).
 */
export function combineBlocksIntoRow(
  blockA: HTMLElement,
  blockB: HTMLElement,
  ratio: '25-75' | '50-50' | '33-67' | 'auto' = 'auto'
): HTMLElement {
  const row = document.createElement('div');
  row.setAttribute('data-block', 'columns');
  row.setAttribute('data-layout', 'row');
  row.style.display = 'flex';
  row.style.gap = '20px';
  row.style.alignItems = 'flex-start';
  row.style.margin = '16px 0';
  row.style.width = '100%';
  row.style.maxWidth = '100%';
  row.style.boxSizing = 'border-box';
  row.style.cssText = 'display: flex; gap: 20px; align-items: flex-start; margin: 16px 0; width: 100%; max-width: 100%; box-sizing: border-box;';

  const colA = document.createElement('div');
  colA.setAttribute('data-col', 'true');

  const colB = document.createElement('div');
  colB.setAttribute('data-col', 'true');

  const isImgA = (typeof blockA.getAttribute === 'function' && (
    blockA.getAttribute('data-block') === 'image' ||
    blockA.getAttribute('data-block') === 'image-placeholder'
  )) ||
  blockA.tagName === 'IMG' ||
  (typeof blockA.querySelector === 'function' && !!blockA.querySelector('img, [data-image-uploader="true"]'));

  const isImgB = (typeof blockB.getAttribute === 'function' && (
    blockB.getAttribute('data-block') === 'image' ||
    blockB.getAttribute('data-block') === 'image-placeholder'
  )) ||
  blockB.tagName === 'IMG' ||
  (typeof blockB.querySelector === 'function' && !!blockB.querySelector('img, [data-image-uploader="true"]'));

  let flexA = '1 1 0%';
  let maxW_A = '100%';
  let flexB = '1 1 0%';
  let maxW_B = '100%';

  if (ratio === '25-75') {
    flexA = '0 0 25%';
    maxW_A = '25%';
    flexB = '0 0 75%';
    maxW_B = '75%';
  } else if (ratio === '33-67') {
    flexA = '0 0 33.33%';
    maxW_A = '33.33%';
    flexB = '0 0 66.67%';
    maxW_B = '66.67%';
  } else if (ratio === 'auto') {
    if (isImgA && !isImgB) {
      flexA = '0 0 auto';
      maxW_A = 'none';
      flexB = '1 1 0%';
      maxW_B = '100%';
    } else if (!isImgA && isImgB) {
      flexA = '1 1 0%';
      maxW_A = '100%';
      flexB = '0 0 auto';
      maxW_B = 'none';
    }
  }

  colA.style.flex = flexA;
  colA.style.minWidth = '0';
  colA.style.maxWidth = maxW_A;
  colA.style.boxSizing = 'border-box';
  colA.style.padding = '4px';
  colA.style.cssText = `flex: ${flexA}; min-width: 0; max-width: ${maxW_A}; box-sizing: border-box; padding: 4px;`;

  colB.style.flex = flexB;
  colB.style.minWidth = '0';
  colB.style.maxWidth = maxW_B;
  colB.style.boxSizing = 'border-box';
  colB.style.padding = '4px';
  colB.style.cssText = `flex: ${flexB}; min-width: 0; max-width: ${maxW_B}; box-sizing: border-box; padding: 4px;`;

  // Ensure inside blocks shrink properly with column container, preserving square placeholder
  const isPlaceholderA = (typeof blockA.getAttribute === 'function' && blockA.getAttribute('data-block') === 'image-placeholder') ||
    (typeof blockA.querySelector === 'function' && !!blockA.querySelector('[data-image-uploader="true"]'));
  if (isPlaceholderA) {
    blockA.style.width = '90px';
    blockA.style.height = '90px';
    blockA.style.aspectRatio = '1 / 1';
  } else {
    blockA.style.width = '100%';
    blockA.style.maxWidth = '100%';
  }
  blockA.style.boxSizing = 'border-box';

  const isPlaceholderB = (typeof blockB.getAttribute === 'function' && blockB.getAttribute('data-block') === 'image-placeholder') ||
    (typeof blockB.querySelector === 'function' && !!blockB.querySelector('[data-image-uploader="true"]'));
  if (isPlaceholderB) {
    blockB.style.width = '90px';
    blockB.style.height = '90px';
    blockB.style.aspectRatio = '1 / 1';
  } else {
    blockB.style.width = '100%';
    blockB.style.maxWidth = '100%';
  }
  blockB.style.boxSizing = 'border-box';

  blockA.parentNode?.insertBefore(row, blockA);
  colA.appendChild(blockA);
  colB.appendChild(blockB);
  row.appendChild(colA);
  row.appendChild(colB);

  return row;
}

/**
 * Safely scopes template CSS so that rules only apply inside the visual canvas
 * and never contaminate the application's root document.body, header, or sidebars.
 */
export function scopeCssToCanvas(css: string, scopeSelector: string = '[data-canvas-paper]'): string {
  if (!css || typeof css !== 'string') return '';

  const cleanCss = css.replace(/\/\*[\s\S]*?\*\//g, '');

  // Extract all @import rules so they remain at the very top of the stylesheet without being scoped
  const importRules: string[] = [];
  const withoutImports = cleanCss.replace(/@import\s+(?:url\([^)]+\)|['"][^'"]+['"])[^;]*;/gi, (m) => {
    importRules.push(m.trim());
    return '';
  });

  function transformBlock(content: string): string {
    let result = '';
    let i = 0;
    while (i < content.length) {
      const openBrace = content.indexOf('{', i);
      if (openBrace === -1) {
        result += content.slice(i);
        break;
      }

      const rawPrelude = content.slice(i, openBrace).trim();

      // Find matching closing brace (handling nested blocks)
      let depth = 1;
      let j = openBrace + 1;
      while (j < content.length && depth > 0) {
        if (content[j] === '{') depth++;
        else if (content[j] === '}') depth--;
        j++;
      }
      const body = content.slice(openBrace + 1, j - 1);

      if (rawPrelude.startsWith('@keyframes') || rawPrelude.startsWith('@font-face') || rawPrelude.startsWith('@page')) {
        // Keep keyframes, font-face, and page definitions as-is
        result += `${rawPrelude} { ${body} }\n`;
      } else if (rawPrelude.startsWith('@media') || rawPrelude.startsWith('@supports')) {
        // Recursively scope media and supports blocks
        result += `${rawPrelude} {\n${transformBlock(body)}}\n`;
      } else if (rawPrelude.length > 0) {
        // Regular CSS selector list
        const selectors = rawPrelude.split(',').map((s) => s.trim()).filter(Boolean);
        const scopedSelectors = selectors.map((sel) => {
          // If selector targets root body or html
          if (sel === 'body' || sel === 'html' || sel === ':root') {
            return scopeSelector;
          }
          if (
            sel.startsWith('body ') ||
            sel.startsWith('body>') ||
            sel.startsWith('body.') ||
            sel.startsWith('body:') ||
            sel.startsWith('body[')
          ) {
            return sel.replace(/^body/, scopeSelector);
          }
          if (
            sel.startsWith('html ') ||
            sel.startsWith('html>') ||
            sel.startsWith('html.') ||
            sel.startsWith('html:') ||
            sel.startsWith('html[')
          ) {
            return sel.replace(/^html/, scopeSelector);
          }
          if (sel.startsWith(scopeSelector)) {
            return sel;
          }
          return `${scopeSelector} ${sel}`;
        });
        result += `${scopedSelectors.join(', ')} {\n${body}\n}\n`;
      }
      i = j;
    }
    return result;
  }

  const scopedBody = transformBlock(withoutImports);
  return importRules.length > 0 ? `${importRules.join('\n')}\n${scopedBody}` : scopedBody;
}

/**
 * Extracts all valid drop candidate block elements in the document.
 * Unwraps single outer containers (e.g. .swipe-invoice-sheet or outer divs)
 * to expose all in-between content sections, tables, paragraphs, and sub-blocks.
 */
export function extractDropCandidateBlocks(root: HTMLElement): HTMLElement[] {
  const blocks: HTMLElement[] = [];
  if (!root) return blocks;

  const isHtmlElement = (el: any): boolean => {
    if (!el) return false;
    if (typeof HTMLElement !== 'undefined') return el instanceof HTMLElement;
    return typeof el === 'object' && el.nodeType === 1;
  };

  // Drill down through single-wrapper containers (like <div class="swipe-invoice-sheet"> or <div style="...">)
  let container: HTMLElement = root;
  while (container.children.length === 1) {
    const firstChild = container.firstElementChild as HTMLElement | null;
    if (!firstChild || !isHtmlElement(firstChild) || firstChild.children.length === 0) break;
    if (['TABLE', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'IMG'].includes(firstChild.tagName)) break;
    container = firstChild;
  }

  const isCandidate = (el: HTMLElement) => {
    if (!isHtmlElement(el)) return false;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      try {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
      } catch {
        // Fallback for mock environments
      }
    }
    return true;
  };

  const directChildren = Array.from(container.children) as HTMLElement[];
  for (const child of directChildren) {
    if (!isCandidate(child)) continue;
    blocks.push(child);

    // If child is a section/div/header/footer with multiple block children, also include them
    // so users can drop precisely in between paragraphs or elements inside sections
    if (['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER'].includes(child.tagName)) {
      if (typeof child.getAttribute === 'function' && (child.getAttribute('data-block') === 'line-items' || child.getAttribute('data-line-items') === 'true')) {
        // Line items is an atomic component - keep as single block
        continue;
      }
      const subChildren = Array.from(child.children) as HTMLElement[];
      if (subChildren.length > 1) {
        for (const sub of subChildren) {
          if (isCandidate(sub)) {
            blocks.push(sub);
          }
        }
      }
    }

    // If child is a columns row container, also expose its columns and inner elements
    // so users can drop precisely beside or inside existing multi-element rows
    if ((typeof child.getAttribute === 'function' && child.getAttribute('data-block') === 'columns') || (child.style && child.style.display === 'flex')) {
      const cols = Array.from(child.children) as HTMLElement[];
      for (const col of cols) {
        if (isCandidate(col)) {
          blocks.push(col);
          const colItems = Array.from(col.children) as HTMLElement[];
          for (const item of colItems) {
            if (isCandidate(item)) {
              blocks.push(item);
            }
          }
        }
      }
    }

    // If child is a table, also expose its cells and cell elements so users can drop into table columns
    if (child.tagName === 'TABLE' && typeof child.querySelectorAll === 'function') {
      const cells = Array.from(child.querySelectorAll('td, th')) as HTMLElement[];
      for (const cell of cells) {
        if (isCandidate(cell)) {
          blocks.push(cell);
          const cellItems = Array.from(cell.children) as HTMLElement[];
          for (const item of cellItems) {
            if (isCandidate(item)) {
              blocks.push(item);
            }
          }
        }
      }
    }
  }

  if (blocks.length === 0 && isCandidate(container) && container !== root) {
    blocks.push(container);
  }

  return blocks;
}

// Comprehensive Professional Fonts Across Modern Sans-Serif, Serif, and Monospace
export const EDITOR_FONT_GROUPS = [
  {
    category: 'Modern Sans-Serif',
    fonts: [
      'Inter',
      'Roboto',
      'Segoe UI',
      'Open Sans',
      'Lato',
      'Montserrat',
      'Poppins',
      'Outfit',
      'Plus Jakarta Sans',
      'Arial',
      'Helvetica',
      'Trebuchet MS',
      'Verdana',
      'Tahoma',
      'Century Gothic',
      'system-ui',
    ],
  },
  {
    category: 'Professional Serif',
    fonts: [
      'Times New Roman',
      'Georgia',
      'Garamond',
      'Playfair Display',
      'Merriweather',
      'Baskerville',
      'Palatino',
      'Cambria',
    ],
  },
  {
    category: 'Monospace & Numbers',
    fonts: [
      'Courier New',
      'Consolas',
      'Monaco',
      'Fira Code',
      'Roboto Mono',
    ],
  },
];

export const GOOGLE_FONTS_STYLESHEET_URL =
  'https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;500;600;700&family=Fira+Code:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&family=Lato:wght@400;700&family=Libre+Baskerville:wght@400;700&family=Merriweather:wght@400;700&family=Montserrat:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&family=Outfit:wght@500;600;700&family=Playfair+Display:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poppins:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;700&family=Roboto:wght@400;500;700&display=swap';

export const GOOGLE_FONTS_IMPORT_RULE = `@import url('${GOOGLE_FONTS_STYLESHEET_URL}');`;

const SERIF_FONT_SET = new Set([
  'Times New Roman',
  'Georgia',
  'Garamond',
  'Playfair Display',
  'Merriweather',
  'Baskerville',
  'Palatino',
  'Cambria',
]);

const MONO_FONT_SET = new Set([
  'Courier New',
  'Consolas',
  'Monaco',
  'Fira Code',
  'Roboto Mono',
]);

export const EDITOR_FONT_PRESET_SIZES = [
  '6 pt',
  '7 pt',
  '8 pt',
  '9 pt',
  '10 pt',
  '11 pt',
  '12 pt',
  '13 pt',
  '14 pt',
  '15 pt',
  '16 pt',
  '18 pt',
  '20 pt',
  '22 pt',
  '24 pt',
  '26 pt',
  '28 pt',
  '32 pt',
  '36 pt',
  '48 pt',
  '72 pt',
];

/**
 * Parses user input or CSS strings into a numeric font size in points (pt).
 * Accepts raw numbers, "11", "11pt", "13px", etc.
 */
export function parseFontSizePt(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') {
    return isNaN(input) || input <= 0 || input > 200 ? null : Math.round(input * 10) / 10;
  }
  const clean = String(input).trim().toLowerCase().replace('pt', '').replace('px', '').trim();
  const num = parseFloat(clean);
  if (isNaN(num) || num <= 0 || num > 200) return null;
  return Math.round(num * 10) / 10;
}

/**
 * Maps a numeric pt font size to closest legacy execCommand 1-7 level for browser compatibility.
 */
export function mapPtToExecCommandLevel(pt: number): string {
  if (pt <= 9) return '1';
  if (pt <= 10) return '2';
  if (pt <= 12) return '3';
  if (pt <= 14) return '4';
  if (pt <= 18) return '5';
  if (pt <= 24) return '6';
  return '7';
}

/**
 * Formats an editor font choice into a valid CSS font-family stack with proper
 * quoting for multi-word font names and crisp fallback families.
 */
export function resolveCssFontFamily(font: string): string {
  const clean = (font || '').trim();
  if (!clean) return 'inherit';
  if (clean === 'system-ui') {
    return '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  }
  const quoted = clean.includes(' ') && !clean.startsWith("'") && !clean.startsWith('"')
    ? `'${clean}'`
    : clean;

  if (clean === 'Garamond') {
    return `'EB Garamond', Garamond, Georgia, serif`;
  }
  if (clean === 'Baskerville') {
    return `'Libre Baskerville', Baskerville, Georgia, serif`;
  }
  if (clean === 'Palatino') {
    return `'Palatino Linotype', 'Palatino', 'Merriweather', Georgia, serif`;
  }
  if (clean === 'Cambria') {
    return `'Cambria', 'Merriweather', Times, serif`;
  }
  if (SERIF_FONT_SET.has(clean)) {
    return clean === 'Times New Roman'
      ? `${quoted}, Times, serif`
      : `${quoted}, Georgia, serif`;
  }

  if (clean === 'Consolas') {
    return `'Consolas', 'Fira Code', 'Roboto Mono', ui-monospace, monospace`;
  }
  if (clean === 'Monaco') {
    return `'Monaco', 'Fira Code', 'Roboto Mono', ui-monospace, monospace`;
  }
  if (MONO_FONT_SET.has(clean)) {
    return `${quoted}, ui-monospace, SFMono-Regular, Menlo, monospace`;
  }

  if (clean === 'Segoe UI') {
    return `'Segoe UI', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, Roboto, sans-serif`;
  }
  if (clean === 'Century Gothic') {
    return `'Century Gothic', 'Montserrat', -apple-system, sans-serif`;
  }

  return `${quoted}, -apple-system, BlinkMacSystemFont, Arial, sans-serif`;
}

/**
 * Safely updates or injects the base document font family into template CSS.
 */
export function updateTemplateFontInCss(css: string, fontStack: string): string {
  if (!css || typeof css !== 'string') {
    return `${GOOGLE_FONTS_IMPORT_RULE}\nbody {\n  font-family: ${fontStack};\n}\n`;
  }

  let result = css;
  if (!result.includes('fonts.googleapis.com')) {
    result = `${GOOGLE_FONTS_IMPORT_RULE}\n${result}`;
  }

  if (/body\s*\{[^}]*font-family:[^;]+;/i.test(result)) {
    result = result.replace(/(body\s*\{[^}]*?font-family:\s*)([^;]+)(;)/i, `$1${fontStack}$3`);
  } else if (/body\s*\{/i.test(result)) {
    result = result.replace(/(body\s*\{)/i, `$1\n  font-family: ${fontStack};`);
  } else {
    result += `\nbody {\n  font-family: ${fontStack};\n}\n`;
  }

  if (/:root\s*\{[^}]*--document-font-family:[^;]+;/i.test(result)) {
    result = result.replace(/(--document-font-family:\s*)([^;]+)(;)/i, `$1${fontStack}$3`);
  }

  return result;
}

/**
 * Applies an inline CSS style property directly to all selected text runs in a Range,
 * splitting partial Text nodes cleanly so selections inside tables, cards, and headings
 * always receive the formatting reliably without depending on browser execCommand quirks.
 */
export function applyInlineStyleToRange(
  range: Range,
  root: HTMLElement,
  cssProp: 'fontFamily' | 'fontSize' | 'color',
  cssValue: string
): boolean {
  if (!range || !root || range.collapsed) return false;

  try {
    if (!root.contains(range.startContainer) && range.startContainer !== root) {
      return false;
    }

    // 1. Split start/end Text nodes on exact selection boundaries
    if (range.startContainer.nodeType === 3) {
      const startText = range.startContainer as Text;
      const offset = range.startOffset;
      const textVal = startText.data ?? startText.textContent ?? '';
      if (offset > 0 && offset < textVal.length && typeof startText.splitText === 'function') {
        const isSameNode = range.startContainer === range.endContainer;
        const origEnd = range.endOffset;
        const afterText = startText.splitText(offset);
        range.setStart(afterText, 0);
        if (isSameNode) {
          range.setEnd(afterText, Math.max(0, origEnd - offset));
        }
      }
    }

    if (range.endContainer.nodeType === 3) {
      const endText = range.endContainer as Text;
      const offset = range.endOffset;
      const textVal = endText.data ?? endText.textContent ?? '';
      if (offset > 0 && offset < textVal.length && typeof endText.splitText === 'function') {
        endText.splitText(offset);
        range.setEnd(endText, offset);
      }
    }

    const ancestor = range.commonAncestorContainer || root;
    const textNodes: Text[] = [];
    const structuralParents = new Set(['TABLE', 'TBODY', 'THEAD', 'TFOOT', 'TR', 'UL', 'OL']);

    const collectText = (node: Node) => {
      if (node.nodeType === 3) {
        const t = node as Text;
        const val = t.data ?? t.textContent ?? '';
        if (val.length === 0) return;
        const parentEl = t.parentElement;
        if (parentEl?.closest?.('[contenteditable="false"]')) return;
        if (val.trim() === '' && parentEl && structuralParents.has(parentEl.tagName)) return;
        if (typeof (range as any).intersectsNode === 'function') {
          try {
            if ((range as any).intersectsNode(t)) textNodes.push(t);
          } catch {
            textNodes.push(t);
          }
        } else if (typeof (range as any).comparePoint === 'function') {
          try {
            const endPos = (range as any).comparePoint(t, val.length);
            const startPos = (range as any).comparePoint(t, 0);
            if (endPos > -1 && startPos < 1) textNodes.push(t);
          } catch {
            textNodes.push(t);
          }
        } else {
          textNodes.push(t);
        }
        return;
      }
      const children = Array.from(node.childNodes || []);
      for (const ch of children) {
        collectText(ch);
      }
    };

    collectText(ancestor);

    if (textNodes.length === 0) return false;

    const ownerDoc = root.ownerDocument || document;
    let firstApplied: Node | null = null;
    let lastApplied: Node | null = null;

    for (const txt of textNodes) {
      const parent = txt.parentElement;
      if (parent && parent.tagName === 'SPAN' && parent.childNodes.length === 1 && !parent.hasAttribute('data-block')) {
        (parent.style as any)[cssProp] = cssValue;
        if (typeof (parent.style as any).setProperty === 'function') {
          if (cssProp === 'fontFamily') (parent.style as any).setProperty('font-family', cssValue, 'important');
          else if (cssProp === 'fontSize') (parent.style as any).setProperty('font-size', cssValue, 'important');
          else if (cssProp === 'color') (parent.style as any).setProperty('color', cssValue, 'important');
        }
        if (!firstApplied) firstApplied = txt;
        lastApplied = txt;
      } else if (txt.parentNode) {
        if (parent && parent.tagName === 'FONT') {
          if (cssProp === 'fontFamily') parent.removeAttribute('face');
          if (cssProp === 'fontSize') parent.removeAttribute('size');
          if (cssProp === 'color') parent.removeAttribute('color');
        }
        const span = ownerDoc.createElement('span');
        (span.style as any)[cssProp] = cssValue;
        if (typeof (span.style as any).setProperty === 'function') {
          if (cssProp === 'fontFamily') (span.style as any).setProperty('font-family', cssValue, 'important');
          else if (cssProp === 'fontSize') (span.style as any).setProperty('font-size', cssValue, 'important');
          else if (cssProp === 'color') (span.style as any).setProperty('color', cssValue, 'important');
        }
        txt.parentNode.insertBefore(span, txt);
        span.appendChild(txt);
        if (!firstApplied) firstApplied = txt;
        lastApplied = txt;
      }
    }

    if (firstApplied && lastApplied) {
      range.setStart(firstApplied, 0);
      const lastLen = (lastApplied.textContent || '').length;
      range.setEnd(lastApplied, lastLen);
    }

    return !!firstApplied;
  } catch {
    return false;
  }
}

/**
 * Ensures table columns always sum strictly to 100.00% width across all rows,
 * eliminating dead space, random shrinking/expansion, and keeping the selection box
 * and column headers perfectly synchronized with the table width.
 */
export function normalizeTableColumnWidths(table: HTMLElement): boolean {
  if (!table || table.tagName !== 'TABLE') return false;

  const tableEl = table as HTMLTableElement;
  tableEl.style.tableLayout = 'fixed';
  tableEl.style.boxSizing = 'border-box';
  if (!tableEl.style.width) {
    tableEl.style.width = '100%';
  }

  const rows = tableEl.rows && tableEl.rows.length > 0
    ? Array.from(tableEl.rows)
    : (Array.from(tableEl.querySelectorAll('tr')) as HTMLTableRowElement[]);
  if (rows.length === 0) return false;

  const firstRowCells = rows[0].cells && rows[0].cells.length > 0
    ? Array.from(rows[0].cells)
    : (Array.from(rows[0].querySelectorAll('td, th')) as HTMLTableCellElement[]);
  const numCols = firstRowCells.length;
  if (numCols === 0) return false;

  // Extract current widths (from explicit percentage styles or computed width)
  const existingWidths: number[] = [];
  let allZeroOrUndefined = true;

  firstRowCells.forEach((c) => {
    const styleW = (c as HTMLElement).style.width || '';
    if (styleW.includes('%')) {
      const val = parseFloat(styleW);
      if (!isNaN(val) && val > 0) {
        existingWidths.push(val);
        allZeroOrUndefined = false;
        return;
      }
    }
    const pxVal = parseFloat(styleW) || (typeof c.getBoundingClientRect === 'function' ? c.getBoundingClientRect()?.width : 0) || (c as HTMLElement).offsetWidth || 0;
    if (pxVal > 0) {
      existingWidths.push(pxVal);
      allZeroOrUndefined = false;
    } else {
      existingWidths.push(0);
    }
  });

  const sum = existingWidths.reduce((a, b) => a + b, 0);
  let targetPercentages: number[] = [];

  if (allZeroOrUndefined || sum <= 0) {
    const equalPct = 100 / numCols;
    targetPercentages = Array(numCols).fill(equalPct);
  } else {
    targetPercentages = existingWidths.map((w) => (w / sum) * 100);
  }

  // Adjust last column to ensure sum is strictly 100.00% after rounding
  const roundedPercentages = targetPercentages.map((p) => parseFloat(p.toFixed(2)));
  const sumExceptLast = roundedPercentages.slice(0, -1).reduce((a, b) => a + b, 0);
  roundedPercentages[numCols - 1] = parseFloat((100 - sumExceptLast).toFixed(2));

  // Apply to all rows uniformly
  let modified = false;
  rows.forEach((r) => {
    const cells = r.cells && r.cells.length > 0
      ? Array.from(r.cells)
      : (Array.from(r.querySelectorAll('td, th')) as HTMLTableCellElement[]);
    if (cells.length === numCols) {
      cells.forEach((c, idx) => {
        const expectedW = `${roundedPercentages[idx].toFixed(2)}%`;
        if ((c as HTMLElement).style.width !== expectedW) {
          (c as HTMLElement).style.width = expectedW;
          (c as HTMLElement).style.boxSizing = 'border-box';
          modified = true;
        }
      });
    }
  });

  return modified;
}

/**
 * Automatically separates any <table> elements that are nested inside text blocks, headings, or general containers
 * so that headings (e.g. "INVOICE") and tables are always distinct, independently selectable sibling blocks.
 */
export function separateEmbeddedTables(root: HTMLElement): boolean {
  let modified = false;
  if (!root) return modified;

  // Clean up any orphaned {{#lines}} or {{/lines}} empty tags from visual canvas DOM
  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (doc && typeof doc.createTreeWalker === 'function' && typeof NodeFilter !== 'undefined') {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodesToRemove: Text[] = [];
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const txt = node.nodeValue || '';
      if (txt.includes('{{#lines}}') || txt.includes('{{/lines}}') || txt.includes('{{#items}}') || txt.includes('{{/items}}')) {
        const cleaned = txt.replace(/\{\{#(?:lines|items)\}\}/g, '').replace(/\{\{\/(?:lines|items)\}\}/g, '').trim();
        if (!cleaned) {
          textNodesToRemove.push(node);
        } else {
          node.nodeValue = cleaned;
          modified = true;
        }
      }
    }
    textNodesToRemove.forEach((tn) => {
      const parent = tn.parentElement;
      tn.remove();
      if (parent && (parent.tagName === 'P' || parent.tagName === 'SPAN') && !parent.textContent?.trim() && parent !== root) {
        parent.remove();
      }
      modified = true;
    });
  }

  // Sanitize [data-block="image-text"] blocks to prevent column collision & overlap
  const imgTextBlocks = Array.from(root.querySelectorAll('[data-block="image-text"]')) as HTMLElement[];
  for (const block of imgTextBlocks) {
    // Remove empty/stray font spans directly inside image-text
    Array.from(block.children).forEach((child) => {
      if (child.tagName === 'SPAN' && !child.textContent?.trim() && child.children.length === 0) {
        child.remove();
        modified = true;
      }
    });

    const divs = Array.from(block.querySelectorAll(':scope > div')) as HTMLElement[];
    if (divs.length >= 2) {
      const imgDiv = divs.find((d) => d.querySelector('img, [data-image-uploader]')) || divs[0];
      const textDiv = divs.find((d) => d !== imgDiv) || divs[1];

      if (imgDiv) {
        imgDiv.setAttribute('data-image-col', 'true');
        imgDiv.style.flex = '0 0 54px';
        imgDiv.style.width = '54px';
        imgDiv.style.maxWidth = '54px';
        imgDiv.style.minWidth = '0px';
        imgDiv.style.height = '54px';
        imgDiv.style.maxHeight = '54px';
        imgDiv.style.minHeight = '0px';
        imgDiv.style.boxSizing = 'border-box';
        imgDiv.style.overflow = 'hidden';

        const img = imgDiv.querySelector('img') as HTMLImageElement | null;
        if (img) {
          img.style.maxWidth = '54px';
          img.style.maxHeight = '54px';
          img.style.width = 'auto';
          img.style.height = 'auto';
          img.style.objectFit = 'contain';
          img.style.margin = '0';
          img.style.float = 'none';
          img.style.display = 'block';
        }
      }

      if (textDiv) {
        textDiv.setAttribute('data-text-col', 'true');
        textDiv.style.flex = '1 1 0%';
        textDiv.style.minWidth = '0px';
        textDiv.style.width = 'auto';
        textDiv.style.maxWidth = 'calc(100% - 64px)';
        textDiv.style.boxSizing = 'border-box';
        textDiv.style.wordBreak = 'break-word';
        textDiv.style.overflowWrap = 'break-word';
        textDiv.style.overflow = 'hidden';

        Array.from(textDiv.querySelectorAll('*')).forEach((child) => {
          const el = child as HTMLElement;
          if (el.style) {
            el.style.wordBreak = 'break-word';
            el.style.overflowWrap = 'break-word';
            el.style.whiteSpace = 'normal';
            el.style.maxWidth = '100%';
          }
        });
      }
    }
  }

  const tables = Array.from(root.querySelectorAll('table'));

  for (const table of tables) {
    if (!root.contains(table)) continue;

    // Normalize any fixed desktop pixel widths to 100% so tables never overflow pages
    if (table.style.width && /^\d+px$/i.test(table.style.width.trim())) {
      table.style.width = '100%';
      table.style.maxWidth = '100%';
      table.style.tableLayout = 'fixed';
      modified = true;
    }

    // Ensure cell overflow containment
    Array.from(table.querySelectorAll('td, th')).forEach((cell) => {
      const el = cell as HTMLElement;
      el.style.overflow = 'hidden';
      el.style.wordBreak = 'break-word';
      el.style.overflowWrap = 'break-word';
      el.style.boxSizing = 'border-box';
    });

    // 1. Un-nest any table that is accidentally trapped inside another table cell (td, th)
    const cellParent = table.closest('td, th');
    if (cellParent && !table.getAttribute('data-line-items')) {
      const outerTable = cellParent.closest('table');
      if (outerTable && outerTable !== table && root.contains(outerTable)) {
        table.remove();
        outerTable.after(table);
        table.setAttribute('data-block', 'table');
        table.style.tableLayout = 'fixed';
        table.style.width = table.style.width || '100%';
        normalizeTableColumnWidths(table);
        modified = true;
        continue;
      }
    }

    // Skip if table is inside line-items component
    if (table.closest('[data-block="line-items"]') || table.getAttribute('data-line-items') === 'true') continue;

    // Check ancestors between table and root
    let parent = table.parentElement;
    while (parent && parent !== root) {
      // If inside a column of a multi-column flex row, stop at that column
      const isCol = parent.getAttribute('data-block') === 'columns' || parent.getAttribute('data-col') === 'true';

      // Check if parent has non-table siblings or content (e.g. "INVOICE" heading, title text, logo)
      const clone = parent.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('table').forEach((t) => t.remove());
      const hasOtherContent = !!clone.textContent?.trim() || clone.querySelectorAll('img, button, input, svg').length > 0;

      if (hasOtherContent) {
        // parent contains table AND other content (e.g. "INVOICE" heading or text).
        // Move table out of parent to be an immediate sibling right after parent!
        parent.after(table);
        table.setAttribute('data-block', 'table');
        table.style.tableLayout = 'fixed';

        table.style.width = table.style.width || '100%';
        table.style.display = 'table';
        normalizeTableColumnWidths(table);

        // Ensure parent is marked as an independent text block
        if (!parent.hasAttribute('data-block')) {
          const headingTag = parent.querySelector('h1, h2, h3, h4, h5, h6')?.tagName.toLowerCase();
          parent.setAttribute('data-block', headingTag || 'text');
        }
        modified = true;
        break;
      } else if (parent.children.length === 1 && parent.firstElementChild === table && parent.parentElement && parent.parentElement !== root && !isCol) {
        // Redundant empty wrapper around table - unwrap it
        const grandParent = parent.parentElement;
        parent.replaceWith(table);
        table.setAttribute('data-block', 'table');
        table.style.tableLayout = 'fixed';

        table.style.width = table.style.width || '100%';
        table.style.display = 'table';
        normalizeTableColumnWidths(table);
        modified = true;
        parent = grandParent;
        continue;
      }

      if (isCol) break;
      parent = parent.parentElement;
    }

    if (!table.hasAttribute('data-block')) {
      table.setAttribute('data-block', 'table');
      table.style.tableLayout = 'fixed';
      table.style.width = table.style.width || '100%';
      normalizeTableColumnWidths(table);
    }
  }

  return modified;
}

const INLINE_PASTE_TAGS = new Set([
  'STRONG', 'B', 'EM', 'I', 'U', 'S', 'STRIKE', 'SPAN', 'A', 'CODE',
  'SMALL', 'SUB', 'SUP', 'FONT', 'MARK', 'BR', 'LABEL', 'BIG', 'ABBR',
  'CITE', 'Q', 'TIME', 'VAR', 'SAMP', 'KBD',
]);

const BLOCK_PASTE_TAGS = new Set([
  'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI',
  'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER',
  'ASIDE', 'NAV', 'MAIN', 'TABLE', 'HR', 'FIGURE', 'FIGCAPTION', 'ADDRESS',
]);

const STRUCTURAL_PASTE_BLOCKS = new Set([
  'line-items', 'columns', 'totals', 'table', 'spacer', 'button',
  'image-text', 'image', 'image-placeholder', 'divider', 'signature',
]);

export interface ClipboardHtmlAnalysis {
  hasTable: boolean;
  hasStructuralBlock: boolean;
  isInlineOnly: boolean;
  shouldSplitAsRootComponents: boolean;
}

/**
 * Classifies sanitized clipboard HTML body so inline snippets, bank details lines,
 * and rich paragraphs paste directly at the active cursor without escaping into root blocks.
 */
export function classifyClipboardHtml(
  body: HTMLElement,
  options: { isAtTop?: boolean; hasCursorInCanvas?: boolean } = {}
): ClipboardHtmlAnalysis {
  const hasTable = !!body.querySelector('table');

  const structuralBlockEls = Array.from(body.querySelectorAll('[data-block]'));
  const hasStructuralBlock =
    !!body.querySelector('[data-line-items="true"], [data-col="true"], hr, button') ||
    structuralBlockEls.some((el) => {
      const db = (el.getAttribute('data-block') || '').toLowerCase();
      if (STRUCTURAL_PASTE_BLOCKS.has(db)) return true;
      if (db === 'block') {
        return !!el.querySelector('table, [data-block]');
      }
      return false;
    });

  const allDescendants = Array.from(body.querySelectorAll('*'));
  const isInlineOnly =
    !hasStructuralBlock &&
    !hasTable &&
    allDescendants.every((el) => INLINE_PASTE_TAGS.has((el.tagName || '').toUpperCase()));

  const topBlockCount = Array.from(body.children || []).filter((el) =>
    BLOCK_PASTE_TAGS.has((el.tagName || '').toUpperCase())
  ).length;

  const hasMultiTopBlocks = topBlockCount > 1;
  const shouldSplitAsRootComponents =
    hasTable ||
    hasStructuralBlock ||
    (!isInlineOnly && hasMultiTopBlocks && !options.hasCursorInCanvas);

  return {
    hasTable,
    hasStructuralBlock,
    isInlineOnly,
    shouldSplitAsRootComponents,
  };
}

const LEAF_LINE_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE']);

/**
 * Finds the nearest editable leaf line element (<p>, <h1-h6>, <li>, or bare line <div>)
 * around a selection node, stopping before structural containers such as Bank Details cards,
 * flex columns, or totals panes so multi-line pastes remain cleanly inside the container.
 */
export function findCaretLeafLine(node: Node | null, root: HTMLElement | null): HTMLElement | null {
  if (!node || !root) return null;
  let curr: HTMLElement | null = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null;
  while (curr && curr !== root) {
    const tag = (curr.tagName || '').toUpperCase();
    if (LEAF_LINE_TAGS.has(tag)) {
      return curr;
    }
    if (tag === 'DIV') {
      const hasBlockChildren = !!curr.querySelector?.('p, div, h1, h2, h3, h4, h5, h6, ul, ol, table, blockquote');
      const styleStr = ((curr.getAttribute?.('style') || '') + '').toLowerCase();
      const parentStyleStr = ((curr.parentElement?.getAttribute?.('style') || '') + '').toLowerCase();
      const parentDisplay = curr.parentElement?.style?.display || '';
      const ownDisplay = curr.style?.display || '';
      const parentIsFlex =
        parentDisplay === 'flex' ||
        parentDisplay === 'inline-flex' ||
        parentStyleStr.includes('display: flex') ||
        parentStyleStr.includes('display:flex');
      const ownDataBlock = curr.getAttribute?.('data-block');
      const cls = curr.getAttribute?.('class') || '';
      const isProtectedContainer =
        curr.hasAttribute?.('data-col') ||
        (!!ownDataBlock && ownDataBlock !== 'text') ||
        ownDisplay === 'flex' ||
        ownDisplay === 'inline-flex' ||
        styleStr.includes('display: flex') ||
        styleStr.includes('display:flex') ||
        styleStr.includes('background') ||
        styleStr.includes('border') ||
        parentIsFlex ||
        /\b(bank-details-box|bank-subgrid|bank-content-flex|left-pane|right-pane|company-text|footer-left-notes|footer-sign-box|grid-col|swipe-invoice-sheet)\b/.test(cls);
      if (!hasBlockChildren && !isProtectedContainer) {
        return curr;
      }
      return null;
    }
    curr = curr.parentElement;
  }
  return null;
}

export function isCaretAtLineBoundary(range: Range, lineEl: HTMLElement, boundary: 'start' | 'end'): boolean {
  try {
    if (typeof document === 'undefined' || typeof document.createRange !== 'function') return false;
    const testRange = document.createRange();
    testRange.selectNodeContents(lineEl);
    if (boundary === 'start') {
      testRange.setEnd(range.startContainer, range.startOffset);
    } else {
      testRange.setStart(range.endContainer, range.endOffset);
    }
    return testRange.toString().length === 0 && !testRange.cloneContents().querySelector('img, button, svg');
  } catch {
    return false;
  }
}

const MEDIA_PRESERVE_SELECTOR = 'img, [data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]';
const COLUMN_CONTAINER_SELECTOR = 'td, th, [data-col="true"], [data-block="columns"] > div, [data-block="image-text"] > div, .grid-col, .company-col, .customer-col, .invoice-meta-col, .left-pane, .right-pane';

/**
 * Resolves the outermost media element/wrapper surrounding a node (or the node itself if an image).
 */
export function findEnclosingMediaNode(node: Node | null): HTMLElement | null {
  if (!node) return null;
  const el = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null;
  if (!el) return null;
  if (el.tagName === 'IMG' && !el.closest?.('[data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]')) {
    return el;
  }
  return (el.closest?.('[data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]') as HTMLElement | null) || null;
}

/**
 * Finds whether an element lives inside a column or table cell (including flex-based grid columns).
 */
export function findEnclosingColumnContainer(el: HTMLElement | null, root?: HTMLElement | null): HTMLElement | null {
  if (!el || typeof el.closest !== 'function') return null;
  const explicitCol = el.closest(COLUMN_CONTAINER_SELECTOR) as HTMLElement | null;
  if (explicitCol && (!root || (root.contains(explicitCol) && explicitCol !== root))) {
    return explicitCol;
  }
  let curr: HTMLElement | null = el;
  while (curr && curr !== root) {
    const parent: HTMLElement | null = curr.parentElement;
    if (parent && parent !== root) {
      const styleAttr = ((parent.getAttribute?.('style') || '') + '').toLowerCase();
      const disp = parent.style?.display || '';
      const isFlexParent = disp === 'flex' || disp === 'inline-flex' || styleAttr.includes('display: flex') || styleAttr.includes('display:flex') || parent.getAttribute?.('data-layout') === 'row';
      if (isFlexParent && parent.children.length > 1) {
        return curr;
      }
    }
    curr = parent;
  }
  return null;
}

/**
 * Checks whether an element or container holds meaningful content (real text or non-placeholder elements).
 */
export function hasNonPlaceholderContent(container: HTMLElement | null): boolean {
  if (!container) return false;
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[data-block="image-placeholder"], [data-image-uploader="true"], [data-column-placeholder="true"]').forEach((el) => el.remove());
  const remainingText = (clone.textContent || '').replace(/\u00a0/g, ' ').trim();
  if (
    remainingText.length > 0 &&
    !/^Data\s*\d+,\d+$/i.test(remainingText) &&
    !/^Column(?:\s+\d+)?\s+Drop\s+Area$/i.test(remainingText)
  ) {
    return true;
  }
  return !!clone.querySelector('img, svg, table, button, input, iframe, a');
}

/**
 * Checks whether a table cell contains real content (text or non-placeholder media)
 * other than empty whitespace, "Data X,Y" stub labels, or image upload placeholders.
 * Prevents pastes and uploads inside one column from wiping sibling images or text.
 */
export function hasCellNonPlaceholderContent(cell: HTMLElement): boolean {
  return hasNonPlaceholderContent(cell);
}

/**
 * Ensures pasting next to or onto a selected image never deletes the image via deleteContents()
 * (even when the selection spans both text and media) and moves carets trapped inside media directly after it.
 */
export function normalizeRangeToPreserveImages(range: Range): Range {
  if (!range) return range;
  if (!range.collapsed) {
    let hasMedia = false;
    let selectedText = '';
    try {
      const frag = range.cloneContents();
      selectedText = (frag.textContent || '').replace(/\u00a0/g, ' ').trim();
      hasMedia = !!frag.querySelector?.(MEDIA_PRESERVE_SELECTOR);
    } catch {
      hasMedia = false;
    }

    if (hasMedia) {
      if (selectedText.length === 0 || typeof document === 'undefined' || typeof range.intersectsNode !== 'function') {
        range.collapse(false);
      } else {
        // Mixed text + media selection (e.g., double-clicked table cell or Ctrl+A):
        // Delete only non-media text nodes within the selection so existing images are preserved in-place.
        const ancestor = range.commonAncestorContainer;
        const rootNode = ancestor.nodeType === 1 ? ancestor : ancestor.parentNode;
        if (rootNode && typeof document.createTreeWalker === 'function') {
          const isInsideMedia = (n: Node | null): boolean => {
            if (!n) return false;
            const el = (n.nodeType === 1 ? n : n.parentElement) as HTMLElement | null;
            return !!(el && (el.tagName === 'IMG' || el.closest?.(MEDIA_PRESERVE_SELECTOR)));
          };

          const walker = document.createTreeWalker(rootNode, typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4);
          const matchingTextNodes: Text[] = [];
          let currNode: Node | null;
          while ((currNode = walker.nextNode())) {
            try {
              if (!isInsideMedia(currNode) && range.intersectsNode(currNode)) {
                matchingTextNodes.push(currNode as Text);
              }
            } catch {
              // Ignore cross-node errors
            }
          }

          let caretNode: Text | null = null;
          let caretOffset = 0;

          for (const tn of matchingTextNodes) {
            const val = tn.textContent || '';
            const startOff = tn === range.startContainer ? range.startOffset : 0;
            const endOff = tn === range.endContainer ? range.endOffset : val.length;
            const nextVal = val.slice(0, startOff) + val.slice(endOff);
            tn.textContent = nextVal;
            if (!caretNode && nextVal.length > 0 && tn.isConnected) {
              caretNode = tn;
              caretOffset = Math.min(startOff, nextVal.length);
            } else if (!caretNode && tn.isConnected) {
              caretNode = tn;
              caretOffset = 0;
            }
          }

          if (caretNode !== null && caretNode.isConnected) {
            range.setStart(caretNode, caretOffset);
            range.collapse(true);
          } else {
            const ancestorEl = rootNode as HTMLElement;
            const mediaNodes = Array.from(ancestorEl.querySelectorAll?.(MEDIA_PRESERVE_SELECTOR) || [])
              .filter((m) => range.intersectsNode(m as Node));
            const lastMedia = mediaNodes[mediaNodes.length - 1] as HTMLElement | undefined;
            const lastOuterMedia = lastMedia ? (findEnclosingMediaNode(lastMedia) || lastMedia) : null;
            if (lastOuterMedia && lastOuterMedia.parentNode) {
              range.setStartAfter(lastOuterMedia);
              range.collapse(true);
            } else {
              range.collapse(false);
            }
          }
        } else {
          range.collapse(false);
        }
      }
    }
  }

  const startNode = range.startContainer;
  const mediaWrapper = findEnclosingMediaNode(startNode);
  if (mediaWrapper && mediaWrapper.parentNode) {
    range.setStartAfter(mediaWrapper);
    range.collapse(true);
  }
  return range;
}

/**
 * Checks whether an element is an empty spacer paragraph (<p></p>, <p><br></p>, <p>&nbsp;</p>)
 * or an orphaned whitespace-only {{#lines}} {{/lines}} paragraph that produces unwanted gaps.
 */
export function isEmptySpacerParagraph(el: Element | null | undefined): boolean {
  if (!el || el.tagName !== 'P') return false;
  if (el.querySelector('img, svg, table, input, button, [data-block]')) return false;
  const rawText = (el.textContent || '').replace(/[\u00a0\s]+/g, '');
  if (!rawText) return true;
  return /^\{\{#(?:lines|items)\}\}\{\{\/(?:lines|items)\}\}$/i.test(rawText);
}

/**
 * Resolves the authoritative block element for vertical spacing adjustments, promoting
 * inner line-items tables/totals up to [data-block="line-items"] when wrapped.
 */
export function resolveSpacingTargetBlock(target: HTMLElement | null): HTMLElement | null {
  if (!target) return null;
  const outerLineItems = target.closest('[data-block="line-items"]') as HTMLElement | null;
  if (outerLineItems) return outerLineItems;
  return (
    (target.closest(
      '[data-block="image"], [data-block="columns"], [data-block="table"], [data-block="line-items"], [data-block="totals"], [data-block="spacer"], [data-block="button"], [data-block="text"], table'
    ) as HTMLElement | null) || target
  );
}

/**
 * Applies top/bottom vertical spacing consistently to a block element and its internal
 * line-items sub-blocks (table, card list, totals, and adjacent empty spacer paragraphs when zeroed).
 */
export function applyVerticalSpacingToBlock(
  blockEl: HTMLElement,
  topPx: number | null,
  botPx: number | null
): void {
  const isLineItems =
    blockEl.getAttribute('data-block') === 'line-items' ||
    blockEl.getAttribute('data-line-items') === 'true' ||
    !!blockEl.querySelector('[data-line-items="true"]');

  if (topPx !== null) {
    blockEl.style.marginTop = `${topPx}px`;
    if (isLineItems) blockEl.setAttribute('data-space-before', String(topPx));
  }
  if (botPx !== null) {
    blockEl.style.marginBottom = `${botPx}px`;
    if (isLineItems) blockEl.setAttribute('data-space-after', String(botPx));
  }

  if (isLineItems) {
    const innerTable = (
      blockEl.tagName === 'TABLE'
        ? blockEl
        : blockEl.querySelector('table[data-line-items="true"], table')
    ) as HTMLElement | null;
    const innerCards = blockEl.querySelector('[data-line-items-cards="true"]') as HTMLElement | null;
    const innerTotals = blockEl.querySelector('[data-block="totals"]') as HTMLElement | null;

    if (innerTable) {
      if (topPx !== null && blockEl !== innerTable) innerTable.style.marginTop = '0px';
      else if (topPx !== null) innerTable.style.marginTop = `${topPx}px`;
      if (botPx !== null) {
        innerTable.style.marginBottom = `${botPx}px`;
        innerTable.setAttribute('data-space-after', String(botPx));
      }
      if (topPx !== null) innerTable.setAttribute('data-space-before', String(topPx));
    }
    if (innerCards && botPx !== null) {
      innerCards.style.marginBottom = `${botPx}px`;
      innerCards.setAttribute('data-space-after', String(botPx));
    }
    if (innerTotals && botPx !== null) {
      innerTotals.style.marginTop = `${botPx}px`;
      innerTotals.style.marginBottom = `${botPx}px`;
    }
  }

  if (blockEl.getAttribute('data-block') === 'spacer' && topPx !== null && botPx !== null) {
    const spacerH = Math.max(2, Math.round((topPx + botPx) / 2));
    blockEl.style.height = `${spacerH}px`;
  }

  if (topPx === 0) {
    let prev = blockEl.previousElementSibling;
    while (prev && isEmptySpacerParagraph(prev)) {
      const toRemove = prev;
      prev = prev.previousElementSibling;
      toRemove.remove();
    }
  }
  if (botPx === 0) {
    let next = blockEl.nextElementSibling;
    while (next && isEmptySpacerParagraph(next)) {
      const toRemove = next;
      next = next.nextElementSibling;
      toRemove.remove();
    }
  }

  if (topPx !== null && topPx <= 4 && botPx !== null && botPx <= 4 && !isLineItems) {
    blockEl.querySelectorAll('p, h1, h2, h3, h4, h5, h6').forEach((c) => {
      if (c instanceof HTMLElement) {
        c.style.marginTop = '0px';
        c.style.marginBottom = `${botPx}px`;
      }
    });
  }
}

/**
 * Resolves the clicked image uploader placeholder itself rather than promoting
 * up to parent containers like [data-block="image-text"].
 */
export function resolveImagePlaceholderTarget(target: HTMLElement | null): HTMLElement | null {
  if (!target || typeof target.closest !== 'function') return null;
  return (
    (target.closest('[data-block="image-placeholder"]') as HTMLElement | null) ||
    (target.closest('[data-image-uploader="true"]') as HTMLElement | null)
  );
}

/**
 * Replaces only the placeholder element (or its inner uploader slot) in-place so sibling
 * text and content inside the same table column or image-text container are preserved.
 */
export function replaceImagePlaceholderNode(targetPlaceholder: HTMLElement, replacementNode: HTMLElement): boolean {
  if (!targetPlaceholder) return false;
  if (targetPlaceholder.getAttribute?.('data-block') === 'image-placeholder' && targetPlaceholder.parentNode) {
    targetPlaceholder.parentNode.replaceChild(replacementNode, targetPlaceholder);
    return true;
  }
  const uploader = (
    targetPlaceholder.hasAttribute?.('data-image-uploader')
      ? targetPlaceholder
      : targetPlaceholder.querySelector?.('[data-image-uploader="true"]') || targetPlaceholder
  ) as HTMLElement;
  if (uploader && uploader.parentNode) {
    uploader.parentNode.replaceChild(replacementNode, uploader);
    return true;
  }
  if (targetPlaceholder.parentNode) {
    targetPlaceholder.parentNode.replaceChild(replacementNode, targetPlaceholder);
    return true;
  }
  return false;
}

export const EDITOR_ZOOM_PRESETS = [75, 90, 100, 115, 125, 140, 150, 175] as const;

export interface EditorPaperLayout {
  zoomScale: number;
  paperWidthPx: number;
  paperMinHeightPx: number;
  stageWidthPx: number;
  stageMinHeightPx: number;
}

/**
 * Computes spacious editing canvas paper dimensions and zoom-scaled stage wrapper bounds
 * while keeping exported template HTML/CSS intact for A4/Letter PDF compilation.
 */
export function computeEditorPaperLayout(params: {
  basePaperWidthPx: number;
  basePaperMinHeightPx: number;
  orientation?: string;
  isThermalRoll: boolean;
  canvasWidthMode: 'expanded' | 'actual';
  containerWidthPx: number;
  zoomPercent: number;
  measuredPaperHeightPx?: number;
}): EditorPaperLayout {
  const zoomScale = Math.max(0.5, Math.min(2, (Number.isFinite(params.zoomPercent) ? params.zoomPercent : 100) / 100));
  const isExpanded = !params.isThermalRoll && params.canvasWidthMode === 'expanded';
  const maxExpandedWidthPx = params.orientation === 'LANDSCAPE' ? 1520 : 1280;

  let paperWidthPx = params.basePaperWidthPx;
  if (isExpanded) {
    const targetUnscaledWidth =
      params.containerWidthPx > 0
        ? Math.floor((params.containerWidthPx - 20) / zoomScale)
        : 1040;
    paperWidthPx = Math.max(params.basePaperWidthPx, Math.min(maxExpandedWidthPx, targetUnscaledWidth));
  }

  const rawHeight = Math.max(
    params.basePaperMinHeightPx,
    params.measuredPaperHeightPx && params.measuredPaperHeightPx > 0
      ? params.measuredPaperHeightPx
      : params.basePaperMinHeightPx
  );

  return {
    zoomScale,
    paperWidthPx,
    paperMinHeightPx: params.basePaperMinHeightPx,
    stageWidthPx: Math.round(paperWidthPx * zoomScale),
    stageMinHeightPx: Math.round(rawHeight * zoomScale),
  };
}

/**
 * Converts a viewport DOMRect relative to paperBounds into unscaled local CSS coordinates
 * inside [data-canvas-paper] when CSS transform scale is active.
 */
export function unscaleRectByZoom(
  elRect: { top: number; left: number; width: number; height: number },
  paperBounds: { top: number; left: number },
  zoomScale: number
): { top: number; left: number; width: number; height: number } {
  const z = zoomScale > 0 ? zoomScale : 1;
  return {
    top: (elRect.top - paperBounds.top) / z,
    left: (elRect.left - paperBounds.left) / z,
    width: elRect.width / z,
    height: elRect.height / z,
  };
}

export function RichDocumentEditor({
  initialHtml,
  initialCss,
  pageSize = 'A4',
  orientation = 'PORTRAIT',
  currentModule = 'invoices',
  mergeGroups,
  onChange,
  onSave,
  isSaving = false,
  templateName,
  onNameChange,
  onCancel,
  onPdfPreview,
  showAllComponentsSidebar = true,
  hideTopBar = false,
  token,
}: RichDocumentEditorProps) {
  const [htmlContent, setHtmlContent] = useState<string>(initialHtml || '');
  const [cssContent, setCssContent] = useState<string>(initialCss || '');
  const [documentPaddingPx, setDocumentPaddingPx] = useState<number>(() => {
    if (initialCss) {
      const matchDocMargin = initialCss.match(/--document-margin:\s*(\d+)px/);
      if (matchDocMargin) return parseInt(matchDocMargin[1], 10);
      const matchPageMargin = initialCss.match(/@page\s*\{[^}]*margin:\s*(\d+)px/);
      if (matchPageMargin) return parseInt(matchPageMargin[1], 10);
    }
    return (pageSize === 'THERMAL_80MM' || pageSize === 'THERMAL_58MM') ? 12 : 24;
  });

  // Safely scope template CSS so it strictly targets data-canvas-paper without polluting document.body
  const scopedCss = useMemo(() => {
    const cssWithFonts = cssContent.includes('fonts.googleapis.com')
      ? cssContent
      : `${GOOGLE_FONTS_IMPORT_RULE}\n${cssContent}`;
    const base = scopeCssToCanvas(cssWithFonts, '[data-canvas-paper]');
    const activeIndicators = `
[data-canvas-paper] [data-selected-button="true"] {
  outline: 2px solid #2563eb !important;
  outline-offset: 2px !important;
}
[data-canvas-paper] [data-selected-spacer="true"] {
  outline: 2px solid #2563eb !important;
  outline-offset: 1px !important;
  background-color: rgba(37, 99, 235, 0.05) !important;
}
[data-canvas-paper] [data-selected-block="true"] {
  outline: 2px dashed #3b82f6 !important;
  outline-offset: 3px !important;
}

/* Explicit, uniform canvas paper box model & padding on all sides */
[data-canvas-paper] {
  box-sizing: border-box !important;
  padding: ${documentPaddingPx}px !important;
}

/* In Wide editing mode, let sheet wrappers stretch smoothly across the expanded workspace without altering saved CSS */
[data-canvas-paper][data-expanded-canvas="true"] .swipe-invoice-sheet,
[data-canvas-paper][data-expanded-canvas="true"] [data-canvas-root] > .swipe-invoice-sheet {
  max-width: 100% !important;
  width: 100% !important;
}

/* Canvas editable root strictly fills width within paper padding boundaries */
[data-canvas-root] {
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  margin: 0 !important;
  padding: 0 !important;
}

/* Block-level horizontal alignment via data-block-align attribute */
[data-canvas-paper] [data-block-align="left"] {
  margin-left: 0px !important;
  margin-right: auto !important;
}
[data-canvas-paper] [data-block-align="center"] {
  margin-left: auto !important;
  margin-right: auto !important;
}
[data-canvas-paper] [data-block-align="right"] {
  margin-left: auto !important;
  margin-right: 0px !important;
}

/* Prevent top-margin of first child from stacking with page padding (creates excessive top margin) */
[data-canvas-root] > [data-block]:first-child,
[data-canvas-root] > *:first-child {
  margin-top: 0 !important;
}

/* Prevent bottom-margin of last child from stacking with page padding */
[data-canvas-root] > [data-block]:last-child,
[data-canvas-root] > *:last-child {
  margin-bottom: 0 !important;
}

/* Fluid Component Children: Ensure all inside components shrink along with parent component */
[data-canvas-paper] [data-block] {
  box-sizing: border-box !important;
  max-width: 100% !important;
}
[data-canvas-paper] [data-block] * {
  box-sizing: border-box;
}
[data-canvas-paper] [data-block="columns"],
[data-canvas-paper] [data-block="image-text"] {
  display: flex !important;
  max-width: 100% !important;
  width: 100% !important;
  box-sizing: border-box !important;
}
[data-canvas-paper] [data-block="columns"] > div,
[data-canvas-paper] [data-block="image-text"] > div {
  min-width: 0 !important;
  box-sizing: border-box !important;
}
[data-canvas-paper] [data-block="columns"] > div:not([style*="flex"]),
[data-canvas-paper] [data-block="image-text"] > div:not([style*="flex"]) {
  flex: 1 1 0%;
}
[data-canvas-paper] [data-block="columns"] > div:not([style*="max-width"]),
[data-canvas-paper] [data-block="image-text"] > div:not([style*="max-width"]) {
  max-width: 100%;
}
[data-canvas-paper] [data-block="totals"] {
  display: flex !important;
  justify-content: space-between !important;
  align-items: flex-start !important;
  width: 100% !important;
  box-sizing: border-box !important;
  gap: 16px !important;
}
[data-canvas-paper] [data-block="totals"] > div:first-child:not(:last-child) {
  flex: 1 1 0% !important;
  min-width: 0 !important;
  max-width: 50% !important;
  box-sizing: border-box !important;
}
[data-canvas-paper] [data-block="totals"] > div:last-child {
  box-sizing: border-box !important;
}
[data-canvas-paper] [data-block="image-placeholder"] {
  display: inline-block;
  width: 56px;
  height: 56px;
  min-width: 0;
  min-height: 0;
  max-width: 56px;
  max-height: 56px;
  aspect-ratio: 1 / 1;
  box-sizing: border-box;
}
[data-canvas-paper] [data-block] [data-image-uploader="true"],
[data-canvas-paper] [data-image-uploader="true"] {
  position: relative;
  width: 100%;
  height: 100%;
  aspect-ratio: 1 / 1;
  max-width: 100%;
  box-sizing: border-box;
}
[data-canvas-paper] [data-image-uploader="true"] .uploader-plus-circle:hover {
  transform: translate(-50%, -50%) scale(1.15) !important;
  background-color: #ffffff !important;
}
[data-canvas-paper] [data-block] img {
  max-width: 100% !important;
  height: auto !important;
  object-fit: contain !important;
}
[data-canvas-paper] [data-block] table,
[data-canvas-paper] table[data-block],
[data-canvas-paper] table {
  display: table !important;
  max-width: 100% !important;
  table-layout: fixed !important;
  box-sizing: border-box !important;
}
[data-canvas-paper] table td,
[data-canvas-paper] table th {
  box-sizing: border-box !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
  white-space: normal !important;
  overflow: hidden !important;
  vertical-align: top;
}
[data-canvas-paper] table td > *,
[data-canvas-paper] table th > *,
[data-canvas-paper] .grid-col > *,
[data-canvas-paper] [data-col="true"] > *,
[data-canvas-paper] [data-block="columns"] > div > * {
  min-width: 0 !important;
  max-width: 100% !important;
  box-sizing: border-box !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}
[data-canvas-paper] .company-col {
  flex: 0 0 35% !important;
  width: 35% !important;
  max-width: 35% !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
[data-canvas-paper] .customer-col {
  flex: 0 0 38% !important;
  width: 38% !important;
  max-width: 38% !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
[data-canvas-paper] .invoice-meta-col {
  flex: 0 0 27% !important;
  width: 27% !important;
  max-width: 27% !important;
  box-sizing: border-box !important;
  overflow: hidden !important;
}
[data-canvas-paper] .company-brand,
[data-canvas-paper] .company-brand,
[data-canvas-paper] [data-block="image-text"] {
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
[data-canvas-paper] [data-block="image-text"] > span:empty {
  display: none !important;
}
[data-canvas-paper] .company-logo-wrap,
[data-canvas-paper] [data-block="image-text"] > div[data-image-col="true"],
[data-canvas-paper] [data-block="image-text"] > div:first-of-type {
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
[data-canvas-paper] .company-logo-img,
[data-canvas-paper] .company-logo-wrap img,
[data-canvas-paper] [data-block="image-text"] img {
  max-width: 54px !important;
  max-height: 54px !important;
  width: auto !important;
  height: auto !important;
  object-fit: contain !important;
  margin: 0 !important;
  float: none !important;
  display: block !important;
}
[data-canvas-paper] .company-text,
[data-canvas-paper] [data-block="image-text"] > div[data-text-col="true"],
[data-canvas-paper] [data-block="image-text"] > div:last-of-type {
  flex: 1 1 0% !important;
  min-width: 0 !important;
  width: auto !important;
  max-width: calc(100% - 66px) !important;
  box-sizing: border-box !important;
  word-break: break-word !important;
  overflow-wrap: break-word !important;
  overflow: hidden !important;
}
[data-canvas-paper] [data-block="totals"],
[data-canvas-paper] .totals-bank-grid {
  margin-top: 16px;
  box-sizing: border-box !important;
}
[data-canvas-paper] .company-name,
[data-canvas-paper] .company-address,
[data-canvas-paper] .company-contact,
[data-canvas-paper] .customer-name,
[data-canvas-paper] .customer-address,
[data-canvas-paper] .customer-phone {
  word-break: break-word !important;
  overflow-wrap: break-word !important;
  box-sizing: border-box !important;
}
[data-canvas-paper] table td img,
[data-canvas-paper] table th img {
  max-width: 100% !important;
  max-height: 100% !important;
  height: auto !important;
  object-fit: contain !important;
  display: block;
  box-sizing: border-box !important;
}
[data-canvas-paper] td [data-block="columns"],
[data-canvas-paper] th [data-block="columns"],
[data-canvas-paper] td [data-col="true"],
[data-canvas-paper] th [data-col="true"] {
  display: block !important;
  width: 100% !important;
  max-width: 100% !important;
  flex: none !important;
  border: none !important;
  background: transparent !important;
  padding: 0 !important;
  margin: 0 !important;
  box-shadow: none !important;
}
[data-canvas-paper] [data-block] table:not([style*="width"]),
[data-canvas-paper] table[data-block]:not([style*="width"]) {
  width: 100%;
}
[data-canvas-paper] [data-block] td,
[data-canvas-paper] [data-block] th {
  word-break: break-word !important;
  overflow-wrap: break-word !important;
}
[data-canvas-paper] [data-block] h1,
[data-canvas-paper] [data-block] h2,
[data-canvas-paper] [data-block] h3,
[data-canvas-paper] [data-block] h4,
[data-canvas-paper] [data-block] h5,
[data-canvas-paper] [data-block] h6,
[data-canvas-paper] [data-block] p,
[data-canvas-paper] [data-block] div {
  word-break: break-word;
  overflow-wrap: break-word;
}
[data-canvas-paper] [data-image-uploader="true"]:hover {
  border-color: #2563eb !important;
  background-color: #eff6ff !important;
}
[data-canvas-paper] [data-image-uploader="true"]:hover .uploader-plus-circle {
  background-color: #dbeafe !important;
  transform: translate(-50%, -50%) scale(1.08) !important;
}
@media print {
  [data-block="image-placeholder"], [data-image-uploader="true"] {
    display: none !important;
  }
}
`;
    return `${base}\n${activeIndicators}`;
  }, [cssContent, documentPaddingPx]);

  const [viewMode, setViewMode] = useState<'visual' | 'code' | 'split'>('visual');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [canvasWidthMode, setCanvasWidthMode] = useState<'expanded' | 'actual'>('actual');
  const [zoomDropdownOpen, setZoomDropdownOpen] = useState(false);
  const [canvasContainerWidth, setCanvasContainerWidth] = useState<number>(0);
  const [paperMeasuredHeight, setPaperMeasuredHeight] = useState<number>(0);
  const canvasScrollRef = useRef<HTMLDivElement | null>(null);
  const zoomScaleRef = useRef<number>(1.0);
  const paperWidthRef = useRef<number>(794);

  // Active Formatting States
  const [currentFont, setCurrentFont] = useState('Segoe UI');
  const [currentFontSize, setCurrentFontSize] = useState('12 pt');
  const [fontSizeInput, setFontSizeInput] = useState('12');

  useEffect(() => {
    const pt = parseFontSizePt(currentFontSize);
    if (pt !== null) {
      setFontSizeInput(String(pt));
    }
  }, [currentFontSize]);
  const [currentBlock, setCurrentBlock] = useState('Paragraph');
  const [currentAlign, setCurrentAlign] = useState<'left' | 'center' | 'right' | 'justify'>('left');
  const [textColor, setTextColor] = useState('#1e293b');
  const [highlightColor, setHighlightColor] = useState('#fef08a');

  // Popover Toggles
  const [fontDropdownOpen, setFontDropdownOpen] = useState(false);
  const [fontSearchQuery, setFontSearchQuery] = useState('');
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [highlightPickerOpen, setHighlightPickerOpen] = useState(false);
  const [blockDropdownOpen, setBlockDropdownOpen] = useState(false);
  const [alignDropdownOpen, setAlignDropdownOpen] = useState(false);
  const [marginDropdownOpen, setMarginDropdownOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);

  // Property Modals
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableModalMode, setTableModalMode] = useState<'insert' | 'edit'>('insert');
  const [hoveredColIndex, setHoveredColIndex] = useState<number | null>(null);
  const [hoveredTableEl, setHoveredTableEl] = useState<HTMLTableElement | null>(null);
  const [tableOverlayRect, setTableOverlayRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const [hoveredRowIndex, setHoveredRowIndex] = useState<number | null>(null);
  const [tableCols, setTableCols] = useState<number | ''>(3);
  const [tableRows, setTableRows] = useState<number | ''>(3);
  const [tableWidthValue, setTableWidthValue] = useState<number | ''>(100);
  const [tableWidthUnit, setTableWidthUnit] = useState<'Percentage' | 'Pixels'>('Percentage');
  const [tableAlign, setTableAlign] = useState<'Left' | 'Center' | 'Right'>('Center');
  const [tableHeaderMode, setTableHeaderMode] = useState<'none' | 'top' | 'left' | 'both'>('top');
  const [tableHeaderBgColor, setTableHeaderBgColor] = useState('#f1f5f9');
  const [tableRowBgColor, setTableRowBgColor] = useState('#ffffff');
  const [tableAltRowBgColor, setTableAltRowBgColor] = useState('#f8fafc');
  const [tableApplyAltRows, setTableApplyAltRows] = useState(false);
  const [tableShowHorizontalBorder, setTableShowHorizontalBorder] = useState(true);
  const [tableShowVerticalBorder, setTableShowVerticalBorder] = useState(true);
  const [tableBorderColor, setTableBorderColor] = useState('#cbd5e1');
  const [tableIncludeHeader, setTableIncludeHeader] = useState(true);
  const [tableHeaders, setTableHeaders] = useState(['Item Description', 'HSN/SAC', 'Qty', 'Total (₹)']);
  const [tableWidth, setTableWidth] = useState('100%');
  const [tableBorderStyle, setTableBorderStyle] = useState<'modern' | 'striped' | 'minimal' | 'grid' | 'borderless'>('modern');
  const [tablePadding, setTablePadding] = useState<'compact' | 'standard' | 'spacious'>('standard');
  const [tableHeaderBg, setTableHeaderBg] = useState('#f1f5f9');
  const [tableHeaderColor, setTableHeaderColor] = useState('#0f172a');
  const [activeResizingColIndex, setActiveResizingColIndex] = useState<number | null>(null);
  const [activeResizingRowIndex, setActiveResizingRowIndex] = useState<number | null>(null);
  const [tableRowHeight, setTableRowHeight] = useState<number | ''>(40);

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageModalMode, setImageModalMode] = useState<'insert' | 'edit'>('insert');
  const editingImageElRef = useRef<HTMLImageElement | null>(null);
  const pendingImageDropRef = useRef<{ targetEl: HTMLElement | null; position: 'before' | 'after' | 'left' | 'right' | 'append' | 'inside' } | null>(null);
  const [imagePlacementMode, setImagePlacementMode] = useState<'standard' | 'full'>('standard');
  const [imageBorderSize, setImageBorderSize] = useState<'none' | '1px' | '2px' | '3px' | '4px' | '6px'>('none');
  const [imageBorderColor, setImageBorderColor] = useState('#cbd5e1');
  const [imageBorderStyle, setImageBorderStyle] = useState<'solid' | 'dashed' | 'dotted'>('solid');
  const [imageOpacity, setImageOpacity] = useState<number>(100);
  const [imageCrop, setImageCrop] = useState<'original' | 'square' | '4:3' | '16:9' | 'circle' | 'custom'>('original');
  const [imageUrl, setImageUrl] = useState('');
  const [originalImageUrl, setOriginalImageUrl] = useState('');
  const [originalNaturalDims, setOriginalNaturalDims] = useState<{ width: number; height: number } | null>(null);
  const [imageAlt, setImageAlt] = useState('Tax Invoice Asset');
  const [imageWidth, setImageWidth] = useState('240px');
  const [imageWidthVal, setImageWidthVal] = useState<number>(240);
  const [imageWidthUnit, setImageWidthUnit] = useState<'px' | '%'>('px');
  const [imageCustomWidth, setImageCustomWidth] = useState('');
  const [imageHeight, setImageHeight] = useState('auto');
  const [imageHeightVal, setImageHeightVal] = useState<number | 'auto'>('auto');
  const [imageLockAspectRatio, setImageLockAspectRatio] = useState(true);
  const [imageAlignment, setImageAlignment] = useState<'left' | 'center' | 'right'>('center');
  const [imageVerticalAlignment, setImageVerticalAlignment] = useState<'top' | 'middle' | 'bottom'>('top');
  const [imageDisplay, setImageDisplay] = useState<'block' | 'inline'>('block');
  const [imageRadius, setImageRadius] = useState<'none' | 'rounded' | 'circle' | 'card'>('none');
  const [imageBorder, setImageBorder] = useState<'none' | 'thin' | 'shadow'>('none');
  const [isCroppingManual, setIsCroppingManual] = useState(false);
  const [cropBox, setCropBox] = useState<{ x: number; y: number; width: number; height: number }>({ x: 0, y: 0, width: 100, height: 100 });
  const cropWrapperRef = useRef<HTMLDivElement | null>(null);
  const cropImageRef = useRef<HTMLImageElement | null>(null);
  const cropDragModeRef = useRef<'move' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 's' | 'e' | 'w' | null>(null);
  const cropDragStartRef = useRef<{ clientX: number; clientY: number; startBox: { x: number; y: number; width: number; height: number }; wrapperRect: DOMRect } | null>(null);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkTargetBlank, setLinkTargetBlank] = useState(true);
  const [linkStyle, setLinkStyle] = useState<'underline' | 'button' | 'muted'>('underline');

  // Table Customization & Selection State
  const [activeTableEl, setActiveTableEl] = useState<HTMLTableElement | null>(null);
  const [activeTableCellEl, setActiveTableCellEl] = useState<HTMLTableCellElement | null>(null);
  const activeTableCellRef = useRef<HTMLTableCellElement | null>(null);

  // Image Selection, Drag-to-Resize Handles ("Dots to Expand"), & Overlay
  const [selectedImageEl, setSelectedImageEl] = useState<HTMLImageElement | null>(null);
  const [imageOverlayRect, setImageOverlayRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);

  // Button Customization & Selection State
  const [buttonModalOpen, setButtonModalOpen] = useState(false);
  const [buttonModalMode, setButtonModalMode] = useState<'insert' | 'edit'>('insert');
  const [activeButtonEl, setActiveButtonEl] = useState<HTMLElement | null>(null);
  const [buttonLabel, setButtonLabel] = useState('Pay Invoice / View Online →');
  const [buttonUrl, setButtonUrl] = useState('https://example.com');
  const [buttonBgColor, setButtonBgColor] = useState('#2563eb');
  const [buttonTextColor, setButtonTextColor] = useState('#ffffff');
  const [buttonRadius, setButtonRadius] = useState<'square' | 'rounded' | 'pill'>('rounded');
  const [buttonAlign, setButtonAlign] = useState<'left' | 'center' | 'right'>('center');
  const [buttonSize, setButtonSize] = useState<'small' | 'medium' | 'large' | 'xlarge'>('medium');
  const [buttonFullWidth, setButtonFullWidth] = useState<boolean>(false);
  const [buttonVariant, setButtonVariant] = useState<'solid' | 'outline' | 'soft'>('solid');
  const [buttonOpenNewTab, setButtonOpenNewTab] = useState<boolean>(true);
  const pendingButtonDropRef = useRef<any>(null);

  // Line Items Customizer State
  const [lineItemsModalOpen, setLineItemsModalOpen] = useState(false);
  const [lineItemsDisplayMode, setLineItemsDisplayMode] = useState<'table' | 'without-table'>('table');
  const [lineItemsGstMode, setLineItemsGstMode] = useState<'with-gst' | 'without-gst'>('with-gst');
  const [lineItemsTotalsFormat, setLineItemsTotalsFormat] = useState<'standard-discount' | 'gst-breakdown'>('standard-discount');
  const [lineItemsColumns, setLineItemsColumns] = useState<LineItemColumnConfig[]>(DEFAULT_LINE_ITEM_COLUMNS);
  const [lineItemsColumnsCollapsed, setLineItemsColumnsCollapsed] = useState(true);
  const [lineItemsShowDescription, setLineItemsShowDescription] = useState(true);
  const [lineItemsIncludeUom, setLineItemsIncludeUom] = useState(true);
  const [lineItemsHeaderTheme, setLineItemsHeaderTheme] = useState<LineItemsHeaderThemeId>('slate');
  const [lineItemsHeaderBgColor, setLineItemsHeaderBgColor] = useState<string>('#f1f5f9');
  const [lineItemsHeaderTextColor, setLineItemsHeaderTextColor] = useState<string>('#0f172a');
  const [lineItemsZebra, setLineItemsZebra] = useState(true);
  const [lineItemsDensity, setLineItemsDensity] = useState<'compact' | 'normal' | 'relaxed'>('normal');
  const [lineItemsBorderStyle, setLineItemsBorderStyle] = useState<LineItemsBorderPreset>('grid');
  const [lineItemsShowOuterBorder, setLineItemsShowOuterBorder] = useState(true);
  const [lineItemsShowHorizontalLines, setLineItemsShowHorizontalLines] = useState(true);
  const [lineItemsShowVerticalLines, setLineItemsShowVerticalLines] = useState(true);
  const [lineItemsShowHeaderBottomBorder, setLineItemsShowHeaderBottomBorder] = useState(true);
  const [lineItemsBorderColor, setLineItemsBorderColor] = useState('#e2e8f0');
  const [lineItemsRowBgColor, setLineItemsRowBgColor] = useState('#ffffff');
  const [lineItemsAltRowBgColor, setLineItemsAltRowBgColor] = useState('#f1f5f9');
  const [lineItemsIncludeFillerRow, setLineItemsIncludeFillerRow] = useState(false);
  const [lineItemsFillerHeight, setLineItemsFillerHeight] = useState<number>(40);
  const [lineItemsSpaceBefore, setLineItemsSpaceBefore] = useState<number>(0);
  const [lineItemsSpaceAfter, setLineItemsSpaceAfter] = useState<number>(0);
  const [lineItemsIncludeTotals, setLineItemsIncludeTotals] = useState(true);
  const [lineItemsIncludeWords, setLineItemsIncludeWords] = useState(true);
  const [lineItemsIncludeBank, setLineItemsIncludeBank] = useState(false);
  const [lineItemsTotalsTopGap, setLineItemsTotalsTopGap] = useState<number>(16);
  const [lineItemsActivePreset, setLineItemsActivePreset] = useState<'gst' | 'simple' | 'detailed' | 'service' | 'non-gst' | 'without-table' | 'custom'>('gst');
  const editingLineItemTableElRef = useRef<HTMLElement | null>(null);
  const pendingLineItemDropRef = useRef<any>(null);

  const applyLineItemsBorderPreset = (preset: Exclude<LineItemsBorderPreset, 'custom'>) => {
    const cfg = LINE_ITEMS_BORDER_PRESETS[preset];
    setLineItemsBorderStyle(preset);
    setLineItemsShowOuterBorder(cfg.showOuterBorder);
    setLineItemsShowHorizontalLines(cfg.showHorizontalLines);
    setLineItemsShowVerticalLines(cfg.showVerticalLines);
    setLineItemsShowHeaderBottomBorder(cfg.showHeaderBottomBorder);
  };

  const handleToggleLineItemsBorderFlag = (
    flag: 'outer' | 'horizontal' | 'vertical' | 'headerBottom',
    checked: boolean
  ) => {
    const nextFlags = {
      showOuterBorder: flag === 'outer' ? checked : lineItemsShowOuterBorder,
      showHorizontalLines: flag === 'horizontal' ? checked : lineItemsShowHorizontalLines,
      showVerticalLines: flag === 'vertical' ? checked : lineItemsShowVerticalLines,
      showHeaderBottomBorder: flag === 'headerBottom' ? checked : lineItemsShowHeaderBottomBorder,
    };
    setLineItemsShowOuterBorder(nextFlags.showOuterBorder);
    setLineItemsShowHorizontalLines(nextFlags.showHorizontalLines);
    setLineItemsShowVerticalLines(nextFlags.showVerticalLines);
    setLineItemsShowHeaderBottomBorder(nextFlags.showHeaderBottomBorder);
    setLineItemsBorderStyle(resolveBorderPresetFromFlags(nextFlags));
  };

  const applySwipeTableFormattingShortcut = () => {
    setLineItemsHeaderTheme('classic');
    setLineItemsHeaderBgColor(LINE_ITEMS_THEME_STYLES.classic.bg);
    setLineItemsHeaderTextColor(LINE_ITEMS_THEME_STYLES.classic.color);
    applyLineItemsBorderPreset('vertical');
    setLineItemsBorderColor('#334155');
    setLineItemsRowBgColor('#ffffff');
    setLineItemsZebra(true);
    setLineItemsAltRowBgColor('#f1f5f9');
  };

  const handleMoveLineItemColumn = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= lineItemsColumns.length) return;
    setLineItemsColumns((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setLineItemsActivePreset('custom');
  };

  const openLineItemSettingsForElement = (el: HTMLElement | null) => {
    editingLineItemTableElRef.current = el;
    if (el) {
      const tableEl = (el.tagName === 'TABLE' ? el : el.querySelector('table')) as HTMLTableElement | null;
      const cardContainer = el.querySelector('[data-line-items-cards="true"]') as HTMLElement | null;
      const metaSource = tableEl || cardContainer || el;

      const layout = el.getAttribute('data-layout') || (el.tagName === 'TABLE' ? 'table' : 'without-table');
      setLineItemsDisplayMode(layout === 'without-table' ? 'without-table' : 'table');

      const gstModeAttr = el.getAttribute('data-gst-mode');
      if (gstModeAttr === 'without-gst') {
        setLineItemsGstMode('without-gst');
        setLineItemsTotalsFormat('standard-discount');
      } else if (gstModeAttr === 'with-gst') {
        setLineItemsGstMode('with-gst');
        setLineItemsTotalsFormat('gst-breakdown');
      }

      const totalsAttr = el.getAttribute('data-totals-format');
      if (totalsAttr === 'standard-discount' || totalsAttr === 'gst-breakdown') {
        setLineItemsTotalsFormat(totalsAttr);
      }

      const hasBank = !!(
        el.innerHTML.includes('bank_name') ||
        el.innerHTML.includes('Bank Details') ||
        el.nextElementSibling?.innerHTML.includes('bank_name') ||
        el.nextElementSibling?.innerHTML.includes('Bank Details')
      );
      setLineItemsIncludeBank(hasBank);

      const hasTotals = !!(
        el.querySelector('[data-block="totals"]') ||
        el.innerHTML.includes('Net total') ||
        el.innerHTML.includes('grand_total') ||
        el.nextElementSibling?.getAttribute('data-block') === 'totals'
      );
      setLineItemsIncludeTotals(hasTotals);

      const hasWords = !!(
        el.innerHTML.includes('amount_in_words') ||
        el.innerHTML.includes('Amount in words')
      );
      setLineItemsIncludeWords(hasWords);

      setLineItemsShowDescription(el.innerHTML.includes('lines.description'));
      setLineItemsIncludeUom(el.innerHTML.includes('lines.uom'));

      // Restore header theme & density
      const savedTheme = metaSource.getAttribute('data-header-theme') as LineItemsHeaderThemeId | null;
      if (savedTheme && savedTheme in LINE_ITEMS_THEME_STYLES) {
        setLineItemsHeaderTheme(savedTheme);
        setLineItemsHeaderBgColor(LINE_ITEMS_THEME_STYLES[savedTheme].bg);
        setLineItemsHeaderTextColor(LINE_ITEMS_THEME_STYLES[savedTheme].color);
      }

      const savedHeaderBg = metaSource.getAttribute('data-header-bg');
      const savedHeaderColor = metaSource.getAttribute('data-header-color');
      if (savedHeaderBg) setLineItemsHeaderBgColor(savedHeaderBg);
      if (savedHeaderColor) setLineItemsHeaderTextColor(savedHeaderColor);

      if (tableEl) {
        const thRow = tableEl.querySelector('thead tr') as HTMLElement | null;
        const firstTh = tableEl.querySelector('thead th, th') as HTMLElement | null;
        const hBg = thRow?.style.backgroundColor || firstTh?.style.backgroundColor || '';
        const hCol = thRow?.style.color || firstTh?.style.color || '';
        if (hBg && hBg !== 'transparent') {
          const hexBg = hBg.startsWith('rgb') ? rgbToHex(hBg).toLowerCase() : hBg.toLowerCase();
          setLineItemsHeaderBgColor(hexBg);
          const matchedTheme = (Object.entries(LINE_ITEMS_THEME_STYLES) as Array<[LineItemsHeaderThemeId, { bg: string }]>).find(
            ([, v]) => v.bg.toLowerCase() === hexBg
          );
          if (matchedTheme) setLineItemsHeaderTheme(matchedTheme[0]);
        }
        if (hCol) {
          const hexCol = hCol.startsWith('rgb') ? rgbToHex(hCol).toLowerCase() : hCol.toLowerCase();
          setLineItemsHeaderTextColor(hexCol);
        }
      }

      const savedDensity = metaSource.getAttribute('data-density');
      if (savedDensity === 'compact' || savedDensity === 'normal' || savedDensity === 'relaxed') {
        setLineItemsDensity(savedDensity);
      }

      // Restore border style & line options (with inference fallback for legacy tables)
      const attrOuter = metaSource.getAttribute('data-outer-border');
      const attrHLines = metaSource.getAttribute('data-h-lines');
      const attrVLines = metaSource.getAttribute('data-v-lines');
      const attrHeaderLine = metaSource.getAttribute('data-header-line');
      const attrBorderColor = metaSource.getAttribute('data-border-color');

      if (attrOuter !== null && attrHLines !== null && attrVLines !== null) {
        const nextFlags = {
          showOuterBorder: attrOuter === 'true',
          showHorizontalLines: attrHLines === 'true',
          showVerticalLines: attrVLines === 'true',
          showHeaderBottomBorder: attrHeaderLine !== 'false',
        };
        setLineItemsShowOuterBorder(nextFlags.showOuterBorder);
        setLineItemsShowHorizontalLines(nextFlags.showHorizontalLines);
        setLineItemsShowVerticalLines(nextFlags.showVerticalLines);
        setLineItemsShowHeaderBottomBorder(nextFlags.showHeaderBottomBorder);
        const savedPreset = metaSource.getAttribute('data-border-style') as LineItemsBorderPreset | null;
        setLineItemsBorderStyle(savedPreset || resolveBorderPresetFromFlags(nextFlags));
        if (attrBorderColor) setLineItemsBorderColor(attrBorderColor);
      } else if (tableEl) {
        const firstBodyCell = tableEl.querySelector('tbody td') as HTMLElement | null;
        const firstHeadCell = tableEl.querySelector('thead th, th') as HTMLElement | null;
        const tBorder = tableEl.style.border || '';
        const hBottom = firstBodyCell?.style.borderBottom || firstBodyCell?.style.border || '';
        const vRight = firstBodyCell?.style.borderRight || firstBodyCell?.style.border || '';
        const headBottom = firstHeadCell?.style.borderBottom || firstHeadCell?.style.border || '';

        const inferredFlags = {
          showOuterBorder: !!tBorder && !tBorder.includes('none'),
          showHorizontalLines: !!hBottom && !hBottom.includes('none'),
          showVerticalLines: !!vRight && !vRight.includes('none'),
          showHeaderBottomBorder: !headBottom || !headBottom.includes('none'),
        };
        setLineItemsShowOuterBorder(inferredFlags.showOuterBorder);
        setLineItemsShowHorizontalLines(inferredFlags.showHorizontalLines);
        setLineItemsShowVerticalLines(inferredFlags.showVerticalLines);
        setLineItemsShowHeaderBottomBorder(inferredFlags.showHeaderBottomBorder);
        setLineItemsBorderStyle(resolveBorderPresetFromFlags(inferredFlags));

        const colorSource = hBottom || vRight || headBottom || tBorder;
        const colorMatch = colorSource.match(/(#[0-9a-fA-F]{3,8}|rgb\([^)]+\))/);
        if (colorMatch) {
          setLineItemsBorderColor(colorMatch[1].startsWith('rgb') ? rgbToHex(colorMatch[1]) : colorMatch[1]);
        }
      }

      // Restore row background & zebra striping colors
      const attrZebra = metaSource.getAttribute('data-zebra');
      const attrRowBg = metaSource.getAttribute('data-row-bg');
      const attrAltBg = metaSource.getAttribute('data-alt-bg');
      if (attrZebra !== null) {
        setLineItemsZebra(attrZebra === 'true');
      }
      if (attrRowBg) setLineItemsRowBgColor(attrRowBg);
      else if (tableEl) {
        const firstTr = tableEl.querySelector('tbody tr') as HTMLElement | null;
        if (firstTr?.style.backgroundColor) setLineItemsRowBgColor(rgbToHex(firstTr.style.backgroundColor));
      }
      if (attrAltBg) setLineItemsAltRowBgColor(attrAltBg);

      // Restore filler row setting
      const attrFiller = metaSource.getAttribute('data-filler-row');
      const attrFillerHeight = metaSource.getAttribute('data-filler-height');
      if (attrFiller !== null) {
        setLineItemsIncludeFillerRow(attrFiller === 'true');
      } else if (tableEl) {
        setLineItemsIncludeFillerRow(!!tableEl.querySelector('tr[data-filler-row="true"], tr.spacer-fill-row'));
      }
      if (attrFillerHeight) {
        const parsedH = parseInt(attrFillerHeight, 10);
        if (!isNaN(parsedH) && parsedH >= 0) setLineItemsFillerHeight(parsedH);
      }

      // Restore before/after vertical spacing around Line Items
      const attrBefore = el.getAttribute('data-space-before') ?? metaSource.getAttribute('data-space-before');
      const attrAfter = el.getAttribute('data-space-after') ?? metaSource.getAttribute('data-space-after');
      const parsedBefore = attrBefore !== null ? parseInt(attrBefore, 10) : parseInt(el.style.marginTop || '0', 10);
      const parsedAfter = attrAfter !== null
        ? parseInt(attrAfter, 10)
        : parseInt(tableEl?.style.marginBottom || el.style.marginBottom || '0', 10);
      setLineItemsSpaceBefore(Number.isFinite(parsedBefore) && parsedBefore >= 0 ? parsedBefore : 0);
      setLineItemsSpaceAfter(Number.isFinite(parsedAfter) && parsedAfter >= 0 ? parsedAfter : 0);

      // Restore spacing between line items table and bank details / totals
      const attrTotalsGap = el.getAttribute('data-totals-top-gap') ?? metaSource.getAttribute('data-totals-top-gap');
      const existingTotalsBlock = (el.querySelector('[data-block="totals"]') ||
        (el.nextElementSibling?.getAttribute('data-block') === 'totals' ? el.nextElementSibling : null)) as HTMLElement | null;
      let parsedTotalsGap = 16;
      if (attrTotalsGap !== null) {
        const p = parseInt(attrTotalsGap, 10);
        if (!isNaN(p) && p >= 0) parsedTotalsGap = p;
      } else if (existingTotalsBlock?.style.marginTop) {
        const p = parseInt(existingTotalsBlock.style.marginTop, 10);
        if (!isNaN(p) && p >= 0) parsedTotalsGap = p;
      }
      setLineItemsTotalsTopGap(parsedTotalsGap);

      // Reconstruct column selection, ordering, labels & alignment from existing <thead>/<tbody>
      if (tableEl) {
        const ths = Array.from(tableEl.querySelectorAll('thead th'));
        const bodyRows = Array.from(tableEl.querySelectorAll('tbody tr')).filter(
          (r) => !r.hasAttribute('data-filler-row') && !r.classList.contains('spacer-fill-row')
        );
        const templateTds = bodyRows[0] ? Array.from(bodyRows[0].querySelectorAll('td')) : [];
        if (ths.length > 0 && templateTds.length === ths.length) {
          const matchedIds = new Set<string>();
          const parsedCols: LineItemColumnConfig[] = [];
          ths.forEach((th, idx) => {
            const tdHtml = templateTds[idx]?.innerHTML || '';
            const baseCol = DEFAULT_LINE_ITEM_COLUMNS.find((c) => tdHtml.includes(c.token)) ||
              DEFAULT_LINE_ITEM_COLUMNS.find((c) => {
                if (c.id === 'item_number') return tdHtml.includes('item_number');
                if (c.id === 'product_name') return tdHtml.includes('product_name');
                if (c.id === 'hsn_code') return tdHtml.includes('hsn_code');
                if (c.id === 'quantity') return tdHtml.includes('quantity');
                if (c.id === 'unit_price') return tdHtml.includes('unit_price');
                if (c.id === 'discount') return tdHtml.includes('discount');
                if (c.id === 'tax_rate') return tdHtml.includes('tax_rate');
                if (c.id === 'tax_amount') return tdHtml.includes('tax_amount');
                if (c.id === 'line_total') return tdHtml.includes('line_total');
                return false;
              });
            if (baseCol && !matchedIds.has(baseCol.id)) {
              matchedIds.add(baseCol.id);
              const thEl = th as HTMLElement;
              const align = (thEl.style.textAlign || baseCol.align) as 'left' | 'center' | 'right';
              parsedCols.push({
                ...baseCol,
                enabled: true,
                label: (thEl.textContent || baseCol.label).trim() || baseCol.label,
                align: align === 'left' || align === 'center' || align === 'right' ? align : baseCol.align,
                width: thEl.style.width || baseCol.width,
              });
            }
          });
          if (parsedCols.length > 0) {
            DEFAULT_LINE_ITEM_COLUMNS.forEach((c) => {
              if (!matchedIds.has(c.id)) {
                parsedCols.push({ ...c, enabled: false });
              }
            });
            setLineItemsColumns(parsedCols);
          }
        }
      }
    }
    setLineItemsModalOpen(true);
  };

  const applyLineItemPreset = (preset: 'gst' | 'simple' | 'detailed' | 'service' | 'non-gst' | 'without-table') => {
    setLineItemsActivePreset(preset);
    if (preset === 'non-gst') {
      setLineItemsGstMode('without-gst');
      setLineItemsDisplayMode('table');
      setLineItemsTotalsFormat('standard-discount');
      setLineItemsColumns((prev) =>
        prev.map((col) => {
          const isNonGstCol = ['item_number', 'product_name', 'quantity', 'unit_price', 'discount', 'line_total'].includes(col.id);
          let label = col.label;
          if (col.id === 'product_name') label = 'Item Description';
          if (col.id === 'unit_price') label = 'Rate (₹)';
          if (col.id === 'discount') label = 'Discount';
          if (col.id === 'line_total') label = 'Net total';
          return { ...col, enabled: isNonGstCol, label };
        })
      );
      return;
    }
    if (preset === 'without-table') {
      setLineItemsDisplayMode('without-table');
      setLineItemsGstMode('without-gst');
      setLineItemsTotalsFormat('standard-discount');
      setLineItemsColumns((prev) =>
        prev.map((col) => {
          const isCol = ['item_number', 'product_name', 'quantity', 'unit_price', 'discount', 'line_total'].includes(col.id);
          let label = col.label;
          if (col.id === 'product_name') label = 'Item Description';
          if (col.id === 'unit_price') label = 'Rate (₹)';
          if (col.id === 'discount') label = 'Discount';
          if (col.id === 'line_total') label = 'Net total';
          return { ...col, enabled: isCol, label };
        })
      );
      return;
    }
    if (preset === 'gst') {
      setLineItemsGstMode('with-gst');
      setLineItemsDisplayMode('table');
      setLineItemsTotalsFormat('gst-breakdown');
      setLineItemsColumns((prev) =>
        prev.map((col) => {
          const isGstCol = ['item_number', 'product_name', 'hsn_code', 'quantity', 'unit_price', 'tax_rate', 'line_total'].includes(col.id);
          let label = col.label;
          if (col.id === 'product_name') label = 'Item Description';
          if (col.id === 'unit_price') label = 'Rate (₹)';
          if (col.id === 'tax_rate') label = 'GST (%)';
          if (col.id === 'line_total') label = 'Total (₹)';
          return { ...col, enabled: isGstCol, label };
        })
      );
      return;
    }
    if (preset === 'simple') {
      setLineItemsGstMode('without-gst');
      setLineItemsDisplayMode('table');
      setLineItemsTotalsFormat('standard-discount');
      setLineItemsColumns((prev) =>
        prev.map((col) => {
          const isSimpleCol = ['item_number', 'product_name', 'quantity', 'line_total'].includes(col.id);
          let label = col.label;
          if (col.id === 'product_name') label = 'Item Description';
          if (col.id === 'line_total') label = 'Net total';
          return { ...col, enabled: isSimpleCol, label };
        })
      );
      return;
    }
    if (preset === 'detailed') {
      setLineItemsGstMode('with-gst');
      setLineItemsDisplayMode('table');
      setLineItemsTotalsFormat('gst-breakdown');
      setLineItemsColumns((prev) => prev.map((col) => ({ ...col, enabled: true })));
      return;
    }
    if (preset === 'service') {
      setLineItemsGstMode('with-gst');
      setLineItemsDisplayMode('table');
      setLineItemsTotalsFormat('gst-breakdown');
      setLineItemsColumns((prev) =>
        prev.map((col) => {
          const isServiceCol = ['item_number', 'product_name', 'hsn_code', 'unit_price', 'line_total'].includes(col.id);
          let label = col.label;
          if (col.id === 'product_name') label = 'Service Description';
          if (col.id === 'hsn_code') label = 'SAC Code';
          if (col.id === 'unit_price') label = 'Fee (₹)';
          if (col.id === 'line_total') label = 'Total (₹)';
          return { ...col, enabled: isServiceCol, label };
        })
      );
      return;
    }
  };

  // Spacer Customization & Selection State
  const [spacerModalOpen, setSpacerModalOpen] = useState(false);
  const [activeSpacerEl, setActiveSpacerEl] = useState<HTMLElement | null>(null);
  const [spacerHeight, setSpacerHeight] = useState<number>(20);
  const [spacerStyle, setSpacerStyle] = useState<'blank' | 'dashed' | 'solid' | 'dotted'>('dashed');

  // Columns Configuration Modal State
  const [columnsModalOpen, setColumnsModalOpen] = useState(false);
  const [columnsModalMode, setColumnsModalMode] = useState<'insert' | 'edit'>('insert');
  const [columnCount, setColumnCount] = useState<number>(2);
  const [columnGap, setColumnGap] = useState<number>(20);
  const [columnRatio, setColumnRatio] = useState<string>('50-50');
  const pendingColumnDropRef = useRef<{ targetEl: HTMLElement | null; position: 'before' | 'after' | 'left' | 'right' | 'append' | 'inside' } | null>(null);

  // Component Spacing State
  const [blockSpacingOpen, setBlockSpacingOpen] = useState(false);
  const [spacingTargetSide, setSpacingTargetSide] = useState<'bottom' | 'top' | 'both'>('bottom');
  const [tableHeightMenuOpen, setTableHeightMenuOpen] = useState(false);
  const [customTableRowHeightInput, setCustomTableRowHeightInput] = useState<string>('');
  const [tableHeightApplyAll, setTableHeightApplyAll] = useState<boolean>(true);

  // General Block Customization State (Text, Columns, Media, Cards)
  const [activeBlockEl, setActiveBlockEl] = useState<HTMLElement | null>(null);
  const [activeBlockType, setActiveBlockType] = useState<string>('block');
  const [blockBorderStyle, setBlockBorderStyle] = useState<'none' | 'solid' | 'dashed' | 'dotted'>('none');
  const [blockBorderWidth, setBlockBorderWidth] = useState<number>(1);
  const [blockBorderColor, setBlockBorderColor] = useState<string>('#cbd5e1');
  const [blockBorderRadius, setBlockBorderRadius] = useState<string>('0px');

  // Text Component Customization Modal State
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [textBodyContent, setTextBodyContent] = useState('');
  const [textHasHeading, setTextHasHeading] = useState(false);
  const [textHeadingTitle, setTextHeadingTitle] = useState('');
  const [textHeadingLevel, setTextHeadingLevel] = useState<'h1' | 'h2' | 'h3'>('h2');
  const [textAlignment, setTextAlignment] = useState<'left' | 'center' | 'right' | 'justify'>('left');
  const [textFontSize, setTextFontSize] = useState<number>(13);
  const [textFontWeight, setTextFontWeight] = useState<'normal' | 'bold'>('normal');
  const [textColorVal, setTextColorVal] = useState('#1e293b');
  const [textTransformVal, setTextTransformVal] = useState<'none' | 'uppercase' | 'lowercase' | 'capitalize'>('none');
  const [textBlockWidth, setTextBlockWidth] = useState<string>('100%');
  const [textBlockAlign, setTextBlockAlign] = useState<'left' | 'center' | 'right'>('left');
  const [toolbarSpacingDropdownOpen, setToolbarSpacingDropdownOpen] = useState(false);
  const editingTextElRef = useRef<HTMLElement | null>(null);
  const isDroppingRef = useRef(false);

  // Action Toast Notification State (with Undo support)
  const [editorToast, setEditorToast] = useState<{ message: string; showUndo?: boolean } | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showEditorToast = useCallback((message: string, showUndo: boolean = true) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setEditorToast({ message, showUndo });
    toastTimerRef.current = setTimeout(() => {
      setEditorToast(null);
    }, 4000);
  }, []);

  const rgbToHex = useCallback((colorStr: string): string => {
    if (!colorStr || colorStr === 'transparent' || colorStr === 'inherit') return '#ffffff';
    if (colorStr.startsWith('#')) return colorStr;
    const match = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (match) {
      const r = parseInt(match[1], 10).toString(16).padStart(2, '0');
      const g = parseInt(match[2], 10).toString(16).padStart(2, '0');
      const b = parseInt(match[3], 10).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`;
    }
    return '#ffffff';
  }, []);

  // Background Customization Modal State (Entire Document vs Particular Block vs Sheet)
  const [backgroundModalOpen, setBackgroundModalOpen] = useState(false);
  const [bgTargetScope, setBgTargetScope] = useState<'document' | 'block' | 'sheet'>('document');
  const [selectedBgColor, setSelectedBgColor] = useState('#ffffff');
  const [bgOpacity, setBgOpacity] = useState<number>(100);
  const [sidebarView, setSidebarView] = useState<'components' | 'backgrounds' | 'table' | 'columns' | 'button'>('components');
  const [bgPaletteTab, setBgPaletteTab] = useState<'themes' | 'colors'>('themes');
  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);

  // Left Sidebar Component Drawer & Drag-and-Drop States
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem('layro_template_editor_sidebar_width');
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (!isNaN(parsed) && parsed >= 220 && parsed <= 600) {
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const sidebarResizeStartXRef = useRef<number>(0);
  const sidebarResizeStartWidthRef = useRef<number>(0);
  const sidebarAsideRef = useRef<HTMLElement | null>(null);

  const handleSidebarResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizingSidebar(true);
    sidebarResizeStartXRef.current = e.clientX;
    const currentWidth = sidebarAsideRef.current?.offsetWidth || 280;
    sidebarResizeStartWidthRef.current = currentWidth;
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch (_) {}
  };

  const handleSidebarResizeMove = (e: React.PointerEvent) => {
    if (!isResizingSidebar) return;
    const deltaX = e.clientX - sidebarResizeStartXRef.current;
    const maxAllowedWidth = Math.max(360, Math.floor((window.innerWidth || 1200) * 0.42));
    const nextWidth = Math.min(Math.max(220, Math.round(sidebarResizeStartWidthRef.current + deltaX)), maxAllowedWidth);
    setSidebarWidth(nextWidth);
  };

  const handleSidebarResizeEnd = (e: React.PointerEvent) => {
    if (!isResizingSidebar) return;
    setIsResizingSidebar(false);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch (_) {}
    if (sidebarWidth) {
      try {
        localStorage.setItem('layro_template_editor_sidebar_width', String(sidebarWidth));
      } catch (_) {}
    }
  };

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const scrollEl = canvasScrollRef.current;
    const paperEl = paperRef.current;
    const updateMeasurements = () => {
      if (canvasScrollRef.current) {
        const w = canvasScrollRef.current.clientWidth;
        if (w > 0) setCanvasContainerWidth(w);
      }
      if (paperRef.current) {
        const h = paperRef.current.offsetHeight;
        if (h > 0) setPaperMeasuredHeight(h);
      }
    };
    updateMeasurements();
    const ro = new ResizeObserver(updateMeasurements);
    if (scrollEl) ro.observe(scrollEl);
    if (paperEl) ro.observe(paperEl);
    return () => ro.disconnect();
  }, [viewMode, isFullscreen, sidebarCollapsed, sidebarWidth, pageSize, orientation, zoomLevel, canvasWidthMode]);
  const [draggedComponent, setDraggedComponent] = useState<string | null>(null);
  const draggedCanvasBlockRef = useRef<HTMLElement | null>(null);
  const [rowAddDropdownOpen, setRowAddDropdownOpen] = useState(false);
  const [dropTargetInfo, setDropTargetInfo] = useState<{
    targetEl: HTMLElement | null;
    position: 'before' | 'after' | 'left' | 'right' | 'append' | 'inside';
    yOffset: number;
    rect?: { top: number; left: number; width: number; height: number };
  } | null>(null);

  // Column Splitter Dragging & Ratio State
  const [splitterDragRatio, setSplitterDragRatio] = useState<{ left: number; right: number } | null>(null);

  // Grouped Floating Action Bar Popover States
  const [floatingWidthDropdownOpen, setFloatingWidthDropdownOpen] = useState(false);
  const [floatingAlignDropdownOpen, setFloatingAlignDropdownOpen] = useState(false);
  const [floatingImageSizeOpen, setFloatingImageSizeOpen] = useState(false);
  const [floatingImageAlignOpen, setFloatingImageAlignOpen] = useState(false);
  const [floatingImageLayoutOpen, setFloatingImageLayoutOpen] = useState(false);

  // Undo & Redo History Management
  const historyStackRef = useRef<EditorHistoryStack>(
    new EditorHistoryStack({ html: initialHtml || '', css: initialCss || '' })
  );
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const typingHistoryTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Image Source Mode & Live Preview
  const [imageSourceMode, setImageSourceMode] = useState<'upload' | 'url'>('upload');
  const [imagePreviewStatus, setImagePreviewStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [imageNaturalDims, setImageNaturalDims] = useState<{ width: number; height: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const placeholderFileInputRef = useRef<HTMLInputElement | null>(null);
  const activePlaceholderRef = useRef<HTMLElement | null>(null);

  // Inline Token Autocomplete State (Triggered on typing '#')
  const [inlineMention, setInlineMention] = useState<{
    active: boolean;
    x: number;
    y: number;
    isAbove?: boolean;
    query: string;
    selectedModule: string | null;
    selectedIndex: number;
    hashNode: Node | null;
    hashOffset: number;
    caretOffset: number;
  }>({
    active: false,
    x: 0,
    y: 0,
    isAbove: false,
    query: '',
    selectedModule: 'all_context',
    selectedIndex: 0,
    hashNode: null,
    hashOffset: -1,
    caretOffset: -1,
  });

  const [isMentionModuleOpen, setIsMentionModuleOpen] = useState(false);

  // Compile token modules with server mergeGroups
  const allTokenModules = useMemo<TokenModuleGroup[]>(() => {
    const list: TokenModuleGroup[] = TOKEN_MODULES_BASE.map((m: TokenModuleGroup) => ({
      ...m,
      tokens: [...m.tokens],
    }));

    (mergeGroups || []).forEach((mg) => {
      const targetId = mg.name.toLowerCase().replace(/\s+/g, '_');
      const existing = list.find((m: TokenModuleGroup) => m.name.toLowerCase() === mg.name.toLowerCase() || m.id === targetId);
      if (existing) {
        const existingTokenSet = new Set(existing.tokens.map((t: TokenDefinition) => t.token));
        mg.tokens.forEach((t) => {
          if (!existingTokenSet.has(t.token)) {
            existing.tokens.push({
              token: t.token,
              field: t.token.replace(/[${}]/g, '').split('.').pop() || t.token,
              label: t.label,
              example: t.example,
            });
          }
        });
      } else {
        list.push({
          id: targetId,
          name: mg.name,
          desc: mg.description || `Custom module fields for ${mg.name}`,
          icon: <Tag className="h-4 w-4 text-blue-500" />,
          tokens: mg.tokens.map((t) => ({
            token: t.token,
            field: t.token.replace(/[${}]/g, '').split('.').pop() || t.token,
            label: t.label,
            example: t.example,
          })),
        });
      }
    });
    return list;
  }, [mergeGroups]);

  // Determine current, related, org, and user modules
  const currentMod = useMemo<TokenModuleGroup | undefined>(() => {
    const target = (currentModule || 'invoices').toLowerCase();
    return allTokenModules.find((m: TokenModuleGroup) => m.id === target) || allTokenModules.find((m: TokenModuleGroup) => m.id === 'invoices') || allTokenModules[0];
  }, [allTokenModules, currentModule]);

  const relatedMods = useMemo<TokenModuleGroup[]>(() => {
    const curId = currentMod?.id || 'invoices';
    let relatedIds: string[] = [];
    if (curId === 'invoices') relatedIds = ['customers', 'lines', 'payments'];
    else if (curId === 'orders') relatedIds = ['customers', 'lines', 'products'];
    else if (curId === 'customers') relatedIds = ['invoices', 'payments', 'accounts'];
    else if (curId === 'products') relatedIds = ['lines', 'orders'];
    else if (curId === 'payments') relatedIds = ['customers', 'invoices'];
    else relatedIds = ['lines', 'customers'];

    return allTokenModules.filter((m: TokenModuleGroup) => relatedIds.includes(m.id) && m.id !== curId);
  }, [allTokenModules, currentMod]);

  const orgMod = useMemo<TokenModuleGroup | undefined>(() => allTokenModules.find((m: TokenModuleGroup) => m.id === 'company'), [allTokenModules]);
  const userMod = useMemo<TokenModuleGroup | undefined>(() => allTokenModules.find((m: TokenModuleGroup) => m.id === 'current_user'), [allTokenModules]);
  const sigMod = useMemo<TokenModuleGroup | undefined>(() => allTokenModules.find((m: TokenModuleGroup) => m.id === 'signature'), [allTokenModules]);

  const otherMods = useMemo<TokenModuleGroup[]>(() => {
    const contextIds = new Set([
      currentMod?.id,
      ...relatedMods.map((m: TokenModuleGroup) => m.id),
      'company',
      'current_user',
      'signature',
    ]);
    return allTokenModules.filter((m: TokenModuleGroup) => !contextIds.has(m.id));
  }, [allTokenModules, currentMod, relatedMods]);

  // Available Modules list for the inline mention dropdown
  const availableModules = useMemo(() => {
    const list: Array<{ id: string; name: string }> = [];
    if (currentMod) {
      list.push({ id: currentMod.id, name: currentMod.name });
    }
    if (userMod) {
      list.push({ id: userMod.id, name: userMod.name });
    }
    if (orgMod) {
      list.push({ id: orgMod.id, name: 'Organization' });
    }
    list.push({ id: 'all_context', name: 'General' });
    relatedMods.forEach((rm: TokenModuleGroup) => {
      if (!list.some((m) => m.id === rm.id)) {
        list.push({ id: rm.id, name: rm.name });
      }
    });
    otherMods.forEach((om: TokenModuleGroup) => {
      if (!list.some((m) => m.id === om.id)) {
        list.push({ id: om.id, name: om.name });
      }
    });
    return list;
  }, [currentMod, userMod, orgMod, relatedMods, otherMods]);

  const activeModuleName = useMemo(() => {
    const sel = inlineMention.selectedModule || (currentMod ? currentMod.id : 'all_context');
    if (sel === 'all_context') return 'General';
    const found = availableModules.find((m) => m.id === sel);
    return found ? found.name : (currentMod?.name || 'General');
  }, [inlineMention.selectedModule, currentMod, availableModules]);

  // Compute displayed tokens based on selectedModule and query filter
  type DisplayedTokenItem = TokenDefinition & { moduleId: string; moduleName: string; categoryLabel: string };

  const displayedTokens = useMemo<DisplayedTokenItem[]>(() => {
    const q = (inlineMention.query || '').toLowerCase().trim();
    const selMod = inlineMention.selectedModule || 'all_context';

    let list: DisplayedTokenItem[] = [];

    if (selMod === 'all_context') {
      if (currentMod) {
        list.push(...currentMod.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: currentMod.id, moduleName: currentMod.name, categoryLabel: `Current Module (${currentMod.name})` })));
      }
      relatedMods.forEach((rm: TokenModuleGroup) => {
        list.push(...rm.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: rm.id, moduleName: rm.name, categoryLabel: `Related Module (${rm.name})` })));
      });
      if (orgMod) {
        list.push(...orgMod.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: orgMod.id, moduleName: orgMod.name, categoryLabel: 'Organization Profile & Bank' })));
      }
      if (userMod) {
        list.push(...userMod.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: userMod.id, moduleName: userMod.name, categoryLabel: 'Current User (Staff / Operator)' })));
      }
      if (sigMod) {
        list.push(...sigMod.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: sigMod.id, moduleName: sigMod.name, categoryLabel: 'Signatures & Verification' })));
      }
    } else if (selMod === 'related_all') {
      relatedMods.forEach((rm: TokenModuleGroup) => {
        list.push(...rm.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: rm.id, moduleName: rm.name, categoryLabel: `Related Module (${rm.name})` })));
      });
    } else {
      const target = allTokenModules.find((m: TokenModuleGroup) => m.id === selMod);
      if (target) {
        list.push(...target.tokens.map((t: TokenDefinition) => ({ ...t, moduleId: target.id, moduleName: target.name, categoryLabel: target.name })));
      }
    }

    if (q) {
      return list.filter(
        (t: DisplayedTokenItem) =>
          t.token.toLowerCase().includes(q) ||
          t.label.toLowerCase().includes(q) ||
          (t.example && t.example.toLowerCase().includes(q)) ||
          t.categoryLabel.toLowerCase().includes(q)
      );
    }
    return list;
  }, [inlineMention.query, inlineMention.selectedModule, currentMod, relatedMods, orgMod, userMod, sigMod, allTokenModules]);

  // Group displayed tokens into sections for visual clarity
  const sectionsToRender = useMemo<Array<{ title: string; icon: React.ReactNode; tokens: DisplayedTokenItem[] }>>(() => {
    if (displayedTokens.length === 0) return [];
    const map = new Map<string, DisplayedTokenItem[]>();
    displayedTokens.forEach((t: DisplayedTokenItem) => {
      if (!map.has(t.categoryLabel)) map.set(t.categoryLabel, []);
      map.get(t.categoryLabel)!.push(t);
    });

    return Array.from(map.entries()).map(([title, tokens]) => {
      let icon: React.ReactNode = <Tag className="h-3.5 w-3.5 text-blue-500" />;
      if (title.startsWith('Current')) {
        icon = <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />;
      } else if (title.startsWith('Related')) {
        icon = <Users className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />;
      } else if (title.includes('Organization')) {
        icon = <Building2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />;
      } else if (title.includes('Current User')) {
        icon = <User className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />;
      } else if (title.includes('Signatures')) {
        icon = <ShieldCheck className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />;
      }
      return { title, icon, tokens };
    });
  }, [displayedTokens]);

  const editableRef = useRef<HTMLDivElement>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const isInternalEditRef = useRef(false);
  const lastLoadedHtmlRef = useRef<string>(initialHtml || '');
  const lastEmittedHtmlRef = useRef<string>(initialHtml || '');
  const lastEmittedCssRef = useRef<string>(initialCss || '');
  const debounceTimerRef = useRef<any>(null);
  const isDeletingRef = useRef(false);

  // Helper to reliably notify parent and track emitted state
  const emitChange = useCallback((html: string, css: string) => {
    lastEmittedHtmlRef.current = html;
    lastEmittedCssRef.current = css;
    onChange(html, css);
  }, [onChange]);

  // Setup initial content safely without reset loop
  useEffect(() => {
    if (editableRef.current) {
      editableRef.current.innerHTML = initialHtml || '';
      separateEmbeddedTables(editableRef.current);
      lastLoadedHtmlRef.current = initialHtml || '';
      lastEmittedHtmlRef.current = initialHtml || '';
      setHtmlContent(initialHtml || '');

      const rootChild = editableRef.current.firstElementChild as HTMLElement | null;
      if (rootChild && rootChild.style.padding) {
        const match = rootChild.style.padding.match(/(\d+)px/);
        if (match) {
          const val = parseInt(match[1], 10);
          if (!isNaN(val)) {
            setDocumentPaddingPx(val);
            rootChild.style.padding = '0px';
          }
        }
      }
      if (initialCss) {
        const marginMatch = initialCss.match(/--document-margin:\s*(\d+)px/);
        if (marginMatch) {
          const val = parseInt(marginMatch[1], 10);
          if (!isNaN(val)) setDocumentPaddingPx(val);
        }
      }
    }
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (typingHistoryTimerRef.current) clearTimeout(typingHistoryTimerRef.current);
    };
  }, []);

  // Synchronize incoming html ONLY on genuine external changes (e.g. preset selection or template switch)
  useEffect(() => {
    if (
      (initialHtml || '') === (lastEmittedHtmlRef.current || '') &&
      (initialCss || '') === (lastEmittedCssRef.current || '')
    ) {
      return;
    }

    lastEmittedHtmlRef.current = initialHtml || '';
    lastEmittedCssRef.current = initialCss || '';
    lastLoadedHtmlRef.current = initialHtml || '';
    setHtmlContent(initialHtml || '');
    setCssContent(initialCss || '');
    if (editableRef.current) {
      editableRef.current.innerHTML = initialHtml || '';
      separateEmbeddedTables(editableRef.current);
      const rootChild = editableRef.current.firstElementChild as HTMLElement | null;
      if (rootChild && rootChild.style.padding) {
        const match = rootChild.style.padding.match(/(\d+)px/);
        if (match) {
          const val = parseInt(match[1], 10);
          if (!isNaN(val)) {
            setDocumentPaddingPx(val);
            rootChild.style.padding = '0px';
          }
        }
      }
      if (initialCss) {
        const marginMatch = initialCss.match(/--document-margin:\s*(\d+)px/);
        if (marginMatch) {
          const val = parseInt(marginMatch[1], 10);
          if (!isNaN(val)) setDocumentPaddingPx(val);
        }
      }
    }

    if (historyStackRef.current.getCurrent()?.html === '' && !historyStackRef.current.canUndo()) {
      historyStackRef.current.reset({ html: initialHtml || '', css: initialCss || '' });
    } else {
      const pushed = historyStackRef.current.push({ html: initialHtml || '', css: initialCss || '' });
      if (pushed) {
        setCanUndo(historyStackRef.current.canUndo());
        setCanRedo(historyStackRef.current.canRedo());
      }
    }
  }, [initialHtml, initialCss]);

  useEffect(() => {
    if (initialCss !== cssContent) {
      setCssContent(initialCss);
      lastEmittedCssRef.current = initialCss;
    }
  }, [initialCss]);

  // Ensure visual canvas DOM stays in sync when returning to visual view
  useEffect(() => {
    if (viewMode === 'visual' && editableRef.current) {
      if (isInternalEditRef.current) {
        isInternalEditRef.current = false;
        return;
      }
      if (lastLoadedHtmlRef.current === htmlContent) {
        return;
      }
      if (editableRef.current.innerHTML !== htmlContent && htmlContent) {
        editableRef.current.innerHTML = htmlContent;
        lastLoadedHtmlRef.current = htmlContent;
      }
    }
  }, [viewMode, htmlContent]);

  // Push snapshot to Undo/Redo history stack
  const pushHistory = (newHtml: string, newCss: string = cssContent) => {
    if (typingHistoryTimerRef.current) {
      clearTimeout(typingHistoryTimerRef.current);
      typingHistoryTimerRef.current = null;
    }
    const pushed = historyStackRef.current.push({ html: newHtml, css: newCss });
    if (pushed) {
      setCanUndo(historyStackRef.current.canUndo());
      setCanRedo(historyStackRef.current.canRedo());
    }
  };

  const flushPendingTyping = () => {
    if (typingHistoryTimerRef.current) {
      clearTimeout(typingHistoryTimerRef.current);
      typingHistoryTimerRef.current = null;
      if (editableRef.current) {
        const clean = getCleanHtml(editableRef.current);
        const pushed = historyStackRef.current.push({ html: clean, css: cssContent });
        if (pushed) {
          setCanUndo(historyStackRef.current.canUndo());
          setCanRedo(historyStackRef.current.canRedo());
        }
      }
    }
  };

  const applyHistorySnapshot = (snapshot: HistorySnapshot) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (typingHistoryTimerRef.current) {
      clearTimeout(typingHistoryTimerRef.current);
      typingHistoryTimerRef.current = null;
    }

    isInternalEditRef.current = true;
    lastLoadedHtmlRef.current = snapshot.html;
    lastEmittedHtmlRef.current = snapshot.html;
    lastEmittedCssRef.current = snapshot.css;
    setHtmlContent(snapshot.html);
    setCssContent(snapshot.css);
    if (editableRef.current) {
      editableRef.current.innerHTML = snapshot.html;
    }
    setSelectedImageEl(null);
    setActiveTableEl(null);
    setActiveTableCellEl(null);
    setActiveButtonEl(null);
    setActiveSpacerEl(null);
    setActiveBlockEl(null);
    setImageOverlayRect(null);
    emitChange(snapshot.html, snapshot.css);
  };

  const handleUndo = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    flushPendingTyping();
    const prevSnapshot = historyStackRef.current.undo();
    if (prevSnapshot) {
      applyHistorySnapshot(prevSnapshot);
      setCanUndo(historyStackRef.current.canUndo());
      setCanRedo(historyStackRef.current.canRedo());
    } else {
      setCanUndo(false);
    }
  }, [emitChange]);

  const handleRedo = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    flushPendingTyping();
    const nextSnapshot = historyStackRef.current.redo();
    if (nextSnapshot) {
      applyHistorySnapshot(nextSnapshot);
      setCanUndo(historyStackRef.current.canUndo());
      setCanRedo(historyStackRef.current.canRedo());
    } else {
      setCanRedo(false);
    }
  }, [emitChange]);

  // Global keyboard listener for Undo (Ctrl+Z / Cmd+Z) and Redo (Ctrl+Y / Cmd+Shift+Z)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (viewMode !== 'visual') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') &&
        !editableRef.current?.contains(target)
      ) {
        return;
      }

      const isUndo = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey;
      const isRedo =
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.shiftKey) ||
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y');

      if (isUndo) {
        e.preventDefault();
        handleUndo();
      } else if (isRedo) {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [viewMode, handleUndo, handleRedo]);

  // Helper to determine if an element is a flex container (columns, image-text, layout=row, or display:flex)
  const isFlexElement = (el: HTMLElement | null): boolean => {
    if (!el || typeof el.getAttribute !== 'function') return false;
    const blockType = el.getAttribute('data-block');
    if (blockType === 'columns' || blockType === 'image-text' || el.getAttribute('data-layout') === 'row') {
      return true;
    }
    const styleDisplay = el.style?.display || '';
    if (styleDisplay === 'flex' || styleDisplay.includes('flex')) {
      return true;
    }
    return false;
  };

  // Helper to find parent row container (columns, image-text, layout=row, or display:flex)
  const getActiveRowContainer = (el: HTMLElement | null): HTMLElement | null => {
    if (!el) return null;
    if (isFlexElement(el)) return el;

    let curr: HTMLElement | null = el.parentElement;
    while (curr && curr !== editableRef.current) {
      if (isFlexElement(curr)) return curr;
      curr = curr.parentElement;
    }
    return null;
  };

  // Helper to check if an element is inside a columns row
  const isInFlexRow = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    return !!getActiveRowContainer(el);
  };

  // Set vertical alignment (top, middle, bottom) on active element, table column, or column container
  const handleSetVerticalAlign = (align: 'top' | 'middle' | 'bottom') => {
    // 1. Table cell or table column
    const targetCell = activeTableCellEl || (selectedImageEl?.closest('td, th') as HTMLTableCellElement | null);
    if (targetCell && editableRef.current?.contains(targetCell)) {
      const colIdx = targetCell.cellIndex;
      const table = targetCell.closest('table');
      if (table && colIdx !== undefined) {
        Array.from(table.rows).forEach((row) => {
          if (row.cells[colIdx]) {
            const c = row.cells[colIdx];
            c.style.verticalAlign = align;
            c.setAttribute('valign', align);
            c.querySelectorAll('img, p, div, span').forEach((child) => {
              if (child instanceof HTMLElement) {
                child.style.verticalAlign = align;
                if (align === 'top') {
                  child.style.marginTop = '0';
                } else if (align === 'middle') {
                  child.style.marginTop = 'auto';
                  child.style.marginBottom = 'auto';
                } else if (align === 'bottom') {
                  child.style.marginTop = 'auto';
                  child.style.marginBottom = '0';
                }
              }
            });
          }
        });
      } else {
        targetCell.style.verticalAlign = align;
        targetCell.setAttribute('valign', align);
      }
      syncDomContent();
      showEditorToast(`Table column vertical align: ${align}`, true);
      return;
    }

    // 2. Image, column content, or block
    const target = selectedImageEl || activeBlockEl;
    if (!target) return;
    const flexVal = align === 'top' ? 'flex-start' : align === 'middle' ? 'center' : 'flex-end';
    target.style.verticalAlign = align;

    const parentCol = (target.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null) ||
      (target.parentElement && target.parentElement !== editableRef.current ? target.parentElement : null);

    if (parentCol) {
      parentCol.style.display = 'flex';
      parentCol.style.flexDirection = 'column';
      parentCol.style.justifyContent = flexVal;
      parentCol.style.alignSelf = flexVal;
      if (align === 'top') {
        parentCol.style.marginTop = '0';
        target.style.marginTop = '0';
        target.style.marginBottom = 'auto';
      } else if (align === 'middle') {
        parentCol.style.marginTop = 'auto';
        parentCol.style.marginBottom = 'auto';
        target.style.marginTop = 'auto';
        target.style.marginBottom = 'auto';
      } else if (align === 'bottom') {
        parentCol.style.marginTop = 'auto';
        parentCol.style.marginBottom = '0';
        target.style.marginTop = 'auto';
        target.style.marginBottom = '0';
      }
    } else {
      target.style.alignSelf = flexVal;
      if (align === 'top') {
        target.style.marginTop = '0';
      } else if (align === 'middle') {
        target.style.marginTop = 'auto';
        target.style.marginBottom = 'auto';
      } else if (align === 'bottom') {
        target.style.marginBottom = '0';
      }
    }

    if (target.tagName.toLowerCase() === 'img') {
      target.style.verticalAlign = align;
    }

    if (selectedImageEl) setImageOverlayRect(getRelativeRect(selectedImageEl));
    if (activeBlockEl) setBlockOverlayRect(getRelativeRect(activeBlockEl));
    syncDomContent();
    showEditorToast(`Vertical alignment: ${align}`, true);
  };

  // Helper to insert an element side-by-side with target element in a flex row
  const insertSideBySide = (targetEl: HTMLElement, newEl: HTMLElement, side: 'left' | 'right') => {
    // If target is inside a table cell, NEVER create sub-columns inside the cell, and NEVER nest tables inside cells!
    const cell = targetEl.closest('td, th');
    if (cell && editableRef.current?.contains(cell)) {
      const isTableOrGrid = newEl.tagName === 'TABLE' || !!newEl.querySelector('table');
      if (isTableOrGrid) {
        const outerTable = cell.closest('table');
        if (outerTable && outerTable.parentNode) {
          outerTable.after(newEl);
          syncDomContent();
          showEditorToast('Table placed after existing table', true);
          return;
        }
      }
      if (side === 'left') {
        targetEl.before(newEl);
      } else {
        targetEl.after(newEl);
      }
      syncDomContent();
      return;
    }

    let rowContainer = getActiveRowContainer(targetEl);
    let directCol: HTMLElement | null = null;

    if (rowContainer) {
      if (rowContainer === targetEl) {
        const children = (Array.from(rowContainer.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
        directCol = side === 'left' ? children[0] || null : children[children.length - 1] || null;
      } else {
        let curr: HTMLElement = targetEl;
        while (curr.parentElement && curr.parentElement !== rowContainer && curr.parentElement !== editableRef.current) {
          curr = curr.parentElement;
        }
        if (curr.parentElement === rowContainer) {
          directCol = curr;
        }
      }
    }

    const isNewImg = newEl.getAttribute?.('data-block') === 'image' ||
      newEl.getAttribute?.('data-block') === 'image-placeholder' ||
      newEl.tagName === 'IMG' ||
      (typeof newEl.querySelector === 'function' && !!newEl.querySelector('img, [data-image-uploader="true"]'));

    const isTargetImg = targetEl.getAttribute?.('data-block') === 'image' ||
      targetEl.getAttribute?.('data-block') === 'image-placeholder' ||
      targetEl.tagName === 'IMG' ||
      (typeof targetEl.querySelector === 'function' && !!targetEl.querySelector('img, [data-image-uploader="true"]'));

    const isNewPlaceholder = newEl.getAttribute?.('data-block') === 'image-placeholder' ||
      (typeof newEl.querySelector === 'function' && !!newEl.querySelector('[data-image-uploader="true"]'));

    const isTargetPlaceholder = targetEl.getAttribute?.('data-block') === 'image-placeholder' ||
      (typeof targetEl.querySelector === 'function' && !!targetEl.querySelector('[data-image-uploader="true"]'));

    if (rowContainer && directCol && directCol.parentElement === rowContainer) {
      // Already inside a row container -> add a new column to this row
      const newCol = document.createElement('div');
      newCol.setAttribute('data-col', 'true');
      if (isNewImg) {
        newCol.style.cssText = 'flex: 0 0 auto; width: auto; box-sizing: border-box; padding: 4px;';
        if (isNewPlaceholder) {
          newEl.style.width = '90px';
          newEl.style.height = '90px';
          newEl.style.minWidth = '90px';
          newEl.style.minHeight = '90px';
          newEl.style.maxWidth = '90px';
          newEl.style.maxHeight = '90px';
          newEl.style.aspectRatio = '1 / 1';
        }
      } else {
        newCol.style.cssText = 'flex: 1 1 0%; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 4px;';
        newEl.style.width = '100%';
        newEl.style.maxWidth = '100%';
      }
      newEl.style.boxSizing = 'border-box';
      newCol.appendChild(newEl);
      if (side === 'left') {
        directCol.before(newCol);
      } else {
        directCol.after(newCol);
      }
    } else {
      // Create a new 2-column flex row with smart proportional defaults (square if image placeholder)
      const row = document.createElement('div');
      row.setAttribute('data-block', 'columns');
      row.setAttribute('data-layout', 'row');
      row.style.cssText = 'display: flex; gap: 20px; align-items: flex-start; margin: 16px 0; width: 100%; max-width: 100%; box-sizing: border-box;';

      const colTarget = document.createElement('div');
      colTarget.setAttribute('data-col', 'true');
      const colNew = document.createElement('div');
      colNew.setAttribute('data-col', 'true');

      let targetFlex = '1 1 0%';
      let targetMaxW = '100%';
      let newFlex = '1 1 0%';
      let newMaxW = '100%';

      if (isTargetImg && !isNewImg) {
        targetFlex = '0 0 auto';
        targetMaxW = 'none';
        newFlex = '1 1 0%';
        newMaxW = '100%';
        if (isTargetPlaceholder) {
          targetEl.style.width = '90px';
          targetEl.style.height = '90px';
          targetEl.style.minWidth = '90px';
          targetEl.style.minHeight = '90px';
          targetEl.style.maxWidth = '90px';
          targetEl.style.maxHeight = '90px';
          targetEl.style.aspectRatio = '1 / 1';
        }
        newEl.style.width = '100%';
        newEl.style.maxWidth = '100%';
      } else if (!isTargetImg && isNewImg) {
        targetFlex = '1 1 0%';
        targetMaxW = '100%';
        newFlex = '0 0 auto';
        newMaxW = 'none';
        if (isNewPlaceholder) {
          newEl.style.width = '90px';
          newEl.style.height = '90px';
          newEl.style.minWidth = '90px';
          newEl.style.minHeight = '90px';
          newEl.style.maxWidth = '90px';
          newEl.style.maxHeight = '90px';
          newEl.style.aspectRatio = '1 / 1';
        }
        targetEl.style.width = '100%';
        targetEl.style.maxWidth = '100%';
      } else {
        targetEl.style.width = '100%';
        targetEl.style.maxWidth = '100%';
        newEl.style.width = '100%';
        newEl.style.maxWidth = '100%';
      }

      colTarget.style.cssText = `flex: ${targetFlex}; min-width: 0; max-width: ${targetMaxW}; box-sizing: border-box; padding: 4px;`;
      colNew.style.cssText = `flex: ${newFlex}; min-width: 0; max-width: ${newMaxW}; box-sizing: border-box; padding: 4px;`;

      targetEl.style.boxSizing = 'border-box';
      newEl.style.boxSizing = 'border-box';

      targetEl.parentNode?.insertBefore(row, targetEl);

      if (side === 'left') {
        colNew.appendChild(newEl);
        colTarget.appendChild(targetEl);
        row.appendChild(colNew);
        row.appendChild(colTarget);
      } else {
        colTarget.appendChild(targetEl);
        colNew.appendChild(newEl);
        row.appendChild(colTarget);
        row.appendChild(colNew);
      }
    }
  };

  // Duplicate active block or component
  const handleDuplicateActiveBlock = () => {
    if (!activeBlockEl || !activeBlockEl.parentNode) return;
    const clone = activeBlockEl.cloneNode(true) as HTMLElement;
    activeBlockEl.after(clone);
    syncDomContent();
    setActiveBlockEl(clone);
    updateElementSelectionAttrs(null, null, clone);
    setBlockOverlayRect(getRelativeRect(clone));
    showEditorToast('Component duplicated!', true);
  };

  // Delete active block or column
  const handleDeleteActiveBlock = () => {
    if (!activeBlockEl) return;
    activeBlockEl.remove();
    setActiveBlockEl(null);
    setActiveTableEl(null);
    setActiveTableCellEl(null);
    setActiveButtonEl(null);
    setActiveSpacerEl(null);
    setSelectedImageEl(null);
    setBlockOverlayRect(null);
    updateElementSelectionAttrs(null, null, null);
    syncDomContent();
    showEditorToast('Component deleted!', true);
  };

  // Table Row & Column Manipulation Handlers (Add, Delete, Resize)
  const handleDeleteRowAtIndex = (rowIndex: number) => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null) || hoveredTableEl;
    if (!table) return;

    const directRows = Array.from(table.rows);
    if (directRows.length <= 1) {
      showEditorToast('Cannot delete the only remaining row.');
      return;
    }

    if (rowIndex >= 0 && rowIndex < directRows.length) {
      directRows[rowIndex].remove();
      setActiveTableCellEl(null);
      const remainingRows = Array.from(table.rows);
      setTableRows(remainingRows.length);
      setTableCols(remainingRows.length > 0 ? Math.max(...remainingRows.map((r) => r.cells.length), 1) : 1);
      syncDomContent();
      const freshRect = getRelativeRect(table);
      setBlockOverlayRect(freshRect);
      setTableOverlayRect(freshRect);
      setActiveTableEl(table);
      setHoveredTableEl(table);
      setActiveBlockEl(table);
      setActiveBlockType('table');
      showEditorToast(`Row ${rowIndex + 1} deleted!`, true);
    }
  };

  const handleDeleteColumnAtIndex = (colIndex: number) => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null) || hoveredTableEl;
    if (!table) return;

    const directRows = Array.from(table.rows);
    if (directRows.length === 0) return;

    const firstRowCells = Array.from(directRows[0].cells);
    if (firstRowCells.length <= 1) {
      showEditorToast('Cannot delete the only remaining column.');
      return;
    }

    directRows.forEach((tr) => {
      const cells = Array.from(tr.cells);
      if (cells[colIndex]) {
        cells[colIndex].remove();
      }
    });

    // Re-normalize remaining column percentages so sum strictly totals 100% without leaving unallocated dead space
    normalizeTableColumnWidths(table);

    setActiveTableCellEl(null);
    const remainingRows = Array.from(table.rows);
    setTableRows(remainingRows.length);
    setTableCols(remainingRows.length > 0 ? Math.max(...remainingRows.map((r) => r.cells.length), 1) : 1);
    syncDomContent();
    const freshRect = getRelativeRect(table);
    setBlockOverlayRect(freshRect);
    setTableOverlayRect(freshRect);
    setActiveTableEl(table);
    setHoveredTableEl(table);
    setActiveBlockEl(table);
    setActiveBlockType('table');
    showEditorToast(`Column ${colIndex + 1} deleted!`, true);
  };

  const handleAddRowAtIndex = (rowIndex: number, position: 'above' | 'below') => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null) || hoveredTableEl;
    if (!table) return;

    const directRows = Array.from(table.rows);
    if (directRows.length === 0) return;

    const targetTr = directRows[rowIndex] || directRows[directRows.length - 1];
    const colCount = Math.max(...directRows.map((r) => r.cells.length), 1);
    const newTr = document.createElement('tr');

    for (let c = 0; c < colCount; c++) {
      const newTd = document.createElement('td');
      newTd.innerHTML = '&nbsp;';
      const refCell = targetTr.cells[c];
      if (refCell) {
        newTd.style.cssText = refCell.style.cssText;
      } else {
        newTd.style.cssText = `padding: 8px 10px; border: 1px solid ${tableBorderColor};`;
      }
      newTr.appendChild(newTd);
    }

    if (position === 'above') {
      targetTr.before(newTr);
    } else {
      targetTr.after(newTr);
    }

    const remainingRows = Array.from(table.rows);
    setTableRows(remainingRows.length);
    setTableCols(remainingRows.length > 0 ? Math.max(...remainingRows.map((r) => r.cells.length), 1) : 1);
    syncDomContent();
    const freshRect = getRelativeRect(table);
    setBlockOverlayRect(freshRect);
    setTableOverlayRect(freshRect);
    setActiveTableEl(table);
    setHoveredTableEl(table);
    setActiveBlockEl(table);
    setActiveBlockType('table');
    showEditorToast('Row added!', true);
  };

  const handleAddColumnAtIndex = (colIndex: number, position: 'left' | 'right') => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null) || hoveredTableEl;
    if (!table) return;

    const directRows = Array.from(table.rows);
    if (directRows.length === 0) return;

    directRows.forEach((tr) => {
      const isHeaderRow = tr.closest('thead') !== null || tr.firstElementChild?.tagName === 'TH';
      const cellTag = isHeaderRow ? 'th' : 'td';
      const newCell = document.createElement(cellTag);
      newCell.innerHTML = '&nbsp;';

      const cells = Array.from(tr.cells);
      const refCell = cells[colIndex] || cells[cells.length - 1];
      if (refCell) {
        newCell.style.cssText = refCell.style.cssText;
        if (position === 'left') {
          refCell.before(newCell);
        } else {
          refCell.after(newCell);
        }
      } else {
        newCell.style.cssText = `padding: 8px 10px; border: 1px solid ${tableBorderColor};`;
        tr.appendChild(newCell);
      }
    });

    // Re-normalize all column percentages across all rows so sum strictly totals 100%
    normalizeTableColumnWidths(table);

    const remainingRows = Array.from(table.rows);
    setTableRows(remainingRows.length);
    setTableCols(remainingRows.length > 0 ? Math.max(...remainingRows.map((r) => r.cells.length), 1) : 1);
    syncDomContent();
    const freshRect = getRelativeRect(table);
    setBlockOverlayRect(freshRect);
    setTableOverlayRect(freshRect);
    setActiveTableEl(table);
    setHoveredTableEl(table);
    setActiveBlockEl(table);
    setActiveBlockType('table');
    showEditorToast('Column added!', true);
  };

  const handleTableColResizeStart = (e: React.PointerEvent, table: HTMLTableElement, colIndex: number) => {
    e.preventDefault();
    e.stopPropagation();

    const directRows = Array.from(table.rows);
    if (directRows.length === 0) return;
    const firstRowCells = Array.from(directRows[0].cells);
    const targetCell = firstRowCells[colIndex];
    if (!targetCell) return;

    const handleEl = e.currentTarget as HTMLElement;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch {}

    const z = zoomScaleRef.current || 1;
    const startX = e.clientX;
    const totalTableWidth = table.getBoundingClientRect().width / z;
    const colStartWidths = firstRowCells.map((c) => c.getBoundingClientRect().width / z);
    const sumWidths = colStartWidths.reduce((a, b) => a + b, 0) || totalTableWidth || 1;
    const startPercentages = colStartWidths.map((w) => (w / sumWidths) * 100);

    table.style.tableLayout = 'fixed';
    table.style.boxSizing = 'border-box';
    table.style.width = table.style.width || '100%';

    // Lock all current column widths in percentages across uniform rows so layout is 100% stable
    directRows.forEach((r) => {
      if (r.cells.length === firstRowCells.length) {
        firstRowCells.forEach((_, idx) => {
          const cell = r.cells[idx];
          if (cell) {
            cell.style.boxSizing = 'border-box';
            cell.style.width = `${startPercentages[idx].toFixed(2)}%`;
          }
        });
      }
    });

    setActiveResizingColIndex(colIndex);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const deltaX = (moveEvt.clientX - startX) / z;
      const minWidthPx = 40;

      if (colIndex < firstRowCells.length - 1) {
        // Internal column boundary: adjust colIndex and colIndex + 1 without touching any other columns
        const w_i = colStartWidths[colIndex];
        const w_next = colStartWidths[colIndex + 1];
        const combinedPct = startPercentages[colIndex] + startPercentages[colIndex + 1];

        // Safe clamping: guarantee neither column shrinks below minWidthPx
        const maxDeltaLeft = Math.max(0, w_i - minWidthPx);
        const maxDeltaRight = Math.max(0, w_next - minWidthPx);
        const clampedDeltaX = Math.max(-maxDeltaLeft, Math.min(maxDeltaRight, deltaX));

        const newWidth_i = w_i + clampedDeltaX;
        const newPct_i = (newWidth_i / sumWidths) * 100;
        const newPct_next = combinedPct - newPct_i;

        directRows.forEach((r) => {
          if (r.cells.length === firstRowCells.length) {
            if (r.cells[colIndex]) {
              r.cells[colIndex].style.width = `${newPct_i.toFixed(2)}%`;
            }
            if (r.cells[colIndex + 1]) {
              r.cells[colIndex + 1].style.width = `${newPct_next.toFixed(2)}%`;
            }
          }
        });
      } else {
        // Last column edge: adjust last column and total table width smoothly
        const w_last = colStartWidths[colIndex];
        const maxDeltaLeft = Math.max(0, w_last - minWidthPx);
        const clampedDeltaX = Math.max(-maxDeltaLeft, deltaX);
        const newWidth_last = w_last + clampedDeltaX;
        const deltaW = newWidth_last - w_last;
        const newTableWidth = Math.max(100, Math.round(totalTableWidth + deltaW));
        table.style.width = `${newTableWidth}px`;

        // Maintain consistent percentages across all columns so sum remains strictly 100%
        const newSumWidths = sumWidths + deltaW;
        directRows.forEach((r) => {
          if (r.cells.length === firstRowCells.length) {
            firstRowCells.forEach((_, k) => {
              if (r.cells[k]) {
                const cellW = k === colIndex ? newWidth_last : colStartWidths[k];
                const cellPct = (cellW / newSumWidths) * 100;
                r.cells[k].style.width = `${cellPct.toFixed(2)}%`;
              }
            });
          }
        });
      }
      setTableOverlayRect(getRelativeRect(table));
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setActiveResizingColIndex(null);
      normalizeTableColumnWidths(table);
      syncDomContent();
      const freshRect = getRelativeRect(table);
      setTableOverlayRect(freshRect);
      setBlockOverlayRect(freshRect);
      showEditorToast(`Column ${colIndex + 1} resized!`, true);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  // Interactive horizontal row height & column height resize handle
  const handleTableRowResizeStart = (e: React.PointerEvent, table: HTMLTableElement, rowIndex: number) => {
    e.preventDefault();
    e.stopPropagation();

    const directRows = Array.from(table.rows);
    if (directRows.length === 0) return;
    const targetRow = directRows[rowIndex];
    if (!targetRow) return;

    const z = zoomScaleRef.current || 1;
    const startY = e.clientY;
    const startRowHeight = targetRow.getBoundingClientRect().height / z;

    setActiveResizingRowIndex(rowIndex);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const deltaY = (moveEvt.clientY - startY) / z;
      const minHeightPx = 20;
      const newHeight = Math.max(minHeightPx, Math.round(startRowHeight + deltaY));

      // Set height on the row and all cells inside this row so the column height expands
      targetRow.style.height = `${newHeight}px`;
      Array.from(targetRow.cells).forEach((c) => {
        c.style.height = `${newHeight}px`;
        c.style.minHeight = `${newHeight}px`;
        c.style.boxSizing = 'border-box';
      });

      // Sum all rows to update total table height
      const totalHeight = directRows.reduce((acc, r, idx) => {
        const h = idx === rowIndex ? newHeight : (r.offsetHeight || parseFloat(r.style.height) || 40);
        return acc + h;
      }, 0);
      table.style.removeProperty('height');
      table.style.minHeight = `${totalHeight}px`;

      const freshRect = getRelativeRect(table);
      setTableOverlayRect(freshRect);
      setBlockOverlayRect(freshRect);
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setActiveResizingRowIndex(null);
      syncDomContent();
      const freshRect = getRelativeRect(table);
      setTableOverlayRect(freshRect);
      setBlockOverlayRect(freshRect);
      showEditorToast(`Row ${rowIndex + 1} / Column height adjusted!`, true);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  // Quick Column / Row Height Adjuster (+ / - px)
  const handleAdjustTableRowHeight = (delta: number, forceAllRows?: boolean) => {
    const table = (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.querySelector('table') as HTMLTableElement | null)) || activeTableEl;
    if (!table) return;
    const rows = Array.from(table.rows);
    if (rows.length === 0) return;

    const targetRow = (activeTableCellEl?.closest('tr') as HTMLTableRowElement | null) || rows[0];
    const curHeight = targetRow.offsetHeight || parseFloat(targetRow.style.height) || 40;
    const newHeight = Math.max(15, curHeight + delta);
    const applyToSingleRow = !forceAllRows && !tableHeightApplyAll && activeTableCellEl && activeTableCellEl.closest('table') === table;

    if (applyToSingleRow) {
      targetRow.style.height = `${newHeight}px`;
      Array.from(targetRow.cells).forEach((c) => {
        c.style.height = `${newHeight}px`;
        c.style.minHeight = `${newHeight}px`;
        c.style.boxSizing = 'border-box';
      });
    } else {
      rows.forEach((r) => {
        r.style.height = `${newHeight}px`;
        Array.from(r.cells).forEach((c) => {
          c.style.height = `${newHeight}px`;
          c.style.minHeight = `${newHeight}px`;
          c.style.boxSizing = 'border-box';
        });
      });
    }

    const totalHeight = rows.reduce((acc, r) => acc + (r.offsetHeight || newHeight), 0);
    table.style.removeProperty('height');
    table.style.minHeight = `${totalHeight}px`;

    syncDomContent();
    const freshRect = getRelativeRect(table);
    setTableOverlayRect(freshRect);
    setBlockOverlayRect(freshRect);
    showEditorToast(`Row height adjusted to ${newHeight}px!`, true);
  };

  // Exact Row / Column Height Setter
  const handleSetTableRowHeight = (targetHeight: number, forceAllRows?: boolean) => {
    const table = (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.querySelector('table') as HTMLTableElement | null)) || activeTableEl;
    if (!table) return;
    const rows = Array.from(table.rows);
    if (rows.length === 0) return;

    const newHeight = Math.max(15, Math.min(600, targetHeight));
    const applyToSingleRow = !forceAllRows && !tableHeightApplyAll && activeTableCellEl && activeTableCellEl.closest('table') === table;

    if (applyToSingleRow) {
      const targetRow = (activeTableCellEl?.closest('tr') as HTMLTableRowElement | null) || rows[0];
      targetRow.style.height = `${newHeight}px`;
      Array.from(targetRow.cells).forEach((c) => {
        c.style.height = `${newHeight}px`;
        c.style.minHeight = `${newHeight}px`;
        c.style.boxSizing = 'border-box';
      });
    } else {
      rows.forEach((r) => {
        r.style.height = `${newHeight}px`;
        Array.from(r.cells).forEach((c) => {
          c.style.height = `${newHeight}px`;
          c.style.minHeight = `${newHeight}px`;
          c.style.boxSizing = 'border-box';
        });
      });
    }

    const totalHeight = rows.reduce((acc, r) => acc + (r.offsetHeight || newHeight), 0);
    table.style.removeProperty('height');
    table.style.minHeight = `${totalHeight}px`;

    syncDomContent();
    const freshRect = getRelativeRect(table);
    setTableOverlayRect(freshRect);
    setBlockOverlayRect(freshRect);
    showEditorToast(`Row height set to ${newHeight}px!`, true);
  };

  const handleAddTableRow = (position: 'below' | 'above' = 'below') => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);
    if (!table) return;

    let targetTr = activeTableCellEl?.closest('tr');
    let tbody = table.querySelector('tbody');
    if (!tbody) {
      tbody = document.createElement('tbody');
      table.appendChild(tbody);
    }

    if (!targetTr) {
      const allRows = table.querySelectorAll('tr');
      targetTr = (allRows[allRows.length - 1] as HTMLTableRowElement | null);
    }

    let colCount = 3;
    if (targetTr) {
      colCount = targetTr.children.length;
    } else {
      const firstRow = table.querySelector('tr');
      if (firstRow) colCount = firstRow.children.length;
    }

    const newTr = document.createElement('tr');
    const isAlt = tableApplyAltRows && tbody.children.length % 2 === 1;
    newTr.style.backgroundColor = isAlt ? tableAltRowBgColor : tableRowBgColor;

    for (let c = 0; c < colCount; c++) {
      const newTd = document.createElement('td');
      newTd.innerHTML = '&nbsp;';
      const refCell = targetTr?.children[c] as HTMLElement | null;
      if (refCell) {
        newTd.style.cssText = refCell.style.cssText;
      } else {
        newTd.style.cssText = `padding: 8px 10px; border: 1px solid ${tableBorderColor};`;
      }
      newTr.appendChild(newTd);
    }

    if (targetTr && position === 'above') {
      targetTr.before(newTr);
    } else if (targetTr && position === 'below') {
      targetTr.after(newTr);
    } else {
      tbody.appendChild(newTr);
    }

    const currentRows = Array.from(table.rows);
    setTableRows(currentRows.length);
    setTableCols(currentRows.length > 0 ? Math.max(...currentRows.map((r) => r.cells.length), 1) : 1);
    syncDomContent();
    setBlockOverlayRect(getRelativeRect(table));
    showEditorToast('Row added!', true);
  };

  const handleDeleteTableRow = () => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);
    if (!table) return;

    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length <= 1) {
      showEditorToast('Cannot delete the only remaining row.');
      return;
    }

    let targetTr = activeTableCellEl?.closest('tr');
    if (!targetTr) {
      targetTr = allRows[allRows.length - 1];
    }

    targetTr.remove();
    setActiveTableCellEl(null);
    const remainingRows = Array.from(table.rows);
    setTableRows(remainingRows.length);
    setTableCols(remainingRows.length > 0 ? Math.max(...remainingRows.map((r) => r.cells.length), 1) : 1);
    syncDomContent();
    setBlockOverlayRect(getRelativeRect(table));
    showEditorToast('Row removed!', true);
  };

  const handleAddTableColumn = (position: 'right' | 'left' = 'right') => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);
    if (!table) return;

    const targetIndex = activeTableCellEl ? activeTableCellEl.cellIndex : -1;
    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length === 0) return;

    allRows.forEach((tr) => {
      const isHeaderRow = tr.closest('thead') !== null || tr.firstElementChild?.tagName === 'TH';
      const cellTag = isHeaderRow ? 'th' : 'td';
      const newCell = document.createElement(cellTag);
      newCell.innerHTML = '&nbsp;';

      const cells = Array.from(tr.children) as HTMLElement[];
      const refCell = targetIndex >= 0 && cells[targetIndex] ? cells[targetIndex] : cells[cells.length - 1];

      if (refCell) {
        newCell.style.cssText = refCell.style.cssText;
      } else {
        newCell.style.cssText = `padding: 8px 10px; border: 1px solid ${tableBorderColor};`;
      }

      if (targetIndex >= 0 && cells[targetIndex]) {
        if (position === 'left') {
          cells[targetIndex].before(newCell);
        } else {
          cells[targetIndex].after(newCell);
        }
      } else {
        tr.appendChild(newCell);
      }
    });

    normalizeTableColumnWidths(table);
    const maxCols = Math.max(...allRows.map((r) => r.children.length));
    setTableCols(maxCols);
    syncDomContent();
    const freshRect = getRelativeRect(table);
    setBlockOverlayRect(freshRect);
    setTableOverlayRect(freshRect);
    showEditorToast('Column added!', true);
  };

  const handleDeleteTableColumn = () => {
    const table = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);
    if (!table) return;

    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length === 0) return;

    const firstRowCells = Array.from(allRows[0].children);
    if (firstRowCells.length <= 1) {
      showEditorToast('Cannot delete the only remaining column.');
      return;
    }

    const targetIndex = activeTableCellEl ? activeTableCellEl.cellIndex : (firstRowCells.length - 1);

    allRows.forEach((tr) => {
      const cells = Array.from(tr.children);
      if (cells[targetIndex]) {
        cells[targetIndex].remove();
      }
    });

    setActiveTableCellEl(null);
    normalizeTableColumnWidths(table);
    const maxCols = Math.max(...allRows.map((r) => r.children.length));
    setTableCols(maxCols);
    syncDomContent();
    const freshRect = getRelativeRect(table);
    setBlockOverlayRect(freshRect);
    setTableOverlayRect(freshRect);
    showEditorToast('Column removed!', true);
  };

  // Open "Set a Table" modal prefilled with target table element's styles & contents
  const openTableSettingsForElement = (tableEl: HTMLTableElement) => {
    setActiveTableEl(tableEl);
    setActiveBlockEl(tableEl);
    setActiveBlockType('table');
    setTableModalMode('edit');

    const directRows = Array.from(tableEl.rows);
    const rowCount = directRows.length > 0 ? directRows.length : 1;
    const maxCols = directRows.length > 0 ? Math.max(...directRows.map((r) => r.cells.length), 1) : 1;
    setTableRows(rowCount);
    setTableCols(maxCols);

    const firstRow = directRows[0];
    const sampleCell = firstRow?.cells[0];
    const existingRowHeight = sampleCell?.style.height ? parseInt(sampleCell.style.height, 10) : (firstRow?.offsetHeight || 40);
    setTableRowHeight(existingRowHeight || 40);

    const styleWidth = tableEl.style.width || tableEl.getAttribute('width') || '100%';
    if (styleWidth.endsWith('%')) {
      setTableWidthValue(parseInt(styleWidth, 10) || 100);
      setTableWidthUnit('Percentage');
    } else if (styleWidth.endsWith('px')) {
      setTableWidthValue(parseInt(styleWidth, 10) || 600);
      setTableWidthUnit('Pixels');
    } else {
      setTableWidthValue(100);
      setTableWidthUnit('Percentage');
    }

    const margin = tableEl.style.margin || '';
    const ml = tableEl.style.marginLeft || '';
    const mr = tableEl.style.marginRight || '';
    const alignAttr = tableEl.getAttribute('align');
    const alignSelf = tableEl.style.alignSelf || '';
    if ((ml === 'auto' && mr === 'auto') || alignAttr === 'center' || alignSelf === 'center' || (margin.includes('auto') && !margin.includes('0 14px') && !margin.includes('14px 0 14px auto') && mr !== '0' && mr !== '0px')) {
      setTableAlign('Center');
    } else if (ml === 'auto' || mr === '0' || mr === '0px' || alignAttr === 'right' || alignSelf === 'flex-end' || margin.includes('14px 0 14px auto')) {
      setTableAlign('Right');
    } else {
      setTableAlign('Left');
    }

    const thead = tableEl.querySelector('thead');
    const hasTopHeader = !!thead || (directRows[0] && directRows[0].querySelector('th') !== null);
    const hasLeftHeader = directRows.length > 0 && directRows.every((r) => r.firstElementChild && r.firstElementChild.tagName === 'TH');
    if (hasTopHeader && hasLeftHeader) {
      setTableHeaderMode('both');
    } else if (hasTopHeader) {
      setTableHeaderMode('top');
    } else if (hasLeftHeader) {
      setTableHeaderMode('left');
    } else {
      setTableHeaderMode('none');
    }

    const firstHeaderCell = tableEl.querySelector('thead th, thead td, th');
    if (firstHeaderCell) {
      const bg = (firstHeaderCell as HTMLElement).style.backgroundColor;
      if (bg) setTableHeaderBgColor(rgbToHex(bg));
      else setTableHeaderBgColor('#f1f5f9');
    } else {
      setTableHeaderBgColor('#f1f5f9');
    }

    const bodyRows = tableEl.querySelectorAll('tbody tr, tr:not(thead tr)');
    if (bodyRows.length > 0) {
      const firstRowEl = bodyRows[0] as HTMLElement;
      const bg = firstRowEl.style.backgroundColor;
      if (bg) setTableRowBgColor(rgbToHex(bg));
      else setTableRowBgColor('#ffffff');

      if (bodyRows.length > 1) {
        const secondRowEl = bodyRows[1] as HTMLElement;
        const altBg = secondRowEl.style.backgroundColor;
        if (altBg && altBg !== bg) {
          setTableApplyAltRows(true);
          setTableAltRowBgColor(rgbToHex(altBg));
        } else {
          setTableApplyAltRows(false);
        }
      }
    }

    const firstCell = tableEl.querySelector('td, th') as HTMLElement | null;
    if (firstCell) {
      const borderTop = firstCell.style.borderTop || tableEl.style.borderTop;
      const borderLeft = firstCell.style.borderLeft || tableEl.style.borderLeft;
      setTableShowHorizontalBorder(!borderTop.includes('none'));
      setTableShowVerticalBorder(!borderLeft.includes('none'));
    } else {
      setTableShowHorizontalBorder(true);
      setTableShowVerticalBorder(true);
    }

    setTableModalOpen(true);
  };

  // Open Button Settings pre-filled from an existing button element
  const openButtonSettingsForElement = (btn: HTMLElement) => {
    setActiveButtonEl(btn);
    setButtonModalMode('edit');
    setButtonLabel(btn.textContent?.trim() || 'Click Here');
    setButtonUrl(btn.getAttribute('href') || '');
    setButtonBgColor(btn.style.backgroundColor ? rgbToHex(btn.style.backgroundColor) : '#2563eb');
    setButtonTextColor(btn.style.color ? rgbToHex(btn.style.color) : '#ffffff');

    const r = btn.style.borderRadius;
    if (r === '0px') setButtonRadius('square');
    else if (r === '9999px') setButtonRadius('pill');
    else setButtonRadius('rounded');

    const parentAlign = (btn.parentElement?.style.textAlign as any) || 'center';
    setButtonAlign(parentAlign);

    const isFull = btn.style.width === '100%' || btn.style.display === 'block';
    setButtonFullWidth(isFull);

    const p = btn.style.padding || '';
    if (p.includes('6px')) setButtonSize('small');
    else if (p.includes('14px')) setButtonSize('large');
    else if (p.includes('18px')) setButtonSize('xlarge');
    else setButtonSize('medium');

    if (btn.style.backgroundColor === 'transparent' || btn.style.border.includes('2px solid')) {
      setButtonVariant('outline');
    } else {
      setButtonVariant('solid');
    }

    setButtonOpenNewTab(btn.getAttribute('target') === '_blank');
    setButtonModalOpen(true);
  };

  // Helper to generate button HTML markup from configured properties
  const generateButtonHtmlSnippet = (
    label: string,
    url: string,
    bgColor: string,
    textColor: string,
    radius: 'square' | 'rounded' | 'pill',
    size: 'small' | 'medium' | 'large' | 'xlarge',
    align: 'left' | 'center' | 'right',
    fullWidth: boolean,
    variant: 'solid' | 'outline' | 'soft',
    newTab: boolean
  ) => {
    let padding = '10px 22px';
    let fontSize = '13px';
    if (size === 'small') {
      padding = '6px 14px';
      fontSize = '11px';
    } else if (size === 'large') {
      padding = '14px 30px';
      fontSize = '15px';
    } else if (size === 'xlarge') {
      padding = '18px 38px';
      fontSize = '17px';
    }

    let borderRadius = '6px';
    if (radius === 'square') borderRadius = '0px';
    else if (radius === 'pill') borderRadius = '9999px';

    let bg = bgColor;
    let color = textColor;
    let border = 'none';
    if (variant === 'outline') {
      bg = 'transparent';
      color = bgColor;
      border = `2px solid ${bgColor}`;
    } else if (variant === 'soft') {
      bg = colorWithOpacity(bgColor, 0.15);
      color = bgColor;
      border = `1px solid ${colorWithOpacity(bgColor, 0.35)}`;
    }

    const targetAttr = newTab ? 'target="_blank" rel="noopener noreferrer"' : '';
    const displayStyle = fullWidth ? 'display: block; width: 100%; box-sizing: border-box; text-align: center;' : 'display: inline-block; box-sizing: border-box;';
    const wrapperMargin = '16px 0';
    const wrapperAlign = fullWidth ? 'center' : align;

    const btnTag = `<a href="${url || '#'}" ${targetAttr} style="${displayStyle} background-color: ${bg}; color: ${color}; border: ${border}; padding: ${padding}; border-radius: ${borderRadius}; font-size: ${fontSize}; font-weight: 600; text-decoration: none; cursor: pointer; box-shadow: 0 2px 4px rgba(0,0,0,0.08); transition: opacity 0.15s ease;">${label || 'Click Here'}</a>`;

    return `<div data-block="button" style="text-align: ${wrapperAlign}; margin: ${wrapperMargin}; width: 100%; max-width: 100%; box-sizing: border-box;">${btnTag}</div>`;
  };

  // Button Settings Form Submission Handler
  const handleSaveButtonSettings = (e: React.FormEvent) => {
    e.preventDefault();

    let padding = '10px 22px';
    let fontSize = '13px';
    if (buttonSize === 'small') {
      padding = '6px 14px';
      fontSize = '11px';
    } else if (buttonSize === 'large') {
      padding = '14px 30px';
      fontSize = '15px';
    } else if (buttonSize === 'xlarge') {
      padding = '18px 38px';
      fontSize = '17px';
    }

    let borderRadius = '6px';
    if (buttonRadius === 'square') borderRadius = '0px';
    else if (buttonRadius === 'pill') borderRadius = '9999px';

    let bg = buttonBgColor;
    let color = buttonTextColor;
    let border = 'none';
    if (buttonVariant === 'outline') {
      bg = 'transparent';
      color = buttonBgColor;
      border = `2px solid ${buttonBgColor}`;
    } else if (buttonVariant === 'soft') {
      bg = colorWithOpacity(buttonBgColor, 0.15);
      color = buttonBgColor;
      border = `1px solid ${colorWithOpacity(buttonBgColor, 0.35)}`;
    }

    if (buttonModalMode === 'edit' && activeButtonEl) {
      activeButtonEl.textContent = buttonLabel || 'Click Here';
      activeButtonEl.setAttribute('href', buttonUrl || '#');
      if (buttonOpenNewTab) {
        activeButtonEl.setAttribute('target', '_blank');
        activeButtonEl.setAttribute('rel', 'noopener noreferrer');
      } else {
        activeButtonEl.removeAttribute('target');
        activeButtonEl.removeAttribute('rel');
      }

      activeButtonEl.style.backgroundColor = bg;
      activeButtonEl.style.color = color;
      activeButtonEl.style.border = border;
      activeButtonEl.style.padding = padding;
      activeButtonEl.style.fontSize = fontSize;
      activeButtonEl.style.borderRadius = borderRadius;
      activeButtonEl.style.display = buttonFullWidth ? 'block' : 'inline-block';
      activeButtonEl.style.width = buttonFullWidth ? '100%' : 'auto';
      activeButtonEl.style.textAlign = 'center';
      activeButtonEl.style.boxSizing = 'border-box';
      const btnFlexVal = buttonAlign === 'left' ? 'flex-start' : buttonAlign === 'right' ? 'flex-end' : 'center';
      activeButtonEl.style.alignSelf = btnFlexVal;
      if (buttonAlign === 'center') {
        activeButtonEl.style.marginLeft = 'auto';
        activeButtonEl.style.marginRight = 'auto';
      } else if (buttonAlign === 'right') {
        activeButtonEl.style.marginLeft = 'auto';
        activeButtonEl.style.marginRight = '0';
      } else {
        activeButtonEl.style.marginLeft = '0';
        activeButtonEl.style.marginRight = 'auto';
      }

      const parentBlock = (activeButtonEl.closest('[data-block="button"]') as HTMLElement) || activeButtonEl.parentElement;
      if (parentBlock) {
        parentBlock.style.textAlign = buttonFullWidth ? 'center' : buttonAlign;
        parentBlock.style.width = '100%';
        parentBlock.style.boxSizing = 'border-box';
        parentBlock.style.alignSelf = btnFlexVal;
        const parentCol = (parentBlock.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null);
        if (parentCol) parentCol.style.alignItems = btnFlexVal;
      }

      syncDomContent();
      if (parentBlock) {
        setBlockOverlayRect(getRelativeRect(parentBlock));
      }
      showEditorToast('Button updated!', true);
    } else {
      // Insert mode: build fresh button markup and insert at drop location or cursor
      const buttonHtml = generateButtonHtmlSnippet(
        buttonLabel,
        buttonUrl,
        buttonBgColor,
        buttonTextColor,
        buttonRadius,
        buttonSize,
        buttonAlign,
        buttonFullWidth,
        buttonVariant,
        buttonOpenNewTab
      );

      const dropInfo = pendingButtonDropRef.current;
      if (dropInfo && dropInfo.targetEl && dropInfo.targetEl.parentNode) {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = buttonHtml.trim();
        const newEl = (wrapper.firstElementChild as HTMLElement) || wrapper;

        const targetEl = dropInfo.targetEl;
        // If target is empty paragraph, replace it directly
        const isEmptyPara = targetEl.tagName === 'P' && (targetEl.innerHTML === '<br>' || targetEl.innerHTML === '' || targetEl.textContent?.trim() === '');
        if (isEmptyPara) {
          targetEl.parentNode.replaceChild(newEl, targetEl);
        } else if (dropInfo.position === 'before') {
          targetEl.before(newEl);
        } else if (dropInfo.position === 'after') {
          targetEl.after(newEl);
        } else if (dropInfo.position === 'left' || dropInfo.position === 'right') {
          insertSideBySide(targetEl, newEl, dropInfo.position);
        } else {
          targetEl.after(newEl);
        }

        pendingButtonDropRef.current = null;
        syncDomContent();
        setActiveBlockEl(newEl);
        setActiveBlockType('button');
        setBlockOverlayRect(getRelativeRect(newEl));
        showEditorToast('Button placed on canvas!', true);
      } else {
        insertHtmlAtCursor(buttonHtml);
        showEditorToast('Button placed on canvas!', true);
      }
    }

    setButtonModalOpen(false);
  };

  // Generate customizable Line Items HTML snippet
  const getLineItemsSnippet = (
    cols: LineItemColumnConfig[] = lineItemsColumns,
    theme: string = lineItemsHeaderTheme,
    density: string = lineItemsDensity,
    showDesc: boolean = lineItemsShowDescription,
    includeUom: boolean = lineItemsIncludeUom,
    zebra: boolean = lineItemsZebra,
    includeTotals: boolean = lineItemsIncludeTotals,
    includeWords: boolean = lineItemsIncludeWords,
    includeBank: boolean = lineItemsIncludeBank,
    displayMode: 'table' | 'without-table' = lineItemsDisplayMode,
    gstMode: 'with-gst' | 'without-gst' = lineItemsGstMode,
    totalsFormat: 'standard-discount' | 'gst-breakdown' = lineItemsTotalsFormat,
    formatting: {
      borderStyle?: LineItemsBorderPreset;
      showOuterBorder?: boolean;
      showHorizontalLines?: boolean;
      showVerticalLines?: boolean;
      showHeaderBottomBorder?: boolean;
      borderColor?: string;
      headerBgColor?: string;
      headerTextColor?: string;
      rowBgColor?: string;
      altRowBgColor?: string;
      includeFillerRow?: boolean;
      fillerHeight?: number;
      spaceBefore?: number;
      spaceAfter?: number;
      totalsTopGap?: number;
    } = {}
  ): string => {
    const borderStyle = formatting.borderStyle ?? lineItemsBorderStyle;
    const showOuterBorder = formatting.showOuterBorder ?? lineItemsShowOuterBorder;
    const showHorizontalLines = formatting.showHorizontalLines ?? lineItemsShowHorizontalLines;
    const showVerticalLines = formatting.showVerticalLines ?? lineItemsShowVerticalLines;
    const showHeaderBottomBorder = formatting.showHeaderBottomBorder ?? lineItemsShowHeaderBottomBorder;
    const borderColor = formatting.borderColor ?? lineItemsBorderColor;
    const headerBgColor = formatting.headerBgColor ?? lineItemsHeaderBgColor;
    const headerTextColor = formatting.headerTextColor ?? lineItemsHeaderTextColor;
    const rowBgColor = formatting.rowBgColor ?? lineItemsRowBgColor;
    const altRowBgColor = formatting.altRowBgColor ?? lineItemsAltRowBgColor;
    const includeFillerRow = formatting.includeFillerRow ?? lineItemsIncludeFillerRow;
    const fillerHeight = formatting.fillerHeight ?? lineItemsFillerHeight;
    const spaceBefore = formatting.spaceBefore ?? lineItemsSpaceBefore;
    const spaceAfter = formatting.spaceAfter ?? lineItemsSpaceAfter;
    const totalsTopGap = formatting.totalsTopGap ?? lineItemsTotalsTopGap;

    const { curTheme, lineColor, tableBorderCss, getThBorder, getTdBorder, toCssStr } = buildLineItemsTableBorders({
      headerTheme: theme,
      showOuterBorder,
      showHorizontalLines,
      showVerticalLines,
      showHeaderBottomBorder,
      borderColor,
      headerBgColor,
      headerTextColor,
    });
    const accentColor = curTheme.bg === 'transparent' || curTheme.bg === '#ffffff' ? '#0f172a' : curTheme.bg;
    const padding = density === 'compact' ? '6px 8px' : density === 'relaxed' ? '12px 14px' : '8px 10px';
    const fontSize = density === 'compact' ? '11px' : density === 'relaxed' ? '13px' : '12px';
    const activeCols = cols.filter((c) => c.enabled);
    if (activeCols.length === 0) return '';

    let itemsContentHtml = '';

    if (displayMode === 'without-table') {
      // Modern itemized row/card list without <table>
      const nonTitleCols = activeCols.filter((c) => c.id !== 'item_number' && c.id !== 'product_name');
      const cardRowDivider = showHorizontalLines ? `1px solid ${lineColor}` : 'none';
      const cardOuterBorder = showOuterBorder ? `1px solid ${lineColor}` : 'none';
      itemsContentHtml = `
  <!-- Header Bar -->
  <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px 14px; background-color: ${curTheme.bg}; color: ${curTheme.color}; border: ${showOuterBorder ? `1px solid ${curTheme.border}` : 'none'}; border-bottom: ${showHeaderBottomBorder ? `1px solid ${curTheme.border}` : 'none'}; border-radius: 8px 8px 0 0; font-weight: 600; font-size: ${fontSize};">
    <div>Item &amp; Description</div>
    <div style="display: flex; gap: 20px; align-items: center;">
      ${nonTitleCols.map((c) => `<span style="min-width: 60px; text-align: ${c.align}; font-weight: 600;">${c.label}</span>`).join('')}
    </div>
  </div>

  <!-- Repeating Items -->
  <div data-line-items-cards="true" data-header-theme="${theme}" data-density="${density}" data-zebra="${zebra}" data-row-bg="${rowBgColor}" data-alt-bg="${altRowBgColor}" data-outer-border="${showOuterBorder}" data-h-lines="${showHorizontalLines}" data-v-lines="${showVerticalLines}" data-header-line="${showHeaderBottomBorder}" data-border-color="${lineColor}" data-space-before="${spaceBefore}" data-space-after="${spaceAfter}" style="border: ${cardOuterBorder}; border-top: none; border-radius: 0 0 8px 8px; overflow: hidden; background-color: ${rowBgColor}; margin-top: 0; margin-bottom: ${includeTotals ? spaceAfter : 0}px;">
    {{#lines}}
    <div style="display: flex; justify-content: space-between; align-items: center; padding: ${padding}; border-bottom: ${cardRowDivider}; background-color: ${rowBgColor};">
      <div style="flex: 1; min-width: 0; padding-right: 16px;">
        <div style="display: flex; align-items: baseline; gap: 8px;">
          ${activeCols.some((c) => c.id === 'item_number') ? `<span style="display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 4px; background: #f1f5f9; color: #475569; font-size: 10px; font-weight: 700;">\${lines.item_number}</span>` : ''}
          <span style="color: #0f172a; font-size: ${fontSize}; font-weight: inherit;">\${lines.product_name}</span>
        </div>
        ${showDesc ? `<div style="font-size: 11px; color: #64748b; margin-top: 3px; padding-left: ${activeCols.some((c) => c.id === 'item_number') ? '30px' : '0'};">\${lines.description}</div>` : ''}
      </div>
      <div style="display: flex; gap: 20px; align-items: center; shrink-0;">
        ${nonTitleCols.map((c) => {
          let val = c.token;
          if (c.id === 'quantity') val = includeUom ? `\${lines.quantity} \${lines.uom}` : `\${lines.quantity}`;
          else if (c.id === 'unit_price') val = `₹\${lines.unit_price}`;
          else if (c.id === 'tax_rate') val = `\${lines.tax_rate}%`;
          else if (c.id === 'discount') val = `\${lines.discount}`;
          else if (c.id === 'tax_amount') val = `₹\${lines.tax_amount}`;
          else if (c.id === 'hsn_code') val = `\${lines.hsn_code}`;
          else if (c.id === 'line_total') val = `<span style="font-weight: 700; color: #0f172a;">₹\${lines.line_total}</span>`;
          return `<span style="min-width: 60px; text-align: ${c.align}; font-size: ${fontSize}; color: #334155;">${val}</span>`;
        }).join('')}
      </div>
    </div>
    {{/lines}}
  </div>`;
    } else {
      // Table Layout
      const totalCols = activeCols.length;
      const thCells = activeCols
        .map(
          (c, idx) =>
            `<th style="padding: ${padding}; ${toCssStr(getThBorder(idx, totalCols))} text-align: ${c.align}; font-weight: 600; width: ${c.width}; box-sizing: border-box; overflow: hidden; word-break: break-word;">${c.label}</th>`
        )
        .join('');

      const tdCells = activeCols
        .map((c, idx) => {
          let content = c.token;
          if (c.id === 'product_name') {
            content = showDesc
              ? `\${lines.product_name}<br/><small style="color: #64748b;">\${lines.description}</small>`
              : `\${lines.product_name}`;
          } else if (c.id === 'quantity') {
            content = includeUom ? `\${lines.quantity} \${lines.uom}` : `\${lines.quantity}`;
          } else if (c.id === 'unit_price') {
            content = `₹\${lines.unit_price}`;
          } else if (c.id === 'tax_rate') {
            content = `\${lines.tax_rate}%`;
          } else if (c.id === 'line_total') {
            content = `<span style="font-weight: 600;">₹\${lines.line_total}</span>`;
          } else if (c.id === 'discount') {
            content = `\${lines.discount}`;
          } else if (c.id === 'tax_amount') {
            content = `₹\${lines.tax_amount}`;
          }
          return `<td style="padding: ${padding}; ${toCssStr(getTdBorder(idx, totalCols, false))} text-align: ${c.align}; box-sizing: border-box; overflow: hidden; word-break: break-word;">${content}</td>`;
        })
        .join('');

      const fillerRowHtml = includeFillerRow
        ? `\n      <tr data-filler-row="true" style="background-color: ${rowBgColor}; height: ${fillerHeight}px;">
        ${activeCols
          .map(
            (_, idx) =>
              `<td style="padding: 0 8px; ${toCssStr(getTdBorder(idx, totalCols, true))} height: ${fillerHeight}px;">&nbsp;</td>`
          )
          .join('')}
      </tr>`
        : '';

      itemsContentHtml = `
  <table data-block="table" data-line-items="true" data-header-theme="${theme}" data-header-bg="${curTheme.bg}" data-header-color="${curTheme.color}" data-density="${density}" data-border-style="${borderStyle}" data-outer-border="${showOuterBorder}" data-h-lines="${showHorizontalLines}" data-v-lines="${showVerticalLines}" data-header-line="${showHeaderBottomBorder}" data-border-color="${lineColor}" data-zebra="${zebra}" data-row-bg="${rowBgColor}" data-alt-bg="${altRowBgColor}" data-filler-row="${includeFillerRow}" data-filler-height="${fillerHeight}" data-space-before="${spaceBefore}" data-space-after="${spaceAfter}" style="width: 100%; max-width: 100%; table-layout: fixed; box-sizing: border-box; border-collapse: collapse; border: ${tableBorderCss}; margin-top: 0; margin-bottom: 0px; font-size: ${fontSize}; background-color: ${rowBgColor};">
    <thead>
      <tr style="background-color: ${curTheme.bg}; color: ${curTheme.color};">
        ${thCells}
      </tr>
    </thead>
    <tbody>
      <tr data-line-row="true" style="background-color: ${rowBgColor};">
        ${tdCells}
      </tr>${fillerRowHtml}
    </tbody>
  </table>`;
    }

    let totalsHtml = '';
    if (includeTotals) {
      const bankCardHtml = includeBank
        ? `<div style="flex: 1 1 0%; min-width: 0; max-width: 48%; box-sizing: border-box; background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 14px; border-radius: 6px; font-size: 11px;">
      <h4 style="margin: 0 0 6px; font-size: 12px; color: #0f172a; font-weight: 700;">Bank Details for Payment:</h4>
      <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
        <div style="flex: 1; min-width: 0;">
          <p style="margin: 2px 0;"><strong>Bank:</strong> \${company.bank_name}</p>
          <p style="margin: 2px 0;"><strong>Account No:</strong> \${company.bank_account_no}</p>
          <p style="margin: 2px 0;"><strong>IFSC Code:</strong> \${company.bank_ifsc}</p>
          <p style="margin: 2px 0;"><strong>Branch:</strong> \${company.bank_branch}</p>
          <p style="margin: 2px 0;"><strong>A/C Holder:</strong> \${company.bank_account_holder}</p>
        </div>
        <div style="flex-shrink: 0; text-align: center;">
          <img src="\${company.payment_qr_url}" alt="Scan to Pay" style="width: 54px; height: 54px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: block;" onerror="this.parentElement.style.display='none'" />
          <span style="font-size: 8px; color: #64748b; font-weight: 600; display: block; margin-top: 2px;">SCAN TO PAY</span>
        </div>
      </div>
    </div>`
        : '';

      const isDiscountOnlyFormat = totalsFormat === 'standard-discount' || gstMode === 'without-gst';
      const summaryRowsHtml = isDiscountOnlyFormat
        ? `<div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;">
        <span>Total:</span>
        <span style="font-weight: 600; color: #1e293b;">₹\${document.subtotal}</span>
      </div>
      <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #16a34a;">
        <span>Discount:</span>
        <span style="font-weight: 600;">- ₹\${document.discount_total}</span>
      </div>`
        : `<div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>Subtotal (Taxable):</span><span style="font-weight: 600; color: #1e293b;">₹\${document.subtotal}</span></div>
      <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>CGST:</span><span>₹\${document.cgst_total}</span></div>
      <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>SGST:</span><span>₹\${document.sgst_total}</span></div>
      <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #16a34a;"><span>Discount:</span><span style="font-weight: 600;">- ₹\${document.discount_total}</span></div>`;

      totalsHtml = `
  <div data-block="totals" data-totals-top-gap="${totalsTopGap}" style="display: flex; justify-content: ${includeBank ? 'space-between' : 'flex-end'}; align-items: flex-start; margin-top: ${totalsTopGap}px; margin-bottom: 0; font-size: 12px; gap: 20px; width: 100%; box-sizing: border-box;">
    ${bankCardHtml}
    <div style="flex: 0 0 ${includeBank ? '48%' : '320px'}; width: ${includeBank ? '48%' : '320px'}; max-width: ${includeBank ? '48%' : '100%'}; box-sizing: border-box; margin-left: auto;">
      ${summaryRowsHtml}
      <div style="display: flex; justify-content: space-between; padding: 10px 0 4px; border-top: 1.5px solid ${accentColor}; margin-top: 6px; font-size: 14px; font-weight: 700; color: #0f172a;">
        <span>Net total:</span>
        <span style="font-size: 15px;">₹\${document.grand_total}</span>
      </div>
      ${includeWords ? `<div style="font-size: 11px; color: #64748b; margin-top: 8px; line-height: 1.4;"><span style="font-weight: 600; color: #475569;">Amount in words:</span> \${document.amount_in_words}</div>` : ''}
    </div>
  </div>`;
    }

    return `
<div data-block="line-items" data-line-items="true" data-layout="${displayMode}" data-gst-mode="${gstMode}" data-totals-format="${totalsFormat}" data-border-style="${borderStyle}" data-zebra="${zebra}" data-row-bg="${rowBgColor}" data-alt-bg="${altRowBgColor}" data-space-before="${spaceBefore}" data-space-after="${spaceAfter}" data-totals-top-gap="${totalsTopGap}" style="width: 100%; box-sizing: border-box; margin-top: ${spaceBefore}px; margin-bottom: ${spaceAfter}px;">
  ${itemsContentHtml}
  ${totalsHtml}
</div>`.trim();
  };

  // Line Items Save Handler (Supports in-place edit, canvas drop, and cursor insert)
  const handleSaveLineItems = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const snippet = getLineItemsSnippet();
    if (!snippet) {
      showEditorToast('Please enable at least one column for the line items component.', false);
      return;
    }

    // 1. In-place edit of existing line items component (prevents duplication)
    let existingTarget: HTMLElement | null = null;
    if (editingLineItemTableElRef.current && editableRef.current?.contains(editingLineItemTableElRef.current)) {
      existingTarget = editingLineItemTableElRef.current;
    } else if (editableRef.current && !pendingLineItemDropRef.current) {
      existingTarget = (editableRef.current.querySelector('[data-block="line-items"], [data-line-items="true"]') ||
        editableRef.current.querySelector('table[data-block="table"]') ||
        Array.from(editableRef.current.querySelectorAll('table')).find((t) => (t.innerHTML || '').includes('lines.'))) as HTMLElement | null;
    }

    if (existingTarget && editableRef.current?.contains(existingTarget)) {
      const outerWrap = existingTarget.closest('[data-block="line-items"]') as HTMLElement | null;
      const oldEl = outerWrap && editableRef.current.contains(outerWrap) ? outerWrap : existingTarget;

      // Clean up any preceding orphaned {{#lines}} or {{/lines}} empty paragraphs / text nodes
      let prevSibling = oldEl.previousElementSibling;
      while (
        prevSibling &&
        (prevSibling.innerHTML.includes('{{#lines}}') ||
          prevSibling.innerHTML.includes('{{/lines}}') ||
          prevSibling.textContent?.includes('{{#lines}}') ||
          prevSibling.textContent?.includes('{{/lines}}') ||
          (prevSibling.tagName === 'P' && !prevSibling.textContent?.trim()))
      ) {
        const toRemove = prevSibling;
        prevSibling = prevSibling.previousElementSibling;
        toRemove.remove();
      }

      // Identify any next sibling totals block or bank details grid that was separate from the table
      const nextTotals =
        oldEl.nextElementSibling?.getAttribute('data-block') === 'totals' ||
        oldEl.nextElementSibling?.classList.contains('totals-bank-grid') ||
        (oldEl.nextElementSibling?.innerHTML || '').includes('document.grand_total') ||
        (oldEl.nextElementSibling?.innerHTML || '').includes('Net total')
          ? oldEl.nextElementSibling
          : null;

      // Preserve any customized Bank Details box from inside existing [data-block="totals"]
      const existingTotalsEl = oldEl.querySelector('[data-block="totals"]') || nextTotals;
      const existingBankCard =
        existingTotalsEl &&
        existingTotalsEl.firstElementChild &&
        (existingTotalsEl.firstElementChild.innerHTML.includes('Bank Details') ||
          existingTotalsEl.firstElementChild.innerHTML.includes('bank_name') ||
          existingTotalsEl.firstElementChild.innerHTML.includes('bank_account'))
          ? (existingTotalsEl.firstElementChild as HTMLElement)
          : null;

      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = snippet.trim();
      const newEl = tempDiv.firstElementChild as HTMLElement;

      if (newEl && oldEl.parentNode) {
        if (existingBankCard && lineItemsIncludeBank) {
          const newTotalsEl = newEl.querySelector('[data-block="totals"]');
          const newBankSlot = newTotalsEl?.firstElementChild;
          if (
            newBankSlot &&
            (newBankSlot.innerHTML.includes('Bank Details') || newBankSlot.innerHTML.includes('bank_name'))
          ) {
            newBankSlot.replaceWith(existingBankCard.cloneNode(true));
          }
        }

        oldEl.parentNode.replaceChild(newEl, oldEl);
        if (nextTotals) nextTotals.remove();

        syncDomContent();
        setActiveBlockEl(newEl);
        setActiveBlockType('line-items');
        setBlockOverlayRect(getRelativeRect(newEl));
        showEditorToast('Line items component updated!', true);
      }
      editingLineItemTableElRef.current = null;
      setLineItemsModalOpen(false);
      return;
    }

    // 2. Pending drop onto canvas
    const dropInfo = pendingLineItemDropRef.current;
    if (dropInfo && dropInfo.targetEl && dropInfo.targetEl.parentNode) {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = snippet.trim();
      const targetEl = dropInfo.targetEl;
      const isEmptyPara =
        targetEl.tagName === 'P' &&
        (targetEl.innerHTML === '<br>' || targetEl.innerHTML === '' || targetEl.textContent?.trim() === '');

      const firstChild = wrapper.firstElementChild as HTMLElement;
      if (isEmptyPara) {
        targetEl.parentNode.replaceChild(firstChild, targetEl);
      } else if (dropInfo.position === 'before') {
        targetEl.parentNode.insertBefore(firstChild, targetEl);
      } else {
        targetEl.after(firstChild);
      }

      pendingLineItemDropRef.current = null;
      syncDomContent();
      if (firstChild) {
        setActiveBlockEl(firstChild);
        setActiveBlockType('line-items');
        setBlockOverlayRect(getRelativeRect(firstChild));
      }
      setLineItemsModalOpen(false);
      showEditorToast('Line items component inserted!', true);
      return;
    }

    insertHtmlAtCursor(snippet);
    setLineItemsModalOpen(false);
    showEditorToast('Line items component inserted!', true);
  };

  // Spacer Settings Form Submission Handler
  const handleSaveSpacerSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSpacerEl) {
      activeSpacerEl.style.height = `${spacerHeight}px`;
      if (spacerStyle === 'blank') {
        activeSpacerEl.style.borderTop = 'none';
      } else if (spacerStyle === 'dashed') {
        activeSpacerEl.style.borderTop = '1px dashed #cbd5e1';
      } else if (spacerStyle === 'solid') {
        activeSpacerEl.style.borderTop = '1px solid #cbd5e1';
      } else if (spacerStyle === 'dotted') {
        activeSpacerEl.style.borderTop = '1px dotted #cbd5e1';
      }
      syncDomContent();
      showEditorToast('Spacer updated!', true);
    }
    setSpacerModalOpen(false);
  };

  // Combine active block with next or previous sibling into a same-row container
  const handleCombineWithSibling = (direction: 'next' | 'prev') => {
    if (!activeBlockEl || !activeBlockEl.parentNode) return;
    const sibling = (direction === 'next'
      ? activeBlockEl.nextElementSibling
      : activeBlockEl.previousElementSibling) as HTMLElement | null;
    if (!sibling) return;

    if (direction === 'next') {
      combineBlocksIntoRow(activeBlockEl, sibling, 'auto');
    } else {
      combineBlocksIntoRow(sibling, activeBlockEl, 'auto');
    }
    syncDomContent();
  };

  // Add an element (Text, Image, Table) beside the active block in the same row
  const handleAddBeside = (type: 'TEXT' | 'IMAGE' | 'TABLE') => {
    if (!activeBlockEl || !activeBlockEl.parentNode) return;
    const snippet = getSnippetForComponent(type);
    if (!snippet) return;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = snippet.trim();
    const newEl = (wrapper.firstElementChild as HTMLElement) || wrapper;
    insertSideBySide(activeBlockEl, newEl, 'right');
    syncDomContent();
  };

  // Move component up or down among vertical siblings
  const handleMoveBlock = (direction: 'up' | 'down') => {
    if (!activeBlockEl) return;
    const target = activeBlockEl;
    if (direction === 'up' && target.previousElementSibling) {
      target.previousElementSibling.before(target);
      setBlockOverlayRect(getRelativeRect(target));
      syncDomContent();
    } else if (direction === 'down' && target.nextElementSibling) {
      target.nextElementSibling.after(target);
      setBlockOverlayRect(getRelativeRect(target));
      syncDomContent();
    }
  };

  // Move column left or right inside a flex row
  const handleMoveColumn = (direction: 'left' | 'right') => {
    if (!activeBlockEl) return;
    const parentRow = getActiveRowContainer(activeBlockEl);
    if (!parentRow) return;

    let col: HTMLElement | null = null;
    if (activeBlockEl.parentElement === parentRow) {
      col = activeBlockEl;
    } else {
      col = activeBlockEl.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null;
    }
    if (!col) return;

    if (direction === 'left' && col.previousElementSibling) {
      col.previousElementSibling.before(col);
      setBlockOverlayRect(getRelativeRect(activeBlockEl));
      syncDomContent();
    } else if (direction === 'right' && col.nextElementSibling) {
      col.nextElementSibling.after(col);
      setBlockOverlayRect(getRelativeRect(activeBlockEl));
      syncDomContent();
    }
  };

  // Break row back into vertical stacked blocks
  const handleBreakRow = () => {
    if (!activeBlockEl) return;
    const row = getActiveRowContainer(activeBlockEl);
    if (!row || !row.parentNode) return;

    const cols = Array.from(row.children) as HTMLElement[];
    const items: HTMLElement[] = [];
    for (const col of cols) {
      const children = Array.from(col.children) as HTMLElement[];
      if (children.length > 0) {
        for (const child of children) {
          (child as HTMLElement).style.width = '100%';
          (child as HTMLElement).style.maxWidth = '100%';
          items.push(child as HTMLElement);
        }
      } else {
        col.style.width = '100%';
        col.style.maxWidth = '100%';
        col.style.flex = 'none';
        items.push(col);
      }
    }

    for (const item of items) {
      row.parentNode.insertBefore(item, row);
    }
    row.remove();
    setActiveBlockEl(items[0] || null);
    syncDomContent();
  };

  // Extract block/image from a multi-column row and place it above the row
  const handlePlaceBlockAboveRow = () => {
    const target = selectedImageEl || activeBlockEl;
    if (!target) return;
    const parentRow = getActiveRowContainer(target);
    if (!parentRow || !parentRow.parentNode) return;

    // Find the column to extract
    let colToExtract: HTMLElement | null = null;
    if (target === parentRow) {
      // Row is selected: find image column or first column
      const children = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
      const imgCol = children.find(
        (c) => c.getAttribute('data-block') === 'image' || !!c.querySelector('img, [data-image-uploader="true"]')
      );
      colToExtract = imgCol || children[0] || null;
    } else {
      let curr: HTMLElement = target;
      while (curr.parentElement && curr.parentElement !== parentRow && curr.parentElement !== editableRef.current) {
        curr = curr.parentElement;
      }
      if (curr.parentElement === parentRow) {
        colToExtract = curr;
      }
    }

    if (!colToExtract) return;

    const imgEl = colToExtract.querySelector('img');
    const newBlock = document.createElement('div');
    newBlock.style.margin = '8px 0';
    newBlock.style.width = '100%';
    newBlock.style.boxSizing = 'border-box';

    if (imgEl && colToExtract.textContent?.trim().length === 0) {
      newBlock.setAttribute('data-block', 'image');
      newBlock.setAttribute('contenteditable', 'false');
      newBlock.style.textAlign = 'left';
      const clonedImg = imgEl.cloneNode(true) as HTMLImageElement;
      clonedImg.style.marginTop = '0';
      clonedImg.style.verticalAlign = 'top';
      newBlock.appendChild(clonedImg);
    } else {
      newBlock.setAttribute('data-block', colToExtract.getAttribute('data-block') || 'text');
      newBlock.innerHTML = colToExtract.innerHTML;
    }

    parentRow.parentNode.insertBefore(newBlock, parentRow);
    colToExtract.remove();

    const remainingCols = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
    if (remainingCols.length === 1) {
      remainingCols[0].style.flex = '1 1 100%';
      remainingCols[0].style.width = '100%';
    } else if (remainingCols.length === 0) {
      parentRow.remove();
    }

    setActiveBlockEl(newBlock);
    if (imgEl) {
      const placedImg = newBlock.querySelector('img');
      setSelectedImageEl((placedImg as HTMLImageElement) || null);
    }
    setBlockOverlayRect(getRelativeRect(newBlock));
    syncDomContent();
  };

  // Drag handle between adjacent columns to smoothly redistribute column widths
  const handleStartColumnSplitter = (
    e: React.PointerEvent,
    row: HTMLElement,
    col1: HTMLElement,
    col2: HTMLElement
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const handleEl = e.currentTarget as HTMLElement;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch {}

    const rowRect = row.getBoundingClientRect();
    const rowWidth = rowRect.width;
    const origUserSelect = document.body.style.userSelect;
    const origCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const onPointerMove = (moveEvt: PointerEvent) => {
      const mouseX = moveEvt.clientX - rowRect.left;
      const ratio = Math.max(0.1, Math.min(0.9, mouseX / rowWidth));
      const leftPct = Math.round(ratio * 100);
      const rightPct = 100 - leftPct;

      col1.style.flex = `0 0 ${leftPct}%`;
      col1.style.maxWidth = `${leftPct}%`;
      col1.style.width = `${leftPct}%`;
      col1.style.boxSizing = 'border-box';

      col2.style.flex = `0 0 ${rightPct}%`;
      col2.style.maxWidth = `${rightPct}%`;
      col2.style.width = `${rightPct}%`;
      col2.style.boxSizing = 'border-box';

      setSplitterDragRatio({ left: leftPct, right: rightPct });
      if (activeBlockEl) {
        setBlockOverlayRect(getRelativeRect(activeBlockEl));
      }
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      try {
        handleEl.releasePointerCapture(upEvt.pointerId);
      } catch {}
      document.body.style.userSelect = origUserSelect;
      document.body.style.cursor = origCursor;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      setSplitterDragRatio(null);
      if (activeBlockEl) {
        setBlockOverlayRect(getRelativeRect(activeBlockEl));
      }
      syncDomContent();
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // 1-Click Column Ratio Presets (e.g. 20/80 Logo+Header, 25/75, 50/50)
  const handleSetColumnRatio = (col1: HTMLElement, col2: HTMLElement, leftPct: number, rightPct: number) => {
    col1.style.flex = `0 0 ${leftPct}%`;
    col1.style.maxWidth = `${leftPct}%`;
    col1.style.width = `${leftPct}%`;
    col1.style.boxSizing = 'border-box';

    col2.style.flex = `0 0 ${rightPct}%`;
    col2.style.maxWidth = `${rightPct}%`;
    col2.style.width = `${rightPct}%`;
    col2.style.boxSizing = 'border-box';

    if (activeBlockEl) {
      setBlockOverlayRect(getRelativeRect(activeBlockEl));
    }
    syncDomContent();
  };

  const openColumnsModalForEdit = (blockEl?: HTMLElement | null) => {
    const target = blockEl || activeBlockEl;
    const parentRow = getActiveRowContainer(target);
    if (parentRow) {
      const curGap = parseInt(parentRow.style.gap || '20', 10) || 20;
      setColumnGap(curGap);
      const cols = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
      setColumnCount(cols.length || 2);
    }
    setColumnsModalMode('edit');
    setColumnsModalOpen(true);
  };

  const handleSaveColumnsModal = () => {
    if (columnsModalMode === 'insert') {
      let widths: string[] = [];
      if (columnCount === 2) {
        if (columnRatio === '33-67') widths = ['33.333%', '66.667%'];
        else if (columnRatio === '67-33') widths = ['66.667%', '33.333%'];
        else if (columnRatio === '25-75') widths = ['25%', '75%'];
        else if (columnRatio === '75-25') widths = ['75%', '25%'];
        else widths = ['50%', '50%'];
      } else if (columnCount === 3) {
        if (columnRatio === '25-50-25') widths = ['25%', '50%', '25%'];
        else if (columnRatio === '50-25-25') widths = ['50%', '25%', '25%'];
        else widths = ['33.333%', '33.333%', '33.333%'];
      } else if (columnCount === 4) {
        widths = ['25%', '25%', '25%', '25%'];
      } else {
        widths = ['100%'];
      }

      const colsHtml = widths
        .map((w, idx) => {
          return `<div data-col="true" style="flex: 1 1 ${w}; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px;">${getColumnPlaceholderHtml(idx + 1)}</div>`;
        })
        .join('');

      const columnsContainerHtml = `<div data-block="columns" style="display: flex; gap: ${columnGap}px; align-items: flex-start; margin: 16px 0; width: 100%; max-width: 100%; box-sizing: border-box;">${colsHtml}</div>`;

      if (pendingColumnDropRef.current && pendingColumnDropRef.current.targetEl) {
        const { targetEl, position } = pendingColumnDropRef.current;
        const temp = document.createElement('div');
        temp.innerHTML = columnsContainerHtml;
        const newEl = temp.firstElementChild as HTMLElement;
        if (position === 'before') {
          targetEl.before(newEl);
        } else if (position === 'after') {
          targetEl.after(newEl);
        } else if (position === 'left' || position === 'right') {
          insertSideBySide(targetEl, newEl, position);
        } else {
          targetEl.appendChild(newEl);
        }
        pendingColumnDropRef.current = null;
        setActiveBlockEl(newEl);
        setActiveBlockType('columns');
      } else {
        insertHtmlAtCursor(columnsContainerHtml);
      }
      syncDomContent();
      setColumnsModalOpen(false);
      showEditorToast(`Inserted ${columnCount}-column layout with ${columnGap}px gap!`, true);
    } else {
      // Edit mode: apply gap, column count, and ratios to parentRow
      const parentRow = getActiveRowContainer(activeBlockEl);
      if (parentRow) {
        parentRow.style.gap = `${columnGap}px`;
        const cols = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);

        // Add new columns if columnCount was increased
        while (cols.length < columnCount) {
          const newCol = document.createElement('div');
          newCol.setAttribute('data-col', 'true');
          newCol.style.cssText = 'flex: 1 1 0%; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px;';
          newCol.innerHTML = getColumnPlaceholderHtml(cols.length + 1);
          parentRow.appendChild(newCol);
          cols.push(newCol);
        }

        // Apply width distributions based on columnCount and ratio
        if (columnCount === 2 && cols.length >= 2) {
          if (columnRatio === '33-67') handleSetColumnRatio(cols[0], cols[1], 33, 67);
          else if (columnRatio === '67-33') handleSetColumnRatio(cols[0], cols[1], 67, 33);
          else if (columnRatio === '25-75') handleSetColumnRatio(cols[0], cols[1], 25, 75);
          else if (columnRatio === '75-25') handleSetColumnRatio(cols[0], cols[1], 75, 25);
          else handleSetColumnRatio(cols[0], cols[1], 50, 50);
        } else if (columnCount === 3 && cols.length >= 3) {
          if (columnRatio === '25-50-25') {
            cols[0].style.flex = '0 0 25%'; cols[0].style.maxWidth = '25%';
            cols[1].style.flex = '0 0 50%'; cols[1].style.maxWidth = '50%';
            cols[2].style.flex = '0 0 25%'; cols[2].style.maxWidth = '25%';
          } else if (columnRatio === '50-25-25') {
            cols[0].style.flex = '0 0 50%'; cols[0].style.maxWidth = '50%';
            cols[1].style.flex = '0 0 25%'; cols[1].style.maxWidth = '25%';
            cols[2].style.flex = '0 0 25%'; cols[2].style.maxWidth = '25%';
          } else {
            cols.slice(0, 3).forEach((c) => { c.style.flex = '1 1 0%'; c.style.maxWidth = '33.333%'; });
          }
        } else {
          cols.forEach((c) => {
            c.style.flex = '1 1 0%';
            c.style.maxWidth = `${Math.round(100 / cols.length)}%`;
          });
        }
      }
      syncDomContent();
      setColumnsModalOpen(false);
      showEditorToast(`Updated layout to ${columnCount} columns with ${columnGap}px gap!`, true);
    }
  };

  // Clamps floating toolbar left position so it stays strictly within the visible canvas width without causing scroll
  const getClampedToolbarLeft = (
    overlayRect: { left: number; width: number } | null,
    approxWidth: number = 260
  ): number => {
    if (!overlayRect) return 0;
    const paperWidth = paperWidthRef.current || canvasWidthPx || 800;
    const halfBar = approxWidth / 2;
    const elementCenter = overlayRect.left + overlayRect.width / 2;
    const clampedCenter = Math.max(halfBar + 12, Math.min(paperWidth - halfBar - 12, elementCenter));
    return clampedCenter - overlayRect.left;
  };

  // Auto-close popovers on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-toolbar-dropdown="block"]')) setBlockDropdownOpen(false);
      if (!target.closest('[data-toolbar-dropdown="font"]')) setFontDropdownOpen(false);
      if (!target.closest('[data-toolbar-dropdown="size"]')) setSizeDropdownOpen(false);
      if (!target.closest('[data-toolbar-dropdown="color"]')) setColorPickerOpen(false);
      if (!target.closest('[data-toolbar-dropdown="highlight"]')) setHighlightPickerOpen(false);
      if (!target.closest('[data-toolbar-dropdown="align"]')) setAlignDropdownOpen(false);
      if (!target.closest('[data-toolbar-dropdown="margin"]')) setMarginDropdownOpen(false);
      if (!target.closest('[data-toolbar-dropdown="spacing"]')) setToolbarSpacingDropdownOpen(false);
      if (!target.closest('[data-toolbar-dropdown="zoom"]')) setZoomDropdownOpen(false);
      if (!target.closest('[data-mention-module-dropdown="true"]')) setIsMentionModuleOpen(false);
      if (!target.closest('[data-toolbar-dropdown="block-spacing-align"]')) setBlockSpacingOpen(false);
      if (!target.closest('[data-toolbar-dropdown="table-height"]')) setTableHeightMenuOpen(false);
      if (!target.closest('[data-toolbar-dropdown="image-spacing-align"]')) setFloatingImageAlignOpen(false);

      if (!target.closest('[data-block-resize-overlay="true"]') && !target.closest('[data-image-overlay="true"]')) {
        setFloatingWidthDropdownOpen(false);
        setFloatingAlignDropdownOpen(false);
        setFloatingImageSizeOpen(false);
        setFloatingImageAlignOpen(false);
        setFloatingImageLayoutOpen(false);
        setBlockSpacingOpen(false);
        setTableHeightMenuOpen(false);
      }
      if (!target.closest('#inline-hash-mention-popup') && !target.closest('[data-toolbar-button="merge-token"]') && !target.closest('button[title*="Merge Field"]') && inlineMention.active) {
        setInlineMention((prev) => ({ ...prev, active: false }));
      }
      const isToolbarClick =
        target.closest('[data-editor-toolbar="true"]') ||
        target.closest('[data-toolbar-dropdown]') ||
        target.closest('[data-table-toolbar="true"]') ||
        target.closest('[data-toolbar-button]') ||
        target.closest('[data-radix-popper-content-wrapper]') ||
        target.closest('.popover');
      if (!isToolbarClick && !target.closest('table') && !editableRef.current?.contains(target)) {
        setActiveTableEl(null);
        setActiveTableCellEl(null);
      }
      if (!target.closest('[data-image-overlay="true"]') && !target.closest('img')) {
        setSelectedImageEl(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [inlineMention.active]);

  // Save current DOM selection so toolbar actions and modals don't lose caret position
  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
      const node = sel.anchorNode;
      const el = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement) as HTMLElement | null;
      if (el && editableRef.current?.contains(el)) {
        const cell = el.closest('td, th') as HTMLTableCellElement | null;
        if (cell) {
          activeTableCellRef.current = cell;
          setActiveTableCellEl(cell);
          const tbl = cell.closest('table');
          if (tbl) setActiveTableEl(tbl);
        } else {
          activeTableCellRef.current = null;
          setActiveTableCellEl(null);
          if (!el.closest('table')) {
            setActiveTableEl(null);
          }
        }
      }
    }
  };

  const restoreSelection = () => {
    const rootEl = editableRef.current;
    if (rootEl && document.activeElement !== rootEl && !rootEl.contains(document.activeElement)) {
      try {
        rootEl.focus({ preventScroll: true });
      } catch {
        rootEl.focus();
      }
    }
    const sel = window.getSelection();
    if (sel && savedSelectionRef.current) {
      try {
        sel.removeAllRanges();
        sel.addRange(savedSelectionRef.current);
      } catch {
        // Ignore stale detached range
      }
    }
  };

  useEffect(() => {
    const handleDocumentSelectionChange = () => {
      const rootEl = editableRef.current;
      if (!rootEl) return;
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && rootEl.contains(sel.anchorNode)) {
        savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
        const node = sel.anchorNode;
        const el = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement) as HTMLElement | null;
        if (el && rootEl.contains(el)) {
          const cell = el.closest('td, th') as HTMLTableCellElement | null;
          if (cell) {
            activeTableCellRef.current = cell;
            setActiveTableCellEl(cell);
            const tbl = cell.closest('table');
            if (tbl) setActiveTableEl(tbl);
          }
          if (document.activeElement?.getAttribute('aria-label') !== 'Font size in points') {
            try {
              const inlineFontSize = el.style?.fontSize || el.closest('[style*="font-size"]')?.getAttribute('style')?.match(/font-size:\s*([^;!]+)/i)?.[1];
              if (inlineFontSize) {
                const pt = parseFontSizePt(inlineFontSize);
                if (pt !== null) {
                  setCurrentFontSize(`${pt} pt`);
                  setFontSizeInput(String(pt));
                }
              }
            } catch {}
          }
        }
      }
    };
    document.addEventListener('selectionchange', handleDocumentSelectionChange);
    return () => document.removeEventListener('selectionchange', handleDocumentSelectionChange);
  }, []);

  // Synchronize internal DOM HTML directly to state and parent onChange
  const syncDomContent = (skipHistory = false) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (editableRef.current) {
      isInternalEditRef.current = true;
      const updated = getCleanHtml(editableRef.current);
      lastLoadedHtmlRef.current = updated;
      setHtmlContent(updated);
      saveSelection();
      emitChange(updated, cssContent);
      if (!skipHistory) {
        pushHistory(updated, cssContent);
      }

      // Background optimization: automatically convert any inlined data URIs on canvas to clean server asset URLs
      const dataUriImgs = Array.from(editableRef.current.querySelectorAll('img')).filter(
        (i) => i.src?.startsWith('data:image/') && !i.src?.startsWith('data:image/svg+xml') && i.src.length > 500
      );
      if (dataUriImgs.length > 0) {
        Promise.all(
          dataUriImgs.map(async (img) => {
            const uploaded = await uploadTemplateImageAsset(img.src, img.alt || 'template-image.png');
            if (uploaded?.url && uploaded.url.startsWith('/api/v1/templates/images/')) {
              img.src = uploaded.url;
            }
          })
        ).then(() => {
          if (editableRef.current && editableRef.current.isConnected) {
            isInternalEditRef.current = true;
            const cleanUpdated = getCleanHtml(editableRef.current);
            lastLoadedHtmlRef.current = cleanUpdated;
            setHtmlContent(cleanUpdated);
            emitChange(cleanUpdated, cssContent);
          }
        });
      }
    }
  };

  // Apply document canvas margins, strip duplicate inner wrapper padding, and persist to CSS
  const handleApplyDocumentPadding = (val: number) => {
    setDocumentPaddingPx(val);
    if (paperRef.current) {
      paperRef.current.style.padding = `${val}px`;
    }
    // Remove redundant inner padding from the template's root wrapper
    if (editableRef.current) {
      const rootChild = editableRef.current.firstElementChild as HTMLElement | null;
      if (rootChild && rootChild.style.padding && rootChild.style.padding !== '0px') {
        rootChild.style.padding = '0px';
      }
    }
    // Persist margin to CSS rule
    let updatedCss = cssContent;
    if (/(--document-margin:\s*)\d+px/.test(updatedCss)) {
      updatedCss = updatedCss.replace(/(--document-margin:\s*)\d+px/, `$1${val}px`);
    } else if (/@page\s*\{[^}]*margin:\s*\d+px[^}]*\}/.test(updatedCss)) {
      updatedCss = updatedCss.replace(/(@page\s*\{[^}]*margin:\s*)\d+px([^}]*\})/, `$1${val}px$2`);
    } else {
      updatedCss = `${updatedCss.trim()}\n/* Document Margins */\n:root { --document-margin: ${val}px; }\n@page { margin: ${val}px; }\n`;
    }
    setCssContent(updatedCss);
    if (editableRef.current) {
      const clean = getCleanHtml(editableRef.current);
      lastLoadedHtmlRef.current = clean;
      setHtmlContent(clean);
      emitChange(clean, updatedCss);
      pushHistory(clean, updatedCss);
    }
  };

  const handleToggleCodeView = () => {
    if (viewMode === 'visual') {
      // Switching from visual to code: read latest HTML directly from DOM
      if (editableRef.current) {
        const latest = getCleanHtml(editableRef.current);
        setHtmlContent(latest);
        lastLoadedHtmlRef.current = latest;
        emitChange(latest, cssContent);
        pushHistory(latest, cssContent);
      }
      setViewMode('code');
    } else {
      // Switching back to visual: immediately sync textarea content to DOM
      if (editableRef.current) {
        editableRef.current.innerHTML = htmlContent;
        lastLoadedHtmlRef.current = htmlContent;
        emitChange(htmlContent, cssContent);
        pushHistory(htmlContent, cssContent);
      }
      setViewMode('visual');
    }
  };

  const getRelativeRect = useCallback((el: HTMLElement) => {
    if (!paperRef.current) return null;
    const paperBounds = paperRef.current.getBoundingClientRect();
    const elBounds = el.getBoundingClientRect();
    return unscaleRectByZoom(elBounds, paperBounds, zoomScaleRef.current || 1);
  }, []);

  // Helper to mark DOM element selection attributes
  const updateElementSelectionAttrs = (
    btn: HTMLElement | null,
    spacer: HTMLElement | null,
    block: HTMLElement | null
  ) => {
    if (!editableRef.current) return;
    editableRef.current.querySelectorAll('[data-selected-button="true"]').forEach((el) => el.removeAttribute('data-selected-button'));
    editableRef.current.querySelectorAll('[data-selected-spacer="true"]').forEach((el) => el.removeAttribute('data-selected-spacer'));
    editableRef.current.querySelectorAll('[data-selected-block="true"]').forEach((el) => el.removeAttribute('data-selected-block'));

    if (btn) btn.setAttribute('data-selected-button', 'true');
    if (spacer) spacer.setAttribute('data-selected-spacer', 'true');
    if (block) block.setAttribute('data-selected-block', 'true');
  };

  const syncBackgroundStateFromElement = (el: HTMLElement | null) => {
    if (!el) return;
    const themeId = el.getAttribute('data-theme-id');
    if (themeId) {
      setSelectedThemeId(themeId);
      const theme = BACKGROUND_THEME_PRESETS.find((t) => t.id === themeId);
      if (theme) setSelectedBgColor(theme.style.backgroundColor);
    } else {
      setSelectedThemeId(null);
      if (el.style.backgroundColor && el.style.backgroundColor !== 'transparent') {
        setSelectedBgColor(el.style.backgroundColor);
      }
    }
    const storedOpacity = el.getAttribute('data-bg-opacity');
    if (storedOpacity) {
      const num = parseInt(storedOpacity, 10);
      if (!isNaN(num)) setBgOpacity(num);
    } else {
      setBgOpacity(100);
    }
  };

  const handleSelectBgTargetScope = (scope: 'document' | 'block' | 'sheet') => {
    setBgTargetScope(scope);
    let targetEl: HTMLElement | null = null;
    if (scope === 'document') {
      targetEl = paperRef.current;
    } else if (scope === 'sheet') {
      targetEl =
        (editableRef.current?.querySelector('.swipe-invoice-sheet') as HTMLElement | null) ||
        (editableRef.current?.firstElementChild instanceof HTMLElement ? editableRef.current.firstElementChild : null);
    } else if (scope === 'block') {
      targetEl = activeBlockEl;
    }
    syncBackgroundStateFromElement(targetEl);
  };

  const handleRemoveBackground = () => {
    setSelectedThemeId(null);
    setSelectedBgColor('transparent');
    setBgOpacity(100);

    const applyRemoval = (el: HTMLElement, isDocument: boolean) => {
      el.style.backgroundColor = isDocument ? '#ffffff' : 'transparent';
      el.style.backgroundImage = 'none';
      el.removeAttribute('data-theme-id');
      el.removeAttribute('data-bg-opacity');
    };

    if (bgTargetScope === 'document') {
      if (paperRef.current) applyRemoval(paperRef.current, true);
      if (editableRef.current) applyRemoval(editableRef.current, false);
    } else if (bgTargetScope === 'sheet') {
      const sheet = editableRef.current?.querySelector('.swipe-invoice-sheet') as HTMLElement | null;
      if (sheet) {
        applyRemoval(sheet, false);
      } else if (editableRef.current?.firstElementChild instanceof HTMLElement) {
        applyRemoval(editableRef.current.firstElementChild, false);
      }
    } else if (bgTargetScope === 'block') {
      if (activeBlockEl) {
        applyRemoval(activeBlockEl, false);
      } else if (editableRef.current) {
        const candidates = extractDropCandidateBlocks(editableRef.current);
        if (candidates.length > 0) {
          applyRemoval(candidates[0], false);
        }
      }
    }
    syncDomContent();
  };

  const applyBackgroundColor = (color: string, opacity: number = bgOpacity) => {
    setSelectedBgColor(color);
    setSelectedThemeId(null);

    const isPageScope = bgTargetScope === 'document' || bgTargetScope === 'sheet';
    const effectiveColor =
      color === 'transparent'
        ? 'transparent'
        : isPageScope
        ? blendColorWithWhite(color, opacity)
        : colorWithOpacity(color, opacity);

    const applyToElement = (el: HTMLElement) => {
      el.style.backgroundColor = effectiveColor;
      el.style.backgroundImage = 'none';
      el.removeAttribute('data-theme-id');
      el.setAttribute('data-bg-opacity', String(opacity));
    };

    if (bgTargetScope === 'document') {
      if (paperRef.current) applyToElement(paperRef.current);
      if (editableRef.current) {
        editableRef.current.style.backgroundColor = 'transparent';
        editableRef.current.style.backgroundImage = 'none';
        editableRef.current.removeAttribute('data-theme-id');
        editableRef.current.removeAttribute('data-bg-opacity');
      }
    } else if (bgTargetScope === 'sheet') {
      const sheet = editableRef.current?.querySelector('.swipe-invoice-sheet') as HTMLElement | null;
      if (sheet) {
        applyToElement(sheet);
      } else if (editableRef.current?.firstElementChild instanceof HTMLElement) {
        applyToElement(editableRef.current.firstElementChild);
      }
    } else if (bgTargetScope === 'block') {
      if (activeBlockEl) {
        applyToElement(activeBlockEl);
        if (color !== 'transparent' && (!activeBlockEl.style.padding || activeBlockEl.style.padding === '0px')) {
          activeBlockEl.style.padding = '16px';
          activeBlockEl.style.borderRadius = '8px';
        }
      } else if (editableRef.current) {
        const candidates = extractDropCandidateBlocks(editableRef.current);
        if (candidates.length > 0) {
          applyToElement(candidates[0]);
          candidates[0].style.padding = '16px';
          candidates[0].style.borderRadius = '8px';
        }
      }
    }
    syncDomContent();
  };

  const applyBackgroundTheme = (preset: BackgroundThemePreset | null, opacity: number = bgOpacity) => {
    if (!preset) {
      handleRemoveBackground();
      return;
    }

    setSelectedThemeId(preset.id);
    setSelectedBgColor(preset.style.backgroundColor);

    const isPageScope = bgTargetScope === 'document' || bgTargetScope === 'sheet';
    const effectiveColor = isPageScope
      ? blendColorWithWhite(preset.style.backgroundColor, opacity)
      : colorWithOpacity(preset.style.backgroundColor, opacity);

    const effectiveBgImage = scalePatternOpacity(preset.style.backgroundImage || 'none', opacity);

    const applyToElement = (el: HTMLElement) => {
      el.style.backgroundColor = effectiveColor;
      el.style.backgroundImage = effectiveBgImage;
      el.style.backgroundSize = preset.style.backgroundSize || 'auto';
      el.style.backgroundPosition = preset.style.backgroundPosition || '0 0';
      el.style.backgroundRepeat = preset.style.backgroundRepeat || 'repeat';
      el.setAttribute('data-theme-id', preset.id);
      el.setAttribute('data-bg-opacity', String(opacity));
    };

    if (bgTargetScope === 'document') {
      if (paperRef.current) applyToElement(paperRef.current);
      if (editableRef.current) {
        editableRef.current.style.backgroundColor = 'transparent';
        editableRef.current.style.backgroundImage = 'none';
        editableRef.current.removeAttribute('data-theme-id');
        editableRef.current.removeAttribute('data-bg-opacity');
      }
    } else if (bgTargetScope === 'sheet') {
      const sheet = editableRef.current?.querySelector('.swipe-invoice-sheet') as HTMLElement | null;
      if (sheet) {
        applyToElement(sheet);
      } else if (editableRef.current?.firstElementChild instanceof HTMLElement) {
        applyToElement(editableRef.current.firstElementChild);
      }
    } else if (bgTargetScope === 'block') {
      if (activeBlockEl) {
        applyToElement(activeBlockEl);
        if (!activeBlockEl.style.padding || activeBlockEl.style.padding === '0px') {
          activeBlockEl.style.padding = '16px';
          activeBlockEl.style.borderRadius = '8px';
        }
      } else if (editableRef.current) {
        const candidates = extractDropCandidateBlocks(editableRef.current);
        if (candidates.length > 0) {
          applyToElement(candidates[0]);
          candidates[0].style.padding = '16px';
          candidates[0].style.borderRadius = '8px';
        }
      }
    }
    syncDomContent();
  };

  const handleOpacityChange = (newOpacity: number) => {
    setBgOpacity(newOpacity);

    // 1. Check if selectedThemeId is set in React state
    let themeToApply = selectedThemeId
      ? BACKGROUND_THEME_PRESETS.find((t) => t.id === selectedThemeId)
      : null;

    // 2. If not, inspect target element's data-theme-id
    if (!themeToApply) {
      let targetEl: HTMLElement | null = null;
      if (bgTargetScope === 'document') {
        targetEl = paperRef.current;
      } else if (bgTargetScope === 'sheet') {
        targetEl =
          (editableRef.current?.querySelector('.swipe-invoice-sheet') as HTMLElement | null) ||
          (editableRef.current?.firstElementChild instanceof HTMLElement ? editableRef.current.firstElementChild : null);
      } else if (bgTargetScope === 'block') {
        targetEl = activeBlockEl;
      }
      const existingThemeId = targetEl?.getAttribute('data-theme-id');
      if (existingThemeId) {
        themeToApply = BACKGROUND_THEME_PRESETS.find((t) => t.id === existingThemeId) || null;
        if (themeToApply) {
          setSelectedThemeId(existingThemeId);
        }
      }
    }

    if (themeToApply) {
      applyBackgroundTheme(themeToApply, newOpacity);
      return;
    }

    // 3. Solid color fallback
    if (selectedBgColor && selectedBgColor !== 'transparent') {
      applyBackgroundColor(selectedBgColor, newOpacity);
    }
  };

  const updateBlockBorder = (
    style: 'none' | 'solid' | 'dashed' | 'dotted',
    width: number = blockBorderWidth,
    color: string = blockBorderColor,
    radius: string = blockBorderRadius
  ) => {
    if (!activeBlockEl) return;
    setBlockBorderStyle(style);
    setBlockBorderWidth(width);
    setBlockBorderColor(color);
    setBlockBorderRadius(radius);

    if (style === 'none') {
      activeBlockEl.style.borderStyle = 'none';
      activeBlockEl.style.borderWidth = '0px';
    } else {
      activeBlockEl.style.borderStyle = style;
      activeBlockEl.style.borderWidth = `${width}px`;
      activeBlockEl.style.borderColor = color;
      activeBlockEl.style.borderRadius = radius;
      if (!activeBlockEl.style.padding || activeBlockEl.style.padding === '0px') {
        activeBlockEl.style.padding = '12px';
      }
    }
    syncDomContent();
  };

  const updateBlockBorderWidth = (width: number) => {
    if (!activeBlockEl) return;
    setBlockBorderWidth(width);
    activeBlockEl.style.borderWidth = `${width}px`;
    if (blockBorderStyle === 'none') {
      setBlockBorderStyle('solid');
      activeBlockEl.style.borderStyle = 'solid';
      activeBlockEl.style.borderColor = blockBorderColor;
      if (!activeBlockEl.style.padding || activeBlockEl.style.padding === '0px') {
        activeBlockEl.style.padding = '12px';
      }
    }
    syncDomContent();
  };

  const updateBlockBorderColor = (color: string) => {
    if (!activeBlockEl) return;
    setBlockBorderColor(color);
    activeBlockEl.style.borderColor = color;
    if (blockBorderStyle === 'none') {
      setBlockBorderStyle('solid');
      activeBlockEl.style.borderStyle = 'solid';
      activeBlockEl.style.borderWidth = `${blockBorderWidth}px`;
      if (!activeBlockEl.style.padding || activeBlockEl.style.padding === '0px') {
        activeBlockEl.style.padding = '12px';
      }
    }
    syncDomContent();
  };

  const updateBlockBorderRadius = (radius: string) => {
    if (!activeBlockEl) return;
    setBlockBorderRadius(radius);
    activeBlockEl.style.borderRadius = radius;
    syncDomContent();
  };

  const syncBlockBorderState = (targetEl: HTMLElement) => {
    const inlineBStyle = targetEl.style.borderStyle;
    const compBStyle = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(targetEl).borderStyle : '';
    const rawBStyle = inlineBStyle || (compBStyle && compBStyle !== 'none' ? compBStyle : 'none');
    const validStyles: ('none' | 'solid' | 'dashed' | 'dotted')[] = ['none', 'solid', 'dashed', 'dotted'];
    setBlockBorderStyle(validStyles.includes(rawBStyle as any) ? (rawBStyle as any) : 'none');

    const inlineBWidth = parseInt(targetEl.style.borderWidth, 10);
    const compBWidth = typeof window !== 'undefined' && window.getComputedStyle ? parseInt(window.getComputedStyle(targetEl).borderWidth, 10) : 1;
    setBlockBorderWidth(!isNaN(inlineBWidth) && inlineBWidth > 0 ? inlineBWidth : (!isNaN(compBWidth) && compBWidth > 0 ? compBWidth : 1));

    setBlockBorderColor(targetEl.style.borderColor || '#cbd5e1');
    setBlockBorderRadius(targetEl.style.borderRadius || '0px');
  };

  // Keep overlay rect in sync with selected image
  useEffect(() => {
    if (!selectedImageEl) {
      setImageOverlayRect(null);
      return;
    }
    const updateRect = () => {
      if (selectedImageEl && paperRef.current?.contains(selectedImageEl)) {
        setImageOverlayRect(getRelativeRect(selectedImageEl));
      } else {
        setSelectedImageEl(null);
        setImageOverlayRect(null);
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    return () => {
      window.removeEventListener('resize', updateRect);
    };
  }, [selectedImageEl, getRelativeRect]);

  // Helper to extract an image/block out of any flex row, multi-column row, or image-text container into its own standalone 100% full-width row
  const extractToStandaloneFullRow = (targetEl: HTMLElement): HTMLElement => {
    let parentBlock = (targetEl.closest('[data-block="image"]') as HTMLElement) ||
                      (targetEl.closest('[data-block]') as HTMLElement) ||
                      targetEl;

    // Never extract an image out of a table cell: 100% full row inside a cell means 100% of cell width!
    const tableCell = targetEl.closest('td, th') as HTMLTableCellElement | null;
    if (tableCell && editableRef.current?.contains(tableCell)) {
      const img = targetEl.tagName === 'IMG' ? targetEl : targetEl.querySelector('img');
      if (img) {
        img.style.width = '100%';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        img.style.aspectRatio = 'auto';
        img.style.objectFit = 'contain';
        img.style.display = 'block';
        img.style.boxSizing = 'border-box';
        img.style.margin = '0 auto';
      }
      return (targetEl.closest('[data-block="image"]') as HTMLElement) || targetEl;
    }

    // 1. Check if inside a row container (columns, image-text, layout=row, or display:flex)
    const rowContainer = getActiveRowContainer(targetEl);
    if (rowContainer && rowContainer.parentNode) {
      const rowBlockType = rowContainer.getAttribute('data-block');

      // Special case: image-text block (contains an image/uploader col + a text col)
      if (rowBlockType === 'image-text') {
        // Extract the other column's contents (usually text/paragraph)
        const cols = (Array.from(rowContainer.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
        const imgCol = cols.find((c) => c.contains(targetEl)) || null;
        const textCol = cols.find((c) => !c.contains(targetEl));

        // Create clean standalone imgBlock
        const standaloneImgBlock = document.createElement('div');
        standaloneImgBlock.setAttribute('data-block', 'image');
        standaloneImgBlock.setAttribute('contenteditable', 'false');
        standaloneImgBlock.style.cssText = 'width: 100%; max-width: 100%; min-width: 0px; box-sizing: border-box; display: block; margin: 14px 0; padding: 0; text-align: center; clear: both;';

        const img = targetEl.tagName === 'IMG' ? targetEl : targetEl.querySelector('img');
        if (img) {
          img.style.width = '100%';
          img.style.maxWidth = '100%';
          img.style.height = 'auto';
          img.style.maxHeight = 'none';
          img.style.display = 'block';
          img.style.aspectRatio = 'auto';
          img.style.objectFit = 'contain';
          img.style.boxSizing = 'border-box';
          img.style.margin = '0 auto';
          standaloneImgBlock.appendChild(img);
        }

        rowContainer.before(standaloneImgBlock);

        // Preserve any extra non-image sibling content accidentally placed in the image column
        let anchorAfter: HTMLElement = standaloneImgBlock;
        if (imgCol) {
          const emptyImgSlot = imgCol.querySelector('[data-block="image"]');
          if (emptyImgSlot && !hasNonPlaceholderContent(emptyImgSlot as HTMLElement)) {
            emptyImgSlot.remove();
          }
          if (hasNonPlaceholderContent(imgCol)) {
            const extraTextBlock = document.createElement('div');
            extraTextBlock.setAttribute('data-block', 'text');
            extraTextBlock.style.cssText = 'width: 100%; max-width: 100%; min-width: 0px; box-sizing: border-box; margin: 12px 0; clear: both;';
            extraTextBlock.innerHTML = imgCol.innerHTML;
            anchorAfter.after(extraTextBlock);
            anchorAfter = extraTextBlock;
          }
        }

        // Preserve the companion text column (even if it contains non-text blocks/SVGs/buttons)
        if (textCol && hasNonPlaceholderContent(textCol)) {
          const textBlock = document.createElement('div');
          textBlock.setAttribute('data-block', 'text');
          textBlock.style.cssText = 'width: 100%; max-width: 100%; min-width: 0px; box-sizing: border-box; margin: 12px 0; clear: both;';
          textBlock.innerHTML = textCol.innerHTML;
          anchorAfter.after(textBlock);
        }

        rowContainer.remove();
        return standaloneImgBlock;
      }

      // Multi-column layout: NEVER remove or delete the column!
      // Expanding an image within a column means expanding it to 100% of that column!
      if (rowBlockType === 'columns') {
        const img = targetEl.tagName === 'IMG' ? targetEl : targetEl.querySelector('img');
        if (img) {
          img.style.width = '100%';
          img.style.maxWidth = '100%';
          img.style.height = 'auto';
          img.style.maxHeight = 'none';
          img.style.display = 'block';
          img.style.aspectRatio = 'auto';
          img.style.objectFit = 'contain';
          img.style.boxSizing = 'border-box';
          img.style.margin = '0 auto';
        }
        return (targetEl.closest('[data-block="image"]') as HTMLElement) || targetEl;
      }

      // General case: data-layout="row" or flex element
      // Find the direct column of rowContainer that holds targetEl
      let directCol: HTMLElement = targetEl;
      while (directCol.parentElement && directCol.parentElement !== rowContainer && directCol.parentElement !== editableRef.current) {
        directCol = directCol.parentElement;
      }

      // Prepare standalone image block
      const standaloneImgBlock = document.createElement('div');
      standaloneImgBlock.setAttribute('data-block', 'image');
      standaloneImgBlock.setAttribute('contenteditable', 'false');
      standaloneImgBlock.style.cssText = 'width: 100%; max-width: 100%; min-width: 0px; box-sizing: border-box; display: block; margin: 14px 0; padding: 0; text-align: center; clear: both;';

      const img = targetEl.tagName === 'IMG' ? targetEl : targetEl.querySelector('img');
      const imgWrapper = img?.closest('[data-block="image"]') as HTMLElement | null;
      if (img) {
        img.style.width = '100%';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        img.style.maxHeight = 'none';
        img.style.display = 'block';
        img.style.aspectRatio = 'auto';
        img.style.objectFit = 'contain';
        img.style.boxSizing = 'border-box';
        img.style.margin = '0 auto';
        standaloneImgBlock.appendChild(img);
      }

      if (imgWrapper && imgWrapper !== directCol && !hasNonPlaceholderContent(imgWrapper)) {
        imgWrapper.remove();
      }

      rowContainer.before(standaloneImgBlock);

      // Remove directCol ONLY if it no longer holds any remaining content after extracting the image
      if (directCol.parentElement === rowContainer && rowBlockType !== 'columns' && !hasNonPlaceholderContent(directCol)) {
        directCol.remove();
      }

      // Clean up remaining columns in rowContainer
      const remainingCols = (Array.from(rowContainer.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
      if (remainingCols.length === 0) {
        rowContainer.remove();
      } else if (remainingCols.length === 1) {
        // Only 1 column left - unwrap it so it doesn't stay trapped in a flex column
        const onlyCol = remainingCols[0];
        onlyCol.style.flex = '';
        onlyCol.style.width = '100%';
        onlyCol.style.maxWidth = '100%';
        onlyCol.style.boxSizing = 'border-box';
        onlyCol.removeAttribute('data-col');
        rowContainer.replaceWith(onlyCol);
      } else {
        // Adjust remaining columns evenly
        const pct = (100 / remainingCols.length).toFixed(2);
        remainingCols.forEach((col) => {
          col.style.flex = `0 0 ${pct}%`;
          col.style.maxWidth = `${pct}%`;
          col.style.boxSizing = 'border-box';
        });
      }

      return standaloneImgBlock;
    } else {
      // Standalone element already
      parentBlock.style.width = '100%';
      parentBlock.style.maxWidth = '100%';
      parentBlock.style.minWidth = '0px';
      parentBlock.style.minHeight = '0px';
      parentBlock.style.maxHeight = 'none';
      parentBlock.style.display = 'block';
      parentBlock.style.margin = '14px 0';
      parentBlock.style.padding = '0';
      parentBlock.style.boxSizing = 'border-box';
      parentBlock.style.clear = 'both';
      parentBlock.removeAttribute('data-col');

      const img = targetEl.tagName === 'IMG' ? targetEl : targetEl.querySelector('img');
      if (img) {
        img.style.width = '100%';
        img.style.maxWidth = '100%';
        img.style.height = 'auto';
        img.style.maxHeight = 'none';
        img.style.display = 'block';
        img.style.aspectRatio = 'auto';
        img.style.objectFit = 'contain';
        img.style.boxSizing = 'border-box';
        img.style.margin = '0 auto';
      }

      return parentBlock;
    }
  };

  // Full Row Image Placement Handler (Expands image to full available width within document or column)
  const handleSetImageFullRow = () => {
    const imgEl = selectedImageEl || activeBlockEl?.querySelector('img') || (activeBlockEl?.tagName === 'IMG' ? activeBlockEl as HTMLImageElement : null);
    if (!imgEl && !activeBlockEl) return;
    const target = imgEl || activeBlockEl!;

    // If inside a column or table cell, 100% means 100% of the containing column! Never remove or delete the column!
    const parentCol = (target.closest('[data-block="columns"] > div, [data-col="true"], td, th') as HTMLElement | null);
    if (parentCol) {
      target.style.width = '100%';
      target.style.maxWidth = '100%';
      target.style.height = 'auto';
      target.style.aspectRatio = 'auto';
      setImageOverlayRect(getRelativeRect(target));
      syncDomContent();
      showEditorToast('Image set to 100% of column width', true);
      return;
    }

    const standaloneBlock = extractToStandaloneFullRow(target);
    const finalImg = standaloneBlock.querySelector('img') || (standaloneBlock.tagName === 'IMG' ? standaloneBlock as HTMLImageElement : null);

    if (finalImg) {
      setSelectedImageEl(finalImg);
      setImageOverlayRect(getRelativeRect(finalImg));
    }
    setActiveBlockEl(standaloneBlock);
    setBlockOverlayRect(getRelativeRect(standaloneBlock));

    syncDomContent();
    showEditorToast('Image set to Full Row within document (100%)', true);
  };

  const handleStartResize = (e: React.PointerEvent, corner: 'nw' | 'ne' | 'se' | 'sw') => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedImageEl || !paperRef.current) return;

    const handleEl = e.currentTarget as HTMLElement;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch {}

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = selectedImageEl.offsetWidth;
    const startHeight = selectedImageEl.offsetHeight;
    const aspectRatio = startHeight > 0 && startWidth > 0 ? startHeight / startWidth : 1;
    const paperWidth = paperRef.current.clientWidth - (documentPaddingPx * 2);

    // Detect if inside a column, table cell, or flex container to prevent column removal or flex disruption
    const parentCol = (selectedImageEl.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"], td, th') as HTMLElement | null) ||
      (selectedImageEl.parentElement && (selectedImageEl.parentElement.style.display === 'flex' || !!selectedImageEl.parentElement.style.flex) ? selectedImageEl.parentElement : null);
    const parentBlock = (selectedImageEl.closest('[data-block="image"]') as HTMLElement) || (parentCol ? null : selectedImageEl.parentElement);
    const maxConstraintWidth = parentCol ? Math.max(50, parentCol.clientWidth) : paperWidth;

    const z = zoomScaleRef.current || 1;
    const onPointerMove = (moveEvt: PointerEvent) => {
      let deltaX = 0;
      let deltaY = 0;
      if (corner === 'se') {
        deltaX = (moveEvt.clientX - startX) / z;
        deltaY = (moveEvt.clientY - startY) / z;
      } else if (corner === 'sw') {
        deltaX = (startX - moveEvt.clientX) / z;
        deltaY = (moveEvt.clientY - startY) / z;
      } else if (corner === 'ne') {
        deltaX = (moveEvt.clientX - startX) / z;
        deltaY = (startY - moveEvt.clientY) / z;
      } else if (corner === 'nw') {
        deltaX = (startX - moveEvt.clientX) / z;
        deltaY = (startY - moveEvt.clientY) / z;
      }

      const effectiveDelta = Math.abs(deltaX) >= Math.abs(deltaY) ? deltaX : (deltaY / (aspectRatio || 1));
      let newWidth = Math.max(30, Math.min(maxConstraintWidth, Math.round(startWidth + effectiveDelta)));
      let newHeight = Math.max(20, Math.round(newWidth * aspectRatio));

      selectedImageEl.style.width = `${newWidth}px`;
      selectedImageEl.style.maxWidth = '100%';
      selectedImageEl.style.height = `${newHeight}px`;

      // ONLY mutate parentBlock if it is NOT a column container!
      if (parentBlock && parentBlock !== selectedImageEl && !parentCol) {
        parentBlock.style.width = `${newWidth}px`;
        parentBlock.style.maxWidth = '100%';
        parentBlock.style.minWidth = '0px';
        parentBlock.style.minHeight = '0px';
        parentBlock.style.height = `${newHeight}px`;
        parentBlock.style.maxHeight = 'none';
        parentBlock.style.aspectRatio = 'auto';
        parentBlock.style.display = 'inline-block';
      } else if (parentCol) {
        parentCol.style.minWidth = '0px';
        parentCol.style.minHeight = '0px';
        parentCol.style.maxWidth = '100%';
      }

      setImageOverlayRect(getRelativeRect(selectedImageEl));
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      try {
        handleEl.releasePointerCapture(upEvt.pointerId);
      } catch {}
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      syncDomContent();
      setTimeout(() => {
        if (selectedImageEl && editableRef.current?.contains(selectedImageEl)) {
          setImageOverlayRect(getRelativeRect(selectedImageEl));
        }
      }, 50);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // Keep overlay rect in sync with active component/block
  const [blockOverlayRect, setBlockOverlayRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [blockWidthDisplay, setBlockWidthDisplay] = useState<string>('');

  useEffect(() => {
    if (!activeBlockEl || selectedImageEl) {
      setBlockOverlayRect(null);
      setBlockWidthDisplay('');
      return;
    }
    const updateRect = () => {
      if (activeBlockEl && paperRef.current?.contains(activeBlockEl)) {
        setBlockOverlayRect(getRelativeRect(activeBlockEl));
        const w = activeBlockEl.style.width || '100%';
        const px = activeBlockEl.offsetWidth;
        setBlockWidthDisplay(`${w}${w.includes('%') ? ` (${px}px)` : ''}`);
      } else {
        setBlockOverlayRect(null);
        setBlockWidthDisplay('');
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && activeBlockEl) {
      try {
        ro = new ResizeObserver(() => {
          updateRect();
        });
        ro.observe(activeBlockEl);
      } catch {}
    }

    return () => {
      window.removeEventListener('resize', updateRect);
      if (ro) ro.disconnect();
    };
  }, [activeBlockEl, selectedImageEl, getRelativeRect]);

  // Shrink block / column / row / table to fit exact content height and eliminate empty space
  const handleFitContentHeight = () => {
    const target = activeBlockEl;
    if (!target) return;

    target.style.height = 'auto';
    target.style.minHeight = '';
    target.style.alignSelf = 'flex-start';

    // If target is or contains a table, cleanly reset all row & cell heights to natural content height
    const tableTarget = target.tagName === 'TABLE' ? (target as HTMLTableElement) : target.querySelector('table');
    if (tableTarget) {
      tableTarget.style.removeProperty('height');
      tableTarget.style.removeProperty('min-height');
      tableTarget.style.height = 'auto';
      Array.from(tableTarget.rows).forEach((r) => {
        r.style.removeProperty('height');
        r.style.removeProperty('min-height');
        Array.from(r.cells).forEach((c) => {
          c.style.removeProperty('height');
          c.style.removeProperty('min-height');
        });
      });
      setTableOverlayRect(getRelativeRect(tableTarget));
    }

    const parentRow = getActiveRowContainer(target);
    if (parentRow) {
      parentRow.style.alignItems = 'flex-start';
      parentRow.style.height = 'auto';
      parentRow.style.minHeight = '';
      Array.from(parentRow.children).forEach((child) => {
        if (child instanceof HTMLElement) {
          child.style.alignSelf = 'flex-start';
          child.style.height = 'auto';
          child.style.minHeight = '';
        }
      });
    }

    setBlockOverlayRect(getRelativeRect(target));
    syncDomContent();
    showEditorToast('Fit height to content!', true);
  };

  // Set horizontal alignment of component block inside row (Left / Center / Right)
  const handleSetBlockHorizontalAlign = (align: 'left' | 'center' | 'right') => {
    let rawTarget = activeBlockEl || (selectedImageEl?.closest('[data-block="image"]') as HTMLElement | null) || selectedImageEl;
    if (!rawTarget) return;

    // Resolve target to outermost component block if it's an inner text or media element
    let target: HTMLElement = rawTarget;
    const outerBlock = (rawTarget.closest('[data-block="text"], [data-block="heading"], [data-block="image"], [data-block="button"], [data-block="table"], [data-block="line-items"], [data-block="spacer"], [data-block="columns"]') as HTMLElement | null);
    if (outerBlock && outerBlock !== editableRef.current && editableRef.current?.contains(outerBlock)) {
      target = outerBlock;
    }

    // Clean up any stray data-align-row wrapper from previous iterations
    if (target.parentElement?.hasAttribute('data-align-row')) {
      const alignRow = target.parentElement;
      alignRow.parentNode?.insertBefore(target, alignRow);
      alignRow.remove();
    }
    if (target.hasAttribute('data-align-row') && target.firstElementChild) {
      target = target.firstElementChild as HTMLElement;
    }

    const parentCol = (target.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null);

    const isTable = target.tagName === 'TABLE' ||
      Boolean(target.querySelector('table')) ||
      target.getAttribute('data-block') === 'table' ||
      target.getAttribute('data-block') === 'line-items' ||
      target.getAttribute('data-line-items') === 'true';

    target.style.setProperty('display', isTable ? (target.tagName === 'TABLE' ? 'table' : 'block') : 'block', 'important');
    target.style.setProperty('box-sizing', 'border-box', 'important');
    target.style.setProperty('max-width', '100%', 'important');

    const parentContainer = target.parentElement || paperRef.current;
    const containerW = parentContainer ? parentContainer.clientWidth : 750;
    const currentW = target.offsetWidth;

    // If block is 100% width or close to full container width, shrink it so centering/right-align has empty space to move into!
    // CRITICAL: NEVER shrink tables or line-items components! Tables must preserve their 100% or user-configured width.
    const isFullWidth = target.style.width === '100%' || (currentW > 0 && Math.abs(currentW - containerW) <= 12) || !target.style.width;

    target.style.removeProperty('margin-left');
    target.style.removeProperty('margin-right');

    if (align === 'left') {
      target.style.setProperty('margin-left', '0px', 'important');
      target.style.setProperty('margin-right', 'auto', 'important');
      target.style.alignSelf = 'flex-start';
      if (parentCol) parentCol.style.alignItems = 'flex-start';
    } else if (align === 'center') {
      if (isFullWidth && !isTable) {
        const naturalW = Math.round(containerW * 0.6);
        target.style.setProperty('width', `${naturalW}px`, 'important');
      }
      target.style.setProperty('margin-left', 'auto', 'important');
      target.style.setProperty('margin-right', 'auto', 'important');
      target.style.alignSelf = 'center';
      if (parentCol) parentCol.style.alignItems = 'center';
    } else if (align === 'right') {
      if (isFullWidth && !isTable) {
        const naturalW = Math.round(containerW * 0.6);
        target.style.setProperty('width', `${naturalW}px`, 'important');
      }
      target.style.setProperty('margin-left', 'auto', 'important');
      target.style.setProperty('margin-right', '0px', 'important');
      target.style.alignSelf = 'flex-end';
      if (parentCol) parentCol.style.alignItems = 'flex-end';
    }

    target.setAttribute('data-block-align', align);

    // Harmonize text-alignment inside text blocks (NEVER overwrite column-specific alignments inside tables)
    if (!isTable) {
      target.style.textAlign = align;
      target.querySelectorAll('p, h1, h2, h3, h4, h5, h6').forEach((el) => {
        const elHtml = el as HTMLElement;
        elHtml.style.textAlign = align;
        elHtml.style.width = '100%';
        elHtml.style.maxWidth = '100%';
        elHtml.style.boxSizing = 'border-box';
      });
    }

    const innerImg = target.tagName === 'IMG' ? (target as HTMLImageElement) : target.querySelector('img');
    if (innerImg) {
      innerImg.style.display = 'block';
      if (align === 'center') {
        innerImg.style.marginLeft = 'auto';
        innerImg.style.marginRight = 'auto';
      } else if (align === 'right') {
        innerImg.style.marginLeft = 'auto';
        innerImg.style.marginRight = '0px';
      } else {
        innerImg.style.marginLeft = '0px';
        innerImg.style.marginRight = 'auto';
      }
    }

    const innerTable = target.tagName === 'TABLE' ? (target as HTMLTableElement) : target.querySelector('table');
    if (innerTable) {
      if (align === 'center') {
        innerTable.style.marginLeft = 'auto';
        innerTable.style.marginRight = 'auto';
      } else if (align === 'right') {
        innerTable.style.marginLeft = 'auto';
        innerTable.style.marginRight = '0px';
      } else {
        innerTable.style.marginLeft = '0px';
        innerTable.style.marginRight = 'auto';
      }
    }

    setActiveBlockEl(target);
    updateElementSelectionAttrs(null, null, target);
    syncDomContent();
    requestAnimationFrame(() => {
      if (target) setBlockOverlayRect(getRelativeRect(target));
      if (selectedImageEl) setImageOverlayRect(getRelativeRect(selectedImageEl));
    });
    showEditorToast(`Component aligned ${align}`, true);
  };

  // Resolve active spacing target from selected block/image or fallback to current text caret block
  const resolveActiveSpacingTarget = (): HTMLElement | null => {
    const direct = selectedImageEl || activeBlockEl || activeTableEl;
    if (direct && editableRef.current?.contains(direct)) {
      return resolveSpacingTargetBlock(direct);
    }
    const sel = window.getSelection();
    const anchor = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).startContainer : savedSelectionRef.current?.startContainer || null;
    if (anchor && editableRef.current?.contains(anchor)) {
      const el = anchor.nodeType === 1 ? (anchor as HTMLElement) : anchor.parentElement;
      return resolveSpacingTargetBlock(el);
    }
    return null;
  };

  // Helper to read current top and bottom margins of active component
  const getActiveBlockSpacing = (): { top: number; bottom: number } => {
    const blockEl = resolveActiveSpacingTarget();
    if (!blockEl) return { top: 0, bottom: 0 };
    const readPx = (inlineVal: string, fallbackAttr: string | null, prop: 'marginTop' | 'marginBottom'): number => {
      const raw = inlineVal !== '' ? inlineVal : (fallbackAttr ?? '');
      const n = parseFloat(raw);
      if (Number.isFinite(n)) return Math.round(n);
      try {
        const comp = parseFloat(window.getComputedStyle(blockEl)[prop]);
        if (Number.isFinite(comp)) return Math.round(comp);
      } catch {}
      return 0;
    };
    const t = readPx(blockEl.style.marginTop, blockEl.getAttribute('data-space-before'), 'marginTop');
    const b = readPx(blockEl.style.marginBottom, blockEl.getAttribute('data-space-after'), 'marginBottom');
    return { top: t, bottom: b };
  };

  // Adjust spacing / vertical margins between components (allows reducing empty space)
  const handleSetBlockSpacing = (topPx: number | null, botPx: number | null) => {
    const blockEl = resolveActiveSpacingTarget();
    if (!blockEl) {
      showEditorToast('Select a block or line-items table first, or use "Apply Document-Wide" in Spacing.', false);
      return;
    }
    applyVerticalSpacingToBlock(blockEl, topPx, botPx);
    if (blockEl.getAttribute('data-block') === 'line-items' || blockEl.getAttribute('data-line-items') === 'true') {
      if (topPx !== null) setLineItemsSpaceBefore(topPx);
      if (botPx !== null) setLineItemsSpaceAfter(botPx);
    }
    syncDomContent();
    if (selectedImageEl) setImageOverlayRect(getRelativeRect(selectedImageEl));
    if (activeBlockEl) setBlockOverlayRect(getRelativeRect(activeBlockEl));
    if (topPx !== null && botPx !== null) {
      showEditorToast(`Component spacing: ${topPx}px (top) / ${botPx}px (bottom)`, true);
    } else if (botPx !== null) {
      showEditorToast(`Bottom spacing: ${botPx}px`, true);
    } else if (topPx !== null) {
      showEditorToast(`Top spacing: ${topPx}px`, true);
    }
  };

  // Step-adjust spacing (+4px / -4px) to easily reduce or increase space between components
  const handleAdjustBlockSpacing = (deltaPx: number, side?: 'bottom' | 'top' | 'both') => {
    const blockEl = resolveActiveSpacingTarget();
    if (!blockEl) {
      showEditorToast('Select a block or line-items table first, or use "Apply Document-Wide" in Spacing.', false);
      return;
    }
    const readPx = (inlineVal: string, fallbackAttr: string | null, prop: 'marginTop' | 'marginBottom'): number => {
      const raw = inlineVal !== '' ? inlineVal : (fallbackAttr ?? '');
      const n = parseFloat(raw);
      if (Number.isFinite(n)) return Math.round(n);
      try {
        const comp = parseFloat(window.getComputedStyle(blockEl)[prop]);
        if (Number.isFinite(comp)) return Math.round(comp);
      } catch {}
      return 0;
    };
    const targetSide = side || spacingTargetSide || 'bottom';
    const curTop = readPx(blockEl.style.marginTop, blockEl.getAttribute('data-space-before'), 'marginTop');
    const curBot = readPx(blockEl.style.marginBottom, blockEl.getAttribute('data-space-after'), 'marginBottom');

    let newTop: number | null = null;
    let newBot: number | null = null;

    if (targetSide === 'bottom') {
      newBot = Math.max(0, Math.min(64, curBot + deltaPx));
    } else if (targetSide === 'top') {
      newTop = Math.max(0, Math.min(64, curTop + deltaPx));
    } else {
      newTop = Math.max(0, Math.min(64, curTop + deltaPx));
      newBot = Math.max(0, Math.min(64, curBot + deltaPx));
    }

    applyVerticalSpacingToBlock(blockEl, newTop, newBot);
    if (blockEl.getAttribute('data-block') === 'line-items' || blockEl.getAttribute('data-line-items') === 'true') {
      if (newTop !== null) setLineItemsSpaceBefore(newTop);
      if (newBot !== null) setLineItemsSpaceAfter(newBot);
    }
    syncDomContent();
    if (selectedImageEl) setImageOverlayRect(getRelativeRect(selectedImageEl));
    if (activeBlockEl) setBlockOverlayRect(getRelativeRect(activeBlockEl));
    if (targetSide === 'bottom') {
      showEditorToast(`Bottom spacing: ${newBot}px`, true);
    } else if (targetSide === 'top') {
      showEditorToast(`Top spacing: ${newTop}px`, true);
    } else {
      showEditorToast(`Component spacing: ${newTop}px (top) / ${newBot}px (bottom)`, true);
    }
  };

  // Apply uniform spacing across ALL components in the entire document
  const handleSetDocumentUniformSpacing = (spacingPx: number) => {
    if (!editableRef.current) return;
    if (spacingPx <= 4) {
      Array.from(editableRef.current.children).forEach((child) => {
        if (isEmptySpacerParagraph(child)) {
          child.remove();
        }
      });
    }
    const blocks = Array.from(editableRef.current.children) as HTMLElement[];
    blocks.forEach((b) => {
      if (b.nodeType === 1) {
        applyVerticalSpacingToBlock(b, spacingPx, spacingPx);
      }
    });
    setLineItemsSpaceBefore(spacingPx);
    setLineItemsSpaceAfter(spacingPx);
    syncDomContent();
    if (selectedImageEl) setImageOverlayRect(getRelativeRect(selectedImageEl));
    if (activeBlockEl) setBlockOverlayRect(getRelativeRect(activeBlockEl));
    showEditorToast(`Applied ${spacingPx}px uniform spacing across all document components!`, true);
  };

  const handleStartBlockResize = (
    e: React.PointerEvent,
    handle: 'e' | 'w' | 'se' | 'sw' | 's'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeBlockEl || !paperRef.current) return;

    const handleEl = e.currentTarget as HTMLElement;
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch {}

    const origUserSelect = document.body.style.userSelect;
    const origCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = handle === 'e' || handle === 'w' ? 'ew-resize' : handle === 's' ? 'ns-resize' : 'nwse-resize';

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = activeBlockEl.offsetWidth;
    const startHeight = activeBlockEl.offsetHeight;
    let lastDeltaY = 0;

    const parentRow = getActiveRowContainer(activeBlockEl);
    const isColumn = parentRow && (activeBlockEl.parentElement === parentRow || activeBlockEl.hasAttribute('data-col'));
    const containerWidth = parentRow && isColumn
      ? parentRow.clientWidth
      : (activeBlockEl.parentElement?.clientWidth || paperRef.current.clientWidth - (documentPaddingPx * 2));

    const z = zoomScaleRef.current || 1;
    const parentContainer = activeBlockEl.parentElement || paperRef.current;
    const containerRect = parentContainer.getBoundingClientRect();
    const blockRect = activeBlockEl.getBoundingClientRect();
    const containerComputed = window.getComputedStyle(parentContainer);
    const padLeft = parseFloat(containerComputed.paddingLeft) || 0;
    const startLeftOffset = Math.max(0, Math.round((blockRect.left - containerRect.left) / z - padLeft));

    const tableTarget =
      (activeBlockEl.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : ((activeBlockEl.closest('table') || activeBlockEl.querySelector('table')) as HTMLTableElement | null)) ||
      (activeTableEl && editableRef.current?.contains(activeTableEl) ? activeTableEl : null);

    const tableDirectRows = tableTarget ? Array.from(tableTarget.rows) : [];
    let tableColPercentages: number[] = [];
    if (tableTarget && tableDirectRows.length > 0) {
      const firstRowCells = Array.from(tableDirectRows[0].cells);
      const cellWidths = firstRowCells.map((c) => c.offsetWidth || 1);
      const sumCellW = cellWidths.reduce((a, b) => a + b, 0) || tableTarget.offsetWidth || 1;
      tableColPercentages = cellWidths.map((w) => (w / sumCellW) * 100);
      const sumPct = tableColPercentages.reduce((a, b) => a + b, 0);
      if (sumPct > 0) {
        tableColPercentages = tableColPercentages.map((p) => (p / sumPct) * 100);
      }
    }

    const naturalTableContentHeight = tableTarget && tableDirectRows.length > 0
      ? Math.max(
          30,
          tableDirectRows.reduce((acc, r) => {
            const cellHeights = Array.from(r.cells).map((c) => Math.max(c.scrollHeight, c.clientHeight, 20));
            return acc + Math.max(...cellHeights, 20);
          }, 0)
        )
      : 30;

    const onPointerMove = (moveEvt: PointerEvent) => {
      const deltaX = (moveEvt.clientX - startX) / z;
      const deltaY = (moveEvt.clientY - startY) / z;
      lastDeltaY = deltaY;

      if (handle !== 's') {
        if (isColumn && parentRow) {
          let newWidth = startWidth;
          if (handle === 'e' || handle === 'se') {
            newWidth = startWidth + deltaX;
          } else if (handle === 'w' || handle === 'sw') {
            newWidth = startWidth - deltaX;
          }
          const minColWidth = 50;
          const maxColWidth = containerWidth - 50;
          newWidth = Math.max(minColWidth, Math.min(maxColWidth, Math.round(newWidth)));
          const pct = Math.min(88, Math.max(12, Math.round((newWidth / containerWidth) * 100)));
          activeBlockEl.style.flex = `0 0 ${pct}%`;
          activeBlockEl.style.maxWidth = `${pct}%`;
          activeBlockEl.style.width = `${pct}%`;

          // If 2 columns, smoothly balance sibling
          const siblings = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
          if (siblings.length === 2) {
            const otherCol = siblings.find((c) => c !== activeBlockEl);
            if (otherCol) {
              const otherPct = 100 - pct;
              otherCol.style.flex = `0 0 ${otherPct}%`;
              otherCol.style.maxWidth = `${otherPct}%`;
              otherCol.style.width = `${otherPct}%`;
            }
          }
          setBlockWidthDisplay(`${pct}% (${newWidth}px)`);
        } else {
          // Standard / non-column blocks (or components inside columns/page)
          if (activeBlockEl.tagName === 'TABLE') {
            activeBlockEl.style.display = 'table';
          } else {
            activeBlockEl.style.display = 'block';
          }

          let newWidth = startWidth;
          let newLeft = startLeftOffset;

          if (handle === 'w' || handle === 'sw') {
            // LEFT handle: right edge stays pinned at startRight.
            // Dragging right (deltaX > 0) adds empty space on the left, shifting the component rightwards!
            // Dragging left (deltaX < 0) expands the component to the left.
            const startRight = startLeftOffset + startWidth;
            const minW = 60;
            newLeft = Math.max(0, Math.min(startRight - minW, startLeftOffset + deltaX));
            newWidth = Math.max(minW, startRight - newLeft);

            activeBlockEl.style.removeProperty('margin-left');
            activeBlockEl.style.removeProperty('margin-right');
            if (newLeft <= 8) {
              newLeft = 0;
              newWidth = startRight;
              activeBlockEl.style.marginLeft = '0px';
              activeBlockEl.style.marginRight = 'auto';
            } else {
              activeBlockEl.style.marginLeft = `${newLeft}px`;
              activeBlockEl.style.marginRight = 'auto';
            }
            activeBlockEl.removeAttribute('data-block-align');
          } else if (handle === 'e' || handle === 'se') {
            // RIGHT handle: left edge stays pinned at startLeftOffset.
            // Dragging left (deltaX < 0) adds empty space on the right, shrinking component towards left!
            // Dragging right (deltaX > 0) expands the component to the right.
            const minW = 60;
            const maxW = containerWidth - startLeftOffset;
            newWidth = Math.max(minW, Math.min(maxW, startWidth + deltaX));
            newLeft = startLeftOffset;

            activeBlockEl.style.removeProperty('margin-left');
            activeBlockEl.style.removeProperty('margin-right');
            if (newLeft <= 8) {
              activeBlockEl.style.marginLeft = '0px';
              activeBlockEl.style.marginRight = 'auto';
            } else {
              activeBlockEl.style.marginLeft = `${newLeft}px`;
              activeBlockEl.style.marginRight = 'auto';
            }
            activeBlockEl.removeAttribute('data-block-align');
          }

          const pct = Math.min(100, Math.max(5, Math.round((newWidth / containerWidth) * 100)));
          const blockType = activeBlockEl.getAttribute('data-block');
          if (tableTarget) {
            tableTarget.style.setProperty('width', `${newWidth}px`, 'important');
            tableTarget.style.maxWidth = '100%';
            tableTarget.style.boxSizing = 'border-box';
            tableTarget.style.tableLayout = 'fixed';
            tableTarget.style.display = 'table';
            if (activeBlockEl !== tableTarget) {
              activeBlockEl.style.width = `${newWidth}px`;
              activeBlockEl.style.maxWidth = '100%';
              activeBlockEl.style.boxSizing = 'border-box';
            }
            normalizeTableColumnWidths(tableTarget);
            setTableOverlayRect(getRelativeRect(tableTarget));
          } else if (blockType === 'image' || blockType === 'image-placeholder') {
            activeBlockEl.style.width = `${newWidth}px`;
            activeBlockEl.style.maxWidth = '100%';
            activeBlockEl.style.minWidth = '0px';
            activeBlockEl.style.minHeight = '0px';
            activeBlockEl.style.maxHeight = 'none';
            activeBlockEl.style.aspectRatio = 'auto';
            activeBlockEl.style.boxSizing = 'border-box';
            const innerImg = activeBlockEl.querySelector('img');
            if (innerImg) {
              innerImg.style.width = '100%';
              innerImg.style.maxWidth = '100%';
              innerImg.style.height = 'auto';
            }
            const innerUploader = activeBlockEl.querySelector('[data-image-uploader="true"]') as HTMLElement | null;
            if (innerUploader) {
              innerUploader.style.width = '100%';
              innerUploader.style.maxWidth = '100%';
            }
          } else {
            activeBlockEl.style.width = `${newWidth}px`;
            activeBlockEl.style.maxWidth = '100%';
            activeBlockEl.style.boxSizing = 'border-box';
          }
          setBlockWidthDisplay(`${newWidth}px (${pct}%)`);
        }
      }

      if (handle === 's' || handle === 'se' || handle === 'sw') {
        if (isColumn && parentRow) {
          activeBlockEl.style.alignSelf = 'flex-start';
          parentRow.style.alignItems = 'flex-start';
        }
        const newHeight = Math.max(20, startHeight + deltaY);

        if (tableTarget) {
          // Compute natural content height for each row based on cell text and child elements
          const naturalRowHeights = tableDirectRows.map((r) => {
            const cellH = Array.from(r.cells).map((c) => {
              const textContent = (c.textContent || '').trim();
              const hasMedia = c.querySelectorAll('img, svg, button, input, iframe, a, table').length > 0;
              if (!textContent && !hasMedia) return 24;
              return Math.max(c.scrollHeight, 24);
            });
            return Math.max(...cellH, 24);
          });
          const trueNaturalHeight = naturalRowHeights.reduce((acc, h) => acc + h, 0);

          // Clamping: Table height must NEVER shrink smaller than trueNaturalHeight!
          // Shrinking smaller causes ugly text clipping and overlay mismatch.
          const clampedHeight = Math.max(trueNaturalHeight, newHeight);

          if (clampedHeight > trueNaturalHeight + 4) {
            const extraH = clampedHeight - trueNaturalHeight;
            const perRowExtra = Math.floor(extraH / Math.max(1, tableDirectRows.length));
            tableTarget.style.removeProperty('height');
            tableTarget.style.height = 'auto';
            tableTarget.style.minHeight = `${clampedHeight}px`;

            tableDirectRows.forEach((r, rIdx) => {
              const rowH = naturalRowHeights[rIdx] + perRowExtra;
              r.style.height = `${rowH}px`;
              Array.from(r.cells).forEach((c) => {
                c.style.height = `${rowH}px`;
                c.style.minHeight = `${rowH}px`;
                c.style.boxSizing = 'border-box';
              });
            });
          } else {
            // Snapped back to natural height - remove all artificial heights so rows perfectly hug text!
            tableTarget.style.removeProperty('height');
            tableTarget.style.removeProperty('min-height');
            tableTarget.style.height = 'auto';
            tableDirectRows.forEach((r) => {
              r.style.removeProperty('height');
              Array.from(r.cells).forEach((c) => {
                c.style.removeProperty('height');
                c.style.removeProperty('min-height');
              });
            });
          }
          if (activeBlockEl !== tableTarget) {
            activeBlockEl.style.minHeight = `${clampedHeight}px`;
            activeBlockEl.style.height = 'auto';
          }
          setTableOverlayRect(getRelativeRect(tableTarget));
          setBlockOverlayRect(getRelativeRect(tableTarget));
        } else if (deltaY < 0) {
          // Shrinking upwards to eliminate empty vertical space
          activeBlockEl.style.minHeight = '0px';
          activeBlockEl.style.height = `${newHeight}px`;
          if (parentRow && !isColumn) {
            parentRow.style.minHeight = '0px';
            parentRow.style.height = `${newHeight}px`;
          }
        } else {
          activeBlockEl.style.minHeight = `${newHeight}px`;
          activeBlockEl.style.height = 'auto';
        }
      }

      setBlockOverlayRect(getRelativeRect(activeBlockEl));
    };

    const onPointerUp = (upEvt: PointerEvent) => {
      try {
        handleEl.releasePointerCapture(upEvt.pointerId);
      } catch {}
      document.body.style.userSelect = origUserSelect;
      document.body.style.cursor = origCursor;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      if (tableTarget) {
        normalizeTableColumnWidths(tableTarget);
        tableTarget.style.removeProperty('height');
        tableTarget.style.height = 'auto';
        if (tableTarget.offsetHeight <= naturalTableContentHeight + 5) {
          tableTarget.style.removeProperty('min-height');
          tableDirectRows.forEach((r) => {
            r.style.removeProperty('height');
            Array.from(r.cells).forEach((c) => {
              c.style.removeProperty('height');
              c.style.removeProperty('min-height');
            });
          });
        }
        const freshTableRect = getRelativeRect(tableTarget);
        setTableOverlayRect(freshTableRect);
        setBlockOverlayRect(freshTableRect);
      } else if ((handle === 's' || handle === 'se' || handle === 'sw') && lastDeltaY < 0) {
        if (activeBlockEl.offsetHeight <= activeBlockEl.scrollHeight + 10) {
          activeBlockEl.style.height = 'auto';
          activeBlockEl.style.minHeight = '';
        }
      }

      setBlockOverlayRect(getRelativeRect(activeBlockEl));
      syncDomContent();
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  const handleSetBlockWidth = (widthStr: string) => {
    if (!activeBlockEl) return;
    const parentRow = getActiveRowContainer(activeBlockEl);
    const isColumn = parentRow && (activeBlockEl.parentElement === parentRow || activeBlockEl.hasAttribute('data-col'));

    if (isColumn && parentRow) {
      activeBlockEl.style.flex = `0 0 ${widthStr}`;
      activeBlockEl.style.maxWidth = widthStr;
      activeBlockEl.style.width = widthStr;
      const siblings = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
      if (siblings.length === 2) {
        const otherCol = siblings.find((c) => c !== activeBlockEl);
        if (otherCol) {
          const num = parseInt(widthStr, 10);
          if (!isNaN(num)) {
            const otherPct = `${100 - num}%`;
            otherCol.style.flex = `0 0 ${otherPct}`;
            otherCol.style.maxWidth = otherPct;
            otherCol.style.width = otherPct;
          }
        }
      }
    } else {
      activeBlockEl.style.width = widthStr;
      activeBlockEl.style.maxWidth = '100%';
      activeBlockEl.style.boxSizing = 'border-box';
      if (widthStr === '100%') {
        activeBlockEl.style.marginLeft = '0';
        activeBlockEl.style.marginRight = '0';
      }
      const resizeTable = activeBlockEl.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : ((activeBlockEl.closest('table') || activeBlockEl.querySelector('table')) as HTMLTableElement | null);
      if (resizeTable) {
        resizeTable.style.width = widthStr;
        resizeTable.style.maxWidth = '100%';
        resizeTable.style.boxSizing = 'border-box';
        resizeTable.style.tableLayout = 'fixed';
        resizeTable.style.display = 'table';
        normalizeTableColumnWidths(resizeTable);
        setTableOverlayRect(getRelativeRect(resizeTable));
      }
    }
    setBlockOverlayRect(getRelativeRect(activeBlockEl));
    const px = activeBlockEl.offsetWidth;
    setBlockWidthDisplay(`${widthStr}${widthStr.includes('%') ? ` (${px}px)` : ''}`);
    syncDomContent();
  };

  const handleSetBlockAlign = (align: 'left' | 'center' | 'right') => {
    if (!activeBlockEl) return;
    handleSetBlockHorizontalAlign(align);
  };

  // Toggle Header Row (<thead> vs pure <tbody> rows)
  const toggleActiveTableHeader = () => {
    if (!activeTableEl) return;
    const existingThead = activeTableEl.querySelector('thead');
    let tbody = activeTableEl.querySelector('tbody');
    if (!tbody) {
      tbody = document.createElement('tbody');
      activeTableEl.appendChild(tbody);
    }

    if (existingThead) {
      // Convert <thead> <th> to regular <td> and move to top of <tbody>
      const headerTr = existingThead.querySelector('tr');
      if (headerTr) {
        const thList = Array.from(headerTr.querySelectorAll('th'));
        headerTr.innerHTML = '';
        thList.forEach((th) => {
          const td = document.createElement('td');
          td.innerHTML = th.innerHTML;
          td.style.cssText = 'padding: 8px 10px; border: 1px solid #cbd5e1; text-align: left; font-weight: normal;';
          headerTr.appendChild(td);
        });
        tbody.insertBefore(headerTr, tbody.firstChild);
      }
      existingThead.remove();
    } else {
      // Turn header ON: Take first row of tbody, convert to <th>, and wrap in <thead>
      const firstTr = tbody.querySelector('tr');
      if (firstTr) {
        const cells = Array.from(firstTr.querySelectorAll('td, th'));
        firstTr.innerHTML = '';
        cells.forEach((cell, idx) => {
          const th = document.createElement('th');
          th.innerHTML = cell.innerHTML.trim() || `Column ${idx + 1}`;
          th.style.cssText = 'padding: 8px 10px; border: 1px solid #cbd5e1; background-color: #f1f5f9; text-align: left; font-weight: 600;';
          firstTr.appendChild(th);
        });
        const thead = document.createElement('thead');
        thead.appendChild(firstTr);
        activeTableEl.insertBefore(thead, tbody);
      }
    }

    syncDomContent();
  };

  const insertTableRow = (above: boolean) => {
    if (!activeTableEl) return;
    let tbody = activeTableEl.querySelector('tbody');
    if (!tbody) {
      tbody = document.createElement('tbody');
      activeTableEl.appendChild(tbody);
    }

    const currentTr = activeTableCellEl?.closest('tr');
    const colsCount =
      currentTr?.children.length ||
      activeTableEl.querySelector('tr')?.children.length ||
      3;

    const newTr = document.createElement('tr');
    for (let i = 0; i < colsCount; i++) {
      const td = document.createElement('td');
      td.style.cssText = 'padding: 8px 10px; border: 1px solid #cbd5e1;';
      td.innerHTML = '&nbsp;';
      newTr.appendChild(td);
    }

    if (currentTr && currentTr.parentElement === tbody) {
      if (above) {
        tbody.insertBefore(newTr, currentTr);
      } else {
        currentTr.after(newTr);
      }
    } else {
      if (above) {
        tbody.insertBefore(newTr, tbody.firstChild);
      } else {
        tbody.appendChild(newTr);
      }
    }

    syncDomContent();
  };

  const deleteTableRow = () => {
    if (!activeTableEl) return;
    const currentTr = activeTableCellEl?.closest('tr');
    if (currentTr) {
      currentTr.remove();
      setActiveTableCellEl(null);
      activeTableCellRef.current = null;
      const remainingRows = activeTableEl.querySelectorAll('tr');
      if (remainingRows.length === 0) {
        activeTableEl.remove();
        setActiveTableEl(null);
      }
      syncDomContent();
    }
  };

  const insertTableColumn = (left: boolean) => {
    if (!activeTableEl) return;
    let colIndex = 0;
    if (activeTableCellEl) {
      colIndex = Array.from(activeTableCellEl.parentElement?.children || []).indexOf(activeTableCellEl);
      if (colIndex === -1) colIndex = 0;
    }

    const targetIndex = left ? colIndex : colIndex + 1;
    const rows = Array.from(activeTableEl.querySelectorAll('tr'));
    rows.forEach((row) => {
      const isHead = row.closest('thead') !== null;
      const newCell = document.createElement(isHead ? 'th' : 'td');
      newCell.style.cssText = isHead
        ? 'padding: 8px 10px; border: 1px solid #cbd5e1; background-color: #f1f5f9; font-weight: 600; text-align: left;'
        : 'padding: 8px 10px; border: 1px solid #cbd5e1;';
      newCell.innerHTML = isHead ? `Header` : '&nbsp;';

      const children = Array.from(row.children);
      if (targetIndex >= children.length) {
        row.appendChild(newCell);
      } else {
        row.insertBefore(newCell, children[targetIndex]);
      }
    });

    syncDomContent();
  };

  const deleteTableColumn = () => {
    if (!activeTableEl) return;
    let colIndex = 0;
    if (activeTableCellEl) {
      colIndex = Array.from(activeTableCellEl.parentElement?.children || []).indexOf(activeTableCellEl);
      if (colIndex === -1) colIndex = 0;
    }

    const rows = Array.from(activeTableEl.querySelectorAll('tr'));
    rows.forEach((row) => {
      const cell = row.children[colIndex];
      if (cell) cell.remove();
    });

    setActiveTableCellEl(null);
    activeTableCellRef.current = null;

    const firstRow = activeTableEl.querySelector('tr');
    if (!firstRow || firstRow.children.length === 0) {
      activeTableEl.remove();
      setActiveTableEl(null);
    }

    syncDomContent();
  };

  const setTableCellBg = (color: string) => {
    if (activeTableCellEl) {
      activeTableCellEl.style.backgroundColor = color;
      syncDomContent();
    }
  };

  const setTableCellAlign = (align: 'left' | 'center' | 'right') => {
    if (activeTableCellEl) {
      activeTableCellEl.style.textAlign = align;
      syncDomContent();
    }
  };

  const setTableWidthStyle = (width: string) => {
    if (activeTableEl) {
      activeTableEl.style.width = width;
      syncDomContent();
    }
  };

  const deleteActiveTable = () => {
    if (activeTableEl) {
      activeTableEl.remove();
      setActiveTableEl(null);
      setActiveTableCellEl(null);
      activeTableCellRef.current = null;
      syncDomContent();
    }
  };

  const handleImageFileChange = async (file: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImagePreviewStatus('loading');
    const result = await compressImageFile(file);
    if (result) {
      setOriginalImageUrl(result);
      setIsCroppingManual(false);
      setCropBox({ x: 0, y: 0, width: 100, height: 100 });
      setImageCrop('original');
      setImageRadius('none');
      if (!imageAlt || imageAlt === 'Tax Invoice Asset') {
        setImageAlt(file.name.replace(/\.[^/.]+$/, ''));
      }
      // Upload to server asset endpoint so the image URL is a clean, compact server path
      const uploaded = await uploadTemplateImageAsset(result, file.name);
      const targetUrl = uploaded?.url || result;
      setImageUrl(targetUrl);
      setImagePreviewStatus('success');
    } else {
      setImagePreviewStatus('error');
    }
  };

  const handlePlaceholderFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const dataUrl = await compressImageFile(file);
    if (!dataUrl) return;

    // Upload to server asset store
    const uploaded = await uploadTemplateImageAsset(dataUrl, file.name);
    const finalSrc = uploaded?.url || dataUrl;

      const targetPlaceholder = activePlaceholderRef.current;
      if (targetPlaceholder && targetPlaceholder.parentNode) {
        const uploader = (targetPlaceholder.hasAttribute('data-image-uploader')
          ? targetPlaceholder
          : targetPlaceholder.querySelector('[data-image-uploader="true"]') || targetPlaceholder) as HTMLElement;

        // Square image: use exact square dimensions (e.g. 90x90 or min dimension of placeholder)
        let squareSize = 90;
        if (uploader) {
          const w = parseFloat(uploader.style.width) || uploader.offsetWidth;
          const h = parseFloat(uploader.style.height) || uploader.offsetHeight;
          if (w > 0 && h > 0) squareSize = Math.min(w, h);
          else if (w > 0) squareSize = w;
          else if (h > 0) squareSize = h;
        } else if (targetPlaceholder) {
          const w = parseFloat(targetPlaceholder.style.width) || targetPlaceholder.offsetWidth;
          const h = parseFloat(targetPlaceholder.style.height) || targetPlaceholder.offsetHeight;
          if (w > 0 && h > 0) squareSize = Math.min(w, h);
          else if (w > 0) squareSize = w;
          else if (h > 0) squareSize = h;
        }

        const isInCol = !!targetPlaceholder.closest('[data-block="columns"], [data-block="image-text"], [data-col="true"]');
        const isFullRow = targetPlaceholder.style.width === '100%' || targetPlaceholder.offsetWidth > 350;

        const imgBlock = document.createElement('div');
        imgBlock.setAttribute('data-block', 'image');
        imgBlock.setAttribute('contenteditable', 'false');
        imgBlock.style.textAlign = isInCol ? 'left' : 'center';
        imgBlock.style.margin = isInCol ? '0' : '12px 0';
        imgBlock.style.width = isFullRow ? '100%' : `${squareSize}px`;
        imgBlock.style.height = isFullRow ? 'auto' : `${squareSize}px`;
        imgBlock.style.maxWidth = '100%';
        imgBlock.style.display = isFullRow ? 'block' : 'inline-block';
        imgBlock.style.boxSizing = 'border-box';

        const img = document.createElement('img');
        img.src = finalSrc;
        img.alt = file.name.replace(/\.[^/.]+$/, '') || 'Document Image';
        img.style.width = '100%';
        img.style.height = isFullRow ? 'auto' : '100%';
        img.style.aspectRatio = 'auto';
        img.style.objectFit = 'contain';
        img.style.maxWidth = '100%';
        img.style.borderRadius = '0px';
        img.style.display = 'block';
        img.style.cursor = 'pointer';
        if (isInCol) {
          img.style.marginTop = '0';
          img.style.verticalAlign = 'top';
        }

        imgBlock.appendChild(img);

        const parentBlockBeforeReplace = isInCol
          ? (targetPlaceholder.closest('[data-block]') as HTMLElement | null)
          : null;

        replaceImagePlaceholderNode(targetPlaceholder, imgBlock);

        setSelectedImageEl(img);
        setActiveBlockEl(parentBlockBeforeReplace || imgBlock);
        setActiveBlockType('image');
        activePlaceholderRef.current = null;
        syncDomContent();
      }
    e.target.value = '';
  };

  // Helper to execute document commands safely without losing caret
  const execCmd = (cmd: string, val: string | undefined = undefined) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    flushPendingTyping();
    restoreSelection();
    document.execCommand(cmd, false, val);
    if (editableRef.current) {
      isInternalEditRef.current = true;
      const updated = getCleanHtml(editableRef.current);
      lastLoadedHtmlRef.current = updated;
      setHtmlContent(updated);
      saveSelection();
      emitChange(updated, cssContent);
      pushHistory(updated, cssContent);
    }
  };

  // Insert arbitrary HTML fragment at cursor position
  const insertHtmlAtCursor = (htmlSnippet: string) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    flushPendingTyping();
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editableRef.current?.contains(sel.anchorNode)) {
      const range = normalizeRangeToPreserveImages(sel.getRangeAt(0));
      const ancestor = range.commonAncestorContainer;
      const targetEl = (ancestor.nodeType === Node.ELEMENT_NODE ? ancestor : ancestor.parentElement) as HTMLElement | null;
      const tableAncestor = targetEl?.closest('table');
      if (tableAncestor && htmlSnippet.includes('<table')) {
        // PREVENT NESTED TABLE: Insert after the ancestor table instead of inside its cell!
        const divWrap = document.createElement('div');
        divWrap.innerHTML = htmlSnippet.trim();
        const firstChild = divWrap.firstElementChild as HTMLElement;
        if (firstChild) {
          tableAncestor.after(firstChild);
          const afterP = document.createElement('p');
          afterP.innerHTML = '<br/>';
          firstChild.after(afterP);
          syncDomContent();
          return;
        }
      }

      // PREVENT NESTED TABLE INSIDE TEXT/PARAGRAPH: Insert as sibling after the text block instead of trapping inside it!
      const isBlockSnippet = htmlSnippet.includes('<table') || htmlSnippet.includes('data-block=') || htmlSnippet.includes('<div data-block');
      const textBlockAncestor = (targetEl?.closest('p, h1, h2, h3, h4, h5, h6, [data-block="text"], [data-block="heading"]') as HTMLElement | null)
        || ((activeBlockEl && editableRef.current?.contains(activeBlockEl) && activeBlockEl.matches('p, h1, h2, h3, h4, h5, h6, [data-block="text"], [data-block="heading"]')) ? activeBlockEl : null);

      if (isBlockSnippet && textBlockAncestor && textBlockAncestor.parentNode && editableRef.current?.contains(textBlockAncestor)) {
        const divWrap = document.createElement('div');
        divWrap.innerHTML = htmlSnippet.trim();
        const firstChild = divWrap.firstElementChild as HTMLElement;
        if (firstChild) {
          const outerBlock = (textBlockAncestor.closest('[data-block="text"]') as HTMLElement) || textBlockAncestor;
          const isEmptyBlock = !hasNonPlaceholderContent(outerBlock);

          // If the text block was resized (not 100%), preserve its width/alignment on the inserted table so the layout is harmonious
          const parentW = outerBlock.style.width;
          const parentMl = outerBlock.style.marginLeft;
          const parentMr = outerBlock.style.marginRight;
          const parentAlign = outerBlock.getAttribute('data-block-align');

          if (isEmptyBlock && outerBlock !== editableRef.current && outerBlock.parentNode) {
            outerBlock.replaceWith(firstChild);
          } else {
            outerBlock.after(firstChild);
          }

          const targetTable = (firstChild.tagName === 'TABLE' ? firstChild : firstChild.querySelector('table')) as HTMLTableElement | null;
          if (targetTable) {
            targetTable.setAttribute('data-block', 'table');
            targetTable.style.tableLayout = 'fixed';
            if (parentW && parentW !== '100%') {
              targetTable.style.width = parentW;
              if (parentMl) targetTable.style.marginLeft = parentMl;
              if (parentMr) targetTable.style.marginRight = parentMr;
              if (parentAlign) targetTable.setAttribute('data-block-align', parentAlign);
            }
          }

          const afterP = document.createElement('p');
          afterP.innerHTML = '<br/>';
          firstChild.after(afterP);

          if (targetTable) {
            setActiveTableEl(targetTable);
            setActiveBlockEl(targetTable);
            setActiveBlockType('table');
            setBlockOverlayRect(getRelativeRect(targetTable));
          } else {
            setActiveBlockEl(firstChild);
            setActiveBlockType(firstChild.getAttribute('data-block') || firstChild.tagName.toLowerCase());
            setBlockOverlayRect(getRelativeRect(firstChild));
          }

          if (editableRef.current) {
            separateEmbeddedTables(editableRef.current);
          }
          syncDomContent();
          return;
        }
      }
      range.deleteContents();
      const el = document.createElement('div');
      el.innerHTML = htmlSnippet;
      const frag = document.createDocumentFragment();
      let node;
      let lastNode;
      while ((node = el.firstChild)) {
        lastNode = frag.appendChild(node);
      }
      range.insertNode(frag);
      if (lastNode) {
        range.setStartAfter(lastNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        savedSelectionRef.current = range.cloneRange();
      }
    } else if (editableRef.current) {
      const el = document.createElement('div');
      el.innerHTML = htmlSnippet;
      const frag = document.createDocumentFragment();
      let node;
      while ((node = el.firstChild)) {
        frag.appendChild(node);
      }
      editableRef.current.appendChild(frag);
    }
    if (editableRef.current) {
      isInternalEditRef.current = true;
      const updated = getCleanHtml(editableRef.current);
      lastLoadedHtmlRef.current = updated;
      setHtmlContent(updated);
      saveSelection();
      emitChange(updated, cssContent);
      pushHistory(updated, cssContent);
    }
  };

  // Debounced parent sync for smooth typing without DOM re-render disruption
  const debouncedOnChange = (html: string, css: string) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      emitChange(html, css);
    }, 250);
  };

  // Detect and track '#' keystrokes for inline autocomplete
  const checkInlineHashMention = () => {
    // If user is deleting or backspacing, do not show the mention popup
    if (isDeletingRef.current) {
      setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
      return;
    }
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    const offset = range.startOffset;

    if (node && node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      const textBefore = text.slice(0, offset);
      const lastHash = textBefore.lastIndexOf('#');

      if (lastHash !== -1) {
        // 1. If after the hash there is an existing placeholder like '${' or '# ${', don't pop
        const afterHash = text.slice(lastHash);
        if (
          afterHash.startsWith('# ${') ||
          afterHash.startsWith('#${') ||
          (afterHash.includes('${') && offset >= text.indexOf('${'))
        ) {
          setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
          return;
        }

        const query = textBefore.slice(lastHash + 1);

        // 2. If query contains a space or starts with space (e.g. '# '), it's a number sign, not a mention
        if (query.startsWith(' ') || query.includes(' ') || query.length > 25) {
          setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
          return;
        }

        // 3. If query contains placeholder syntax symbols like '$', '{', '}', don't pop
        if (query.includes('$') || query.includes('{') || query.includes('}')) {
          setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
          return;
        }

        // 4. Ensure '#' is at the beginning of a word (preceded by whitespace, start of line, or open bracket)
        if (lastHash > 0) {
          const charBeforeHash = textBefore[lastHash - 1];
          if (!/[\s\u00A0\(\[\{>]/.test(charBeforeHash)) {
            setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
            return;
          }
        }

        const rect = range.getBoundingClientRect();
        let posX = Math.max(16, Math.min(window.innerWidth - 300, rect.left - 24));
        let posY = rect.bottom + 10;
        let isAbove = false;
        if (posY + 340 > window.innerHeight) {
          posY = Math.max(16, rect.top - 340);
          isAbove = true;
        }

        setInlineMention((prev) => ({
          active: true,
          x: posX,
          y: posY,
          isAbove,
          query: query.toLowerCase(),
          selectedModule: prev.selectedModule || (currentMod ? currentMod.id : 'all_context'),
          selectedIndex: 0,
          hashNode: node,
          hashOffset: lastHash,
          caretOffset: offset,
        }));
        return;
      }
    }

    setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
  };

  // Handle typing input without React wiping the innerHTML
  const handleInput = (e: React.FormEvent<HTMLDivElement>) => {
    if (!editableRef.current) return;
    isInternalEditRef.current = true;
    const currentHtml = editableRef.current.innerHTML;
    lastLoadedHtmlRef.current = currentHtml;
    setHtmlContent(currentHtml);
    saveSelection();

    const inputType = (e.nativeEvent as InputEvent)?.inputType || '';
    const isDeletion = inputType.startsWith('delete') || isDeletingRef.current;

    if (isDeletion) {
      isDeletingRef.current = false;
      // While deleting existing placeholder values or text, dismiss popup immediately and do not show it
      setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
    } else {
      checkInlineHashMention();
    }

    const clean = getCleanHtml(editableRef.current);
    debouncedOnChange(clean, cssContent);
    setCanUndo(true);

    if (typingHistoryTimerRef.current) clearTimeout(typingHistoryTimerRef.current);
    typingHistoryTimerRef.current = setTimeout(() => {
      if (editableRef.current) {
        const cleanUpdated = getCleanHtml(editableRef.current);
        pushHistory(cleanUpdated, cssContent);
      }
    }, 400);
  };

  // Guard against browser native range deletion deleting adjacent table elements or images during typing / replacement
  const handleBeforeInput = (e: React.FormEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed && editableRef.current?.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      try {
        const cloned = range.cloneContents();
        if (cloned.querySelector('table') || cloned.querySelector(MEDIA_PRESERVE_SELECTOR)) {
          e.preventDefault();
          const inputEvt = e.nativeEvent as InputEvent;
          const insertedText = inputEvt?.data || '';
          const safeRange = normalizeRangeToPreserveImages(range.cloneRange());
          const anchorEl = (safeRange.startContainer.nodeType === 1 ? safeRange.startContainer : safeRange.startContainer.parentElement) as HTMLElement | null;
          if (!cloned.querySelector('table')) {
            if (insertedText) {
              const tn = document.createTextNode(insertedText);
              safeRange.insertNode(tn);
              safeRange.setStartAfter(tn);
              safeRange.collapse(true);
            }
            sel.removeAllRanges();
            sel.addRange(safeRange);
          } else {
            const textParent = anchorEl?.closest('p, h1, h2, h3, h4, h5, h6, span, td, th') as HTMLElement | null;
            if (textParent && !textParent.matches('table') && !textParent.querySelector(MEDIA_PRESERVE_SELECTOR)) {
              textParent.textContent = insertedText;
            } else if (insertedText) {
              const tn = document.createTextNode(insertedText);
              safeRange.insertNode(tn);
              safeRange.setStartAfter(tn);
              safeRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(safeRange);
            }
          }
          syncDomContent();
        }
      } catch {}
    }
  };

  // Replace '#' query with selected merge token and keep cursor in-place
  const handleInsertInlineToken = (tokenString: string) => {
    const sel = window.getSelection();
    if (inlineMention.hashNode && inlineMention.hashNode.parentNode) {
      const node = inlineMention.hashNode as Text;
      const text = node.textContent || '';
      const before = text.slice(0, inlineMention.hashOffset);

      let currentOffset = inlineMention.caretOffset;
      if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).startContainer === node) {
        currentOffset = sel.getRangeAt(0).startOffset;
      }
      const after = text.slice(Math.max(inlineMention.hashOffset + 1, currentOffset));

      const replacement = tokenString + ' ';
      node.textContent = before + replacement + after;

      const newOffset = before.length + replacement.length;
      const newRange = document.createRange();
      newRange.setStart(node, Math.min(newOffset, node.textContent.length));
      newRange.collapse(true);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(newRange);
        savedSelectionRef.current = newRange.cloneRange();
      }
    } else {
      insertHtmlAtCursor(`${tokenString}&nbsp;`);
    }

    setInlineMention({
      active: false,
      x: 0,
      y: 0,
      query: '',
      selectedModule: 'all_context',
      selectedIndex: 0,
      hashNode: null,
      hashOffset: -1,
      caretOffset: -1,
    });

    if (editableRef.current) {
      isInternalEditRef.current = true;
      const updated = editableRef.current.innerHTML;
      lastLoadedHtmlRef.current = updated;
      setHtmlContent(updated);
      saveSelection();
      debouncedOnChange(updated, cssContent);
    }
  };

  // Open inline autocomplete from toolbar button at current cursor
  const triggerTokenAutocomplete = () => {
    saveSelection();
    const sel = window.getSelection();
    let posX = window.innerWidth / 2 - 160;
    let posY = 200;
    if (sel && sel.rangeCount > 0) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (rect.top > 0) {
        posX = Math.max(16, Math.min(window.innerWidth - 340, rect.left));
        posY = rect.bottom + 8;
      }
    }
    setInlineMention({
      active: true,
      x: posX,
      y: posY,
      query: '',
      selectedModule: 'all_context',
      selectedIndex: 0,
      hashNode: null,
      hashOffset: -1,
      caretOffset: -1,
    });
  };

  // Keyboard navigation inside inline mention, shortcuts, and image backspace deletion
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Undo / Redo keyboard shortcuts
    const isUndo = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey;
    const isRedo =
      ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.shiftKey) ||
      ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y');

    if (isUndo) {
      e.preventDefault();
      e.stopPropagation();
      handleUndo();
      return;
    }
    if (isRedo) {
      e.preventDefault();
      e.stopPropagation();
      handleRedo();
      return;
    }

    // When deleting with Backspace or Delete, immediately flag deletion and dismiss mention popup
    if (e.key === 'Backspace' || e.key === 'Delete') {
      isDeletingRef.current = true;
      setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));

      // PROTECT TABLES FROM ACCIDENTAL DELETION DURING TEXT EDITING:
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && editableRef.current?.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);

        // 1. If range is NOT collapsed (user highlighted text or multiple elements):
        if (!range.collapsed) {
          try {
            const clone = range.cloneContents();
            if (clone.querySelector('table')) {
              // Selection range spans into or encompasses a table!
              // NEVER let browser native delete destroy the table!
              e.preventDefault();

              // Find the active text element (p, h1..h6, span, td, th) where selection started
              const anchor = sel.anchorNode instanceof HTMLElement ? sel.anchorNode : sel.anchorNode?.parentElement;
              const textParent = anchor?.closest('p, h1, h2, h3, h4, h5, h6, span, td, th');
              if (textParent && !textParent.matches('table')) {
                // Delete only text inside the text element
                textParent.textContent = '';
              }
              syncDomContent();
              return;
            }
          } catch {}
        } else {
          // 2. If range IS collapsed (single cursor):
          const anchor = sel.anchorNode;
          const offset = sel.anchorOffset;

          if (e.key === 'Backspace') {
            // Check if deleting backwards would hit a table
            let isAtStart = false;
            if (anchor?.nodeType === Node.TEXT_NODE && offset === 0) {
              isAtStart = true;
            } else if (anchor?.nodeType === Node.ELEMENT_NODE && offset === 0) {
              isAtStart = true;
            }

            if (isAtStart) {
              const currentBlock = (anchor instanceof HTMLElement ? anchor : anchor?.parentElement)?.closest('[data-block], p, h1, h2, h3, h4, h5, h6, div');
              const prevSibling = currentBlock?.previousElementSibling;
              if (prevSibling && (prevSibling.tagName === 'TABLE' || prevSibling.querySelector('table'))) {
                // Hitting backspace at start of text immediately following a table:
                // PREVENT deleting the table!
                e.preventDefault();
                return;
              }
            }
          } else if (e.key === 'Delete') {
            // Check if deleting forwards would hit a table
            let isAtEnd = false;
            if (anchor?.nodeType === Node.TEXT_NODE && offset === (anchor.textContent?.length || 0)) {
              isAtEnd = true;
            }

            if (isAtEnd) {
              const currentBlock = (anchor instanceof HTMLElement ? anchor : anchor?.parentElement)?.closest('[data-block], p, h1, h2, h3, h4, h5, h6, div');
              const nextSibling = currentBlock?.nextElementSibling;
              if (nextSibling && (nextSibling.tagName === 'TABLE' || nextSibling.querySelector('table'))) {
                // Hitting delete at end of text immediately preceding a table:
                // PREVENT deleting the table!
                e.preventDefault();
                return;
              }
            }
          }
        }
      }
    }

    // Escape dismisses active selections
    if (e.key === 'Escape') {
      if (selectedImageEl) {
        setSelectedImageEl(null);
        return;
      }
      if (activeTableEl) {
        setActiveTableEl(null);
        setActiveTableCellEl(null);
        return;
      }
      if (activeButtonEl) {
        setActiveButtonEl(null);
        updateElementSelectionAttrs(null, null, null);
        return;
      }
      if (activeSpacerEl) {
        setActiveSpacerEl(null);
        updateElementSelectionAttrs(null, null, null);
        return;
      }
      if (activeBlockEl) {
        setActiveBlockEl(null);
        updateElementSelectionAttrs(null, null, null);
        return;
      }
    }

    // If an image is selected with dots/outline:
    if (selectedImageEl) {
      if (e.key === 'Backspace' || e.key === 'Delete') {
        const sel = window.getSelection();
        if (sel && sel.anchorNode && editableRef.current?.contains(sel.anchorNode)) {
          // If the user has a text cursor or selection inside a text node, they are actively editing text.
          // Never delete components or images during text editing!
          if (sel.anchorNode !== selectedImageEl && !selectedImageEl.contains(sel.anchorNode) && sel.anchorNode.nodeType === Node.TEXT_NODE) {
            setSelectedImageEl(null);
            setImageOverlayRect(null);
            return;
          }
        }
        e.preventDefault();
        selectedImageEl.remove();
        setSelectedImageEl(null);
        setImageOverlayRect(null);
        syncDomContent();
        return;
      }
    }

    // If a spacer is selected:
    if (activeSpacerEl && (e.key === 'Backspace' || e.key === 'Delete')) {
      const activeEl = document.activeElement;
      if (activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
        const sel = window.getSelection();
        if (sel && sel.anchorNode && editableRef.current?.contains(sel.anchorNode)) {
          if (sel.anchorNode !== activeSpacerEl && !activeSpacerEl.contains(sel.anchorNode) && sel.anchorNode.nodeType === Node.TEXT_NODE) {
            setActiveSpacerEl(null);
            updateElementSelectionAttrs(null, null, null);
            return;
          }
        }
        e.preventDefault();
        activeSpacerEl.remove();
        setActiveSpacerEl(null);
        updateElementSelectionAttrs(null, null, null);
        syncDomContent();
        return;
      }
    }

    // If a button is selected:
    if (activeButtonEl && (e.key === 'Backspace' || e.key === 'Delete')) {
      const activeEl = document.activeElement;
      if (activeEl?.tagName !== 'INPUT' && activeEl?.tagName !== 'TEXTAREA') {
        const sel = window.getSelection();
        if (sel && sel.anchorNode && editableRef.current?.contains(sel.anchorNode)) {
          if (sel.anchorNode !== activeButtonEl && !activeButtonEl.contains(sel.anchorNode) && sel.anchorNode.nodeType === Node.TEXT_NODE) {
            setActiveButtonEl(null);
            updateElementSelectionAttrs(null, null, null);
            return;
          }
        }
        e.preventDefault();
        const container = activeButtonEl.closest('[data-block="button"]') || activeButtonEl.parentElement || activeButtonEl;
        container.remove();
        setActiveButtonEl(null);
        updateElementSelectionAttrs(null, null, null);
        syncDomContent();
        return;
      }
    }

    // If cursor is next to an image and user hits Backspace:
    // First backspace selects the image ("one backspace select image. another delete it")
    if (e.key === 'Backspace') {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        let prevNode: Node | null = null;
        if (range.startContainer.nodeType === Node.TEXT_NODE) {
          if (range.startOffset === 0) {
            prevNode = range.startContainer.previousSibling;
          }
        } else if (range.startContainer.nodeType === Node.ELEMENT_NODE) {
          const el = range.startContainer as HTMLElement;
          if (range.startOffset > 0) {
            prevNode = el.childNodes[range.startOffset - 1];
          }
        }
        const targetImg =
          prevNode instanceof HTMLImageElement
            ? prevNode
            : prevNode instanceof HTMLElement
            ? prevNode.querySelector('img')
            : null;

        if (targetImg && editableRef.current?.contains(targetImg)) {
          e.preventDefault();
          setSelectedImageEl(targetImg);
          return;
        }
      }
    }

    if (inlineMention.active) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setInlineMention((prev) => ({ ...prev, active: false }));
        return;
      }

      const totalItems = displayedTokens.length;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setInlineMention((prev) => ({
          ...prev,
          selectedIndex: totalItems > 0 ? (prev.selectedIndex + 1) % totalItems : 0,
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setInlineMention((prev) => ({
          ...prev,
          selectedIndex: totalItems > 0 ? (prev.selectedIndex - 1 + totalItems) % totalItems : 0,
        }));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = displayedTokens[inlineMention.selectedIndex] || displayedTokens[0];
        if (chosen) {
          handleInsertInlineToken(chosen.token);
        }
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      handleBold();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      handleItalic();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      handleUnderline();
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    saveSelection();
    if (e.key === 'Backspace' || e.key === 'Delete' || isDeletingRef.current) {
      isDeletingRef.current = false;
      setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
      return;
    }
    checkInlineHashMention();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    // 0. Resolve if paste is occurring inside a table cell / column / next to a selected image
    const sel = window.getSelection();
    const selNode = sel && sel.anchorNode
      ? (sel.anchorNode instanceof HTMLElement ? sel.anchorNode : sel.anchorNode.parentElement)
      : null;
    const target = e.target as HTMLElement | null;
    const selInCanvas = !!(sel && sel.rangeCount > 0 && editableRef.current?.contains(sel.anchorNode));
    const selOnRootOnly = !!(selInCanvas && sel?.anchorNode === editableRef.current && (!sel.anchorOffset || sel.isCollapsed));
    const mediaSelectionEl: HTMLElement | null =
      (selectedImageEl && editableRef.current?.contains(selectedImageEl) ? selectedImageEl : null) ||
      (activeBlockEl && editableRef.current?.contains(activeBlockEl) && activeBlockEl.matches(MEDIA_PRESERVE_SELECTOR) ? activeBlockEl : null);
    const savedAnchorNode =
      savedSelectionRef.current && editableRef.current?.contains(savedSelectionRef.current.startContainer)
        ? savedSelectionRef.current.startContainer
        : null;
    const savedAnchorEl = savedAnchorNode
      ? (savedAnchorNode.nodeType === 1 ? (savedAnchorNode as HTMLElement) : savedAnchorNode.parentElement)
      : null;
    const shouldUseMediaOrSavedFallback = !selInCanvas || selOnRootOnly || !!findEnclosingMediaNode(sel?.anchorNode || null);

    const setCaretAtEndOfNode = (targetNode: Node) => {
      if (!sel) return;
      const newRange = document.createRange();
      if (targetNode.nodeType === Node.ELEMENT_NODE) {
        newRange.selectNodeContents(targetNode);
        newRange.collapse(false);
      } else {
        newRange.setStartAfter(targetNode);
        newRange.collapse(true);
      }
      sel.removeAllRanges();
      sel.addRange(newRange);
      savedSelectionRef.current = newRange.cloneRange();
    };

    const resolveFallbackRangeNextToMedia = (): Range | null => {
      if (!editableRef.current) return null;
      if (mediaSelectionEl) {
        const imageTextRow = mediaSelectionEl.closest('[data-block="image-text"]') as HTMLElement | null;
        if (imageTextRow && editableRef.current.contains(imageTextRow)) {
          const cols = (Array.from(imageTextRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
          const contentCol = cols.find((c) => !c.contains(mediaSelectionEl));
          if (contentCol) {
            const r = document.createRange();
            r.selectNodeContents(contentCol);
            r.collapse(false);
            return r;
          }
        }
        const outerMedia = findEnclosingMediaNode(mediaSelectionEl) || mediaSelectionEl;
        if (outerMedia.parentNode && editableRef.current.contains(outerMedia.parentNode)) {
          const r = document.createRange();
          r.setStartAfter(outerMedia);
          r.collapse(true);
          return r;
        }
      }
      if (savedSelectionRef.current && editableRef.current.contains(savedSelectionRef.current.startContainer)) {
        return normalizeRangeToPreserveImages(savedSelectionRef.current.cloneRange());
      }
      return null;
    };

    // Strict containment: resolve td/th from event target, live selection, or active clicked image inside the cell
    const targetCell: HTMLTableCellElement | null =
      (target?.closest('td, th') as HTMLTableCellElement | null) ||
      (selNode && selNode !== editableRef.current ? (selNode.closest('td, th') as HTMLTableCellElement | null) : null) ||
      (shouldUseMediaOrSavedFallback
        ? ((mediaSelectionEl?.closest('td, th') as HTMLTableCellElement | null) ||
           (savedAnchorEl?.closest('td, th') as HTMLTableCellElement | null))
        : null);

    // A. STRICT TABLE CELL CONTAINMENT: If pasting inside a table cell, keep ALL pasted values strictly inside the cell / columns
    if (targetCell && editableRef.current?.contains(targetCell)) {
      const insertAfterMediaOrAppendInCell = (fragmentOrNode: Node) => {
        const directMediaChild = mediaSelectionEl && targetCell.contains(mediaSelectionEl)
          ? (() => {
              let curr: HTMLElement = findEnclosingMediaNode(mediaSelectionEl) || mediaSelectionEl;
              while (curr.parentElement && curr.parentElement !== targetCell) {
                curr = curr.parentElement;
              }
              return curr.parentElement === targetCell ? curr : null;
            })()
          : null;
        if (directMediaChild) {
          directMediaChild.after(fragmentOrNode);
        } else {
          targetCell.appendChild(fragmentOrNode);
        }
      };

      // A1. Image file paste inside table cell
      if (e.clipboardData.files && e.clipboardData.files.length > 0) {
        const file = e.clipboardData.files[0];
        if (file.type.startsWith('image/')) {
          e.preventDefault();
          (async () => {
            const dataUrl = await compressImageFile(file);
            if (!dataUrl) return;
            const uploaded = await uploadTemplateImageAsset(dataUrl, file.name);
            const finalSrc = uploaded?.url || dataUrl;
            if (!hasCellNonPlaceholderContent(targetCell)) {
              targetCell.innerHTML = '';
            }
            const img = document.createElement('img');
            img.src = finalSrc;
            img.alt = file.name.replace(/\.[^/.]+$/, '') || 'Table Image';
            img.style.cssText = 'width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; box-sizing: border-box; cursor: pointer; object-fit: contain;';
            targetCell.appendChild(img);
            setSelectedImageEl(img);
            setImageOverlayRect(getRelativeRect(img));
            syncDomContent();
            showEditorToast('Image pasted into table column!', true);
          })();
          return;
        }
      }

      // A2. HTML paste inside table cell
      const pastedHtml = e.clipboardData.getData('text/html');
      const pastedText = e.clipboardData.getData('text/plain');

      if (pastedHtml) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(pastedHtml, 'text/html');
        // Clean up metadata and transient clipboard markers added by browsers or office suites
        doc.body.querySelectorAll('meta, style, link, title, script, br.Apple-interchange-newline').forEach((m) => m.remove());
        const copiedTable = doc.body.querySelector('table');

        // If a table was copied (e.g. from Excel, Google Sheets, or another table)
        if (copiedTable) {
          e.preventDefault();
          const copiedCells = Array.from(copiedTable.querySelectorAll('td, th'));
          if (copiedCells.length <= 1) {
            // Single cell copied: extract its content and put directly into targetCell
            const sourceCell = copiedCells[0];
            let cleanContent = sourceCell ? sourceCell.innerHTML : copiedTable.innerText;
            if (cleanContent.includes('<table')) {
              const tempDiv = document.createElement('div');
              tempDiv.innerHTML = cleanContent;
              tempDiv.querySelectorAll('table').forEach((t) => t.remove());
              cleanContent = tempDiv.innerHTML || targetCell.textContent || '';
            }
            const hasExistingCellContent = hasCellNonPlaceholderContent(targetCell);
            if (!hasExistingCellContent) {
              targetCell.innerHTML = cleanContent;
            } else if (sel && sel.rangeCount > 0 && targetCell.contains(sel.anchorNode)) {
              const range = normalizeRangeToPreserveImages(sel.getRangeAt(0));
              range.deleteContents();
              const div = document.createElement('div');
              div.innerHTML = cleanContent;
              const frag = document.createDocumentFragment();
              while (div.firstChild) frag.appendChild(div.firstChild);
              range.insertNode(frag);
            } else {
              const div = document.createElement('div');
              div.innerHTML = cleanContent;
              const frag = document.createDocumentFragment();
              let lastNode: ChildNode | null = null;
              while (div.firstChild) lastNode = frag.appendChild(div.firstChild);
              insertAfterMediaOrAppendInCell(frag);
              if (lastNode) setCaretAtEndOfNode(lastNode);
            }
            syncDomContent();
            showEditorToast('Value pasted into table column!', true);
            return;
          } else {
            // Multi-cell table copied (spreadsheet / multi-column grid paste)
            const currentTr = targetCell.closest('tr');
            const currentTable = targetCell.closest('table');
            if (currentTable && currentTr) {
              const allRows = Array.from(currentTable.rows);
              const startRowIdx = allRows.indexOf(currentTr);
              const startCellIdx = Array.from(currentTr.cells).indexOf(targetCell);
              const copiedRows = Array.from(copiedTable.rows);

              copiedRows.forEach((cRow, rIdx) => {
                const targetRow = allRows[startRowIdx + rIdx];
                if (targetRow) {
                  Array.from(cRow.cells).forEach((cCell, cIdx) => {
                    const destCell = targetRow.cells[startCellIdx + cIdx];
                    if (destCell) {
                      let cellHtml = cCell.innerHTML;
                      if (cellHtml.includes('<table')) {
                        const tempDiv = document.createElement('div');
                        tempDiv.innerHTML = cellHtml;
                        tempDiv.querySelectorAll('table').forEach((t) => t.remove());
                        cellHtml = tempDiv.innerHTML;
                      }
                      if (destCell.querySelector(MEDIA_PRESERVE_SELECTOR) && hasCellNonPlaceholderContent(destCell)) {
                        destCell.insertAdjacentHTML('beforeend', (destCell.textContent?.trim() ? '<br/>' : '') + cellHtml);
                      } else {
                        destCell.innerHTML = cellHtml;
                      }
                    }
                  });
                }
              });
              syncDomContent();
              showEditorToast('Table values pasted into columns!', true);
              return;
            }
          }
        }

        // If ONLY an image (without non-whitespace text) was copied in HTML
        const copiedImg = doc.body.querySelector('img');
        const copiedBodyText = (doc.body.textContent || '').replace(/\u00a0/g, ' ').trim();
        if (copiedImg && copiedBodyText.length === 0) {
          e.preventDefault();
          if (!hasCellNonPlaceholderContent(targetCell)) {
            targetCell.innerHTML = '';
          }
          const img = document.createElement('img');
          img.src = copiedImg.src;
          img.alt = copiedImg.alt || 'Table Image';
          img.style.cssText = 'width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; box-sizing: border-box; cursor: pointer; object-fit: contain;';
          targetCell.appendChild(img);
          setSelectedImageEl(img);
          setImageOverlayRect(getRelativeRect(img));
          syncDomContent();
          showEditorToast('Image pasted into table column!', true);
          return;
        }

        // Formatted text or block elements (headings, paragraphs, spans, merge fields)
        // Strip block attributes to prevent nested block wrappers inside table cell
        doc.body.querySelectorAll('[data-block]').forEach((el) => el.removeAttribute('data-block'));
        let cleanHtml = doc.body.innerHTML;
        if (doc.body.children.length === 1) {
          const single = doc.body.firstElementChild as HTMLElement;
          if (['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(single.tagName)) {
            cleanHtml = single.innerHTML;
          }
        }

        e.preventDefault();
        const hasExistingCellContent = hasCellNonPlaceholderContent(targetCell);
        if (!hasExistingCellContent) {
          targetCell.innerHTML = cleanHtml;
        } else if (sel && sel.rangeCount > 0 && targetCell.contains(sel.anchorNode)) {
          const range = normalizeRangeToPreserveImages(sel.getRangeAt(0));
          range.deleteContents();
          const div = document.createElement('div');
          div.innerHTML = cleanHtml;
          const frag = document.createDocumentFragment();
          let node;
          let lastNode;
          while ((node = div.firstChild)) {
            lastNode = frag.appendChild(node);
          }
          range.insertNode(frag);
          if (lastNode) {
            range.setStartAfter(lastNode);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
            savedSelectionRef.current = range.cloneRange();
          }
        } else {
          const div = document.createElement('div');
          div.innerHTML = cleanHtml;
          const frag = document.createDocumentFragment();
          let node;
          let lastNode: ChildNode | null = null;
          while ((node = div.firstChild)) {
            lastNode = frag.appendChild(node);
          }
          insertAfterMediaOrAppendInCell(frag);
          if (lastNode) setCaretAtEndOfNode(lastNode);
        }
        syncDomContent();
        showEditorToast('Value pasted into table column!', true);
        return;
      }

      // Plain text paste into table cell
      if (pastedText) {
        e.preventDefault();
        // Spread across spreadsheet grid cells ONLY when clipboard text is actual tab-separated values
        if (pastedText.includes('\t')) {
          const lines = pastedText.trim().split(/\r?\n/);
          const currentTr = targetCell.closest('tr');
          const currentTable = targetCell.closest('table');
          if (currentTable && currentTr) {
            const allRows = Array.from(currentTable.rows);
            const startRowIdx = allRows.indexOf(currentTr);
            const startCellIdx = Array.from(currentTr.cells).indexOf(targetCell);

            lines.forEach((line, rIdx) => {
              const destRow = allRows[startRowIdx + rIdx];
              if (destRow) {
                const colValues = line.split('\t');
                colValues.forEach((val, cIdx) => {
                  const destCell = destRow.cells[startCellIdx + cIdx];
                  if (destCell) {
                    if (destCell.querySelector(MEDIA_PRESERVE_SELECTOR) && hasCellNonPlaceholderContent(destCell)) {
                      destCell.appendChild(document.createTextNode((destCell.textContent?.trim() ? ' ' : '') + val.trim()));
                    } else {
                      destCell.textContent = val.trim();
                    }
                  }
                });
              }
            });
            syncDomContent();
            showEditorToast('Values pasted into table columns!', true);
            return;
          }
        }

        // Standard single-cell plain text value (preserving any existing images/content next to caret)
        const hasExistingCellContent = hasCellNonPlaceholderContent(targetCell);
        const buildPlainTextFragment = (rawText: string) => {
          const lines = rawText.split(/\r?\n/);
          const frag = document.createDocumentFragment();
          let lastNode: Node | null = null;
          lines.forEach((line, idx) => {
            if (idx > 0) {
              lastNode = frag.appendChild(document.createElement('br'));
            }
            if (line.length > 0) {
              lastNode = frag.appendChild(document.createTextNode(line));
            }
          });
          return { frag, lastNode };
        };

        if (!hasExistingCellContent) {
          targetCell.innerHTML = '';
          const { frag, lastNode } = buildPlainTextFragment(pastedText);
          targetCell.appendChild(frag);
          if (lastNode) setCaretAtEndOfNode(lastNode);
        } else if (sel && sel.rangeCount > 0 && targetCell.contains(sel.anchorNode)) {
          const range = normalizeRangeToPreserveImages(sel.getRangeAt(0));
          range.deleteContents();
          const { frag, lastNode } = buildPlainTextFragment(pastedText);
          range.insertNode(frag);
          if (lastNode) {
            range.setStartAfter(lastNode);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
            savedSelectionRef.current = range.cloneRange();
          }
        } else {
          const { frag, lastNode } = buildPlainTextFragment(pastedText);
          insertAfterMediaOrAppendInCell(frag);
          if (lastNode) setCaretAtEndOfNode(lastNode);
        }
        syncDomContent();
        showEditorToast('Value pasted into table column!', true);
        return;
      }
    }

    // B. ROOT / CANVAS LEVEL PASTING: When outside of tables
    // 1. Image file paste on canvas
    if (e.clipboardData.files && e.clipboardData.files.length > 0) {
      const file = e.clipboardData.files[0];
      if (file.type.startsWith('image/')) {
        e.preventDefault();
        (async () => {
          const dataUrl = await compressImageFile(file);
          if (!dataUrl) return;
          const uploaded = await uploadTemplateImageAsset(dataUrl, file.name);
          const finalSrc = uploaded?.url || dataUrl;
          if (editableRef.current) {
            const imgBlock = document.createElement('div');
            imgBlock.setAttribute('data-block', 'image');
            imgBlock.setAttribute('contenteditable', 'false');
            imgBlock.style.cssText = 'text-align: center; margin: 12px 0; width: 100%; box-sizing: border-box;';
            const img = document.createElement('img');
            img.src = finalSrc;
            img.alt = file.name.replace(/\.[^/.]+$/, '') || 'Pasted Image';
            img.style.cssText = 'max-width: 100%; height: auto; display: inline-block; cursor: pointer; object-fit: contain; border-radius: 0px;';
            imgBlock.appendChild(img);
            insertHtmlAtCursor(imgBlock.outerHTML);
          }
          syncDomContent();
          showEditorToast('Image pasted!', true);
        })();
        return;
      }
    }

    // If selection is missing or trapped on editableRef after clicking an image, synthesize an in-place range adjacent to the image
    let effectiveSelRange: Range | null =
      selInCanvas && !selOnRootOnly && sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    if (!effectiveSelRange && shouldUseMediaOrSavedFallback) {
      const fallbackRange = resolveFallbackRangeNextToMedia();
      if (fallbackRange && sel) {
        sel.removeAllRanges();
        sel.addRange(fallbackRange);
        effectiveSelRange = fallbackRange;
      }
    } else if (!effectiveSelRange && sel && sel.rangeCount > 0 && selInCanvas) {
      effectiveSelRange = sel.getRangeAt(0);
    }

    // Determine if cursor / selection is at the top of the canvas
    const isAtTop = (() => {
      if (!editableRef.current) return false;
      if (mediaSelectionEl || (activeBlockEl && editableRef.current.contains(activeBlockEl) && activeBlockEl !== editableRef.current)) {
        // Never jump paste to top of canvas when an image or block (e.g. inside a column) is actively selected
        if (!effectiveSelRange || effectiveSelRange.startContainer === editableRef.current) {
          return false;
        }
      }
      if (effectiveSelRange && editableRef.current.contains(effectiveSelRange.startContainer)) {
        const range = effectiveSelRange;
        if (range.startContainer === editableRef.current) {
          return range.startOffset === 0;
        }
        const firstChild = editableRef.current.firstElementChild;
        if (firstChild) {
          if (range.startContainer === firstChild && range.startOffset === 0) return true;
          const anchorParentEl =
            range.startContainer instanceof HTMLElement
              ? range.startContainer
              : range.startContainer.parentElement;
          const insideSubContainer = anchorParentEl?.closest(
            '[data-col="true"], .grid-col, td, th, [data-block="columns"], [data-block="image-text"], [data-block="line-items"], [data-block="totals"]'
          );
          if (!insideSubContainer && firstChild.contains(range.startContainer) && range.startOffset === 0) {
            let n: Node | null = range.startContainer;
            let atStart = true;
            while (n && n !== firstChild) {
              if (n.previousSibling) {
                atStart = false;
                break;
              }
              n = n.parentNode;
            }
            if (atStart) return true;
          }
        }
        return false;
      }
      return target === editableRef.current && !mediaSelectionEl && !activeBlockEl && !savedAnchorEl;
    })();

    const hasCursorInCanvas = !!(effectiveSelRange && editableRef.current?.contains(effectiveSelRange.startContainer));

    const stripEmptyPlaceholderBr = (el: HTMLElement) => {
      if (!el.textContent?.trim() && !el.querySelector('img, button, svg, table, [data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]')) {
        Array.from(el.childNodes).forEach((ch) => {
          if (ch instanceof HTMLElement && ch.tagName === 'BR') {
            ch.remove();
          }
        });
      }
    };

    // 2. HTML paste on canvas (e.g. copied components, tables, headings, sections, bank details)
    const pastedHtml = e.clipboardData.getData('text/html');
    if (pastedHtml) {
      const parser = new DOMParser();
      const doc = parser.parseFromString(pastedHtml, 'text/html');
      const body = doc.body;

      // Clean up metadata and transient browser markers added during copy/cut
      body.querySelectorAll('meta, style, link, title, script, br.Apple-interchange-newline').forEach((el) => el.remove());
      Array.from(body.childNodes).forEach((n) => {
        if (n.nodeType === Node.COMMENT_NODE) n.remove();
      });

      const { hasTable, shouldSplitAsRootComponents } = classifyClipboardHtml(body, {
        isAtTop,
        hasCursorInCanvas,
      });

      // 2.1 Structural component or Table Block Paste
      if (shouldSplitAsRootComponents) {
        e.preventDefault();
        flushPendingTyping();
        isDeletingRef.current = false;

        // Drill down through single outer wrappers
        let container: HTMLElement = body;
        while (container.children.length === 1 && container.firstElementChild) {
          const first = container.firstElementChild as HTMLElement;
          if (['TABLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'IMG'].includes(first.tagName) || first.hasAttribute('data-block')) break;
          container = first;
        }

        const rawChildren = Array.from(container.children) as HTMLElement[];
        const splitComponents: HTMLElement[] = [];

        rawChildren.forEach((child) => {
          if (child.tagName !== 'TABLE' && child.querySelector('table')) {
            const tables = Array.from(child.querySelectorAll('table')) as HTMLTableElement[];
            tables.forEach((t) => {
              t.remove();
              t.setAttribute('data-block', 'table');
              t.style.tableLayout = 'fixed';
              t.style.width = t.style.width || '100%';
            });

            if (child.textContent?.trim()) {
              if (!child.hasAttribute('data-block')) {
                const headingTag = child.querySelector('h1, h2, h3, h4, h5, h6')?.tagName.toLowerCase() || 'text';
                child.setAttribute('data-block', headingTag);
              }
              splitComponents.push(child);
            }
            tables.forEach((t) => splitComponents.push(t));
          } else {
            if (child.tagName === 'TABLE') {
              child.setAttribute('data-block', 'table');
              child.style.tableLayout = 'fixed';
              child.style.width = child.style.width || '100%';
            } else if (['H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(child.tagName)) {
              child.setAttribute('data-block', child.tagName.toLowerCase());
            } else if (child.tagName === 'P') {
              child.setAttribute('data-block', 'text');
            } else if (!child.hasAttribute('data-block')) {
              child.setAttribute('data-block', 'block');
            }
            splitComponents.push(child);
          }
        });

        const hasFullRowBlock = hasTable || splitComponents.some((c) => {
          const db = (c.getAttribute('data-block') || '').toLowerCase();
          return ['columns', 'line-items', 'totals'].includes(db);
        });

        if (isAtTop && editableRef.current) {
          splitComponents.slice().reverse().forEach((comp) => {
            editableRef.current?.insertBefore(comp, editableRef.current.firstChild);
          });
        } else {
          let targetEl: HTMLElement | null = null;
          let targetColContainer: HTMLElement | null = null;
          const anchorStart = effectiveSelRange?.startContainer || sel?.anchorNode;
          if (anchorStart && editableRef.current?.contains(anchorStart)) {
            let currNode: Node | null = anchorStart;
            if (!hasFullRowBlock) {
              const colEl = (currNode instanceof HTMLElement ? currNode : currNode.parentElement)?.closest('[data-col="true"]') as HTMLElement | null;
              if (colEl && editableRef.current.contains(colEl)) {
                targetColContainer = colEl;
              }
            }
            while (
              currNode &&
              currNode.parentElement !== editableRef.current &&
              currNode.parentElement &&
              !currNode.parentElement.hasAttribute('data-canvas-root') &&
              (hasFullRowBlock || currNode.parentElement.getAttribute('data-col') !== 'true') &&
              (hasFullRowBlock || !(currNode instanceof HTMLElement && currNode.getAttribute('data-col') === 'true'))
            ) {
              currNode = currNode.parentElement;
            }
            if (currNode instanceof HTMLElement) {
              targetEl = currNode;
            }
          } else if (activeBlockEl && editableRef.current?.contains(activeBlockEl)) {
            let curr: HTMLElement = activeBlockEl;
            while (curr.parentElement && curr.parentElement !== editableRef.current && !curr.parentElement.hasAttribute('data-canvas-root')) {
              curr = curr.parentElement;
            }
            targetEl = curr;
          }

          if (targetColContainer && targetEl === targetColContainer) {
            splitComponents.forEach((comp) => {
              targetColContainer!.appendChild(comp);
            });
          } else if (targetEl && targetEl !== editableRef.current && targetEl.parentNode) {
            let curr = targetEl;
            splitComponents.forEach((comp) => {
              const tbl = (comp.tagName === 'TABLE' ? comp : comp.querySelector('table')) as HTMLTableElement | null;
              if (tbl) {
                tbl.style.width = '100%';
                tbl.style.display = 'table';
                tbl.style.tableLayout = 'fixed';
              }
              curr.after(comp);
              curr = comp;
            });
          } else if (editableRef.current) {
            splitComponents.forEach((comp) => {
              editableRef.current?.appendChild(comp);
            });
          }
        }

        if (editableRef.current) {
          separateEmbeddedTables(editableRef.current);
        }

        const lastTable = splitComponents.find((c) => c.tagName === 'TABLE' || c.querySelector('table'));
        if (lastTable) {
          const actualTable = (lastTable.tagName === 'TABLE' ? lastTable : lastTable.querySelector('table')) as HTMLTableElement;
          actualTable.setAttribute('data-block', 'table');
          actualTable.style.tableLayout = 'fixed';
          setActiveTableEl(actualTable);
          setActiveBlockEl(actualTable);
          setActiveBlockType('table');
          setBlockOverlayRect(getRelativeRect(actualTable));
        }

        syncDomContent();
        showEditorToast(isAtTop ? 'Components pasted at top of document!' : 'Components pasted as individual blocks!', true);
        return;
      }

      // 2.2 Formatted text, bank details lines, inline snippets, or rich paragraphs
      if (body.innerHTML.trim()) {
        e.preventDefault();
        flushPendingTyping();
        isDeletingRef.current = false;

        // Strip data-block & synthetic ids to avoid invalid nesting inside containers/cards
        body.querySelectorAll('[data-block]').forEach((el) => el.removeAttribute('data-block'));
        body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));

        // Unwrap redundant non-card outer container divs (or Google Docs <b style="font-weight:normal"> wrappers) around copied blocks
        const getMeaningfulChildCount = (el: HTMLElement) =>
          Array.from(el.childNodes).filter(
            (n) => n.nodeType !== Node.TEXT_NODE || (n.textContent || '').trim().length > 0
          ).length;

        let contentRoot: HTMLElement = body;
        while (
          contentRoot.children.length === 1 &&
          getMeaningfulChildCount(contentRoot) === 1 &&
          (contentRoot.firstElementChild?.tagName === 'DIV' || contentRoot.firstElementChild?.tagName === 'B')
        ) {
          const onlyWrapper = contentRoot.firstElementChild as HTMLElement;
          const styleStr = (onlyWrapper.getAttribute('style') || '').toLowerCase();
          const isStyledCardOrFlex =
            styleStr.includes('background') ||
            styleStr.includes('border') ||
            styleStr.includes('display: flex') ||
            styleStr.includes('display:flex') ||
            onlyWrapper.classList.contains('bank-details-box');
          if (isStyledCardOrFlex || !onlyWrapper.querySelector('p, div, h1, h2, h3, h4, h5, h6')) {
            break;
          }
          contentRoot = onlyWrapper;
        }

        const firstChild = contentRoot.firstElementChild as HTMLElement | null;
        const hasNestedBlocksInsideFirst = !!(
          firstChild && firstChild.querySelector('p, div, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, table')
        );
        const isSingleP =
          contentRoot.children.length === 1 &&
          getMeaningfulChildCount(contentRoot) === 1 &&
          !!firstChild &&
          ['P', 'DIV'].includes(firstChild.tagName) &&
          !hasNestedBlocksInsideFirst;
        const containsBlockElements = Array.from(contentRoot.children).some((el) =>
          ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE'].includes(el.tagName)
        );
        const cleanSnippet = contentRoot.innerHTML;

        if (isAtTop && editableRef.current) {
          const topBlock = document.createElement('div');
          topBlock.setAttribute('data-block', 'text');
          topBlock.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5; width: 100%; box-sizing: border-box;';
          topBlock.innerHTML = containsBlockElements
            ? cleanSnippet
            : `<p style="margin: 2px 0;">${cleanSnippet}</p>`;
          editableRef.current.insertBefore(topBlock, editableRef.current.firstChild);
          setActiveBlockEl(topBlock);
          setActiveBlockType('text');
          syncDomContent();
          showEditorToast('Content pasted at top of document!', true);
          return;
        }

        // Cursor-aware paste directly inside Bank Details, columns, paragraphs, headings, or containers
        if (hasCursorInCanvas && effectiveSelRange && sel && editableRef.current) {
          const range = normalizeRangeToPreserveImages(effectiveSelRange.cloneRange());
          let caretLine = findCaretLeafLine(range.startContainer, editableRef.current);
          const isCaretLineEmpty = !!(
            caretLine &&
            !caretLine.textContent?.trim() &&
            !caretLine.querySelector('img, button, svg, table, [data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]')
          );

          if (!containsBlockElements || isSingleP) {
            // Single line (<p>/<div>) pasted into an empty line placeholder -> swap line cleanly
            if (isCaretLineEmpty && caretLine && isSingleP && firstChild && caretLine.tagName !== 'LI') {
              const pastedNode = firstChild.cloneNode(true) as HTMLElement;
              caretLine.replaceWith(pastedNode);
              if (pastedNode.parentElement === editableRef.current) {
                pastedNode.setAttribute('data-block', 'text');
              }
              setCaretAtEndOfNode(pastedNode);
              if (activeBlockEl && editableRef.current.contains(activeBlockEl)) {
                setBlockOverlayRect(getRelativeRect(activeBlockEl));
              }
              syncDomContent();
              showEditorToast('Content pasted!', true);
              return;
            }

            range.deleteContents();

            if (isCaretLineEmpty && caretLine) {
              stripEmptyPlaceholderBr(caretLine);
              // If user pressed Enter inside a bold heading (e.g. <h4>Bank Details for Payment:</h4>) inside a card with <p> rows
              // and pasted inline formatted Bank Details text, replace the empty heading shell with a <p> so normal text stays unbolded
              const hasParagraphSiblings = !!(
                caretLine.parentElement?.querySelector('p') ||
                caretLine.nextElementSibling?.querySelector('p')
              );
              const hasFormattedInline = !!body.querySelector('strong, b, span') && !body.querySelector('h1, h2, h3, h4, h5, h6');
              if (/^H[1-6]$/.test(caretLine.tagName) && hasParagraphSiblings && hasFormattedInline) {
                const replacementP = document.createElement('p');
                replacementP.style.cssText = 'margin: 2px 0;';
                caretLine.replaceWith(replacementP);
                caretLine = replacementP;
              }
              range.setStart(caretLine, 0);
              range.collapse(true);
            } else if (!caretLine) {
              const caretContainerEl = (
                range.startContainer instanceof HTMLElement
                  ? range.startContainer
                  : range.startContainer.parentElement
              ) as HTMLElement | null;
              if (
                caretContainerEl &&
                caretContainerEl !== editableRef.current &&
                !caretContainerEl.textContent?.trim() &&
                !caretContainerEl.querySelector('img, button, svg, table, [data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]')
              ) {
                stripEmptyPlaceholderBr(caretContainerEl);
                range.setStart(caretContainerEl, 0);
                range.collapse(true);
              }
            }

            const div = document.createElement('div');
            const anchorNode = range.startContainer;
            const anchorEl = anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement;
            const parentTextNode = anchorEl?.closest('p, h1, h2, h3, h4, h5, h6, li, blockquote, span, strong, em');

            if (range.startContainer === editableRef.current) {
              if (isSingleP && firstChild) {
                const clone = firstChild.cloneNode(true) as HTMLElement;
                clone.setAttribute('data-block', 'text');
                div.appendChild(clone);
              } else {
                const p = document.createElement('p');
                p.setAttribute('data-block', 'text');
                p.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5;';
                p.innerHTML = cleanSnippet;
                div.appendChild(p);
              }
            } else if (parentTextNode || caretLine) {
              div.innerHTML = isSingleP && firstChild ? firstChild.innerHTML : cleanSnippet;
            } else {
              // Directly inside a container <div> (e.g. Bank Card or lines container after deleting lines)
              div.innerHTML = isSingleP ? cleanSnippet : `<p style="margin: 2px 0;">${cleanSnippet}</p>`;
            }

            const frag = document.createDocumentFragment();
            let node: ChildNode | null;
            let lastNode: ChildNode | null = null;
            while ((node = div.firstChild)) {
              lastNode = frag.appendChild(node);
            }
            range.insertNode(frag);
            if (lastNode) {
              setCaretAtEndOfNode(lastNode);
            }
            if (activeBlockEl && editableRef.current.contains(activeBlockEl)) {
              setBlockOverlayRect(getRelativeRect(activeBlockEl));
            }
            syncDomContent();
            showEditorToast('Content pasted!', true);
            return;
          }

          // Multi-line rich HTML paste (e.g., multiple Bank Details <p> rows or headings + paragraphs) inside cursor container
          const nodesToInsert: HTMLElement[] = [];
          let pendingInlineGroup: Node[] = [];
          const flushInlineGroup = () => {
            const hasMeaningful = pendingInlineGroup.some(
              (n) => (n.textContent || '').trim().length > 0 || n instanceof HTMLElement
            );
            if (hasMeaningful) {
              const wrapP = document.createElement('p');
              wrapP.style.cssText = 'margin: 2px 0;';
              pendingInlineGroup.forEach((n) => wrapP.appendChild(n));
              nodesToInsert.push(wrapP);
            }
            pendingInlineGroup = [];
          };

          Array.from(contentRoot.childNodes).forEach((child) => {
            if (child instanceof HTMLElement && BLOCK_PASTE_TAGS.has(child.tagName)) {
              flushInlineGroup();
              nodesToInsert.push(child);
            } else if (child.nodeType === Node.TEXT_NODE && !(child.textContent || '').trim()) {
              if (pendingInlineGroup.length > 0) pendingInlineGroup.push(child);
            } else {
              pendingInlineGroup.push(child);
            }
          });
          flushInlineGroup();

          if (nodesToInsert.length > 0) {
            const tagAsRootBlocks = (els: HTMLElement[]) => {
              els.forEach((el) => {
                if (/^H[1-6]$/.test(el.tagName)) {
                  el.setAttribute('data-block', el.tagName.toLowerCase());
                } else if (!el.hasAttribute('data-block')) {
                  el.setAttribute('data-block', 'text');
                }
              });
            };

            if (caretLine) {
              const isRootLevel = caretLine.parentElement === editableRef.current;
              if (isRootLevel) tagAsRootBlocks(nodesToInsert);

              if (isCaretLineEmpty) {
                caretLine.replaceWith(...nodesToInsert);
              } else {
                range.deleteContents();
                if (isCaretAtLineBoundary(range, caretLine, 'start')) {
                  caretLine.before(...nodesToInsert);
                } else if (isCaretAtLineBoundary(range, caretLine, 'end')) {
                  caretLine.after(...nodesToInsert);
                } else {
                  let trailingFrag: DocumentFragment | null = null;
                  try {
                    const tailRange = document.createRange();
                    tailRange.setStart(range.endContainer, range.endOffset);
                    tailRange.setEnd(caretLine, caretLine.childNodes.length);
                    trailingFrag = tailRange.extractContents();
                  } catch {
                    trailingFrag = null;
                  }
                  caretLine.after(...nodesToInsert);
                  const lastInserted = nodesToInsert[nodesToInsert.length - 1];
                  if (
                    trailingFrag &&
                    ((trailingFrag.textContent || '').trim().length > 0 ||
                      !!trailingFrag.querySelector('img, button, svg'))
                  ) {
                    const tailEl = caretLine.cloneNode(false) as HTMLElement;
                    tailEl.removeAttribute('id');
                    tailEl.appendChild(trailingFrag);
                    lastInserted.after(tailEl);
                  }
                  if (!caretLine.textContent?.trim() && !caretLine.querySelector('img, button, svg, table')) {
                    caretLine.remove();
                  }
                }
              }
            } else {
              range.deleteContents();
              const caretContainerEl = (
                range.startContainer instanceof HTMLElement
                  ? range.startContainer
                  : range.startContainer.parentElement
              ) as HTMLElement | null;
              if (caretContainerEl && caretContainerEl !== editableRef.current) {
                stripEmptyPlaceholderBr(caretContainerEl);
              }
              if (range.startContainer === editableRef.current) {
                tagAsRootBlocks(nodesToInsert);
              }
              const frag = document.createDocumentFragment();
              nodesToInsert.forEach((el) => frag.appendChild(el));
              range.insertNode(frag);
            }

            const lastInserted = nodesToInsert[nodesToInsert.length - 1];
            setCaretAtEndOfNode(lastInserted);
            if (activeBlockEl && editableRef.current.contains(activeBlockEl)) {
              setBlockOverlayRect(getRelativeRect(activeBlockEl));
            }
            syncDomContent();
            showEditorToast('Content pasted!', true);
            return;
          }
        }

        // Insert after activeBlockEl or append when no active canvas selection exists
        const fallbackHtml = containsBlockElements
          ? cleanSnippet
          : isSingleP && firstChild
          ? firstChild.outerHTML
          : `<p style="margin: 2px 0;">${cleanSnippet}</p>`;
        if (activeBlockEl && activeBlockEl.parentNode && editableRef.current?.contains(activeBlockEl)) {
          const block = document.createElement('div');
          block.setAttribute('data-block', 'text');
          block.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5; width: 100%; box-sizing: border-box;';
          block.innerHTML = fallbackHtml;
          activeBlockEl.after(block);
          setActiveBlockEl(block);
          setActiveBlockType('text');
        } else if (editableRef.current) {
          const block = document.createElement('div');
          block.setAttribute('data-block', 'text');
          block.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5; width: 100%; box-sizing: border-box;';
          block.innerHTML = fallbackHtml;
          editableRef.current.appendChild(block);
          setActiveBlockEl(block);
          setActiveBlockType('text');
        }
        syncDomContent();
        showEditorToast('Content pasted!', true);
        return;
      }
    }

    // 3. Plain text TSV table paste or normal text on canvas
    const pastedText = e.clipboardData.getData('text/plain');
    if (pastedText) {
      e.preventDefault();
      flushPendingTyping();
      isDeletingRef.current = false;

      if (pastedText.includes('\t') || (pastedText.includes('\n') && pastedText.trim().split('\n').length > 1)) {
        const lines = pastedText.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length > 0 && lines.some((l) => l.includes('\t'))) {
          const matrix = lines.map((l) => l.split('\t'));
          const maxCols = Math.max(...matrix.map((r) => r.length));
          let tableMarkup = '<table data-block="table" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin: 16px 0; font-size: 12px; border: 1px solid #cbd5e1;">';
          tableMarkup += '<tbody>';
          matrix.forEach((row) => {
            tableMarkup += '<tr>';
            for (let c = 0; c < maxCols; c++) {
              const val = (row[c] || '').trim();
              tableMarkup += `<td style="padding: 8px 10px; border: 1px solid #e2e8f0;">${val || '&nbsp;'}</td>`;
            }
            tableMarkup += '</tr>';
          });
          tableMarkup += '</tbody></table><p><br/></p>';
          insertHtmlAtCursor(tableMarkup);
          showEditorToast('Spreadsheet table pasted on canvas!', true);
          return;
        }
      }

      // Plain text paste outside of table:
      if (isAtTop && editableRef.current) {
        const p = document.createElement('p');
        p.setAttribute('data-block', 'text');
        p.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5;';
        p.textContent = pastedText;
        editableRef.current.insertBefore(p, editableRef.current.firstChild);
        setActiveBlockEl(p);
        setActiveBlockType('text');
      } else if (hasCursorInCanvas && effectiveSelRange && sel && editableRef.current) {
        const range = normalizeRangeToPreserveImages(effectiveSelRange.cloneRange());
        range.deleteContents();
        const caretLine = findCaretLeafLine(range.startContainer, editableRef.current);
        if (caretLine && !caretLine.textContent?.trim() && !caretLine.querySelector('img, button, svg, table, [data-block="image"], [data-block="image-placeholder"], [data-image-uploader="true"]')) {
          stripEmptyPlaceholderBr(caretLine);
          range.setStart(caretLine, 0);
          range.collapse(true);
        }

        if (pastedText.includes('\n')) {
          const lines = pastedText.split(/\r?\n/);
          const frag = document.createDocumentFragment();
          let lastNode: Node | null = null;
          lines.forEach((line, idx) => {
            if (idx > 0) {
              lastNode = frag.appendChild(document.createElement('br'));
            }
            if (line.length > 0) {
              lastNode = frag.appendChild(document.createTextNode(line));
            }
          });
          range.insertNode(frag);
          if (lastNode) {
            setCaretAtEndOfNode(lastNode);
          }
        } else {
          const textNode = document.createTextNode(pastedText);
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          savedSelectionRef.current = range.cloneRange();
        }
      } else if (activeBlockEl && activeBlockEl.parentNode && editableRef.current?.contains(activeBlockEl)) {
        const p = document.createElement('p');
        p.setAttribute('data-block', 'text');
        p.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5;';
        p.textContent = pastedText;
        activeBlockEl.after(p);
        setActiveBlockEl(p);
        setActiveBlockType('text');
      } else if (editableRef.current) {
        const p = document.createElement('p');
        p.setAttribute('data-block', 'text');
        p.style.cssText = 'margin: 6px 0; font-size: 13px; color: #334155; line-height: 1.5;';
        p.textContent = pastedText;
        editableRef.current.appendChild(p);
        setActiveBlockEl(p);
        setActiveBlockType('text');
      }
      if (activeBlockEl && editableRef.current?.contains(activeBlockEl)) {
        setBlockOverlayRect(getRelativeRect(activeBlockEl));
      }
      syncDomContent();
      showEditorToast('Text pasted!', true);
      return;
    }
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;

    // Ignore clicks inside floating action toolbars
    if (
      target.closest('[data-table-toolbar="true"]') ||
      target.closest('[data-button-toolbar="true"]') ||
      target.closest('[data-spacer-toolbar="true"]') ||
      target.closest('[data-block-toolbar="true"]') ||
      target.closest('[data-image-overlay="true"]') ||
      target.closest('[data-modal="true"]')
    ) {
      return;
    }

    // Always ensure any tables accidentally placed inside text/heading blocks are separated as distinct siblings
    if (editableRef.current) {
      const separated = separateEmbeddedTables(editableRef.current);
      if (separated) syncDomContent();
    }

    // 0. Check if clicked a column drop area placeholder
    const colPlaceholder = target.closest('[data-column-placeholder="true"]') as HTMLElement | null;
    if (colPlaceholder && editableRef.current?.contains(colPlaceholder)) {
      const p = document.createElement('p');
      p.style.cssText = 'font-size: 13px; color: #334155; line-height: 1.5; margin: 0; min-height: 24px; outline: none;';
      p.innerHTML = '<br/>';
      colPlaceholder.replaceWith(p);
      syncDomContent();
      setActiveBlockEl(p);
      setActiveBlockType('text');
      updateElementSelectionAttrs(null, null, p);
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.setStart(p, 0);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      return;
    }

    // 0.1 Check if clicked an image placeholder or upload trigger
    const targetPlaceholder = resolveImagePlaceholderTarget(target);
    if (targetPlaceholder && editableRef.current?.contains(targetPlaceholder)) {
      activePlaceholderRef.current = targetPlaceholder;
      setActiveBlockEl(targetPlaceholder);
      setActiveBlockType('image-placeholder');
      setActiveButtonEl(null);
      setActiveSpacerEl(null);
      const inCell = targetPlaceholder.closest('td, th') as HTMLTableCellElement | null;
      const inTable = inCell?.closest('table') as HTMLTableElement | null;
      setActiveTableEl(inTable || null);
      setActiveTableCellEl(inCell || null);
      activeTableCellRef.current = inCell || null;
      setSelectedImageEl(null);
      updateElementSelectionAttrs(null, null, targetPlaceholder);

      // Open image modal properties popup (same modal that currently opens)
      openImageModalForInsert(targetPlaceholder);
      saveSelection();
      return;
    }

    // 1. Check if clicked an image (or image block wrapper) inside canvas
    const imageBlockTarget = target.closest('[data-block="image"]') as HTMLElement | null;
    const img = (target.closest('img') as HTMLImageElement | null) || (imageBlockTarget?.querySelector('img') as HTMLImageElement | null);
    if (img && editableRef.current?.contains(img)) {
      setSelectedImageEl(img);
      const imgBlock = (img.closest('[data-block="image-text"], [data-block="image"]') as HTMLElement) || img;
      const imgCell = img.closest('td, th') as HTMLTableCellElement | null;
      const imgTable = imgCell?.closest('table') as HTMLTableElement | null;
      setActiveBlockEl(imgBlock);
      setActiveBlockType('image');
      setActiveTableEl(imgTable || null);
      setActiveTableCellEl(imgCell || null);
      activeTableCellRef.current = imgCell || null;
      setActiveButtonEl(null);
      setActiveSpacerEl(null);
      updateElementSelectionAttrs(null, null, imgBlock);
      saveSelection();
      // Record a safe fallback range right next to the image when browser selection is empty or on canvas root
      try {
        const outerMedia = findEnclosingMediaNode(img) || img;
        if (outerMedia.parentNode && editableRef.current?.contains(outerMedia.parentNode)) {
          const nextRange = document.createRange();
          const imageTextRow = outerMedia.closest('[data-block="image-text"]') as HTMLElement | null;
          const contentCol = imageTextRow
            ? (Array.from(imageTextRow.children) as HTMLElement[]).find((c) => c.nodeType === 1 && !c.contains(outerMedia))
            : null;
          if (contentCol) {
            nextRange.selectNodeContents(contentCol);
            nextRange.collapse(false);
          } else {
            nextRange.setStartAfter(outerMedia);
            nextRange.collapse(true);
          }
          savedSelectionRef.current = nextRange;
        }
      } catch {
        // Ignore range computation errors
      }
      return;
    }
    if (!target.closest('[data-image-overlay="true"]') && !target.closest('[data-block-resize-overlay="true"]')) {
      setSelectedImageEl(null);
    }

    // 2. Check if clicked a spacer
    const spacer = target.closest('[data-block="spacer"]') as HTMLElement | null;
    if (spacer && editableRef.current?.contains(spacer)) {
      setActiveSpacerEl(spacer);
      const h = parseInt(spacer.style.height || '20', 10) || 20;
      setSpacerHeight(h);
      let s: 'blank' | 'dashed' | 'solid' | 'dotted' = 'blank';
      if (spacer.style.borderTop?.includes('dashed')) s = 'dashed';
      else if (spacer.style.borderTop?.includes('dotted')) s = 'dotted';
      else if (spacer.style.borderTop?.includes('solid')) s = 'solid';
      setSpacerStyle(s);

      setActiveBlockEl(spacer);
      setActiveBlockType('spacer');
      setActiveTableEl(null);
      setActiveTableCellEl(null);
      setActiveButtonEl(null);
      setSelectedImageEl(null);
      updateElementSelectionAttrs(null, spacer, spacer);
      saveSelection();
      return;
    } else {
      setActiveSpacerEl(null);
    }

    // 3. Check if clicked a button (an anchor or button or [data-block="button"])
    const btn = (target.closest('a') || target.closest('button') || target.closest('[data-block="button"] a')) as (HTMLElement | null);
    if (btn && editableRef.current?.contains(btn)) {
      setActiveButtonEl(btn);
      setButtonModalMode('edit');
      setButtonLabel(btn.textContent?.trim() || 'Button');
      setButtonUrl(btn.getAttribute('href') || '');
      setButtonBgColor(btn.style.backgroundColor ? rgbToHex(btn.style.backgroundColor) : '#2563eb');
      setButtonTextColor(btn.style.color ? rgbToHex(btn.style.color) : '#ffffff');

      const r = btn.style.borderRadius;
      if (r === '0px') setButtonRadius('square');
      else if (r === '9999px') setButtonRadius('pill');
      else setButtonRadius('rounded');

      const parentAlign = (btn.parentElement?.style.textAlign as any) || 'center';
      setButtonAlign(parentAlign);

      const isFull = btn.style.width === '100%' || btn.style.display === 'block';
      setButtonFullWidth(isFull);

      const p = btn.style.padding || '';
      if (p.includes('6px')) setButtonSize('small');
      else if (p.includes('14px')) setButtonSize('large');
      else if (p.includes('18px')) setButtonSize('xlarge');
      else setButtonSize('medium');

      if (btn.style.backgroundColor === 'transparent' || btn.style.border.includes('2px solid')) {
        setButtonVariant('outline');
      } else {
        setButtonVariant('solid');
      }

      setButtonOpenNewTab(btn.getAttribute('target') === '_blank');

      const blockWrapper = (btn.closest('[data-block="button"]') as HTMLElement) || btn;
      setActiveBlockEl(blockWrapper);
      setActiveBlockType('button');
      setActiveTableEl(null);
      setActiveTableCellEl(null);
      setActiveSpacerEl(null);
      setSelectedImageEl(null);
      updateElementSelectionAttrs(btn, null, blockWrapper);
      saveSelection();
      return;
    } else {
      setActiveButtonEl(null);
    }

    // 3.8 Check if clicked inside a Line Items component (table or without-table list)
    const lineItemComponent = (target.closest('[data-line-items="true"], [data-block="line-items"]') as HTMLElement | null)
      || (target.closest('table')?.getAttribute('data-line-items') === 'true' ? target.closest('table') : null)
      || (target.closest('table')?.innerHTML.includes('lines.') ? target.closest('table') : null);

    if (lineItemComponent && editableRef.current?.contains(lineItemComponent)) {
      // Resolve to the outermost line items wrapper so it is selected as a single unified component!
      const outerLineItems = lineItemComponent.closest('[data-block="line-items"]') as HTMLElement | null;
      const singleComponentEl = (outerLineItems && editableRef.current?.contains(outerLineItems)) ? outerLineItems : lineItemComponent;

      setActiveBlockEl(singleComponentEl);
      setActiveBlockType('line-items');
      setActiveButtonEl(null);
      setActiveSpacerEl(null);
      setSelectedImageEl(null);
      setImageOverlayRect(null);

      const tableInside = singleComponentEl.tagName === 'TABLE' ? (singleComponentEl as HTMLTableElement) : singleComponentEl.querySelector('table');
      if (tableInside) {
        setActiveTableEl(tableInside);
        const cell = target.closest('td, th') as HTMLTableCellElement | null;
        if (cell && tableInside.contains(cell)) {
          setActiveTableCellEl(cell);
          activeTableCellRef.current = cell;
        }
      } else {
        setActiveTableEl(null);
        setActiveTableCellEl(null);
      }

      updateElementSelectionAttrs(null, null, singleComponentEl);
      syncBlockBorderState(singleComponentEl);
      syncBackgroundStateFromElement(singleComponentEl);
      saveSelection();
      return;
    }

    // 4. Check if clicked inside a table
    const table = target.closest('table');
    const cell = target.closest('td, th') as HTMLTableCellElement | null;
    if (table && editableRef.current?.contains(table)) {
      // Clean up any accidentally created nested tables inside any cell of this table
      table.querySelectorAll<HTMLTableElement>('td table, th table').forEach((inner) => {
        if (inner !== table) {
          inner.remove();
          table.after(inner);
          inner.setAttribute('data-block', 'table');
          inner.style.tableLayout = 'fixed';
          inner.style.width = inner.style.width || '100%';
        }
      });

      // Clean up any accidentally created sub-column flex rows or splitters inside any cell of this table
      table.querySelectorAll('td [data-block="columns"], th [data-block="columns"]').forEach((wrapper) => {
        const parent = wrapper.parentElement;
        if (parent) {
          while (wrapper.firstChild) {
            parent.insertBefore(wrapper.firstChild, wrapper);
          }
          wrapper.remove();
        }
      });
      table.querySelectorAll('td [data-col="true"], th [data-col="true"]').forEach((col) => {
        const parent = col.parentElement;
        if (parent) {
          while (col.firstChild) {
            parent.insertBefore(col.firstChild, col);
          }
          col.remove();
        }
      });
      table.style.display = 'table';
      table.style.tableLayout = 'fixed';
      table.style.width = table.style.width || '100%';
      normalizeTableColumnWidths(table);

      // Fix any cut-off table that had an invalid smaller height
      table.style.removeProperty('height');
      table.style.height = 'auto';
      const directRows = Array.from(table.rows);
      const rowsSumHeight = directRows.reduce((acc, r) => acc + (r.offsetHeight || 20), 0);
      if (table.offsetHeight < rowsSumHeight || (table.style.minHeight && parseFloat(table.style.minHeight) < rowsSumHeight)) {
        table.style.removeProperty('min-height');
        directRows.forEach((r) => {
          r.style.removeProperty('height');
          Array.from(r.cells).forEach((c) => {
            c.style.removeProperty('height');
            c.style.removeProperty('min-height');
          });
        });
      }

      setActiveTableEl(table);
      setActiveTableCellEl(cell);
      activeTableCellRef.current = cell;
      setActiveBlockEl(table);
      setActiveBlockType('table');
      setActiveButtonEl(null);
      setActiveSpacerEl(null);
      setSelectedImageEl(null);
      updateElementSelectionAttrs(null, null, table);
      const freshTableRect = getRelativeRect(table);
      setBlockOverlayRect(freshTableRect);
      setTableOverlayRect(freshTableRect);
      saveSelection();
      return;
    } else {
      if (!target.closest('[data-table-toolbar="true"]') && !target.closest('[data-block-resize-overlay="true"]')) {
        setActiveTableEl(null);
        setActiveTableCellEl(null);
        activeTableCellRef.current = null;
      }
    }

    // 5. Check if clicked an individual heading, title, or text component directly (takes priority over flex container so text editing is smooth)
    const textHeading = target.closest('h1, h2, h3, h4, h5, h6, p, blockquote, [data-block="text"], [data-block="heading"], [data-block="title"], [data-block^="h"], .bar-center, .invoice-title, .header-top-bar') as HTMLElement | null;
    if (textHeading && editableRef.current?.contains(textHeading) && !textHeading.closest('td, th')) {
      if (editableRef.current) {
        separateEmbeddedTables(editableRef.current);
      }
      const parentWrapper = textHeading.closest('[data-block="text"]') as HTMLElement | null;
      const dedicatedWrapper = (parentWrapper && parentWrapper !== editableRef.current && !parentWrapper.querySelector('table'))
        ? parentWrapper
        : textHeading;

      setActiveBlockEl(dedicatedWrapper);
      setActiveBlockType(dedicatedWrapper.getAttribute('data-block') || (textHeading.tagName ? textHeading.tagName.toLowerCase() : 'text'));
      setActiveButtonEl(null);
      setActiveSpacerEl(null);
      setActiveTableEl(null);
      setActiveTableCellEl(null);
      activeTableCellRef.current = null;
      setSelectedImageEl(null);
      setImageOverlayRect(null);
      updateElementSelectionAttrs(null, null, dedicatedWrapper);
      syncBlockBorderState(dedicatedWrapper);
      syncBackgroundStateFromElement(dedicatedWrapper);
      saveSelection();
      return;
    }

    // 6. Check if clicked inside a flex container (columns, image-text, layout=row, or style display:flex)
    let flexRow: HTMLElement | null = null;
    let flexCol: HTMLElement | null = null;

    let curr: HTMLElement | null = target;
    while (curr && curr !== editableRef.current) {
      if (isFlexElement(curr)) {
        flexRow = curr;
        break;
      }
      flexCol = curr;
      curr = curr.parentElement;
    }

    if (flexRow && editableRef.current?.contains(flexRow)) {
      if (flexCol && flexCol !== flexRow && flexRow.contains(flexCol)) {
        // Clicked inside an individual column / component of the flex row!
        const innerBlock = target.closest('[data-block]:not([data-block="columns"]):not([data-block="image-text"])') as HTMLElement | null;
        const targetBlock = (innerBlock && flexCol.contains(innerBlock)) ? innerBlock : flexCol;

        if (targetBlock === flexCol && !targetBlock.hasAttribute('data-col')) {
          targetBlock.setAttribute('data-col', 'true');
        }

        setActiveBlockEl(targetBlock);
        setActiveBlockType(targetBlock.getAttribute('data-block') || 'column');
        setActiveButtonEl(null);
        setActiveSpacerEl(null);
        setActiveTableEl(null);
        setActiveTableCellEl(null);
        activeTableCellRef.current = null;
        setSelectedImageEl(null);
        setImageOverlayRect(null);
        updateElementSelectionAttrs(null, null, targetBlock);
        syncBlockBorderState(targetBlock);
        syncBackgroundStateFromElement(targetBlock);
        saveSelection();
        return;
      } else {
        // Clicked the outer row container margins or padding directly
        setActiveBlockEl(flexRow);
        setActiveBlockType(flexRow.getAttribute('data-block') || 'columns');
        setActiveButtonEl(null);
        setActiveSpacerEl(null);
        setActiveTableEl(null);
        setActiveTableCellEl(null);
        activeTableCellRef.current = null;
        setSelectedImageEl(null);
        setImageOverlayRect(null);
        updateElementSelectionAttrs(null, null, flexRow);
        syncBlockBorderState(flexRow);
        syncBackgroundStateFromElement(flexRow);
        saveSelection();
        return;
      }
    }

    // 7. Check if clicked a regular standalone dropped component block (e.g. card, container)
    let block = target.closest('[data-block]') as HTMLElement | null;
    if (block && editableRef.current?.contains(block) && block.getAttribute('data-block') !== 'spacer' && block.getAttribute('data-block') !== 'button') {
      // If block contains a table and user clicked outside the table (e.g. on "INVOICE"), separate the table immediately!
      if (block.querySelector('table') && !target.closest('table')) {
        separateEmbeddedTables(editableRef.current);
        const innerHeading = target.closest('h1, h2, h3, h4, h5, h6, p, [data-block="text"], [data-block^="h"], .bar-center, .invoice-title') as HTMLElement | null;
        if (innerHeading && editableRef.current?.contains(innerHeading)) {
          block = innerHeading;
        } else if (target !== block && editableRef.current?.contains(target) && target.tagName !== 'TABLE') {
          block = target;
        }
      }

      setActiveBlockEl(block);
      setActiveBlockType(block.getAttribute('data-block') || 'text');
      setActiveButtonEl(null);
      setActiveSpacerEl(null);
      setActiveTableEl(null);
      setActiveTableCellEl(null);
      setSelectedImageEl(null);
      setImageOverlayRect(null);
      updateElementSelectionAttrs(null, null, block);
      syncBlockBorderState(block);
      syncBackgroundStateFromElement(block);
      saveSelection();
      return;
    } else if (editableRef.current) {
      // If target has a table sibling or parent contains table and target is not in table:
      if (!target.closest('table') && (target.parentElement?.querySelector('table') || target.querySelector('table'))) {
        separateEmbeddedTables(editableRef.current);
        if (target !== editableRef.current && target.tagName !== 'TABLE') {
          setActiveBlockEl(target);
          setActiveBlockType(target.getAttribute('data-block') || target.tagName.toLowerCase());
          updateElementSelectionAttrs(null, null, target);
          syncBlockBorderState(target);
          syncBackgroundStateFromElement(target);
          saveSelection();
          return;
        }
      }

      const candidates = extractDropCandidateBlocks(editableRef.current);
      const hit = [...candidates].reverse().find((c) => c.contains(target) && c !== editableRef.current && c.tagName !== 'TABLE' && c.tagName !== 'IMG');
      if (hit) {
        // If hit wraps both text and a table, split them so hit is just the text component!
        if (hit.querySelector('table') && !target.closest('table')) {
          separateEmbeddedTables(editableRef.current);
        }
        setActiveBlockEl(hit);
        setActiveBlockType(hit.getAttribute('data-block') || hit.tagName.toLowerCase());
        updateElementSelectionAttrs(null, null, hit);
        syncBlockBorderState(hit);
        syncBackgroundStateFromElement(hit);
      } else {
        setActiveBlockEl(null);
        updateElementSelectionAttrs(null, null, null);
      }
    } else {
      setActiveBlockEl(null);
      updateElementSelectionAttrs(null, null, null);
    }

    saveSelection();
  };

  // Formatting Actions
  const handleBold = () => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      execCmd('bold');
    } else if (activeTableCellEl && editableRef.current?.contains(activeTableCellEl)) {
      const isCurrentlyBold = activeTableCellEl.style.fontWeight === 'bold' || activeTableCellEl.style.fontWeight === '700';
      activeTableCellEl.style.fontWeight = isCurrentlyBold ? 'normal' : 'bold';
      syncDomContent();
    } else {
      execCmd('bold');
    }
  };

  const handleItalic = () => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      execCmd('italic');
    } else if (activeTableCellEl && editableRef.current?.contains(activeTableCellEl)) {
      const isCurrentlyItalic = activeTableCellEl.style.fontStyle === 'italic';
      activeTableCellEl.style.fontStyle = isCurrentlyItalic ? 'normal' : 'italic';
      syncDomContent();
    } else {
      execCmd('italic');
    }
  };

  const handleUnderline = () => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      execCmd('underline');
    } else if (activeTableCellEl && editableRef.current?.contains(activeTableCellEl)) {
      const isCurrentlyUnderline = activeTableCellEl.style.textDecoration.includes('underline');
      activeTableCellEl.style.textDecoration = isCurrentlyUnderline ? 'none' : 'underline';
      syncDomContent();
    } else {
      execCmd('underline');
    }
  };

  const handleStrikethrough = () => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      execCmd('strikeThrough');
    } else if (activeTableCellEl && editableRef.current?.contains(activeTableCellEl)) {
      const isCurrentlyStrike = activeTableCellEl.style.textDecoration.includes('line-through');
      activeTableCellEl.style.textDecoration = isCurrentlyStrike ? 'none' : 'line-through';
      syncDomContent();
    } else {
      execCmd('strikeThrough');
    }
  };

  const applyTypographyStyle = (
    cssProp: 'fontFamily' | 'fontSize' | 'color',
    cssValue: string,
    execCommandName: string,
    execCommandArg: string,
    toastText?: string
  ) => {
    restoreSelection();
    const rootEl = editableRef.current;
    const sel = window.getSelection();
    const activeRange =
      sel && sel.rangeCount > 0 && rootEl?.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : savedSelectionRef.current && rootEl?.contains(savedSelectionRef.current.commonAncestorContainer)
        ? savedSelectionRef.current
        : null;

    if (rootEl && activeRange && !activeRange.collapsed) {
      const applied = applyInlineStyleToRange(activeRange, rootEl, cssProp, cssValue);
      if (applied) {
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(activeRange);
        }
        savedSelectionRef.current = activeRange.cloneRange();
        syncDomContent();
        if (activeBlockEl) {
          setBlockOverlayRect(getRelativeRect(activeBlockEl));
        }
        if (toastText) showEditorToast(toastText, true);
        return;
      }
    }

    try {
      document.execCommand('styleWithCSS', false, 'true');
      document.execCommand(execCommandName, false, execCommandArg);
    } catch {
      // fallback
    }

    const applyPropWithImportant = (el: HTMLElement) => {
      (el.style as any)[cssProp] = cssValue;
      if (typeof el.style?.setProperty === 'function') {
        if (cssProp === 'fontFamily') el.style.setProperty('font-family', cssValue, 'important');
        else if (cssProp === 'fontSize') el.style.setProperty('font-size', cssValue, 'important');
        else if (cssProp === 'color') el.style.setProperty('color', cssValue, 'important');
      }
    };

    const targetCell =
      (activeTableCellEl && rootEl?.contains(activeTableCellEl) ? activeTableCellEl : null) ||
      (activeTableCellRef.current && rootEl?.contains(activeTableCellRef.current) ? activeTableCellRef.current : null) ||
      (activeRange
        ? (((activeRange.commonAncestorContainer.nodeType === 1
            ? (activeRange.commonAncestorContainer as HTMLElement)
            : activeRange.commonAncestorContainer.parentElement
          )?.closest('td, th') as HTMLTableCellElement | null) || null)
        : null);

    if (targetCell && rootEl?.contains(targetCell)) {
      applyPropWithImportant(targetCell);
      targetCell.querySelectorAll('*').forEach((el) => {
        applyPropWithImportant(el as HTMLElement);
      });
    } else {
      const targetTable =
        activeTableEl ||
        (targetCell?.closest('table') as HTMLTableElement | null) ||
        (activeBlockEl?.tagName === 'TABLE'
          ? (activeBlockEl as HTMLTableElement)
          : (activeBlockEl?.querySelector('table') as HTMLTableElement | null));
      if (targetTable && rootEl?.contains(targetTable)) {
        applyPropWithImportant(targetTable);
        targetTable.querySelectorAll('td, th').forEach((c) => {
          applyPropWithImportant(c as HTMLElement);
          if (cssProp === 'fontFamily') {
            c.querySelectorAll('*').forEach((child) => {
              applyPropWithImportant(child as HTMLElement);
            });
          }
        });
      } else if (activeBlockEl && rootEl?.contains(activeBlockEl) && activeBlockType !== 'table') {
        applyPropWithImportant(activeBlockEl);
        if (cssProp !== 'color') {
          activeBlockEl.querySelectorAll('*').forEach((el) => {
            applyPropWithImportant(el as HTMLElement);
          });
        }
      } else if (rootEl && cssProp === 'fontFamily') {
        rootEl.style.fontFamily = cssValue;
        if (typeof rootEl.style?.setProperty === 'function') {
          rootEl.style.setProperty('font-family', cssValue, 'important');
        }
      }
    }

    syncDomContent();
    if (activeBlockEl) {
      setBlockOverlayRect(getRelativeRect(activeBlockEl));
    }
    if (toastText) showEditorToast(toastText, true);
  };

  const handleFontFamily = (font: string) => {
    setCurrentFont(font);
    setFontDropdownOpen(false);
    setFontSearchQuery('');
    const fontStack = resolveCssFontFamily(font);

    restoreSelection();
    const rootEl = editableRef.current;
    const sel = window.getSelection();
    const activeRange =
      sel && sel.rangeCount > 0 && rootEl?.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : savedSelectionRef.current && rootEl?.contains(savedSelectionRef.current.commonAncestorContainer)
        ? savedSelectionRef.current
        : null;

    // 1. If text is highlighted in a range, apply directly to that range
    if (rootEl && activeRange && !activeRange.collapsed) {
      const applied = applyInlineStyleToRange(activeRange, rootEl, 'fontFamily', fontStack);
      if (applied) {
        if (sel) {
          sel.removeAllRanges();
          sel.addRange(activeRange);
        }
        savedSelectionRef.current = activeRange.cloneRange();
        syncDomContent();
        if (activeBlockEl) setBlockOverlayRect(getRelativeRect(activeBlockEl));
        showEditorToast(`Font changed to ${font}!`, true);
        return;
      }
    }

    // 2. If a table cell is focused, apply to that cell
    const targetCell =
      (activeTableCellEl && rootEl?.contains(activeTableCellEl) ? activeTableCellEl : null) ||
      (activeTableCellRef.current && rootEl?.contains(activeTableCellRef.current) ? activeTableCellRef.current : null);

    if (targetCell && rootEl?.contains(targetCell)) {
      targetCell.style.setProperty('font-family', fontStack, 'important');
      targetCell.querySelectorAll('*').forEach((el) => {
        (el as HTMLElement).style.setProperty('font-family', fontStack, 'important');
      });
      syncDomContent();
      if (activeBlockEl) setBlockOverlayRect(getRelativeRect(activeBlockEl));
      showEditorToast(`Cell font changed to ${font}!`, true);
      return;
    }

    // 3. If a specific block is active (not table and not full sheet)
    if (activeBlockEl && rootEl?.contains(activeBlockEl) && activeBlockType !== 'table' && !activeBlockEl.classList.contains('swipe-invoice-sheet')) {
      activeBlockEl.style.setProperty('font-family', fontStack, 'important');
      activeBlockEl.querySelectorAll('*').forEach((el) => {
        (el as HTMLElement).style.setProperty('font-family', fontStack, 'important');
      });
      syncDomContent();
      setBlockOverlayRect(getRelativeRect(activeBlockEl));
      showEditorToast(`Block font changed to ${font}!`, true);
      return;
    }

    // 4. Document-wide / Template Page font
    const updatedCss = updateTemplateFontInCss(cssContent, fontStack);
    setCssContent(updatedCss);

    if (paperRef.current) {
      paperRef.current.style.fontFamily = fontStack;
    }
    if (rootEl) {
      rootEl.style.setProperty('font-family', fontStack, 'important');
      if (rootEl.firstElementChild) {
        (rootEl.firstElementChild as HTMLElement).style.setProperty('font-family', fontStack, 'important');
      }
    }

    const cleanHtml = rootEl ? getCleanHtml(rootEl) : htmlContent;
    setHtmlContent(cleanHtml);
    emitChange(cleanHtml, updatedCss);
    pushHistory(cleanHtml, updatedCss);
    showEditorToast(`Template font changed to ${font}!`, true);
  };

  const handleFontSize = (sizePt: string, sizeLevel?: string) => {
    const pt = parseFontSizePt(sizePt) || 12;
    const formatted = `${pt} pt`;
    setCurrentFontSize(formatted);
    setFontSizeInput(String(pt));
    setSizeDropdownOpen(false);
    const cssSize = `${pt}pt`;
    const level = sizeLevel || mapPtToExecCommandLevel(pt);
    applyTypographyStyle('fontSize', cssSize, 'fontSize', level, `Font size set to ${formatted}!`);
  };

  const handleStepFontSize = (delta: number) => {
    const curr = parseFontSizePt(fontSizeInput) || parseFontSizePt(currentFontSize) || 12;
    const next = Math.max(4, Math.min(144, Math.round((curr + delta) * 10) / 10));
    handleFontSize(`${next} pt`);
  };

  const handleCommitFontSizeInput = () => {
    const parsed = parseFontSizePt(fontSizeInput);
    if (parsed !== null && parsed >= 4 && parsed <= 144) {
      handleFontSize(`${parsed} pt`);
    } else {
      const fallback = parseFontSizePt(currentFontSize) || 12;
      setFontSizeInput(String(fallback));
    }
  };

  const handleTextColor = (color: string) => {
    setTextColor(color);
    setColorPickerOpen(false);
    applyTypographyStyle('color', color, 'foreColor', color);
  };

  const handleHighlightColor = (color: string) => {
    setHighlightColor(color);
    setHighlightPickerOpen(false);
    restoreSelection();
    const bgVal = color === 'transparent' ? '' : color;
    try {
      document.execCommand('styleWithCSS', false, 'true');
      execCmd('hiliteColor', color);
    } catch {
      try {
        execCmd('backColor', color);
      } catch {
        // fallback
      }
    }

    if (activeTableCellEl && editableRef.current?.contains(activeTableCellEl)) {
      activeTableCellEl.style.backgroundColor = bgVal;
    }

    const targetTable = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.querySelector('table') as HTMLTableElement | null));
    if (targetTable && editableRef.current?.contains(targetTable)) {
      targetTable.style.backgroundColor = bgVal;
      targetTable.querySelectorAll('td, th').forEach((c) => {
        (c as HTMLElement).style.backgroundColor = bgVal;
      });
    }

    if (activeBlockEl && editableRef.current?.contains(activeBlockEl) && activeBlockType !== 'table') {
      activeBlockEl.style.backgroundColor = bgVal;
    }

    syncDomContent();
  };

  const handleFormatBlock = (blockTag: string, label: string) => {
    setCurrentBlock(label);
    setBlockDropdownOpen(false);
    execCmd('formatBlock', `<${blockTag}>`);
    if (activeBlockEl) {
      setBlockOverlayRect(getRelativeRect(activeBlockEl));
    }
  };

  const handleAlign = (align: 'left' | 'center' | 'right' | 'justify') => {
    setCurrentAlign(align);
    setAlignDropdownOpen(false);
    restoreSelection();
    if (align === 'left') execCmd('justifyLeft');
    else if (align === 'center') execCmd('justifyCenter');
    else if (align === 'right') execCmd('justifyRight');
    else if (align === 'justify') execCmd('justifyFull');

    if (activeTableCellEl && editableRef.current?.contains(activeTableCellEl)) {
      activeTableCellEl.style.textAlign = align;
    }
    if (activeBlockEl && editableRef.current?.contains(activeBlockEl)) {
      activeBlockEl.style.textAlign = align;
    }
    syncDomContent();
  };

  const handleListNumbered = () => execCmd('insertOrderedList');
  const handleListBullet = () => execCmd('insertUnorderedList');
  const handleOutdent = () => execCmd('outdent');
  const handleIndent = () => execCmd('indent');
  const handleClearFormat = () => execCmd('removeFormat');

  const handleTransformCase = (type: 'upper' | 'lower' | 'capitalize') => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const text = sel.toString();
    if (!text) return;
    let converted = text;
    if (type === 'upper') converted = text.toUpperCase();
    else if (type === 'lower') converted = text.toLowerCase();
    else if (type === 'capitalize') {
      converted = text.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    execCmd('insertText', converted);
  };

  // Text Settings Handlers (Inspects element, reads existing heading, alignment, and typography)
  const openTextSettingsForElement = (el: HTMLElement) => {
    const block = (el.closest('[data-block="text"]') as HTMLElement) || el;
    editingTextElRef.current = block;

    const isHeadingTag = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(block.tagName);
    const heading = (isHeadingTag ? block : block.querySelector('h1, h2, h3, h4, h5, h6')) as HTMLElement | null;
    if (heading) {
      setTextHasHeading(true);
      setTextHeadingTitle(heading.textContent?.trim() || '');
      const tag = heading.tagName.toLowerCase();
      setTextHeadingLevel(tag === 'h1' || tag === 'h3' ? tag : 'h2');
    } else {
      setTextHasHeading(false);
      setTextHeadingTitle('');
      setTextHeadingLevel('h2');
    }

    // Extract body text
    let bodyText = '';
    if (isHeadingTag) {
      bodyText = block.textContent?.trim() || '';
    } else {
      const clone = block.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((h) => h.remove());
      bodyText = clone.textContent?.trim() || '';
    }
    setTextBodyContent(bodyText);

    // Alignment
    const p = (['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'DIV', 'SPAN'].includes(block.tagName) ? block : null) || block.querySelector('p, div, span') || block;
    let align: 'left' | 'center' | 'right' | 'justify' = 'left';
    if (block.style?.textAlign) {
      align = block.style.textAlign as any;
    } else if (p.style?.textAlign) {
      align = p.style.textAlign as any;
    } else if (typeof window !== 'undefined') {
      try {
        align = (window.getComputedStyle(block).textAlign as any) || 'left';
      } catch {}
    }
    setTextAlignment(['left', 'center', 'right', 'justify'].includes(align) ? align : 'left');

    // Font Size
    let fs = 0;
    if (isHeadingTag && heading?.style?.fontSize) {
      fs = parseInt(heading.style.fontSize, 10);
    } else if (p.style?.fontSize) {
      fs = parseInt(p.style.fontSize, 10);
    } else if (block.style?.fontSize) {
      fs = parseInt(block.style.fontSize, 10);
    } else if (typeof window !== 'undefined') {
      try {
        const computed = window.getComputedStyle(isHeadingTag && heading ? heading : p).fontSize;
        fs = parseInt(computed, 10);
      } catch {}
    }
    if (!fs || isNaN(fs)) {
      fs = isHeadingTag ? (heading?.tagName === 'H1' ? 24 : 20) : 13;
    }
    setTextFontSize(fs);

    // Font Weight
    const fw = block.style?.fontWeight || p.style?.fontWeight || (isHeadingTag ? 'bold' : 'normal');
    setTextFontWeight(fw === 'bold' || fw === '700' || fw === '800' || fw === '600' ? 'bold' : 'normal');

    // Text Color
    const col = block.style?.color || p.style?.color || (typeof window !== 'undefined' ? window.getComputedStyle(block).color : '#1e293b');
    setTextColorVal(rgbToHex(col) || '#1e293b');

    // Text Transform
    const tt = block.style?.textTransform || p.style?.textTransform || 'none';
    setTextTransformVal(['none', 'uppercase', 'lowercase', 'capitalize'].includes(tt) ? (tt as any) : 'none');

    // Component Width & Alignment
    const rawW = block.style?.width || el.style?.width || p.style?.width || '100%';
    setTextBlockWidth(rawW);

    let blkAlign: 'left' | 'center' | 'right' = 'left';
    const ml = block.style?.marginLeft || el.style?.marginLeft || '';
    const mr = block.style?.marginRight || el.style?.marginRight || '';
    const as = block.style?.alignSelf || el.style?.alignSelf || '';
    const attrAlign = block.getAttribute('data-block-align') || el.getAttribute('data-block-align');
    if (attrAlign === 'center' || (ml === 'auto' && mr === 'auto') || as === 'center') {
      blkAlign = 'center';
    } else if (attrAlign === 'right' || (ml === 'auto' && (mr === '0' || mr === '0px')) || as === 'flex-end') {
      blkAlign = 'right';
    } else {
      blkAlign = 'left';
    }
    setTextBlockAlign(blkAlign);

    setTextModalOpen(true);
  };

  const handleSaveTextSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const rawBlock = editingTextElRef.current || activeBlockEl;
    if (!rawBlock || !editableRef.current?.contains(rawBlock)) {
      setTextModalOpen(false);
      return;
    }
    const block = (rawBlock.closest('[data-block="text"]') as HTMLElement) || rawBlock;

    // Direct Heading Element Update
    if (['H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(block.tagName)) {
      let targetHeading: HTMLElement = block;
      const targetTag = textHeadingLevel.toUpperCase();
      if (block.tagName !== targetTag) {
        targetHeading = document.createElement(targetTag);
        targetHeading.innerHTML = block.innerHTML;
        targetHeading.style.cssText = block.style.cssText;
        targetHeading.setAttribute('data-block', textHeadingLevel);
        block.replaceWith(targetHeading);
        setActiveBlockEl(targetHeading);
        setActiveBlockType(textHeadingLevel);
        editingTextElRef.current = targetHeading;
      }
      targetHeading.style.textAlign = textAlignment;
      targetHeading.style.fontSize = `${textFontSize}px`;
      targetHeading.style.fontWeight = textFontWeight === 'bold' ? '700' : '400';
      targetHeading.style.color = textColorVal;
      targetHeading.style.textTransform = textTransformVal;
      targetHeading.style.lineHeight = '1.3';

      let headingWidth = textBlockWidth || '100%';
      if ((textBlockAlign === 'center' || textBlockAlign === 'right') && (!textBlockWidth || textBlockWidth === '100%')) {
        headingWidth = '60%';
      }
      targetHeading.style.setProperty('width', headingWidth, 'important');
      targetHeading.style.setProperty('max-width', '100%', 'important');
      targetHeading.style.setProperty('box-sizing', 'border-box', 'important');
      targetHeading.style.setProperty('display', 'block', 'important');

      const parentCol = (targetHeading.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null);
      const flexVal = textBlockAlign === 'left' ? 'flex-start' : textBlockAlign === 'center' ? 'center' : 'flex-end';
      if (parentCol) parentCol.style.alignItems = flexVal;
      targetHeading.style.alignSelf = flexVal;

      if (textBlockAlign === 'left') {
        targetHeading.style.setProperty('margin-left', '0px', 'important');
        targetHeading.style.setProperty('margin-right', 'auto', 'important');
        targetHeading.setAttribute('data-block-align', 'left');
      } else if (textBlockAlign === 'center') {
        targetHeading.style.setProperty('margin-left', 'auto', 'important');
        targetHeading.style.setProperty('margin-right', 'auto', 'important');
        targetHeading.setAttribute('data-block-align', 'center');
      } else if (textBlockAlign === 'right') {
        targetHeading.style.setProperty('margin-left', 'auto', 'important');
        targetHeading.style.setProperty('margin-right', '0px', 'important');
        targetHeading.setAttribute('data-block-align', 'right');
      }

      const newText = textBodyContent.trim() || textHeadingTitle.trim();
      if (newText) {
        targetHeading.textContent = newText;
      }

      setActiveBlockEl(targetHeading);
      updateElementSelectionAttrs(null, null, targetHeading);
      syncDomContent();
      setTextModalOpen(false);
      requestAnimationFrame(() => {
        setBlockOverlayRect(getRelativeRect(targetHeading));
      });
      showEditorToast('Heading properties updated!', true);
      return;
    }

    let finalWidth = textBlockWidth && textBlockWidth.trim() ? textBlockWidth : '100%';
    if ((textBlockAlign === 'center' || textBlockAlign === 'right') && (!textBlockWidth || textBlockWidth === '100%')) {
      finalWidth = '60%';
    }
    block.style.setProperty('width', finalWidth, 'important');
    block.style.setProperty('max-width', '100%', 'important');
    block.style.setProperty('box-sizing', 'border-box', 'important');
    block.style.setProperty('display', 'block', 'important');

    const parentCol = (block.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null);
    const flexVal = textBlockAlign === 'left' ? 'flex-start' : textBlockAlign === 'center' ? 'center' : 'flex-end';
    if (parentCol) parentCol.style.alignItems = flexVal;
    block.style.alignSelf = flexVal;

    if (textBlockAlign === 'left') {
      block.style.setProperty('margin-left', '0px', 'important');
      block.style.setProperty('margin-right', 'auto', 'important');
      block.setAttribute('data-block-align', 'left');
    } else if (textBlockAlign === 'center') {
      block.style.setProperty('margin-left', 'auto', 'important');
      block.style.setProperty('margin-right', 'auto', 'important');
      block.setAttribute('data-block-align', 'center');
    } else if (textBlockAlign === 'right') {
      block.style.setProperty('margin-left', 'auto', 'important');
      block.style.setProperty('margin-right', '0px', 'important');
      block.setAttribute('data-block-align', 'right');
    }

    block.style.textAlign = textAlignment;
    block.style.fontSize = `${textFontSize}px`;
    block.style.fontWeight = textFontWeight === 'bold' ? '700' : '400';
    block.style.color = textColorVal;
    block.style.textTransform = textTransformVal;

    // Heading inside block
    let existingHeading = block.querySelector('h1, h2, h3, h4, h5, h6');
    if (textHasHeading) {
      const headingTag = textHeadingLevel;
      let headingEl: HTMLElement;
      if (existingHeading) {
        if (existingHeading.tagName.toLowerCase() !== headingTag) {
          headingEl = document.createElement(headingTag);
          headingEl.innerHTML = existingHeading.innerHTML;
          existingHeading.replaceWith(headingEl);
        } else {
          headingEl = existingHeading as HTMLElement;
        }
      } else {
        headingEl = document.createElement(headingTag);
        block.prepend(headingEl);
      }
      headingEl.textContent = textHeadingTitle.trim() || 'Heading Title';
      const hFs = Math.max(textFontSize, headingTag === 'h1' ? 22 : headingTag === 'h2' ? 18 : 15);
      headingEl.style.cssText = `font-size: ${hFs}px; font-weight: 700; color: ${textColorVal}; margin: 0 0 6px 0; text-align: ${textAlignment}; text-transform: ${textTransformVal};`;
    } else if (existingHeading) {
      existingHeading.remove();
    }

    // Body Paragraph / Text update
    const p = (['P'].includes(block.tagName) ? block : null) || block.querySelector('p');
    if (p) {
      p.style.textAlign = textAlignment;
      p.style.fontSize = `${textFontSize}px`;
      p.style.fontWeight = textFontWeight === 'bold' ? '700' : '400';
      p.style.color = textColorVal;
      p.style.textTransform = textTransformVal;
      p.style.lineHeight = '1.6';
      if (p !== block) {
        p.style.width = '100%';
        p.style.maxWidth = '100%';
        p.style.boxSizing = 'border-box';
      }
      if (textBodyContent.trim()) {
        p.textContent = textBodyContent;
      }
    } else {
      // Container without <p> tag
      if (textBodyContent.trim()) {
        if (textHasHeading) {
          let contentEl = block.querySelector('div:not([data-block]):not(table *), span:not(table *), p:not(table *)');
          if (!contentEl) {
            contentEl = document.createElement('div');
            block.appendChild(contentEl);
          }
          contentEl.textContent = textBodyContent;
          (contentEl as HTMLElement).style.fontSize = `${textFontSize}px`;
          (contentEl as HTMLElement).style.color = textColorVal;
          (contentEl as HTMLElement).style.fontWeight = textFontWeight === 'bold' ? '700' : '400';
          (contentEl as HTMLElement).style.textAlign = textAlignment;
        } else {
          // If block contains a table, NEVER overwrite with block.textContent!
          const innerTable = block.querySelector('table');
          if (innerTable) {
            let pEl = block.querySelector('p');
            if (!pEl) {
              pEl = document.createElement('p');
              block.insertBefore(pEl, innerTable);
            }
            pEl.textContent = textBodyContent;
          } else {
            block.textContent = textBodyContent;
          }
        }
      }
    }

    // Cascade alignment, font-size, color, weight to any inner spans or text elements (NEVER mutate table elements!)
    block.querySelectorAll('p, h1, h2, h3, h4, h5, h6, div, span').forEach((c) => {
      if (c.closest('table')) return; // Preserve all table elements and cells
      const el = c as HTMLElement;
      el.style.textAlign = textAlignment;
      el.style.fontSize = `${textFontSize}px`;
      el.style.color = textColorVal;
      if (textFontWeight === 'bold') el.style.fontWeight = '700';
      el.style.textTransform = textTransformVal;
      if (el !== block) {
        el.style.width = '100%';
        el.style.maxWidth = '100%';
        el.style.boxSizing = 'border-box';
      }
    });

    if (editableRef.current) {
      separateEmbeddedTables(editableRef.current);
    }

    setActiveBlockEl(block);
    updateElementSelectionAttrs(null, null, block);
    syncDomContent();
    setTextModalOpen(false);
    requestAnimationFrame(() => {
      setBlockOverlayRect(getRelativeRect(block));
    });
    showEditorToast('Text properties updated!', true);
  };

  // 1. Comprehensive "Set a Table" Handler (Handles both Create New & In-Place Editing)
  const handleSaveTableSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cols = Math.max(1, Math.min(12, Number(tableCols) || 3));
    const rows = Math.max(1, Math.min(50, Number(tableRows) || 3));
    const widthStr = `${Number(tableWidthValue) || 100}${tableWidthUnit === 'Percentage' ? '%' : 'px'}`;

    let marginStyle = 'margin: 14px auto;';
    if (tableAlign === 'Left') marginStyle = 'margin: 14px auto 14px 0;';
    else if (tableAlign === 'Right') marginStyle = 'margin: 14px 0 14px auto;';

    const hBorder = tableShowHorizontalBorder ? `1px solid ${tableBorderColor}` : 'none';
    const vBorder = tableShowVerticalBorder ? `1px solid ${tableBorderColor}` : 'none';
    const cellBorderCss = `border-top: ${hBorder}; border-bottom: ${hBorder}; border-left: ${vBorder}; border-right: ${vBorder};`;

    const targetTable = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);

    if (tableModalMode === 'edit' && targetTable) {
      const table = targetTable;
      // Sanitize: remove any accidental nested tables inside cells to heal table structure
      table.querySelectorAll('td table, th table').forEach((inner) => inner.remove());
      table.style.width = widthStr;
      const flexVal = tableAlign === 'Left' ? 'flex-start' : tableAlign === 'Right' ? 'flex-end' : 'center';
      table.style.alignSelf = flexVal;
      const parentCol = (table.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null);
      if (parentCol) parentCol.style.alignItems = flexVal;
      if (table.parentElement && table.parentElement !== editableRef.current) {
        table.parentElement.style.textAlign = tableAlign.toLowerCase();
      }

      if (tableAlign === 'Left') {
        table.style.marginLeft = '0';
        table.style.marginRight = 'auto';
      } else if (tableAlign === 'Right') {
        table.style.marginLeft = 'auto';
        table.style.marginRight = '0';
      } else {
        table.style.marginLeft = 'auto';
        table.style.marginRight = 'auto';
      }

      let thead = table.querySelector('thead');
      let tbody = table.querySelector('tbody');
      if (!tbody) {
        tbody = document.createElement('tbody');
        table.appendChild(tbody);
      }

      const needHeaderRow = tableHeaderMode === 'top' || tableHeaderMode === 'both';
      if (needHeaderRow) {
        if (!thead) {
          thead = document.createElement('thead');
          table.insertBefore(thead, tbody);
        }
        let headRow = thead.querySelector('tr');
        if (!headRow) {
          headRow = document.createElement('tr');
          thead.appendChild(headRow);
        }
        headRow.style.backgroundColor = tableHeaderBgColor;

        const headCells = Array.from(headRow.children) as HTMLElement[];
        for (let c = 0; c < cols; c++) {
          let cell = headCells[c];
          if (!cell) {
            cell = document.createElement('th');
            cell.innerHTML = '&nbsp;';
            headRow.appendChild(cell);
          } else if (cell.tagName !== 'TH') {
            const th = document.createElement('th');
            th.innerHTML = cell.innerHTML;
            cell.replaceWith(th);
            cell = th;
          }
          cell.style.cssText = `padding: 8px 10px; font-weight: 600; text-align: left; background-color: ${tableHeaderBgColor}; ${cellBorderCss}`;
        }
        while (headRow.children.length > cols) {
          headRow.lastElementChild?.remove();
        }
      } else if (thead) {
        const trs = Array.from(thead.querySelectorAll('tr'));
        trs.forEach((tr) => {
          const rowCells = Array.from(tr.children) as HTMLElement[];
          rowCells.forEach((c) => {
            if (c.tagName === 'TH') {
              const td = document.createElement('td');
              td.innerHTML = c.innerHTML;
              c.replaceWith(td);
            }
          });
          tbody?.prepend(tr);
        });
        thead.remove();
      }

      const existingBodyRows = Array.from(tbody.querySelectorAll('tr'));
      const targetBodyRowCount = needHeaderRow ? Math.max(1, rows - 1) : rows;

      for (let r = 0; r < targetBodyRowCount; r++) {
        let tr = existingBodyRows[r];
        if (!tr) {
          tr = document.createElement('tr');
          tbody.appendChild(tr);
        }
        const isAlt = tableApplyAltRows && r % 2 === 1;
        const rowBg = isAlt ? tableAltRowBgColor : tableRowBgColor;
        tr.style.backgroundColor = rowBg;

        const cells = Array.from(tr.children) as HTMLElement[];
        for (let c = 0; c < cols; c++) {
          let cell = cells[c];
          const isLeftHeader = (tableHeaderMode === 'left' || tableHeaderMode === 'both') && c === 0;
          if (!cell) {
            cell = document.createElement(isLeftHeader ? 'th' : 'td');
            cell.innerHTML = '&nbsp;';
            tr.appendChild(cell);
          } else {
            if (isLeftHeader && cell.tagName !== 'TH') {
              const th = document.createElement('th');
              th.innerHTML = cell.innerHTML;
              cell.replaceWith(th);
              cell = th;
            } else if (!isLeftHeader && cell.tagName === 'TH') {
              const td = document.createElement('td');
              td.innerHTML = cell.innerHTML;
              cell.replaceWith(td);
              cell = td;
            }
          }
          const cellBg = isLeftHeader ? tableHeaderBgColor : rowBg;
          cell.style.cssText = `padding: 8px 10px; background-color: ${cellBg}; ${isLeftHeader ? 'font-weight: 600;' : ''} ${cellBorderCss}`;
        }
        while (tr.children.length > cols) {
          tr.lastElementChild?.remove();
        }
      }

      while (tbody.children.length > targetBodyRowCount) {
        tbody.lastElementChild?.remove();
      }

      if (tableRowHeight && typeof tableRowHeight === 'number') {
        const totalRows = Array.from(table.rows);
        totalRows.forEach((r) => {
          r.style.height = `${tableRowHeight}px`;
          Array.from(r.cells).forEach((c) => {
            (c as HTMLElement).style.height = `${tableRowHeight}px`;
            (c as HTMLElement).style.minHeight = `${tableRowHeight}px`;
            (c as HTMLElement).style.boxSizing = 'border-box';
          });
        });
        const totalH = tableRowHeight * totalRows.length;
        table.style.setProperty('height', `${totalH}px`, 'important');
        table.style.minHeight = `${totalH}px`;
      }

      normalizeTableColumnWidths(table);
      syncDomContent();
      setTableModalOpen(false);
      setBlockOverlayRect(getRelativeRect(table));
      showEditorToast('Table updated!', true);
      return;
    }

    // Insert mode: build new table HTML
    const needHeaderRow = tableHeaderMode === 'top' || tableHeaderMode === 'both';
    const rowHeightCss = tableRowHeight && typeof tableRowHeight === 'number' ? `height: ${tableRowHeight}px; min-height: ${tableRowHeight}px; box-sizing: border-box;` : '';
    const equalColPct = (100 / cols).toFixed(2);
    let tableHtml = `<table data-block="table" style="width: ${widthStr}; table-layout: fixed; border-collapse: collapse; ${marginStyle} font-size: 12px; box-sizing: border-box;">\n`;

    if (needHeaderRow) {
      tableHtml += `  <thead>\n    <tr style="background-color: ${tableHeaderBgColor};">\n`;
      for (let c = 0; c < cols; c++) {
        const cPct = c === cols - 1 ? `${(100 - (parseFloat(equalColPct) * (cols - 1))).toFixed(2)}%` : `${equalColPct}%`;
        tableHtml += `      <th style="width: ${cPct}; box-sizing: border-box; padding: 8px 10px; font-weight: 600; text-align: left; background-color: ${tableHeaderBgColor}; ${cellBorderCss} ${rowHeightCss}">&nbsp;</th>\n`;
      }
      tableHtml += `    </tr>\n  </thead>\n`;
    }

    const bodyRowCount = needHeaderRow ? Math.max(1, rows - 1) : rows;
    tableHtml += `  <tbody>\n`;
    for (let r = 0; r < bodyRowCount; r++) {
      const isAlt = tableApplyAltRows && r % 2 === 1;
      const rowBg = isAlt ? tableAltRowBgColor : tableRowBgColor;
      tableHtml += `    <tr style="background-color: ${rowBg}; ${rowHeightCss}">\n`;
      for (let c = 0; c < cols; c++) {
        const cPct = c === cols - 1 ? `${(100 - (parseFloat(equalColPct) * (cols - 1))).toFixed(2)}%` : `${equalColPct}%`;
        const isLeftHeader = (tableHeaderMode === 'left' || tableHeaderMode === 'both') && c === 0;
        const cellBg = isLeftHeader ? tableHeaderBgColor : rowBg;
        if (isLeftHeader) {
          tableHtml += `      <th style="width: ${cPct}; box-sizing: border-box; padding: 8px 10px; font-weight: 600; text-align: left; background-color: ${cellBg}; ${cellBorderCss} ${rowHeightCss}">&nbsp;</th>\n`;
        } else {
          tableHtml += `      <td style="width: ${cPct}; box-sizing: border-box; padding: 8px 10px; background-color: ${cellBg}; ${cellBorderCss} ${rowHeightCss}">&nbsp;</td>\n`;
        }
      }
      tableHtml += `    </tr>\n`;
    }
    tableHtml += `  </tbody>\n</table>\n<p><br/></p>`;

    // If cursor/selection is inside an existing table, insert the new table AFTER the existing table (never nest inside a cell)
    const existingTable = activeTableEl || activeTableCellEl?.closest('table');
    if (existingTable && existingTable.parentNode) {
      const divWrap = document.createElement('div');
      divWrap.innerHTML = tableHtml.trim();
      const newTblEl = divWrap.firstElementChild as HTMLElement;
      existingTable.after(newTblEl);
      const afterP = document.createElement('p');
      afterP.innerHTML = '<br/>';
      newTblEl.after(afterP);
      syncDomContent();
    } else {
      insertHtmlAtCursor(tableHtml);
    }
    setTableModalOpen(false);
    showEditorToast('Table inserted!', true);
  };

  const getSnippetForComponent = (type: string): string => {
    switch (type) {
      case 'TEXT':
        return '<div data-block="text" style="width: 100%; max-width: 100%; box-sizing: border-box; margin: 12px 0;"><p style="font-size: 13px; color: #334155; line-height: 1.6; margin: 0; width: 100%; box-sizing: border-box;">This is your editable text. You can customize text, add merge fields like ${company.legal_name}, or apply rich styles.</p></div>';
      case 'IMAGE':
        return getImagePlaceholderSnippet();
      case 'SPACER':
        return '<div data-block="spacer" style="height: 20px; width: 100%; border-top: 1px dashed #cbd5e1; margin: 16px 0;"></div>';
      case 'IMAGE+TEXT':
        return '<div data-block="image-text" style="display: flex; gap: 10px; align-items: flex-start; margin: 16px 0; width: 100%; max-width: 100%; box-sizing: border-box; overflow: hidden;"><div style="flex: 0 0 56px; width: 56px; height: 56px; min-width: 0; min-height: 0; max-width: 56px; max-height: 56px; aspect-ratio: 1 / 1; box-sizing: border-box; overflow: hidden;"><div data-image-uploader="true" contenteditable="false" style="position: relative; width: 100%; height: 100%; aspect-ratio: 1 / 1; border-radius: 14px; overflow: hidden; background-color: #cbe4f6; cursor: pointer; box-sizing: border-box; user-select: none; transition: all 0.2s ease;"><svg viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" style="display: block; width: 100%; height: 100%;" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="14" fill="#cbe4f6"/><circle cx="27" cy="27" r="13" fill="#f6ba43"/><path d="M 36 68 L 59 28 C 61.5 24 66.5 24 69 28 L 105 88 L 105 100 L 36 100 Z" fill="#1ba365"/><path d="M -5 96 L 23 50 C 25.5 46 30 46 32.5 50 L 59 96 C 61 100 58 100 55 100 L -5 100 Z" fill="#61ba84"/></svg><div class="uploader-plus-circle" data-upload-trigger="plus" title="Click + to upload image" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 24px; height: 24px; border-radius: 50%; background-color: #ffffff; border: 2px solid #2563eb; display: flex; align-items: center; justify-content: center; color: #2563eb; font-size: 16px; font-weight: 700; line-height: 1; box-shadow: 0 2px 6px rgba(0,0,0,0.18); cursor: pointer; transition: transform 0.15s ease;">+</div></div></div><div style="flex: 1 1 0%; min-width: 0; max-width: calc(100% - 66px); box-sizing: border-box; overflow: hidden; word-break: break-word;"><h3 style="margin: 0 0 4px; font-size: 15px; color: #0f172a; font-weight: 700; word-break: break-word;">Heading Title</h3><p style="margin: 0; font-size: 12px; color: #475569; line-height: 1.4; word-break: break-word;">This is your editable paragraph. You can customize text, add merge fields like ${company.legal_name}, or apply rich styles.</p></div></div>';
      case 'BUTTON':
        return '<div data-block="button" style="text-align: center; margin: 20px 0;"><a href="https://example.com" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 10px 24px; border-radius: 6px; font-size: 13px; font-weight: 600; text-decoration: none; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Pay Invoice / View Online →</a></div>';
      case 'COLUMNS':
        return `<div data-block="columns" style="display: flex; gap: 20px; align-items: flex-start; margin: 16px 0; width: 100%; max-width: 100%; box-sizing: border-box;"><div data-col="true" style="flex: 1 1 0%; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px;">${getColumnPlaceholderHtml(1)}</div><div data-col="true" style="flex: 1 1 0%; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 14px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px;">${getColumnPlaceholderHtml(2)}</div></div>`;
      case 'TABLE':
        return '<table data-block="table" style="width: 100%; table-layout: fixed; border-collapse: collapse; margin: 16px 0; font-size: 12px; border: 1px solid #cbd5e1;"><thead><tr style="background-color: #f1f5f9; color: #0f172a;"><th style="width: 33.33%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #cbd5e1; text-align: left; font-weight: 600;">&nbsp;</th><th style="width: 33.33%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #cbd5e1; text-align: left; font-weight: 600;">&nbsp;</th><th style="width: 33.34%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #cbd5e1; text-align: left; font-weight: 600;">&nbsp;</th></tr></thead><tbody><tr><td style="width: 33.33%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #e2e8f0;">&nbsp;</td><td style="width: 33.33%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #e2e8f0;">&nbsp;</td><td style="width: 33.34%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #e2e8f0;">&nbsp;</td></tr><tr><td style="width: 33.33%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #e2e8f0;">&nbsp;</td><td style="width: 33.33%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #e2e8f0;">&nbsp;</td><td style="width: 33.34%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #e2e8f0;">&nbsp;</td></tr></tbody></table>';
      case 'LINE_ITEMS':
        return getLineItemsSnippet();
      case 'PAGE_BREAK':
        return '<div style="page-break-after: always; height: 1px; border-top: 2px dashed #94a3b8; margin: 32px 0; text-align: center;"><span style="background: #ffffff; padding: 2px 8px; font-size: 10px; color: #94a3b8; font-weight: bold; text-transform: uppercase;">PAGE BREAK</span></div>';
      default:
        return '';
    }
  };

  // Insert Component from "All Components" sidebar (Matching Image & Video)
  const handleInsertComponentTile = (type: string) => {
    if (type === 'LINE_ITEMS') {
      saveSelection();
      const existingLineItems = (
        editableRef.current?.querySelector('[data-block="line-items"], [data-line-items="true"]') ||
        editableRef.current?.querySelector('table[data-block="table"]') ||
        Array.from(editableRef.current?.querySelectorAll('table') || []).find((t) => (t.innerHTML || '').includes('lines.'))
      ) as HTMLElement | null;
      if (existingLineItems) {
        openLineItemSettingsForElement(existingLineItems);
        return;
      }
      editingLineItemTableElRef.current = null;
      pendingLineItemDropRef.current = null;
      setLineItemsModalOpen(true);
      return;
    }
    if (type === 'BACKGROUND') {
      setSidebarView('backgrounds');
      handleSelectBgTargetScope('document');
      return;
    }
    if (type === 'TABLE') {
      const currentTable = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);
      if (currentTable && editableRef.current?.contains(currentTable)) {
        openTableSettingsForElement(currentTable);
      } else {
        setTableModalMode('insert');
        setTableRows(3);
        setTableCols(3);
        setTableModalOpen(true);
      }
      return;
    }
    if (type === 'COLUMNS') {
      saveSelection();
      pendingColumnDropRef.current = null;
      setColumnsModalMode('insert');
      setColumnCount(2);
      setColumnGap(20);
      setColumnRatio('50-50');
      setColumnsModalOpen(true);
      return;
    }
    if (type === 'BUTTON') {
      saveSelection();
      pendingButtonDropRef.current = null;
      setButtonModalMode('insert');
      setActiveButtonEl(null);
      setButtonLabel('Pay Invoice / View Online →');
      setButtonUrl('https://example.com');
      setButtonBgColor('#2563eb');
      setButtonTextColor('#ffffff');
      setButtonRadius('rounded');
      setButtonSize('medium');
      setButtonFullWidth(false);
      setButtonVariant('solid');
      setButtonAlign('center');
      setButtonOpenNewTab(true);
      setButtonModalOpen(true);
      return;
    }
    const snippet = getSnippetForComponent(type);
    if (snippet) {
      insertHtmlAtCursor(snippet);
    }
  };

  // Drag-and-Drop Event Handlers for Sidebar Components onto Canvas
  const handleComponentDragStart = (e: React.DragEvent, type: string) => {
    e.dataTransfer.setData('text/plain', type);
    e.dataTransfer.effectAllowed = 'copyMove';
    setDraggedComponent(type);

    // Use the neat, compact tile element directly for drag image to prevent whole-page snapshot ghosting
    try {
      const target = e.currentTarget as HTMLElement;
      if (target && e.dataTransfer.setDragImage) {
        e.dataTransfer.setDragImage(target, Math.round(target.offsetWidth / 2), Math.round(target.offsetHeight / 2));
      }
    } catch {
      // fallback to native
    }
  };

  // Helper to retrieve all valid drop candidate block elements in the document
  const getDropCandidateBlocks = (root: HTMLElement): HTMLElement[] => {
    return extractDropCandidateBlocks(root);
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = draggedCanvasBlockRef.current ? 'move' : 'copy';
    if (!editableRef.current || !paperRef.current) return;

    const paperBounds = paperRef.current.getBoundingClientRect();
    const allBlocks = getDropCandidateBlocks(editableRef.current);
    const blocks = allBlocks.filter(
      (b) => !draggedCanvasBlockRef.current || (b !== draggedCanvasBlockRef.current && !draggedCanvasBlockRef.current.contains(b))
    );

    if (blocks.length === 0) {
      setDropTargetInfo({ targetEl: null, position: 'append', yOffset: 48 });
      return;
    }

    const mouseX = e.clientX;
    const mouseY = e.clientY;

    let targetBlock: HTMLElement | null = null;
    let isBefore = true;

    // 1. Try to find the candidate block directly under the mouse cursor
    const hitEl = document.elementFromPoint(mouseX, mouseY) as HTMLElement | null;
    if (hitEl && editableRef.current.contains(hitEl)) {
      // Find the deepest candidate block that contains hitEl
      for (let i = blocks.length - 1; i >= 0; i--) {
        if (blocks[i].contains(hitEl)) {
          targetBlock = blocks[i];
          break;
        }
      }
    }

    // 2. If mouse is in margins/padding between blocks, find closest block by vertical distance
    if (!targetBlock) {
      let closestDist = Infinity;
      for (const block of blocks) {
        const rect = block.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        const dist = Math.abs(mouseY - midY);
        if (dist < closestDist) {
          closestDist = dist;
          targetBlock = block;
        }
      }
    }

    if (targetBlock) {
      const isTableGridComponent = draggedComponent === 'TABLE' || draggedComponent === 'LINE_ITEMS' || draggedComponent === 'COLUMNS';

      // If dragging a table/columns component, normalize cell targets to the outer table to prevent nesting
      if (isTableGridComponent && ['TR', 'TD', 'TH', 'TBODY', 'THEAD'].includes(targetBlock.tagName)) {
        targetBlock = targetBlock.closest('table') || targetBlock;
      }

      // Check if target is inside a layout column or table cell
      const targetCol = targetBlock.hasAttribute('data-col')
        ? targetBlock
        : (targetBlock.closest('[data-col="true"]') as HTMLElement | null);
      const targetCell = ['TD', 'TH'].includes(targetBlock.tagName)
        ? (targetBlock as HTMLTableCellElement)
        : (targetBlock.closest('td, th') as HTMLTableCellElement | null);

      const isInsideCol = !!targetCol;
      const isInsideCell = !!targetCell && !isTableGridComponent;

      const rect = targetBlock.getBoundingClientRect();
      const relX = mouseX - rect.left;
      const relY = mouseY - rect.top;
      const width = rect.width;
      const height = rect.height;

      // Determine drop zone:
      // Allow side-by-side placement (left / right) ONLY for non-empty blocks when dragging explicitly near outer side borders
      let pos: 'before' | 'after' | 'left' | 'right' | 'inside';
      const isFullRowOnly = draggedComponent === 'SPACER' || draggedComponent === 'PAGE_BREAK';
      const isTargetBlockEmpty =
        targetBlock.getAttribute('data-column-placeholder') === 'true' ||
        ((!targetBlock.textContent || !targetBlock.textContent.trim()) &&
        !targetBlock.querySelector('img, table, svg, button, input, iframe, a'));

      if (
        targetBlock.getAttribute('data-column-placeholder') === 'true' ||
        (isInsideCol && targetBlock === targetCol && isTargetBlockEmpty) ||
        isInsideCell
      ) {
        pos = 'inside';
      } else if (!isInsideCol && !isInsideCell && !isFullRowOnly && !isTargetBlockEmpty) {
        const sideThreshold = Math.min(width * 0.12, 50);
        if (relX <= sideThreshold) {
          pos = 'left';
        } else if (relX >= width - sideThreshold) {
          pos = 'right';
        } else {
          pos = relY < height * 0.5 ? 'before' : 'after';
        }
      } else {
        pos = relY < height * 0.5 ? 'before' : 'after';
      }

      const z = zoomScaleRef.current || 1;
      const unscaledPaperHeight = paperBounds.height / z;
      let yPos: number;
      if (pos === 'before') {
        yPos = (rect.top - paperBounds.top) / z;
      } else if (pos === 'after') {
        yPos = (rect.bottom - paperBounds.top) / z;
      } else {
        yPos = (rect.top + rect.height / 2 - paperBounds.top) / z;
      }

      setDropTargetInfo({
        targetEl: targetBlock,
        position: pos,
        yOffset: Math.max(12, Math.min(unscaledPaperHeight - 12, yPos)),
        rect: unscaleRectByZoom(rect, paperBounds, z),
      });
    }
  };

  const handleCanvasDragLeave = (e: React.DragEvent) => {
    if (paperRef.current && !paperRef.current.contains(e.relatedTarget as Node)) {
      setDropTargetInfo(null);
    }
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Guard against duplicate drop execution
    if (isDroppingRef.current) return;
    isDroppingRef.current = true;
    setTimeout(() => {
      isDroppingRef.current = false;
    }, 250);

    // 1. Handle rearranging existing blocks on canvas
    const droppedCanvasEl = draggedCanvasBlockRef.current;
    if (droppedCanvasEl) {
      if (
        dropTargetInfo &&
        dropTargetInfo.targetEl &&
        dropTargetInfo.targetEl.parentNode &&
        dropTargetInfo.targetEl !== droppedCanvasEl &&
        !droppedCanvasEl.contains(dropTargetInfo.targetEl)
      ) {
        let target = dropTargetInfo.targetEl;
        if (['TR', 'TD', 'TH', 'TBODY', 'THEAD'].includes(target.tagName)) {
          target = target.closest('table') || target;
        }
        if (target !== droppedCanvasEl && !droppedCanvasEl.contains(target)) {
          if (dropTargetInfo.position === 'before') {
            target.before(droppedCanvasEl);
          } else if (dropTargetInfo.position === 'after') {
            target.after(droppedCanvasEl);
          } else if (dropTargetInfo.position === 'left' || dropTargetInfo.position === 'right') {
            insertSideBySide(target, droppedCanvasEl, dropTargetInfo.position);
          }
        }
        syncDomContent();
        showEditorToast('Component reordered!', true);
        setBlockOverlayRect(null);
        setActiveBlockEl(null);
        setActiveButtonEl(null);
        setSelectedImageEl(null);
      }
      setDropTargetInfo(null);
      setDraggedComponent(null);
      draggedCanvasBlockRef.current = null;
      return;
    }

    const compType = e.dataTransfer.getData('text/plain') || draggedComponent;
    if (!compType) {
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        const file = e.dataTransfer.files[0];
        if (file.type.startsWith('image/')) {
          const target = e.target as HTMLElement;
          const dropSnapshot = dropTargetInfo ? { ...dropTargetInfo } : null;
          const targetCell = (target.closest('td, th') as HTMLTableCellElement | null) ||
            (dropSnapshot?.targetEl?.closest?.('td, th') as HTMLTableCellElement | null);
          const placeholder = resolveImagePlaceholderTarget(target);
          const targetCol = !targetCell && !placeholder
            ? ((target.closest('[data-col="true"], .grid-col') as HTMLElement | null) ||
               (dropSnapshot?.targetEl?.closest?.('[data-col="true"], .grid-col') as HTMLElement | null))
            : null;

          if (targetCell && editableRef.current?.contains(targetCell)) {
            (async () => {
              const dataUrl = await compressImageFile(file);
              if (!dataUrl) return;
              const uploaded = await uploadTemplateImageAsset(dataUrl, file.name);
              const finalSrc = uploaded?.url || dataUrl;
              if (!hasCellNonPlaceholderContent(targetCell)) {
                targetCell.innerHTML = '';
              }
              const img = document.createElement('img');
              img.src = finalSrc;
              img.alt = file.name.replace(/\.[^/.]+$/, '') || 'Table Image';
              img.style.cssText = 'width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; box-sizing: border-box; cursor: pointer; object-fit: contain;';
              if (placeholder && targetCell.contains(placeholder)) {
                replaceImagePlaceholderNode(placeholder, img);
              } else {
                targetCell.appendChild(img);
              }
              setSelectedImageEl(img);
              setImageOverlayRect(getRelativeRect(img));
              syncDomContent();
              showEditorToast('Image inserted to match column size!', true);
            })();
            setDropTargetInfo(null);
            setDraggedComponent(null);
            return;
          }

          (async () => {
            const dataUrl = await compressImageFile(file);
            if (!dataUrl) return;
            const uploaded = await uploadTemplateImageAsset(dataUrl, file.name);
            const finalSrc = uploaded?.url || dataUrl;

            const uploader = placeholder
              ? ((placeholder.hasAttribute('data-image-uploader') ? placeholder : placeholder.querySelector('[data-image-uploader="true"]') || placeholder) as HTMLElement)
              : null;

            // Square image: use exact square dimensions (e.g. 90px or placeholder dimensions)
            let squareSize = 90;
            if (uploader) {
              const w = parseFloat(uploader.style.width) || uploader.offsetWidth;
              const h = parseFloat(uploader.style.height) || uploader.offsetHeight;
              if (w > 0 && h > 0) squareSize = Math.min(w, h);
              else if (w > 0) squareSize = w;
              else if (h > 0) squareSize = h;
            } else if (placeholder) {
              const w = parseFloat(placeholder.style.width) || placeholder.offsetWidth;
              const h = parseFloat(placeholder.style.height) || placeholder.offsetHeight;
              if (w > 0 && h > 0) squareSize = Math.min(w, h);
              else if (w > 0) squareSize = w;
              else if (h > 0) squareSize = h;
            }

            const isInCol = !!(placeholder?.closest('[data-block="columns"], [data-block="image-text"], [data-col="true"]') || targetCol);
            const imgBlock = document.createElement('div');
            imgBlock.setAttribute('data-block', 'image');
            imgBlock.setAttribute('contenteditable', 'false');
            imgBlock.style.textAlign = isInCol ? 'left' : 'center';
            imgBlock.style.margin = isInCol ? '0' : '8px 0';
            imgBlock.style.width = targetCol ? '100%' : `${squareSize}px`;
            imgBlock.style.height = targetCol ? 'auto' : `${squareSize}px`;
            imgBlock.style.minWidth = targetCol ? '0px' : `${squareSize}px`;
            imgBlock.style.minHeight = targetCol ? '0px' : `${squareSize}px`;
            imgBlock.style.maxWidth = targetCol ? '100%' : `${squareSize}px`;
            imgBlock.style.maxHeight = targetCol ? 'none' : `${squareSize}px`;
            imgBlock.style.aspectRatio = 'auto';
            imgBlock.style.display = targetCol ? 'block' : 'inline-block';
            imgBlock.style.boxSizing = 'border-box';

            const img = document.createElement('img');
            img.src = finalSrc;
            img.alt = file.name.replace(/\.[^/.]+$/, '') || 'Document Image';
            img.style.width = '100%';
            img.style.height = targetCol ? 'auto' : '100%';
            img.style.aspectRatio = 'auto';
            img.style.objectFit = 'contain';
            img.style.maxWidth = '100%';
            img.style.borderRadius = '0px';
            img.style.display = 'block';
            img.style.cursor = 'pointer';
            if (isInCol) {
              img.style.marginTop = '0';
              img.style.verticalAlign = 'top';
            }

            imgBlock.appendChild(img);

            if (placeholder && placeholder.parentNode) {
              replaceImagePlaceholderNode(placeholder, imgBlock);
            } else if (targetCol && editableRef.current?.contains(targetCol)) {
              const emptyColPlaceholder = targetCol.querySelector('[data-column-placeholder="true"]');
              if (emptyColPlaceholder) {
                emptyColPlaceholder.replaceWith(imgBlock);
              } else if (dropSnapshot?.targetEl && targetCol.contains(dropSnapshot.targetEl) && dropSnapshot.targetEl !== targetCol) {
                if (dropSnapshot.position === 'before') dropSnapshot.targetEl.before(imgBlock);
                else dropSnapshot.targetEl.after(imgBlock);
              } else {
                targetCol.appendChild(imgBlock);
              }
            } else if (dropSnapshot && dropSnapshot.targetEl && dropSnapshot.targetEl.parentNode) {
              const targetEl = dropSnapshot.targetEl;
              if (dropSnapshot.position === 'before') {
                targetEl.before(imgBlock);
              } else if (dropSnapshot.position === 'after') {
                targetEl.after(imgBlock);
              } else if (dropSnapshot.position === 'inside') {
                targetEl.appendChild(imgBlock);
              } else if (dropSnapshot.position === 'left' || dropSnapshot.position === 'right') {
                insertSideBySide(targetEl, imgBlock, dropSnapshot.position);
              } else {
                targetEl.after(imgBlock);
              }
            } else if (editableRef.current) {
              editableRef.current.appendChild(imgBlock);
            }

            setSelectedImageEl(img);
            setActiveBlockEl(imgBlock);
            setActiveBlockType('image');
            syncDomContent();
          })();
          setDropTargetInfo(null);
          setDraggedComponent(null);
          return;
        }
      }
      setDropTargetInfo(null);
      setDraggedComponent(null);
      return;
    }

    if (compType === 'COLUMNS') {
      pendingColumnDropRef.current = dropTargetInfo ? { ...dropTargetInfo } : null;
      setColumnsModalMode('insert');
      setColumnCount(2);
      setColumnGap(20);
      setColumnRatio('50-50');
      setColumnsModalOpen(true);
      setDropTargetInfo(null);
      setDraggedComponent(null);
      return;
    }

    if (compType === 'LINE_ITEMS') {
      pendingLineItemDropRef.current = dropTargetInfo ? { ...dropTargetInfo } : null;
      editingLineItemTableElRef.current = null;
      setLineItemsModalOpen(true);
      setDropTargetInfo(null);
      setDraggedComponent(null);
      return;
    }

    if (compType === 'BACKGROUND') {
      handleSelectBgTargetScope('document');
      setBackgroundModalOpen(true);
      setDropTargetInfo(null);
      setDraggedComponent(null);
      return;
    }

    if (compType === 'BUTTON') {
      // Intercept BUTTON drop: capture drop location and prompt properties modal before placement!
      pendingButtonDropRef.current = dropTargetInfo ? { ...dropTargetInfo } : null;
      setButtonModalMode('insert');
      setActiveButtonEl(null);
      setButtonLabel('Pay Invoice / View Online →');
      setButtonUrl('https://example.com');
      setButtonBgColor('#2563eb');
      setButtonTextColor('#ffffff');
      setButtonRadius('rounded');
      setButtonSize('medium');
      setButtonFullWidth(false);
      setButtonVariant('solid');
      setButtonAlign('center');
      setButtonOpenNewTab(true);
      setButtonModalOpen(true);
      setDropTargetInfo(null);
      setDraggedComponent(null);
      return;
    }

    const snippet = getSnippetForComponent(compType);
    if (!snippet) {
      setDropTargetInfo(null);
      setDraggedComponent(null);
      return;
    }

    const wrapper = document.createElement('div');
    wrapper.innerHTML = snippet.trim();
    const newElement = (wrapper.firstElementChild as HTMLElement) || wrapper;

    if (compType === 'IMAGE') {
      newElement.style.width = '90px';
      newElement.style.height = '90px';
      newElement.style.minWidth = '90px';
      newElement.style.minHeight = '90px';
      newElement.style.maxWidth = '90px';
      newElement.style.maxHeight = '90px';
      newElement.style.aspectRatio = '1 / 1';
    }

    if (compType === 'TEXT') {
      newElement.style.width = '100%';
      newElement.style.maxWidth = '100%';
      newElement.style.boxSizing = 'border-box';
    }

    if (dropTargetInfo && dropTargetInfo.targetEl && dropTargetInfo.targetEl.parentNode) {
      let target = dropTargetInfo.targetEl;
      const targetCell = (target.tagName === 'TD' || target.tagName === 'TH')
        ? (target as HTMLTableCellElement)
        : (target.closest('td, th') as HTMLTableCellElement | null);

      if (targetCell && editableRef.current?.contains(targetCell)) {
        const table = targetCell.closest('table');
        if (table) {
          table.style.tableLayout = 'fixed';
          table.style.width = table.style.width || '100%';
        }

        const isTableOrGrid = compType === 'TABLE' ||
          compType === 'LINE_ITEMS' ||
          compType === 'COLUMNS' ||
          newElement.tagName === 'TABLE' ||
          !!newElement.querySelector('table');

        if (isTableOrGrid) {
          // NEVER nest tables or multi-column layouts inside a table cell! Insert as an independent sibling after outer table
          if (table && table.parentNode) {
            table.after(newElement);
            syncDomContent();
            setDropTargetInfo(null);
            setDraggedComponent(null);
            showEditorToast('Table placed after existing table', true);
            return;
          }
        }

        if (!hasCellNonPlaceholderContent(targetCell) && !targetCell.querySelector('[data-block="image-placeholder"], [data-image-uploader="true"]')) {
          targetCell.innerHTML = '';
        }

        // Remove only empty column placeholders if dropping real content into the cell
        const emptyColPlaceholder = targetCell.querySelector('[data-column-placeholder="true"]');
        if (emptyColPlaceholder) {
          emptyColPlaceholder.remove();
        }

        if (compType === 'IMAGE') {
          newElement.style.width = '100%';
          newElement.style.maxWidth = '100%';
          newElement.style.height = 'auto';
          newElement.style.maxHeight = '100%';
          newElement.style.margin = '0 auto';
          newElement.style.display = 'block';
          newElement.style.boxSizing = 'border-box';
        } else {
          newElement.style.width = '100%';
          newElement.style.maxWidth = '100%';
          newElement.style.boxSizing = 'border-box';
        }

        targetCell.appendChild(newElement);
        if (editableRef.current) {
          separateEmbeddedTables(editableRef.current);
        }
        syncDomContent();
        setActiveBlockEl(newElement);
        setActiveBlockType(newElement.getAttribute('data-block') || compType.toLowerCase());
        updateElementSelectionAttrs(null, null, newElement);
        const freshRect = getRelativeRect(newElement);
        setBlockOverlayRect(freshRect);
        setDropTargetInfo(null);
        setDraggedComponent(null);
        showEditorToast(`Placed ${compType.toLowerCase()} inside table cell!`, true);
        return;
      }

      // Check if dropped inside a column of a multi-column flex row or onto a column placeholder
      const targetCol = target.getAttribute('data-column-placeholder') === 'true'
        ? (target.closest('[data-col="true"]') as HTMLElement | null || target.parentElement)
        : (target.hasAttribute('data-col') ? target : (target.closest('[data-col="true"]') as HTMLElement | null));

      if (targetCol && editableRef.current?.contains(targetCol)) {
        newElement.style.width = '100%';
        newElement.style.maxWidth = '100%';
        newElement.style.boxSizing = 'border-box';

        if (compType === 'IMAGE') {
          newElement.style.height = 'auto';
          newElement.style.maxHeight = '100%';
          newElement.style.margin = '0 auto';
          newElement.style.display = 'block';
        }

        const colPlaceholder = targetCol.querySelector('[data-column-placeholder="true"]') ||
          (target.getAttribute('data-column-placeholder') === 'true' ? target : null);

        if (colPlaceholder) {
          colPlaceholder.replaceWith(newElement);
        } else if (dropTargetInfo.position === 'inside' || target === targetCol) {
          targetCol.appendChild(newElement);
        } else if (targetCol.contains(target) && target !== targetCol) {
          if (dropTargetInfo.position === 'before') {
            target.before(newElement);
          } else {
            target.after(newElement);
          }
        } else {
          targetCol.appendChild(newElement);
        }

        syncDomContent();
        setActiveBlockEl(newElement);
        setActiveBlockType(newElement.getAttribute('data-block') || compType.toLowerCase());
        updateElementSelectionAttrs(null, null, newElement);
        const freshRect = getRelativeRect(newElement);
        setBlockOverlayRect(freshRect);
        setDropTargetInfo(null);
        setDraggedComponent(null);
        showEditorToast(`Placed ${compType.toLowerCase()} inside column!`, true);
        return;
      }

      if (['TR', 'TBODY', 'THEAD'].includes(target.tagName)) {
        target = target.closest('table') || target;
      }

      // If dropping vertically (before/after), escape out of any column containers so the new component
      // inserts as a top-level 100% full-width block after/before the whole columns row, rather than being trapped in 50% width!
      if (dropTargetInfo.position === 'before' || dropTargetInfo.position === 'after') {
        const rowContainer = target.closest('[data-block="columns"], [data-layout="row"]') as HTMLElement | null;
        if (rowContainer && editableRef.current?.contains(rowContainer)) {
          if (
            target === rowContainer ||
            target.hasAttribute('data-col') ||
            target.parentElement === rowContainer ||
            target.parentElement?.hasAttribute('data-col')
          ) {
            target = rowContainer;
          }
        }
      }

      // Normalize target to the top-level block child of editable canvas
      while (
        target.parentElement &&
        target.parentElement !== editableRef.current &&
        !target.parentElement.hasAttribute('data-canvas-root') &&
        !(
          (dropTargetInfo.position === 'left' || dropTargetInfo.position === 'right') &&
          (target.getAttribute('data-block') === 'columns' || target.hasAttribute('data-col'))
        )
      ) {
        target = target.parentElement;
      }

      // If the target element is an empty paragraph or empty block, replace it directly spanning the entire row at 100% width
      const isTargetEmpty =
        (!target.textContent || !target.textContent.trim()) &&
        !target.querySelector('img, table, svg, button, input, iframe, a');

      // Guarantee 100% full-width on root drops
      if (dropTargetInfo.position !== 'left' && dropTargetInfo.position !== 'right') {
        newElement.style.width = '100%';
        newElement.style.maxWidth = '100%';
        newElement.style.boxSizing = 'border-box';
      }

      if (isTargetEmpty) {
        target.replaceWith(newElement);
      } else if (dropTargetInfo.position === 'before') {
        target.before(newElement);
      } else if (dropTargetInfo.position === 'after') {
        target.after(newElement);
      } else if (dropTargetInfo.position === 'left' || dropTargetInfo.position === 'right') {
        insertSideBySide(target, newElement, dropTargetInfo.position);
      }

      setActiveBlockEl(newElement);
      setActiveBlockType(newElement.getAttribute('data-block') || 'text');
      updateElementSelectionAttrs(null, null, newElement);
      const freshRect = getRelativeRect(newElement);
      setBlockOverlayRect(freshRect);
    } else if (editableRef.current) {
      // Find effective container
      let container: HTMLElement = editableRef.current;
      while (container.children.length === 1) {
        const firstChild = container.firstElementChild as HTMLElement | null;
        if (!firstChild || firstChild.children.length === 0) break;
        if (['TABLE', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HR', 'IMG'].includes(firstChild.tagName)) break;
        container = firstChild;
      }
      newElement.style.width = '100%';
      newElement.style.maxWidth = '100%';
      newElement.style.boxSizing = 'border-box';
      container.appendChild(newElement);

      setActiveBlockEl(newElement);
      setActiveBlockType(newElement.getAttribute('data-block') || 'text');
      updateElementSelectionAttrs(null, null, newElement);
      const freshRect = getRelativeRect(newElement);
      setBlockOverlayRect(freshRect);
    }

    if (editableRef.current) {
      separateEmbeddedTables(editableRef.current);
    }
    syncDomContent();
    setDropTargetInfo(null);
    setDraggedComponent(null);
  };

  const triggerHashMention = () => {
    setInlineMention({
      active: true,
      x: 240,
      y: 200,
      query: '',
      selectedModule: 'company',
      selectedIndex: 0,
      hashNode: null,
      hashOffset: 0,
      caretOffset: 0,
    });
  };

  // 2. Customized Image Inserter & Properties Engine
  const openImageModalForInsert = (placeholder?: HTMLElement | null) => {
    if (placeholder !== undefined) {
      activePlaceholderRef.current = placeholder;
    } else if (!activePlaceholderRef.current && activeBlockEl && editableRef.current?.contains(activeBlockEl)) {
      const resolved = resolveImagePlaceholderTarget(activeBlockEl);
      if (resolved) activePlaceholderRef.current = resolved;
    }
    setImageModalMode('insert');
    setImageSourceMode('upload');
    editingImageElRef.current = null;
    setImageUrl('');
    setOriginalImageUrl('');
    setOriginalNaturalDims(null);
    setImageAlt('Document Image');
    setImagePlacementMode('standard');
    if (activeTableCellRef.current) {
      setImageWidthVal(100);
      setImageWidthUnit('%');
      setImageWidth('100%');
    } else {
      setImageWidthVal(240);
      setImageWidthUnit('px');
      setImageWidth('240px');
    }
    setImageCustomWidth('');
    setImageHeightVal('auto');
    setImageHeight('auto');
    setImageLockAspectRatio(true);
    setImageAlignment('center');
    setImageRadius('none');
    setImageBorderSize('none');
    setImageBorderColor('#cbd5e1');
    setImageBorderStyle('solid');
    setImageOpacity(100);
    setImageCrop('original');
    setIsCroppingManual(false);
    setCropBox({ x: 0, y: 0, width: 100, height: 100 });
    setImageModalOpen(true);
  };

  const openImageSettingsForElement = (img: HTMLImageElement | null) => {
    if (!img) return;
    editingImageElRef.current = img;
    setImageModalMode('edit');
    setImageSourceMode('upload');
    setImageUrl(img.src || '');
    setOriginalImageUrl(img.src || '');
    setImageAlt(img.alt || 'Document Image');

    const parentBlock = (img.closest('[data-block="image"]') as HTMLElement) || img.parentElement;
    const insideAnyColumn = !!findEnclosingColumnContainer(img, editableRef.current);
    const isFull = !insideAnyColumn && img.style.width === '100%' && (!parentBlock || parentBlock.style.width === '100%' || parentBlock.offsetWidth > 450);
    setImagePlacementMode(isFull ? 'full' : 'standard');

    const rawW = img.style.width || (parentBlock ? parentBlock.style.width : '240px');
    if (rawW.includes('%')) {
      setImageWidthUnit('%');
      setImageWidthVal(parseInt(rawW, 10) || 100);
    } else {
      setImageWidthUnit('px');
      setImageWidthVal(parseInt(rawW, 10) || 240);
    }
    setImageWidth(rawW);

    const rawH = img.style.height || (parentBlock ? parentBlock.style.height : 'auto');
    if (rawH === 'auto' || !rawH) {
      setImageHeightVal('auto');
      setImageHeight('auto');
    } else {
      setImageHeightVal(parseInt(rawH, 10) || 180);
      setImageHeight(rawH);
    }

    let align = (parentBlock?.style.textAlign as any) || '';
    if (!align || !['left', 'center', 'right'].includes(align)) {
      if ((img.style.marginLeft === 'auto' && img.style.marginRight === 'auto') || img.style.alignSelf === 'center' || parentBlock?.style.alignSelf === 'center') {
        align = 'center';
      } else if (img.style.marginRight === '0px' || img.style.marginRight === '0' || img.style.alignSelf === 'flex-end' || parentBlock?.style.alignSelf === 'flex-end') {
        align = 'right';
      } else if (img.style.marginLeft === '0px' || img.style.marginLeft === '0' || img.style.alignSelf === 'flex-start') {
        align = 'left';
      }
    }
    setImageAlignment(['left', 'center', 'right'].includes(align) ? align : 'center');

    const vAlign = img.style.verticalAlign || (parentBlock?.style.verticalAlign as any) || 'top';
    setImageVerticalAlignment(['top', 'middle', 'bottom'].includes(vAlign) ? (vAlign as any) : 'top');

    const op = parseFloat(img.style.opacity);
    setImageOpacity(!isNaN(op) ? Math.round(op * 100) : 100);

    const border = img.style.border || parentBlock?.style.border || '';
    if (border && border !== 'none') {
      const matchW = border.match(/(\d+)px/);
      setImageBorderSize(matchW ? (`${matchW[1]}px` as any) : '1px');
      const matchColor = border.match(/(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))/);
      if (matchColor) setImageBorderColor(matchColor[1]);
      if (border.includes('dashed')) setImageBorderStyle('dashed');
      else if (border.includes('dotted')) setImageBorderStyle('dotted');
      else setImageBorderStyle('solid');
    } else {
      setImageBorderSize('none');
    }

    const ar = img.style.aspectRatio;
    const br = img.style.borderRadius;
    if (br === '9999px' || br === '50%') {
      setImageCrop('circle');
      setImageRadius('circle');
    } else if (br === '14px') {
      setImageRadius('card');
      setImageCrop(ar === '1 / 1' || ar === '1' ? 'square' : ar === '4 / 3' ? '4:3' : ar === '16 / 9' ? '16:9' : 'original');
    } else if (br === '6px' || br === '8px' || br === '10px') {
      setImageRadius('rounded');
      setImageCrop(ar === '1 / 1' || ar === '1' ? 'square' : ar === '4 / 3' ? '4:3' : ar === '16 / 9' ? '16:9' : 'original');
    } else {
      setImageRadius('none');
      if (ar === '1 / 1' || ar === '1') {
        setImageCrop('square');
      } else if (ar === '4 / 3') {
        setImageCrop('4:3');
      } else if (ar === '16 / 9') {
        setImageCrop('16:9');
      } else {
        setImageCrop('original');
      }
    }

    setIsCroppingManual(false);
    setCropBox({ x: 0, y: 0, width: 100, height: 100 });
    setImageModalOpen(true);
  };

  // Interactive manual crop handlers & pointers
  const handleCropPointerDown = (
    e: React.PointerEvent,
    mode: 'move' | 'nw' | 'ne' | 'se' | 'sw' | 'n' | 's' | 'e' | 'w'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!cropWrapperRef.current) return;
    const wrapperRect = cropWrapperRef.current.getBoundingClientRect();
    if (wrapperRect.width <= 0 || wrapperRect.height <= 0) return;

    cropDragModeRef.current = mode;
    cropDragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startBox: { ...cropBox },
      wrapperRect,
    };

    const handlePointerMove = (moveEvt: PointerEvent) => {
      if (!cropDragModeRef.current || !cropDragStartRef.current) return;
      const { clientX: startX, clientY: startY, startBox, wrapperRect: rect } = cropDragStartRef.current;
      const deltaXPercent = ((moveEvt.clientX - startX) / rect.width) * 100;
      const deltaYPercent = ((moveEvt.clientY - startY) / rect.height) * 100;

      const dragMode = cropDragModeRef.current;
      if (dragMode === 'move') {
        let newX = startBox.x + deltaXPercent;
        let newY = startBox.y + deltaYPercent;
        newX = Math.max(0, Math.min(100 - startBox.width, newX));
        newY = Math.max(0, Math.min(100 - startBox.height, newY));
        setCropBox({
          ...startBox,
          x: Math.round(newX * 10) / 10,
          y: Math.round(newY * 10) / 10,
        });
      } else {
        let { x, y, width, height } = startBox;
        if (dragMode.includes('w')) {
          const potentialX = Math.max(0, Math.min(startBox.x + startBox.width - 5, startBox.x + deltaXPercent));
          width = startBox.x + startBox.width - potentialX;
          x = potentialX;
        }
        if (dragMode.includes('e')) {
          width = Math.max(5, Math.min(100 - startBox.x, startBox.width + deltaXPercent));
        }
        if (dragMode.includes('n')) {
          const potentialY = Math.max(0, Math.min(startBox.y + startBox.height - 5, startBox.y + deltaYPercent));
          height = startBox.y + startBox.height - potentialY;
          y = potentialY;
        }
        if (dragMode.includes('s')) {
          height = Math.max(5, Math.min(100 - startBox.y, startBox.height + deltaYPercent));
        }

        setCropBox({
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          width: Math.round(width * 10) / 10,
          height: Math.round(height * 10) / 10,
        });
      }
    };

    const handlePointerUp = () => {
      cropDragModeRef.current = null;
      cropDragStartRef.current = null;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const setCropBoxToRatio = (ratioW: number, ratioH: number) => {
    const natW = imageNaturalDims?.width || cropImageRef.current?.naturalWidth || 100;
    const natH = imageNaturalDims?.height || cropImageRef.current?.naturalHeight || 100;
    const imgRatio = natW / natH;
    const targetRatio = ratioW / ratioH;

    let boxW = 100;
    let boxH = 100;
    let boxX = 0;
    let boxY = 0;

    if (imgRatio > targetRatio) {
      boxH = 100;
      boxW = Math.round(((targetRatio / imgRatio) * 100) * 10) / 10;
      boxX = Math.round(((100 - boxW) / 2) * 10) / 10;
      boxY = 0;
    } else {
      boxW = 100;
      boxH = Math.round(((imgRatio / targetRatio) * 100) * 10) / 10;
      boxX = 0;
      boxY = Math.round(((100 - boxH) / 2) * 10) / 10;
    }

    setCropBox({ x: boxX, y: boxY, width: boxW, height: boxH });
  };

  const applyCropToCanvas = () => {
    const sourceUrl = originalImageUrl || imageUrl;
    if (!sourceUrl) {
      showEditorToast('No image source to crop');
      return;
    }

    const performCanvasCrop = async (imgObj: HTMLImageElement) => {
      try {
        const natW = imgObj.naturalWidth || imgObj.width;
        const natH = imgObj.naturalHeight || imgObj.height;
        if (!natW || !natH) {
          showEditorToast('Unable to determine image dimensions for cropping');
          return;
        }

        const pixelX = Math.max(0, Math.min(natW - 1, Math.round((cropBox.x / 100) * natW)));
        const pixelY = Math.max(0, Math.min(natH - 1, Math.round((cropBox.y / 100) * natH)));
        const pixelW = Math.max(1, Math.min(natW - pixelX, Math.round((cropBox.width / 100) * natW)));
        const pixelH = Math.max(1, Math.min(natH - pixelY, Math.round((cropBox.height / 100) * natH)));

        const canvas = document.createElement('canvas');
        canvas.width = pixelW;
        canvas.height = pixelH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          showEditorToast('Canvas context not available');
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(imgObj, pixelX, pixelY, pixelW, pixelH, 0, 0, pixelW, pixelH);

        const hasAlpha = canvasHasTransparency(ctx, pixelW, pixelH);
        const rawCropped = canvas.toDataURL(hasAlpha ? 'image/png' : 'image/jpeg', 0.82);
        const croppedDataUrl = await compressDataUrl(rawCropped, 600, 0.78);
        setImageUrl(croppedDataUrl);
        setImageNaturalDims({ width: pixelW, height: pixelH });

        let newH = pixelH;
        if (imageLockAspectRatio) {
          const w = imageWidthVal || 240;
          newH = Math.round(w * (pixelH / pixelW));
          setImageHeightVal(newH);
          setImageHeight(`${newH}px`);
        }

        if (imageModalMode === 'edit' && editingImageElRef.current) {
          const liveImg = editingImageElRef.current;
          liveImg.src = croppedDataUrl;
          if (imagePlacementMode === 'full') {
            liveImg.style.width = '100%';
            liveImg.style.height = 'auto';
          } else if (imageLockAspectRatio) {
            liveImg.style.height = `${newH}px`;
          }
          liveImg.style.objectFit = 'contain';
          liveImg.style.aspectRatio = 'auto';
          setImageOverlayRect(getRelativeRect(liveImg));
          syncDomContent();
        }

        setIsCroppingManual(false);
        setCropBox({ x: 0, y: 0, width: 100, height: 100 });
        showEditorToast(`Cropped to ${pixelW} × ${pixelH} px!`, true);
      } catch (err: any) {
        console.error('Crop error:', err);
        showEditorToast('Could not crop image: ' + (err?.message || 'Security limitation'));
      }
    };

    if (cropImageRef.current && cropImageRef.current.complete && cropImageRef.current.naturalWidth > 0) {
      try {
        performCanvasCrop(cropImageRef.current);
        return;
      } catch (err) {
        // Fall back to offscreen Image
      }
    }

    const img = new Image();
    if (sourceUrl.startsWith('http://') || sourceUrl.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => performCanvasCrop(img);
    img.onerror = () => {
      if (img.crossOrigin) {
        const fallback = new Image();
        fallback.onload = () => performCanvasCrop(fallback);
        fallback.onerror = () => showEditorToast('Failed to load image for cropping');
        fallback.src = sourceUrl;
      } else {
        showEditorToast('Failed to load image for cropping');
      }
    };
    img.src = sourceUrl;
  };

  const resetToOriginalImage = () => {
    if (originalImageUrl) {
      setImageUrl(originalImageUrl);
      if (imageModalMode === 'edit' && editingImageElRef.current) {
        editingImageElRef.current.src = originalImageUrl;
        if (originalNaturalDims) {
          if (imageLockAspectRatio && imagePlacementMode !== 'full') {
            const w = imageWidthVal || 240;
            const newH = Math.round(w * (originalNaturalDims.height / originalNaturalDims.width));
            editingImageElRef.current.style.height = `${newH}px`;
          }
        }
        editingImageElRef.current.style.aspectRatio = 'auto';
        editingImageElRef.current.style.objectFit = 'contain';
        setImageOverlayRect(getRelativeRect(editingImageElRef.current));
        syncDomContent();
      }
    }
    if (originalNaturalDims) {
      setImageNaturalDims(originalNaturalDims);
      if (imageLockAspectRatio) {
        const w = imageWidthVal || 240;
        const newH = Math.round(w * (originalNaturalDims.height / originalNaturalDims.width));
        setImageHeightVal(newH);
        setImageHeight(`${newH}px`);
      }
    }
    setImageCrop('original');
    setImageRadius('none');
    setIsCroppingManual(false);
    setCropBox({ x: 0, y: 0, width: 100, height: 100 });
    showEditorToast('Restored original uncropped image', true);
  };

  const handleSaveImageModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) {
      showEditorToast('Please choose or upload an image first');
      return;
    }

    let finalSrc = normalizeImageSource(imageUrl.trim());
    if (finalSrc.startsWith('data:image/') && !finalSrc.startsWith('data:image/svg+xml')) {
      if (finalSrc.length > 30000) {
        finalSrc = await compressDataUrl(finalSrc, 600, 0.75);
      }
      // Upload to server asset store so template HTML stays compact
      const uploaded = await uploadTemplateImageAsset(finalSrc, 'image.jpg');
      if (uploaded?.url) finalSrc = uploaded.url;
    }

    const isFull = imagePlacementMode === 'full';
    const finalWidth = isFull ? '100%' : (imageWidthUnit === '%' ? `${imageWidthVal}%` : `${imageWidthVal}px`);
    let finalHeight = isFull ? 'auto' : (imageHeightVal === 'auto' ? 'auto' : `${imageHeightVal}px`);

    if (!isFull) {
      if (imageCrop === 'square' || imageCrop === 'circle') {
        finalHeight = `${imageWidthVal}px`;
      } else if (imageCrop === '4:3') {
        finalHeight = `${Math.round((imageWidthVal || 240) * (3 / 4))}px`;
      } else if (imageCrop === '16:9') {
        finalHeight = `${Math.round((imageWidthVal || 240) * (9 / 16))}px`;
      }
    }

    let radiusCss = '0px';
    if (imageCrop === 'circle' || imageRadius === 'circle') {
      radiusCss = '9999px';
    } else if (imageRadius === 'card') {
      radiusCss = '14px';
    } else if (imageRadius === 'rounded') {
      radiusCss = '6px';
    } else {
      radiusCss = '0px';
    }

    if (imageCrop === 'original' && imageRadius !== 'card' && imageRadius !== 'rounded') {
      radiusCss = '0px';
    }

    let borderCss = 'none';
    if (imageBorderSize !== 'none') {
      borderCss = `${imageBorderSize} ${imageBorderStyle} ${imageBorderColor}`;
    }

    let aspectRatioCss = 'auto';
    let objectFitCss = 'contain';
    if (imageCrop === 'square') {
      aspectRatioCss = '1 / 1';
      objectFitCss = 'cover';
    } else if (imageCrop === '4:3') {
      aspectRatioCss = '4 / 3';
      objectFitCss = 'cover';
    } else if (imageCrop === '16:9') {
      aspectRatioCss = '16 / 9';
      objectFitCss = 'cover';
    } else if (imageCrop === 'circle') {
      aspectRatioCss = '1 / 1';
      objectFitCss = 'cover';
      radiusCss = '9999px';
    } else {
      aspectRatioCss = 'auto';
      objectFitCss = 'contain';
    }

    const opacityVal = (imageOpacity / 100).toFixed(2);

    // MODE 1: In-place edit of existing image
    if (imageModalMode === 'edit' && editingImageElRef.current) {
      const img = editingImageElRef.current;
      const isInsideTableCell = !!img.closest('td, th');
      if (isInsideTableCell) {
        const table = img.closest('table');
        if (table) {
          table.style.tableLayout = 'fixed';
          table.style.width = table.style.width || '100%';
        }
        img.src = finalSrc;
        img.alt = imageAlt || 'Table Cell Image';
        img.style.cssText = `max-width: 100%; max-height: 100%; width: auto; height: auto; border-radius: ${radiusCss}; border: ${borderCss}; opacity: ${opacityVal}; aspect-ratio: ${aspectRatioCss}; object-fit: contain; display: block; margin: 0 auto; box-sizing: border-box; cursor: pointer;`;
        setImageOverlayRect(getRelativeRect(img));
        syncDomContent();
        setImageModalOpen(false);
        showEditorToast('Image updated to fit column size!', true);
        return;
      }

      const insideCol =
        (img.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"], .grid-col, td, th') as HTMLElement | null) ||
        findEnclosingColumnContainer(img, editableRef.current);

      if (isFull) {
        if (insideCol) {
          // Inside a column: expand image to 100% of the column width! Never extract or delete the column!
          img.src = finalSrc;
          img.alt = imageAlt || 'Document Image';
          img.style.width = '100%';
          img.style.maxWidth = '100%';
          img.style.height = 'auto';
          img.style.borderRadius = radiusCss;
          img.style.border = borderCss;
          img.style.opacity = opacityVal;
          img.style.aspectRatio = aspectRatioCss;
          img.style.objectFit = objectFitCss;

          setImageOverlayRect(getRelativeRect(img));
          handleSetVerticalAlign(imageVerticalAlignment);
          syncDomContent();
          setImageModalOpen(false);
          showEditorToast('Image set to 100% of column width', true);
          return;
        }

        const standaloneBlock = extractToStandaloneFullRow(img);
        img.src = finalSrc;
        img.alt = imageAlt || 'Document Image';
        img.style.borderRadius = radiusCss;
        img.style.border = borderCss;
        img.style.opacity = opacityVal;
        img.style.aspectRatio = aspectRatioCss;
        img.style.objectFit = objectFitCss;

        setImageOverlayRect(getRelativeRect(img));
        setBlockOverlayRect(getRelativeRect(standaloneBlock));
        setActiveBlockEl(standaloneBlock);
        syncDomContent();
        setImageModalOpen(false);
        showEditorToast('Image set to Full Row within document', true);
        return;
      }

      const parentBlock = (img.closest('[data-block="image"]') as HTMLElement) || (insideCol ? null : img.parentElement);
      const flexVal = imageAlignment === 'center' ? 'center' : imageAlignment === 'right' ? 'flex-end' : 'flex-start';
      const parentCol = (img.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null);
      if (parentCol) parentCol.style.alignItems = flexVal;

      img.src = finalSrc;
      img.alt = imageAlt || 'Document Image';
      img.style.width = finalWidth;
      img.style.maxWidth = '100%';
      img.style.height = finalHeight;
      img.style.borderRadius = radiusCss;
      img.style.border = borderCss;
      img.style.opacity = opacityVal;
      img.style.aspectRatio = aspectRatioCss;
      img.style.objectFit = objectFitCss;
      img.style.display = 'block';
      img.style.alignSelf = flexVal;
      if (imageAlignment === 'center') {
        img.style.marginLeft = 'auto';
        img.style.marginRight = 'auto';
      } else if (imageAlignment === 'right') {
        img.style.marginLeft = 'auto';
        img.style.marginRight = '0';
      } else {
        img.style.marginLeft = '0';
        img.style.marginRight = 'auto';
      }

      if (parentBlock && parentBlock !== img) {
        parentBlock.style.textAlign = imageAlignment;
        parentBlock.style.width = '100%';
        parentBlock.style.display = 'block';
        parentBlock.style.maxWidth = '100%';
        parentBlock.style.alignSelf = flexVal;
        if (imageAlignment === 'center') {
          parentBlock.style.marginLeft = 'auto';
          parentBlock.style.marginRight = 'auto';
        } else if (imageAlignment === 'right') {
          parentBlock.style.marginLeft = 'auto';
          parentBlock.style.marginRight = '0';
        } else {
          parentBlock.style.marginLeft = '0';
          parentBlock.style.marginRight = 'auto';
        }
      }

      setImageOverlayRect(getRelativeRect(img));
      handleSetVerticalAlign(imageVerticalAlignment);
      syncDomContent();
      setImageModalOpen(false);
      showEditorToast('Image updated!', true);
      return;
    }

    // MODE 2: Replace active image placeholder (from drop or insert with plus icon)
    const fallbackPlaceholder =
      activeBlockEl && editableRef.current?.contains(activeBlockEl)
        ? resolveImagePlaceholderTarget(activeBlockEl)
        : null;
    const targetPlaceholder = activePlaceholderRef.current || fallbackPlaceholder;
    if (targetPlaceholder && targetPlaceholder.parentNode && editableRef.current?.contains(targetPlaceholder)) {
      const cell = targetPlaceholder.closest('td, th') as HTMLTableCellElement | null;
      const isInsideImageText = !!targetPlaceholder.closest('[data-block="image-text"]');
      const keepExistingCellContent = !!cell && (hasCellNonPlaceholderContent(cell) || isInsideImageText);

      if (cell && !keepExistingCellContent) {
        const table = cell.closest('table');
        if (table) {
          table.style.tableLayout = 'fixed';
          table.style.width = table.style.width || '100%';
        }

        const img = document.createElement('img');
        img.src = finalSrc;
        img.alt = imageAlt || 'Table Cell Image';
        img.style.cssText = `max-width: 100%; max-height: 100%; width: auto; height: auto; border-radius: ${radiusCss}; border: ${borderCss}; opacity: ${opacityVal}; aspect-ratio: ${aspectRatioCss}; object-fit: contain; display: block; margin: 0 auto; box-sizing: border-box; cursor: pointer;`;

        cell.innerHTML = '';
        cell.appendChild(img);

        activePlaceholderRef.current = null;
        activeTableCellRef.current = null;
        setImageModalOpen(false);
        setImageUrl('');
        syncDomContent();
        setSelectedImageEl(img);
        setTimeout(() => {
          setImageOverlayRect(getRelativeRect(img));
        }, 100);
        showEditorToast('Image inserted to fit column size!', true);
        return;
      }

      // Outside empty table cells (or inside cells/image-text blocks with sibling content):
      // replace ONLY the placeholder slot while preserving all surrounding text & layout.
      const imgBlock = document.createElement('div');
      imgBlock.setAttribute('data-block', 'image');
      imgBlock.setAttribute('contenteditable', 'false');
      const flexVal = imageAlignment === 'center' ? 'center' : imageAlignment === 'right' ? 'flex-end' : 'flex-start';
      imgBlock.style.textAlign = isInsideImageText ? 'left' : imageAlignment;
      imgBlock.style.margin = (isInsideImageText || cell) ? '0' : (isFull ? '14px 0' : '10px 0');
      imgBlock.style.width = '100%';
      imgBlock.style.maxWidth = '100%';
      imgBlock.style.minWidth = '0px';
      imgBlock.style.display = 'block';
      imgBlock.style.boxSizing = 'border-box';
      imgBlock.style.clear = isFull && !isInsideImageText && !cell ? 'both' : 'none';
      imgBlock.style.alignSelf = flexVal;

      const img = document.createElement('img');
      img.src = finalSrc;
      img.alt = imageAlt || 'Document Image';
      img.style.width = isInsideImageText ? '100%' : finalWidth;
      img.style.maxWidth = '100%';
      img.style.height = (isFull || isInsideImageText) ? 'auto' : finalHeight;
      img.style.borderRadius = radiusCss;
      img.style.border = borderCss;
      img.style.opacity = opacityVal;
      img.style.aspectRatio = aspectRatioCss;
      img.style.objectFit = objectFitCss;
      img.style.display = 'block';
      img.style.cursor = 'pointer';
      img.style.boxSizing = 'border-box';
      img.style.alignSelf = flexVal;
      if (!isInsideImageText && imageAlignment === 'center') {
        img.style.marginLeft = 'auto';
        img.style.marginRight = 'auto';
      } else if (!isInsideImageText && imageAlignment === 'right') {
        img.style.marginLeft = 'auto';
        img.style.marginRight = '0';
      } else {
        img.style.marginLeft = '0';
        img.style.marginRight = 'auto';
      }
      imgBlock.appendChild(img);

      const isInCol = !!targetPlaceholder.closest('[data-block="columns"], [data-block="image-text"], [data-col="true"]');
      const colParentBeforeReplace = isInCol
        ? (targetPlaceholder.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null)
        : null;
      if (colParentBeforeReplace) {
        if (!isInsideImageText) {
          colParentBeforeReplace.style.alignItems = flexVal;
        }
        imgBlock.style.margin = '0';
      }

      replaceImagePlaceholderNode(targetPlaceholder, imgBlock);

      activePlaceholderRef.current = null;
      activeTableCellRef.current = null;
      setImageModalOpen(false);
      setImageUrl('');
      syncDomContent();
      showEditorToast('Image inserted!', true);
      setTimeout(() => {
        setSelectedImageEl(img);
        setImageOverlayRect(getRelativeRect(img));
      }, 100);
      return;
    }

    // MODE 3: Insert into active table cell if focused
    if (activeTableCellRef.current && editableRef.current?.contains(activeTableCellRef.current)) {
      const cell = activeTableCellRef.current;
      const table = cell.closest('table');
      if (table) {
        table.style.tableLayout = 'fixed';
        table.style.width = table.style.width || '100%';
      }
      const img = document.createElement('img');
      img.src = finalSrc;
      img.alt = imageAlt || 'Table Cell Image';
      img.style.cssText = `max-width: 100%; max-height: 100%; width: auto; height: auto; border-radius: ${radiusCss}; border: ${borderCss}; opacity: ${opacityVal}; aspect-ratio: ${aspectRatioCss}; object-fit: contain; display: block; margin: 4px 0; box-sizing: border-box; cursor: pointer;`;

      if (!hasCellNonPlaceholderContent(cell)) {
        img.style.margin = '0 auto';
        cell.innerHTML = '';
        cell.appendChild(img);
      } else {
        const sel = window.getSelection();
        const activeRange =
          savedSelectionRef.current && cell.contains(savedSelectionRef.current.startContainer)
            ? savedSelectionRef.current.cloneRange()
            : sel && sel.rangeCount > 0 && cell.contains(sel.anchorNode)
            ? sel.getRangeAt(0).cloneRange()
            : null;
        if (activeRange) {
          const safeRange = normalizeRangeToPreserveImages(activeRange);
          safeRange.collapse(true);
          safeRange.insertNode(img);
        } else {
          cell.appendChild(img);
        }
      }
      syncDomContent();
      setImageModalOpen(false);
      setImageUrl('');
      showEditorToast('Image inserted alongside column content!', true);
      return;
    }

    // MODE 3: Insert new image block on canvas
    const imgBlock = document.createElement('div');
    imgBlock.setAttribute('data-block', 'image');
    imgBlock.setAttribute('contenteditable', 'false');
    const flexVal = imageAlignment === 'center' ? 'center' : imageAlignment === 'right' ? 'flex-end' : 'flex-start';
    imgBlock.style.textAlign = imageAlignment;
    imgBlock.style.margin = isFull ? '14px 0' : '10px 0';
    imgBlock.style.width = '100%';
    imgBlock.style.maxWidth = '100%';
    imgBlock.style.minWidth = '0px';
    imgBlock.style.display = 'block';
    imgBlock.style.boxSizing = 'border-box';
    imgBlock.style.clear = isFull ? 'both' : 'none';
    imgBlock.style.alignSelf = flexVal;

    const img = document.createElement('img');
    img.src = finalSrc;
    img.alt = imageAlt || 'Document Image';
    img.style.width = finalWidth;
    img.style.maxWidth = '100%';
    img.style.height = isFull ? 'auto' : finalHeight;
    img.style.borderRadius = radiusCss;
    img.style.border = borderCss;
    img.style.opacity = opacityVal;
    img.style.aspectRatio = aspectRatioCss;
    img.style.objectFit = objectFitCss;
    img.style.display = 'block';
    img.style.cursor = 'pointer';
    img.style.boxSizing = 'border-box';
    img.style.alignSelf = flexVal;
    if (imageAlignment === 'center') {
      img.style.marginLeft = 'auto';
      img.style.marginRight = 'auto';
    } else if (imageAlignment === 'right') {
      img.style.marginLeft = 'auto';
      img.style.marginRight = '0';
    } else {
      img.style.marginLeft = '0';
      img.style.marginRight = 'auto';
    }
    imgBlock.appendChild(img);

    const dropInfo = pendingImageDropRef.current;
    if (dropInfo && dropInfo.targetEl && dropInfo.targetEl.parentNode) {
      const targetEl = dropInfo.targetEl;
      if (
        targetEl.tagName === 'P' &&
        (targetEl.innerHTML === '<br>' || targetEl.textContent?.trim() === '')
      ) {
        targetEl.parentNode?.replaceChild(imgBlock, targetEl);
      } else if (isFull) {
        // Full-row image must always be on its own standalone row, never placed side-by-side
        if (dropInfo.position === 'before') {
          targetEl.before(imgBlock);
        } else {
          targetEl.after(imgBlock);
        }
      } else if (dropInfo.position === 'before') {
        targetEl.before(imgBlock);
      } else if (dropInfo.position === 'after') {
        targetEl.after(imgBlock);
      } else if (dropInfo.position === 'left' || dropInfo.position === 'right') {
        insertSideBySide(targetEl, imgBlock, dropInfo.position);
      } else {
        targetEl.after(imgBlock);
      }
    } else {
      insertHtmlAtCursor(imgBlock.outerHTML + '<p><br/></p>');
    }

    pendingImageDropRef.current = null;
    setImageModalOpen(false);
    syncDomContent();
    showEditorToast('Image inserted!', true);
    setTimeout(() => {
      setSelectedImageEl(img);
      setImageOverlayRect(getRelativeRect(img));
    }, 100);
  };

  // 3. Customized Hyperlink Inserter with Properties
  const handleInsertCustomLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) return;

    const textToDisplay = linkText.trim() || linkUrl.trim();
    const targetAttr = linkTargetBlank ? 'target="_blank" rel="noopener noreferrer"' : '';

    let styleCss = 'color: #2563eb; text-decoration: underline;';
    if (linkStyle === 'button') {
      styleCss = 'display: inline-block; background-color: #2563eb; color: #ffffff; padding: 6px 14px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 12px;';
    } else if (linkStyle === 'muted') {
      styleCss = 'color: #64748b; text-decoration: underline; font-size: 11px;';
    }

    const linkHtml = `<a href="${linkUrl.trim()}" ${targetAttr} style="${styleCss}">${textToDisplay}</a>&nbsp;`;
    insertHtmlAtCursor(linkHtml);
    setLinkModalOpen(false);
    setLinkUrl('');
    setLinkText('');
  };

  // Quick Pre-Designed Template Sections
  const handleInsertSection = (sectionType: string) => {
    let sectionHtml = '';
    if (sectionType === 'HEADER_MODERN') {
      sectionHtml = `
<div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px;">
  <div>
    <h2 style="margin: 0; font-size: 24px; color: #0f172a; font-weight: 700;">\${company.legal_name}</h2>
    <p style="margin: 4px 0 0; color: #475569; font-size: 13px;">\${company.address_line1}, \${company.city}, \${company.state_name} - \${company.postal_code}</p>
    <p style="margin: 2px 0 0; color: #475569; font-size: 13px;"><strong>GSTIN:</strong> \${company.gstin} | <strong>Phone:</strong> \${company.contact_phone}</p>
  </div>
  <div style="text-align: right;">
    <h1 style="margin: 0; color: #1e40af; font-size: 26px; font-weight: 800; letter-spacing: 1px;">TAX INVOICE</h1>
    <p style="margin: 4px 0 0; font-size: 13px; color: #334155;"><strong>Invoice #:</strong> \${document.document_number}</p>
    <p style="margin: 2px 0 0; font-size: 13px; color: #334155;"><strong>Date:</strong> \${document.issue_date}</p>
  </div>
</div>`;
    } else if (sectionType === 'BILLING_GRID') {
      sectionHtml = `
<div style="display: flex; justify-content: space-between; gap: 20px; margin-bottom: 24px; background: #f8fafc; padding: 14px 18px; border-radius: 6px; border: 1px solid #e2e8f0;">
  <div style="flex: 1;">
    <h4 style="margin: 0 0 6px; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Billed To (Customer):</h4>
    <p style="margin: 0; font-size: 14px; font-weight: 700; color: #0f172a;">\${customers.customer_name}</p>
    <p style="margin: 2px 0 0; font-size: 12px; color: #334155;">\${customers.address}</p>
    <p style="margin: 2px 0 0; font-size: 12px; color: #334155;"><strong>GSTIN:</strong> \${customers.gstin}</p>
  </div>
  <div style="flex: 1;">
    <h4 style="margin: 0 0 6px; color: #475569; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px;">Transport &amp; Supply Details:</h4>
    <p style="margin: 0; font-size: 12px; color: #334155;"><strong>Place of Supply:</strong> \${document.place_of_supply}</p>
    <p style="margin: 2px 0 0; font-size: 12px; color: #334155;"><strong>Due Date:</strong> \${document.due_date}</p>
  </div>
</div>`;
    } else if (sectionType === 'ITEMS_TABLE') {
      sectionHtml = getLineItemsSnippet();
    } else if (sectionType === 'TOTALS_BLOCK') {
      sectionHtml = `
<div data-block="totals" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; width: 100%; box-sizing: border-box; margin-bottom: 24px;">
  <div style="flex: 1 1 0%; min-width: 0; max-width: 48%; box-sizing: border-box; background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 6px; font-size: 11px;">
    <h4 style="margin: 0 0 6px; font-size: 12px; color: #0f172a; font-weight: 700;">Bank Details for Payment:</h4>
    <p style="margin: 2px 0;"><strong>Bank:</strong> \${company.bank_name}</p>
    <p style="margin: 2px 0;"><strong>Account No:</strong> \${company.bank_account_no}</p>
    <p style="margin: 2px 0;"><strong>IFSC Code:</strong> \${company.bank_ifsc}</p>
    <p style="margin: 2px 0;"><strong>Branch:</strong> \${company.bank_branch}</p>
    <p style="margin: 2px 0;"><strong>A/C Holder:</strong> \${company.bank_account_holder}</p>
  </div>
  <div style="flex: 0 0 48%; width: 48%; max-width: 48%; box-sizing: border-box; margin-left: auto;">
    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>Taxable Value:</span><span style="font-weight: 600; color: #1e293b;">₹\${document.subtotal}</span></div>
    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>CGST:</span><span>₹\${document.cgst_total}</span></div>
    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #f1f5f9; font-size: 12px; color: #475569;"><span>SGST:</span><span>₹\${document.sgst_total}</span></div>
    <div style="display: flex; justify-content: space-between; padding: 10px 0 4px; border-top: 1.5px solid #0f172a; margin-top: 6px; font-size: 15px; font-weight: 700; color: #0f172a;">
      <span>Grand Total:</span><span style="font-size: 16px;">₹\${document.grand_total}</span>
    </div>
    <div style="font-size: 11px; color: #64748b; margin-top: 8px; line-height: 1.4;"><span style="font-weight: 600; color: #475569;">Amount in words:</span> \${document.amount_in_words}</div>
  </div>
</div>`;
    } else if (sectionType === 'SIGNATURE_BLOCK') {
      sectionHtml = `
<div style="display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #cbd5e1; padding-top: 18px; margin-top: 24px;">
  <div style="width: 58%; font-size: 11px; color: #64748b; line-height: 1.5;">
    <p style="margin: 0 0 4px; font-weight: 600; color: #334155;">Declaration:</p>
    <p style="margin: 0;">We declare that this invoice shows the actual price of the goods/services described and that all particulars are true and correct.</p>
  </div>
  <div style="text-align: center; width: 34%;">
    <p style="margin: 0 0 6px; font-size: 11px; font-weight: 600; color: #0f172a;">For \${company.legal_name}</p>
    <div style="height: 60px; display: flex; align-items: center; justify-content: center;">
      <img src="\${signature.image_url}" alt="Authorized Signature" style="max-height: 52px;" />
    </div>
    <p style="margin: 4px 0 0; font-size: 12px; font-weight: 700; color: #0f172a;">\${signature.signer_name}</p>
    <p style="margin: 0; font-size: 11px; color: #64748b;">\${signature.designation}</p>
  </div>
</div>`;
    }

    if (sectionHtml) {
      insertHtmlAtCursor(sectionHtml);
      setBlockModalOpen(false);
    }
  };

  // Canvas Paper Width
  let canvasWidthPx = 794; // A4 @ 96 DPI
  let canvasMinHeightPx = 1123;
  let isThermalRoll = false;

  if (pageSize === 'A5') {
    canvasWidthPx = 559;
    canvasMinHeightPx = 794;
  } else if (pageSize === 'LETTER') {
    canvasWidthPx = 816;
    canvasMinHeightPx = 1056;
  } else if (pageSize === 'THERMAL_80MM') {
    canvasWidthPx = 302;
    canvasMinHeightPx = 500;
    isThermalRoll = true;
  } else if (pageSize === 'THERMAL_58MM') {
    canvasWidthPx = 220;
    canvasMinHeightPx = 420;
    isThermalRoll = true;
  }

  if (orientation === 'LANDSCAPE' && !isThermalRoll) {
    const temp = canvasWidthPx;
    canvasWidthPx = canvasMinHeightPx;
    canvasMinHeightPx = temp;
  }

  const editorLayout = computeEditorPaperLayout({
    basePaperWidthPx: canvasWidthPx,
    basePaperMinHeightPx: canvasMinHeightPx,
    orientation,
    isThermalRoll,
    canvasWidthMode,
    containerWidthPx: canvasContainerWidth,
    zoomPercent: zoomLevel,
    measuredPaperHeightPx: paperMeasuredHeight,
  });
  zoomScaleRef.current = editorLayout.zoomScale;
  paperWidthRef.current = editorLayout.paperWidthPx;

  const stepZoom = (dir: -1 | 1) => {
    setZoomLevel((prev) => {
      if (dir > 0) {
        const nextPreset = EDITOR_ZOOM_PRESETS.find((z) => z > prev);
        return nextPreset ?? Math.min(175, prev + 10);
      }
      const revPresets = [...EDITOR_ZOOM_PRESETS].reverse();
      const prevPreset = revPresets.find((z) => z < prev);
      return prevPreset ?? Math.max(75, prev - 10);
    });
  };

  return (
    <div
      className={`flex flex-col bg-muted/40 border border-border/80 rounded-xl overflow-hidden transition-all duration-200 ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none bg-background' : 'relative flex-1 min-h-0 min-w-0 h-full shadow-sm'
      }`}
    >
      {/* =========================================================================
          TOP HEADER BAR (Visual Template Designer)
      ========================================================================= */}
      {!hideTopBar && (templateName !== undefined || onCancel || onPdfPreview || onSave) && (
        <div className="shrink-0 bg-card text-foreground px-4 py-2 flex items-center justify-between gap-3 border-b border-border select-none shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <input
              type="text"
              value={templateName || ''}
              onChange={(e) => onNameChange?.(e.target.value)}
              placeholder="Enter a template name"
              className="bg-background border border-border text-foreground placeholder:text-muted-foreground px-3 py-1.5 rounded-lg text-xs font-semibold w-56 sm:w-72 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all cursor-text"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onPdfPreview && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onPdfPreview}
                className="h-8 px-3 text-xs font-semibold cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 mr-1" />
                <span>Preview</span>
              </Button>
            )}

            {onSave && (
              <button
                type="button"
                onClick={onSave}
                disabled={isSaving}
                className="btn-save h-8 px-4 text-xs font-semibold rounded-lg shadow-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <span>Save</span>
              </button>
            )}

            {onCancel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onCancel}
                className="h-8 px-3 text-xs font-medium cursor-pointer"
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          UNIFIED SINGLE TOOLBAR: Complete Rich Document Controls in One Rule Bar
      ========================================================================= */}
      <div data-editor-toolbar="true" className="shrink-0 bg-card border-b border-border/70 px-2 py-1.5 flex flex-wrap items-center gap-1 select-none text-foreground overflow-visible relative z-40 shadow-xs">
        {/* History: Undo, Redo */}
        <div className="flex items-center bg-muted/40 p-0.5 rounded border border-border/50 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleUndo}
            disabled={!canUndo}
            className={`w-7.5 h-7.5 rounded flex items-center justify-center transition-colors ${
              canUndo
                ? 'hover:bg-muted text-foreground cursor-pointer'
                : 'opacity-35 cursor-not-allowed text-muted-foreground'
            }`}
            title="Undo (Ctrl+Z / Cmd+Z)"
          >
            <Undo className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleRedo}
            disabled={!canRedo}
            className={`w-7.5 h-7.5 rounded flex items-center justify-center transition-colors ${
              canRedo
                ? 'hover:bg-muted text-foreground cursor-pointer'
                : 'opacity-35 cursor-not-allowed text-muted-foreground'
            }`}
            title="Redo (Ctrl+Y / Cmd+Shift+Z)"
          >
            <Redo className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Paragraph / Heading Format Dropdown */}
        <div className="relative shrink-0" data-toolbar-dropdown="block">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setBlockDropdownOpen(!blockDropdownOpen);
              setAlignDropdownOpen(false);
              setFontDropdownOpen(false);
              setSizeDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
            }}
            className="h-7.5 px-2 rounded border border-border/60 bg-background hover:bg-muted/50 text-xs font-medium flex items-center gap-1.5 w-[115px] justify-between shadow-2xs cursor-pointer shrink-0"
            title={`Format: ${currentBlock}`}
          >
            <span className="truncate">{currentBlock}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
          </button>

          {blockDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-44 bg-popover border border-border rounded-lg shadow-xl z-50 py-1 text-xs">
              {[
                { label: 'Paragraph', tag: 'p' },
                { label: 'Heading 1 (24pt)', tag: 'h1' },
                { label: 'Heading 2 (20pt)', tag: 'h2' },
                { label: 'Heading 3 (16pt)', tag: 'h3' },
                { label: 'Blockquote', tag: 'blockquote' },
                { label: 'Preformatted', tag: 'pre' },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleFormatBlock(b.tag, b.label)}
                  className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between cursor-pointer"
                >
                  <span>{b.label}</span>
                  {currentBlock === b.label && <Check className="h-3 w-3 text-primary" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Font Family Dropdown with 27 Fonts & Categories */}
        <div className="relative shrink-0" data-toolbar-dropdown="font">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setFontDropdownOpen(!fontDropdownOpen);
              setSizeDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="h-7.5 px-2 rounded border border-border/60 bg-background hover:bg-muted/50 text-xs font-medium flex items-center gap-1.5 w-[130px] justify-between shadow-2xs cursor-pointer shrink-0"
            title={`Font: ${currentFont}`}
          >
            <span className="truncate">{currentFont}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
          </button>

          {fontDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-56 max-h-80 overflow-y-auto bg-popover border border-border rounded-lg shadow-xl z-50 py-1.5 text-xs divide-y divide-border/40 scrollbar-thin">
              {/* Quick Font Search Filter */}
              <div className="px-2 py-1 sticky top-0 bg-popover z-10 border-b border-border/40 pb-1.5">
                <input
                  type="text"
                  placeholder="Search fonts..."
                  value={fontSearchQuery}
                  onChange={(e) => setFontSearchQuery(e.target.value)}
                  className="w-full h-7 px-2 text-xs bg-muted/60 border border-border rounded outline-none focus:border-primary"
                  onClick={(e) => e.stopPropagation()}
                />
              </div>

              {EDITOR_FONT_GROUPS.map((group) => {
                const filtered = group.fonts.filter((f) =>
                  f.toLowerCase().includes(fontSearchQuery.toLowerCase())
                );
                if (filtered.length === 0) return null;
                return (
                  <div key={group.category} className="py-1">
                    <div className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground select-none">
                      {group.category}
                    </div>
                    {filtered.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleFontFamily(f)}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-muted flex items-center justify-between cursor-pointer transition-colors"
                        style={{ fontFamily: f }}
                      >
                        <span className="text-xs truncate">{f}</span>
                        {currentFont === f && <Check className="h-3 w-3 text-primary shrink-0" />}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* User-Editable Font Size with Direct Numeric Input, Steppers (- / +) & Preset Dropdown */}
        <div className="relative shrink-0 flex items-center bg-background border border-border/60 rounded shadow-2xs h-7.5" data-toolbar-dropdown="size">
          {/* Step Down Button (-) */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => handleStepFontSize(-1)}
            className="w-6 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-l transition-colors cursor-pointer"
            title="Decrease font size (-)"
            aria-label="Decrease font size"
          >
            <Minus className="h-3 w-3" />
          </button>

          {/* Direct User Editable Font Size Input */}
          <input
            type="text"
            inputMode="numeric"
            value={fontSizeInput}
            onMouseDown={() => {
              saveSelection();
            }}
            onFocus={(e) => {
              saveSelection();
              e.target.select();
            }}
            onChange={(e) => {
              setFontSizeInput(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCommitFontSizeInput();
                (e.target as HTMLElement).blur();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                handleStepFontSize(1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                handleStepFontSize(-1);
              }
            }}
            onBlur={() => {
              handleCommitFontSizeInput();
            }}
            className="w-8 sm:w-9 h-full text-center text-xs font-semibold bg-transparent border-x border-border/40 outline-none focus:bg-muted/40 focus:text-primary transition-colors select-all [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            title="Enter font size (e.g. 11, 12, 13, 14, 15 pt)"
            aria-label="Font size in points"
          />

          {/* Step Up Button (+) */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => handleStepFontSize(1)}
            className="w-6 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors cursor-pointer"
            title="Increase font size (+)"
            aria-label="Increase font size"
          >
            <Plus className="h-3 w-3" />
          </button>

          {/* Dropdown Chevron Trigger */}
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setSizeDropdownOpen(!sizeDropdownOpen);
              setFontDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="w-5 h-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-r border-l border-border/40 transition-colors cursor-pointer"
            title="Choose font size preset"
            aria-label="Choose font size preset"
          >
            <ChevronDown className="h-3 w-3" />
          </button>

          {sizeDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-32 max-h-64 overflow-y-auto bg-popover border border-border rounded-lg shadow-xl z-50 py-1 text-xs divide-y divide-border/30 scrollbar-thin">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground select-none">
                Presets (pt)
              </div>
              <div className="py-0.5">
                {EDITOR_FONT_PRESET_SIZES.map((preset) => {
                  const pt = parseFontSizePt(preset);
                  const isSelected = parseFontSizePt(currentFontSize) === pt;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleFontSize(preset)}
                      className={`w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected ? 'bg-primary/10 text-primary font-semibold' : 'text-foreground'
                      }`}
                    >
                      <span>{preset}</span>
                      {isSelected && <Check className="h-3 w-3 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Bold, Italic, Underline, Strikethrough */}
        <div className="flex items-center bg-muted/40 p-0.5 rounded border border-border/50 shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleBold}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted font-bold text-xs transition-colors text-foreground cursor-pointer"
            title="Bold (Ctrl+B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleItalic}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted italic text-xs transition-colors text-foreground cursor-pointer"
            title="Italic (Ctrl+I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleUnderline}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted underline text-xs transition-colors text-foreground cursor-pointer"
            title="Underline (Ctrl+U)"
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleStrikethrough}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted line-through text-xs transition-colors text-foreground cursor-pointer"
            title="Strikethrough"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Text Color Picker */}
        <div className="relative shrink-0" data-toolbar-dropdown="color">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setColorPickerOpen(!colorPickerOpen);
              setHighlightPickerOpen(false);
              setFontDropdownOpen(false);
              setSizeDropdownOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="h-7.5 px-1.5 rounded hover:bg-muted flex items-center gap-0.5 transition-colors border border-transparent hover:border-border/60 cursor-pointer"
            title="Text Color"
          >
            <div className="flex flex-col items-center">
              <span className="font-bold text-xs leading-tight text-foreground">A</span>
              <div className="w-3.5 h-1 rounded-full mt-0.5" style={{ backgroundColor: textColor }} />
            </div>
            <ChevronDown className="h-2.5 w-2.5 text-muted-foreground ml-0.5" />
          </button>

          {colorPickerOpen && (
            <div className="absolute top-full left-0 mt-1 p-2.5 bg-popover border border-border rounded-lg shadow-xl z-50 w-48 space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground">Text Color</span>
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  '#0f172a',
                  '#475569',
                  '#dc2626',
                  '#ea580c',
                  '#16a34a',
                  '#0284c7',
                  '#2563eb',
                  '#7c3aed',
                  '#db2777',
                  '#ffffff',
                ].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleTextColor(c)}
                    className="w-6 h-6 rounded border border-border shadow-2xs hover:scale-110 transition-transform cursor-pointer"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Highlight / Background Color Picker */}
        <div className="relative shrink-0" data-toolbar-dropdown="highlight">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setHighlightPickerOpen(!highlightPickerOpen);
              setColorPickerOpen(false);
              setFontDropdownOpen(false);
              setSizeDropdownOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="h-7.5 px-1.5 rounded hover:bg-muted flex items-center gap-0.5 transition-colors border border-transparent hover:border-border/60 cursor-pointer"
            title="Highlight / Background Color"
          >
            <div className="flex flex-col items-center">
              <PaintBucket className="h-3 w-3 text-foreground" />
              <div className="w-3.5 h-1 rounded-full mt-0.5" style={{ backgroundColor: highlightColor }} />
            </div>
            <ChevronDown className="h-2.5 w-2.5 text-muted-foreground ml-0.5" />
          </button>

          {highlightPickerOpen && (
            <div className="absolute top-full left-0 mt-1 p-2.5 bg-popover border border-border rounded-lg shadow-xl z-50 w-48 space-y-2">
              <span className="text-[11px] font-semibold text-muted-foreground">Highlight Color</span>
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  '#fef08a',
                  '#bbf7d0',
                  '#bae6fd',
                  '#fbcfe8',
                  '#fed7aa',
                  '#e9d5ff',
                  '#ffffff',
                  'transparent',
                ].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleHighlightColor(c)}
                    className="w-6 h-6 rounded border border-border shadow-2xs hover:scale-110 transition-transform flex items-center justify-center text-[10px] cursor-pointer"
                    style={{ backgroundColor: c === 'transparent' ? '#fff' : c }}
                    title={c}
                  >
                    {c === 'transparent' ? '✕' : ''}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Letter Case Actions */}
        <div className="flex items-center bg-muted/40 p-0.5 rounded border border-border/50 shrink-0">
          <button
            type="button"
            onClick={() => handleTransformCase('lower')}
            className="px-1.5 h-6.5 rounded hover:bg-muted text-[11px] font-mono font-medium text-foreground cursor-pointer"
            title="Lowercase (tt)"
          >
            tt
          </button>
          <button
            type="button"
            onClick={() => handleTransformCase('upper')}
            className="px-1.5 h-6.5 rounded hover:bg-muted text-[11px] font-mono font-bold text-foreground cursor-pointer"
            title="UPPERCASE (TT)"
          >
            TT
          </button>
          <button
            type="button"
            onClick={() => handleTransformCase('capitalize')}
            className="px-1.5 h-6.5 rounded hover:bg-muted text-[11px] font-mono font-medium text-foreground cursor-pointer"
            title="Capitalize Each Word (Tt)"
          >
            Tt
          </button>
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Alignment Dropdown */}
        <div className="relative shrink-0" data-toolbar-dropdown="align">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setAlignDropdownOpen(!alignDropdownOpen);
              setBlockDropdownOpen(false);
              setFontDropdownOpen(false);
              setSizeDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
            }}
            className={`h-7.5 px-2 rounded border text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer ${
              alignDropdownOpen
                ? 'bg-slate-700 text-white border-slate-700 shadow-sm dark:bg-slate-700 dark:text-white'
                : 'border-border/60 bg-background hover:bg-muted/50 text-foreground'
            }`}
            title="Text Alignment"
          >
            {currentAlign === 'left' && <AlignLeft className="h-3.5 w-3.5" />}
            {currentAlign === 'center' && <AlignCenter className="h-3.5 w-3.5" />}
            {currentAlign === 'right' && <AlignRight className="h-3.5 w-3.5" />}
            {currentAlign === 'justify' && <AlignJustify className="h-3.5 w-3.5" />}
            <ChevronDown className="h-2.5 w-2.5 text-muted-foreground" />
          </button>

          {alignDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-36 bg-popover border border-border rounded-lg shadow-xl z-50 py-1 text-xs">
              <button
                type="button"
                onClick={() => handleAlign('left')}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignLeft className="h-3.5 w-3.5" />
                <span>Align Left</span>
              </button>
              <button
                type="button"
                onClick={() => handleAlign('center')}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignCenter className="h-3.5 w-3.5" />
                <span>Align Center</span>
              </button>
              <button
                type="button"
                onClick={() => handleAlign('right')}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignRight className="h-3.5 w-3.5" />
                <span>Align Right</span>
              </button>
              <button
                type="button"
                onClick={() => handleAlign('justify')}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignJustify className="h-3.5 w-3.5" />
                <span>Justify</span>
              </button>

              <div className="my-1 border-t border-border/70" />
              <div className="px-3 py-1 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Vertical Align</div>
              <button
                type="button"
                onClick={() => {
                  handleSetVerticalAlign('top');
                  setAlignDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignStartVertical className="h-3.5 w-3.5 text-blue-600" />
                <span>Align Top</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSetVerticalAlign('middle');
                  setAlignDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignCenterVertical className="h-3.5 w-3.5 text-blue-600" />
                <span>Align Middle</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSetVerticalAlign('bottom');
                  setAlignDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center gap-2 cursor-pointer"
              >
                <AlignEndVertical className="h-3.5 w-3.5 text-blue-600" />
                <span>Align Bottom</span>
              </button>
            </div>
          )}
        </div>

        {/* Lists & Indentation */}
        <div className="flex items-center bg-muted/40 p-0.5 rounded border border-border/50 shrink-0">
          <button
            type="button"
            onClick={handleListNumbered}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Numbered List"
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleListBullet}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Bulleted List"
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleOutdent}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Decrease Indent"
          >
            <Outdent className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleIndent}
            className="w-7 h-7 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Increase Indent"
          >
            <Indent className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Customizable Property Inserters: Link, Image, Table, Pre-Designed Sections, Clear Format */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              const sel = window.getSelection();
              if (sel && sel.toString()) {
                setLinkText(sel.toString());
              }
              setLinkModalOpen(true);
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Insert Link (Configure URL & style)"
          >
            <Link className="h-3.5 w-3.5 text-blue-600" />
          </button>

          <button
            type="button"
            onClick={() => {
              saveSelection();
              const snippet = getImagePlaceholderSnippet();
              insertHtmlAtCursor(snippet);
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Insert Image Placeholder (+ Click to upload)"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
          </button>

          <button
            type="button"
            onClick={() => {
              saveSelection();
              const currentTable = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || (activeTableCellEl?.closest('table') as HTMLTableElement | null);
              if (currentTable && editableRef.current?.contains(currentTable)) {
                openTableSettingsForElement(currentTable);
              } else {
                setTableModalMode('insert');
                setTableRows(3);
                setTableCols(3);
                setTableModalOpen(true);
              }
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Table Properties (Choose rows, columns, borders & padding)"
          >
            <Table className="h-3.5 w-3.5 text-indigo-600" />
          </button>

          {/* Pre-Designed Sections icon button in toolbar */}
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setBlockModalOpen(true);
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors text-foreground cursor-pointer"
            title="Pre-Designed Sections (Invoice headers, totals, signatures, grids)"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          </button>

          {/* Background customization button in toolbar */}
          <button
            type="button"
            onClick={() => {
              saveSelection();
              handleSelectBgTargetScope(activeBlockEl ? 'block' : 'document');
              setBackgroundModalOpen(true);
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors text-foreground cursor-pointer"
            title="Background Color & Fill Options (Page or Blocks)"
          >
            <PaintBucket className="h-3.5 w-3.5 text-purple-600" />
          </button>

          {/* Document Margin Customization */}
          <div className="relative shrink-0" data-toolbar-dropdown="margin">
            <button
              type="button"
              onClick={() => {
                saveSelection();
                setMarginDropdownOpen(!marginDropdownOpen);
                setToolbarSpacingDropdownOpen(false);
                setZoomDropdownOpen(false);
                setAlignDropdownOpen(false);
                setBlockDropdownOpen(false);
                setFontDropdownOpen(false);
                setSizeDropdownOpen(false);
                setColorPickerOpen(false);
                setHighlightPickerOpen(false);
              }}
              className={`h-7.5 px-2 rounded border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                marginDropdownOpen
                  ? 'bg-slate-700 text-white border-slate-700 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'border-border/60 bg-background hover:bg-muted/50 text-foreground'
              }`}
              title={`Document Margin: ${documentPaddingPx}px (Click to customize page padding)`}
            >
              <SquareDashed className="h-3.5 w-3.5 text-blue-600" />
              <span>{documentPaddingPx}px</span>
              <ChevronDown className="h-2.5 w-2.5 text-muted-foreground" />
            </button>

            {marginDropdownOpen && (
              <div className="absolute top-full right-0 mt-1 w-52 bg-popover border border-border rounded-xl shadow-xl z-50 p-2.5 text-xs animate-in fade-in-50 duration-100 flex flex-col gap-2">
                <div>
                  <div className="text-[10px] text-muted-foreground font-semibold uppercase mb-1.5">Document Margins</div>
                  <div className="flex flex-col gap-1">
                    {[
                      { label: 'Compact', px: 16, desc: '16px — Dense receipts & invoices' },
                      { label: 'Normal (Default)', px: 24, desc: '24px — Balanced modern spacing' },
                      { label: 'Spacious', px: 40, desc: '40px — Formal letter / presentation' },
                      { label: 'Zero', px: 0, desc: '0px — Edge-to-edge / Full bleed' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          handleApplyDocumentPadding(preset.px);
                          setMarginDropdownOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                          documentPaddingPx === preset.px
                            ? 'bg-blue-600 text-white font-semibold'
                            : 'hover:bg-muted text-foreground'
                        }`}
                      >
                        <div className="flex flex-col">
                          <span className="font-medium text-xs">{preset.label}</span>
                          <span className={`text-[10px] ${documentPaddingPx === preset.px ? 'text-blue-100' : 'text-muted-foreground'}`}>
                            {preset.desc}
                          </span>
                        </div>
                        {documentPaddingPx === preset.px && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Margin Slider / Value */}
                <div className="pt-2 border-t border-border">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] text-muted-foreground font-semibold uppercase">Custom Margin</span>
                    <span className="text-[11px] font-mono font-medium text-foreground">{documentPaddingPx}px</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={80}
                      step={4}
                      value={documentPaddingPx}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        handleApplyDocumentPadding(val);
                      }}
                      className="w-full accent-blue-600 cursor-pointer h-1.5 bg-muted rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Component Spacing Tool (Reduce / Expand gaps between components) */}
          <div className="relative shrink-0" data-toolbar-dropdown="spacing">
            <button
              type="button"
              onClick={() => {
                saveSelection();
                setToolbarSpacingDropdownOpen(!toolbarSpacingDropdownOpen);
                setMarginDropdownOpen(false);
                setZoomDropdownOpen(false);
                setAlignDropdownOpen(false);
                setBlockDropdownOpen(false);
                setFontDropdownOpen(false);
                setSizeDropdownOpen(false);
                setColorPickerOpen(false);
                setHighlightPickerOpen(false);
              }}
              className={`h-7.5 px-2 rounded border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                toolbarSpacingDropdownOpen
                  ? 'bg-slate-700 text-white border-slate-700 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'border-border/60 bg-background hover:bg-muted/50 text-foreground'
              }`}
              title="Component Spacing: Reduce or expand gaps between elements"
            >
              <FoldVertical className="h-3.5 w-3.5 text-blue-600" />
              <span>Spacing</span>
              <ChevronDown className="h-2.5 w-2.5 text-muted-foreground" />
            </button>

            {toolbarSpacingDropdownOpen && (
              <div className="absolute top-full right-0 mt-1 w-64 bg-popover border border-border rounded-xl shadow-xl z-50 p-2.5 text-xs animate-in fade-in-50 duration-100 flex flex-col gap-2.5">
                <div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground font-semibold uppercase mb-1.5">
                    <span>Selected Block Gap</span>
                    <div className="inline-flex rounded-md border border-border p-0.5 bg-muted/40">
                      <button
                        type="button"
                        onClick={() => setSpacingTargetSide('bottom')}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                          spacingTargetSide === 'bottom'
                            ? 'bg-background text-blue-600 shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Bottom
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpacingTargetSide('top')}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                          spacingTargetSide === 'top'
                            ? 'bg-background text-blue-600 shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Top
                      </button>
                      <button
                        type="button"
                        onClick={() => setSpacingTargetSide('both')}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                          spacingTargetSide === 'both'
                            ? 'bg-background text-blue-600 shadow-xs'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Both
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1 mb-2">
                    <button
                      type="button"
                      onClick={() => handleAdjustBlockSpacing(-4)}
                      className="px-2 py-1.5 rounded-lg border border-border bg-background hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950 flex items-center justify-center gap-1 font-semibold text-[11px] cursor-pointer"
                      title={`Reduce ${spacingTargetSide} space by 4px`}
                    >
                      <FoldVertical className="h-3 w-3 text-blue-600" />
                      <span>-4px Reduce</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAdjustBlockSpacing(4)}
                      className="px-2 py-1.5 rounded-lg border border-border bg-background hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950 flex items-center justify-center gap-1 font-semibold text-[11px] cursor-pointer"
                      title={`Expand ${spacingTargetSide} space by 4px`}
                    >
                      <FoldVertical className="h-3 w-3 text-blue-600 rotate-180" />
                      <span>+4px Expand</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: '0px (None)', val: 0 },
                      { label: '4px', val: 4 },
                      { label: '8px', val: 8 },
                      { label: '12px', val: 12 },
                      { label: '16px', val: 16 },
                      { label: '24px', val: 24 },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          if (spacingTargetSide === 'bottom') {
                            handleSetBlockSpacing(null, p.val);
                          } else if (spacingTargetSide === 'top') {
                            handleSetBlockSpacing(p.val, null);
                          } else {
                            handleSetBlockSpacing(p.val, p.val);
                          }
                          setToolbarSpacingDropdownOpen(false);
                        }}
                        className="px-1.5 py-1 rounded text-center border border-border/70 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950 text-[11px] cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-border">
                  <div className="text-[10px] text-muted-foreground font-semibold uppercase mb-1.5">Apply Document-Wide (All Blocks)</div>
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { label: 'All 0px (No Gap)', val: 0 },
                      { label: 'All 4px (Compact)', val: 4 },
                      { label: 'All 8px (Balanced)', val: 8 },
                      { label: 'All 12px (Spacious)', val: 12 },
                    ].map((d) => (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() => {
                          handleSetDocumentUniformSpacing(d.val);
                          setToolbarSpacingDropdownOpen(false);
                        }}
                        className="px-2 py-1 rounded border border-border/70 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950 text-left text-[11px] cursor-pointer"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleClearFormat}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground group cursor-pointer"
            title="Clear Formatting (Tx)"
          >
            <div className="relative flex items-baseline select-none font-serif font-bold text-xs leading-none">
              <span>T</span>
              <span className="text-[9px] font-sans font-semibold -ml-0.5 text-muted-foreground group-hover:text-foreground">x</span>
            </div>
          </button>
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Editor Space (Wide vs Actual A4), Zoom Controls, Source Code, Fullscreen */}
        <div className="flex items-center gap-1 shrink-0 ml-auto flex-wrap">
          {!isThermalRoll && (
            <button
              type="button"
              onClick={() => setCanvasWidthMode((prev) => (prev === 'expanded' ? 'actual' : 'expanded'))}
              className={`h-7.5 px-2 rounded border text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
                canvasWidthMode === 'expanded'
                  ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                  : 'border-border/60 bg-background hover:bg-muted/50 text-foreground'
              }`}
              title={
                canvasWidthMode === 'expanded'
                  ? `Wide editing space (${editorLayout.paperWidthPx}px) — click for actual ${pageSize || 'A4'} width (${canvasWidthPx}px)`
                  : `Actual ${pageSize || 'A4'} width (${canvasWidthPx}px) — click for wide editing space`
              }
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{canvasWidthMode === 'expanded' ? 'Wide' : `${pageSize || 'A4'}`}</span>
            </button>
          )}

          {/* Zoom Stepper & Presets */}
          <div className="relative flex items-center bg-muted/40 rounded border border-border/60 shrink-0" data-toolbar-dropdown="zoom">
            <button
              type="button"
              onClick={() => stepZoom(-1)}
              disabled={zoomLevel <= 75}
              className="w-6.5 h-7 rounded-l flex items-center justify-center hover:bg-muted text-foreground disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              title="Zoom Out"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomDropdownOpen((prev) => !prev);
                setMarginDropdownOpen(false);
                setToolbarSpacingDropdownOpen(false);
                setAlignDropdownOpen(false);
                setBlockDropdownOpen(false);
                setFontDropdownOpen(false);
                setSizeDropdownOpen(false);
                setColorPickerOpen(false);
                setHighlightPickerOpen(false);
              }}
              className="h-7 px-1.5 text-[11px] font-mono font-semibold text-foreground hover:bg-muted flex items-center gap-0.5 cursor-pointer border-x border-border/50"
              title="Adjust Editor Zoom"
            >
              <span>{zoomLevel}%</span>
              <ChevronDown className="h-2.5 w-2.5 text-muted-foreground" />
            </button>
            <button
              type="button"
              onClick={() => stepZoom(1)}
              disabled={zoomLevel >= 175}
              className="w-6.5 h-7 rounded-r flex items-center justify-center hover:bg-muted text-foreground disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              title="Zoom In"
            >
              <Plus className="h-3 w-3" />
            </button>

            {zoomDropdownOpen && (
              <div className="absolute top-full right-0 mt-1 w-48 bg-popover border border-border rounded-xl shadow-xl z-50 p-1.5 text-xs animate-in fade-in-50 duration-100">
                <div className="text-[10px] text-muted-foreground font-semibold uppercase px-2 py-1">Editor Zoom</div>
                {EDITOR_ZOOM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setZoomLevel(preset);
                      setZoomDropdownOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between cursor-pointer transition-colors ${
                      zoomLevel === preset
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    <span>
                      {preset}%
                      {preset === 100 ? ' (Default)' : preset === 115 ? ' (Comfortable)' : preset === 140 ? ' (Large)' : ''}
                    </span>
                    {zoomLevel === preset && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                ))}
                <div className="mt-1 pt-1 border-t border-border flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCanvasWidthMode('actual');
                      setZoomLevel(100);
                      setZoomDropdownOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                  >
                    Reset to {pageSize || 'A4'} (100%)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCanvasWidthMode('expanded');
                      setZoomLevel(100);
                      setZoomDropdownOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:bg-muted cursor-pointer"
                  >
                    Reset to Wide (100%)
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleCodeView}
            className={`w-7.5 h-7.5 rounded flex items-center justify-center transition-colors cursor-pointer ${
              viewMode === 'code' ? 'bg-primary text-primary-foreground shadow-2xs' : 'hover:bg-muted text-foreground'
            }`}
            title="Toggle HTML Source Code (</>)"
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Spacious Fullscreen Studio'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* =========================================================================
          EDITOR WORKSPACE: "All Components" Sidebar + Responsive Paper Surface
      ========================================================================= */}
      <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden relative z-10">
        {/* Left Sidebar: All Components (Matching Reference & Video) */}
        {showAllComponentsSidebar && (
          <aside
            ref={sidebarAsideRef}
            style={
              !sidebarCollapsed && sidebarWidth
                ? { width: `${sidebarWidth}px` }
                : undefined
            }
            className={`shrink-0 bg-slate-50/90 dark:bg-card/70 border-r border-border/80 flex flex-col justify-between select-none overflow-y-auto relative ${
              isResizingSidebar ? 'transition-none select-none' : 'transition-all duration-200'
            } ${
              sidebarCollapsed
                ? 'w-11 p-1.5 items-center'
                : sidebarWidth
                ? 'p-3 sm:p-3.5'
                : 'w-64 sm:w-72 md:w-80 lg:w-84 xl:w-92 2xl:w-96 p-3 sm:p-3.5'
            }`}
          >
            {sidebarCollapsed ? (
              /* Collapsed Mini Rail */
              <div className="flex flex-col items-center gap-2 w-full pt-1">
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(false)}
                  className="w-8 h-8 rounded-lg bg-card border border-border hover:bg-muted text-foreground flex items-center justify-center transition-colors cursor-pointer shadow-2xs mb-2"
                  title="Expand All Components Panel"
                >
                  <PanelLeftOpen className="h-4 w-4 text-primary" />
                </button>

                {[
                  { type: 'TEXT', icon: <Type className="h-4 w-4" />, label: 'Text' },
                  { type: 'IMAGE', icon: <ImageIcon className="h-4 w-4" />, label: 'Image' },
                  { type: 'SPACER', icon: <MoveHorizontal className="h-4 w-4" />, label: 'Spacer' },
                  { type: 'IMAGE+TEXT', icon: <Layers className="h-4 w-4" />, label: 'Media' },
                  { type: 'BUTTON', icon: <RectangleHorizontal className="h-4 w-4" />, label: 'Button' },
                  { type: 'COLUMNS', icon: <Columns className="h-4 w-4" />, label: 'Columns' },
                  { type: 'TABLE', icon: <Table className="h-4 w-4" />, label: 'Table' },
                  { type: 'LINE_ITEMS', icon: <Receipt className="h-4 w-4" />, label: 'Items' },
                  { type: 'BACKGROUND', icon: <PaintBucket className="h-4 w-4" />, label: 'Bg' },
                  { type: 'PAGE_BREAK', icon: <Split className="h-4 w-4" />, label: 'Page Break' },
                ].map((item) => (
                  <div
                    key={item.type}
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, item.type)}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile(item.type)}
                    className="w-8 h-8 rounded-lg bg-card border border-border/70 hover:border-primary hover:text-primary flex items-center justify-center text-muted-foreground transition-all cursor-grab active:cursor-grabbing shadow-2xs"
                    title={`Drag or Click: ${item.label}`}
                  >
                    {item.icon}
                  </div>
                ))}

                <button
                  type="button"
                  data-toolbar-button="merge-token"
                  onClick={triggerHashMention}
                  className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs mt-2 cursor-pointer shadow-2xs"
                  title="Insert Merge Field (#)"
                >
                  #
                </button>
              </div>
            ) : sidebarView === 'components' ? (
              /* Expanded 2-Column Component Drawer */
              <div>
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-border/70">
                  <div className="flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-primary" />
                    <span className="text-xs font-bold text-foreground tracking-tight">All Components</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {sidebarWidth && (
                      <button
                        type="button"
                        onClick={() => {
                          setSidebarWidth(null);
                          try {
                            localStorage.removeItem('layro_template_editor_sidebar_width');
                          } catch (_) {}
                        }}
                        className="px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors cursor-pointer"
                        title="Reset to default responsive width"
                      >
                        Auto
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSidebarCollapsed(true)}
                      className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Collapse to maximize editor space"
                    >
                      <PanelLeftClose className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 2-Column Component Cards Grid */}
                <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
                  {/* 1. TEXT */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'TEXT')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('TEXT')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert text"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <span className="font-serif font-black text-xl text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">T</span>
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">TEXT</span>
                  </div>

                  {/* 2. IMAGE */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'IMAGE')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('IMAGE')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert image"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <ImageIcon className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">IMAGE</span>
                  </div>

                  {/* 3. SPACER */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'SPACER')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('SPACER')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert configurable spacer"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <MoveHorizontal className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">SPACER</span>
                  </div>

                  {/* 4. IMAGE+TEXT */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'IMAGE+TEXT')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('IMAGE+TEXT')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert media block"
                  >
                    <div className="h-8 flex items-center justify-center gap-1.5 mb-1">
                      <ImageIcon className="h-4.5 w-4.5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                      <span className="font-serif font-black text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">T</span>
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">IMAGE+TEXT</span>
                  </div>

                  {/* 5. BUTTON */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'BUTTON')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('BUTTON')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert button"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <RectangleHorizontal className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">BUTTON</span>
                  </div>

                  {/* 6. COLUMNS */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'COLUMNS')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('COLUMNS')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert columns"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <Columns className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">COLUMNS</span>
                  </div>

                  {/* 7. TABLE */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'TABLE')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('TABLE')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert table"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <Table className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">TABLE</span>
                  </div>

                  {/* 8. LINE ITEMS */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'LINE_ITEMS')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('LINE_ITEMS')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to customize line items table"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <Receipt className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">LINE ITEMS</span>
                  </div>

                  {/* 9. BACKGROUND */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'BACKGROUND')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('BACKGROUND')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Browse 24 background pattern themes and colors"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <PaintBucket className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">BACKGROUND</span>
                  </div>

                  {/* 10. PAGE BREAK */}
                  <div
                    draggable
                    onDragStart={(e) => handleComponentDragStart(e, 'PAGE_BREAK')}
                    onDragEnd={() => { setDraggedComponent(null); setDropTargetInfo(null); }}
                    onClick={() => handleInsertComponentTile('PAGE_BREAK')}
                    className="relative group min-w-0 overflow-hidden border border-slate-200/90 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all px-2 py-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shadow-2xs select-none"
                    title="Drag onto canvas or click to insert page break"
                  >
                    <div className="h-8 flex items-center justify-center mb-1">
                      <Split className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold tracking-tight text-center truncate w-full text-slate-700 dark:text-slate-300">PAGE BREAK</span>
                  </div>
                </div>
              </div>
            ) : sidebarView === 'table' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-border/70">
                  <button
                    type="button"
                    onClick={() => setSidebarView('components')}
                    className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Components</span>
                  </button>
                  <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono px-1.5 py-0.5 rounded font-bold">
                    Table
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] text-muted-foreground">
                    Customize dimensions, header modes, zebra striping, and cell borders.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const t = activeTableEl || (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null));
                      if (t) openTableSettingsForElement(t);
                      else {
                        setTableModalMode('insert');
                        setTableModalOpen(true);
                      }
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    <span>{activeTableEl ? 'Edit Table Settings' : 'Set a Table'}</span>
                  </button>

                  <div className="pt-2 border-t border-border space-y-1.5">
                    <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                      Manage Rows &amp; Columns:
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddTableRow('below')}
                        className="py-1.5 px-2 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-medium text-foreground cursor-pointer text-center"
                      >
                        + Add Row
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteTableRow}
                        className="py-1.5 px-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 hover:bg-red-100 text-red-600 text-[11px] font-medium cursor-pointer text-center"
                      >
                        - Delete Row
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddTableColumn('right')}
                        className="py-1.5 px-2 rounded-lg border border-border bg-background hover:bg-muted text-[11px] font-medium text-foreground cursor-pointer text-center"
                      >
                        + Add Column
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteTableColumn}
                        className="py-1.5 px-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 hover:bg-red-100 text-red-600 text-[11px] font-medium cursor-pointer text-center"
                      >
                        - Delete Column
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : sidebarView === 'columns' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-border/70">
                  <button
                    type="button"
                    onClick={() => setSidebarView('components')}
                    className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Components</span>
                  </button>
                  <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono px-1.5 py-0.5 rounded font-bold">
                    Columns
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] text-muted-foreground">
                    Adjust column width ratios, alignment, or convert columns to vertical stack.
                  </p>
                  <button
                    type="button"
                    onClick={() => setColumnsModalOpen(true)}
                    className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    <span>Column Layout Settings</span>
                  </button>
                </div>
              </div>
            ) : sidebarView === 'button' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-border/70">
                  <button
                    type="button"
                    onClick={() => setSidebarView('components')}
                    className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Components</span>
                  </button>
                  <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono px-1.5 py-0.5 rounded font-bold">
                    Button
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] text-muted-foreground">
                    Configure button label, target link URL, background colors, and border radii.
                  </p>
                  <button
                    type="button"
                    onClick={() => setButtonModalOpen(true)}
                    className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    <span>Configure Button</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Expanded 3-Column Background Themes & Patterns Drawer (Matching User Screenshot) */
              <div className="space-y-2">
                {/* Back button & Title */}
                <div className="flex items-center justify-between pb-2 border-b border-border/70">
                  <button
                    type="button"
                    onClick={() => setSidebarView('components')}
                    className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Components</span>
                  </button>
                  <span className="text-[10px] bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-mono px-1.5 py-0.5 rounded font-bold">
                    24 Themes
                  </span>
                </div>

                {/* Target Scope Selection */}
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    Apply To:
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['document', 'block', 'sheet'] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => handleSelectBgTargetScope(sc)}
                        className={`h-6 text-[10px] rounded font-semibold capitalize transition-all cursor-pointer ${
                          bgTargetScope === sc
                            ? 'bg-primary text-primary-foreground shadow-2xs'
                            : 'bg-muted/70 hover:bg-muted text-foreground'
                        }`}
                      >
                        {sc === 'document' ? 'Page' : sc}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Action: Remove Background */}
                <button
                  type="button"
                  onClick={handleRemoveBackground}
                  className="w-full h-7 rounded-lg border border-red-200 dark:border-red-900/40 bg-red-50/60 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-700 dark:text-red-400 text-[10px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                  title="Remove background from the selected scope"
                >
                  <Ban className="h-3 w-3" />
                  <span>Remove Background</span>
                </button>

                {/* Background Transparency / Opacity Slider */}
                <div className="space-y-1 rounded-lg border border-border p-2 bg-muted/30">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-foreground">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Sliders className="h-3 w-3" />
                      <span>Opacity:</span>
                    </span>
                    <span className="font-mono text-primary font-bold">{bgOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={bgOpacity}
                    onChange={(e) => handleOpacityChange(Number(e.target.value))}
                    className="w-full accent-primary h-1.5 bg-muted rounded cursor-pointer"
                    title={`Background opacity: ${bgOpacity}%`}
                  />
                  <div className="flex justify-between text-[9px] text-muted-foreground font-mono">
                    <span>0% (Transparent)</span>
                    <span>100% (Solid)</span>
                  </div>
                </div>

                {/* Sub-tab Switcher: Patterns (24) vs Solid Colors */}
                <div className="flex items-center rounded-lg border border-border p-0.5 bg-background">
                  <button
                    type="button"
                    onClick={() => setBgPaletteTab('themes')}
                    className={`flex-1 h-6 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                      bgPaletteTab === 'themes'
                        ? 'bg-purple-600 text-white shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Patterns (24)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBgPaletteTab('colors')}
                    className={`flex-1 h-6 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                      bgPaletteTab === 'colors'
                        ? 'bg-purple-600 text-white shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Solid Colors
                  </button>
                </div>

                {bgPaletteTab === 'themes' ? (
                  /* 3-Column Pattern Grid directly matching media_1793347055658_e6ed3d99.png */
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-1.5 max-h-[360px] overflow-y-auto pr-0.5 py-1">
                      {BACKGROUND_THEME_PRESETS.map((theme) => {
                        const isSelected = selectedThemeId === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => applyBackgroundTheme(theme)}
                            className={`aspect-square rounded-lg border shadow-2xs hover:scale-105 transition-all relative overflow-hidden group cursor-pointer ${
                              isSelected
                                ? 'border-primary ring-2 ring-primary ring-offset-1'
                                : 'border-slate-300 dark:border-slate-700 hover:border-primary'
                            }`}
                            style={{
                              backgroundColor: theme.style.backgroundColor,
                              backgroundImage: theme.style.backgroundImage || 'none',
                              backgroundSize: theme.style.backgroundSize || 'auto',
                              backgroundPosition: theme.style.backgroundPosition || '0 0',
                              backgroundRepeat: theme.style.backgroundRepeat || 'repeat',
                            }}
                            title={theme.name}
                          >
                            {isSelected && (
                              <div className="absolute top-1 right-1 h-3.5 w-3.5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                                <Check className="h-2 w-2" />
                              </div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 text-white text-[8px] font-semibold px-1 py-0.5 truncate opacity-0 group-hover:opacity-100 transition-opacity text-center backdrop-blur-2xs">
                              {theme.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={handleRemoveBackground}
                      className="w-full h-7 rounded-lg border border-dashed border-border hover:bg-muted text-muted-foreground hover:text-foreground text-[10px] font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Eraser className="h-3 w-3" />
                      <span>Remove Background</span>
                    </button>
                  </div>
                ) : (
                  /* Solid Colors Palette */
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { label: 'White', color: '#ffffff' },
                        { label: 'Cool Gray', color: '#f8fafc' },
                        { label: 'Slate Soft', color: '#f1f5f9' },
                        { label: 'Subtle Blue', color: '#eff6ff' },
                        { label: 'Soft Indigo', color: '#eef2ff' },
                        { label: 'Mint Green', color: '#f0fdf4' },
                        { label: 'Warm Amber', color: '#fffbeb' },
                        { label: 'Soft Rose', color: '#fff1f2' },
                        { label: 'Lavender', color: '#faf5ff' },
                        { label: 'Dark Navy', color: '#0f172a' },
                        { label: 'Charcoal', color: '#1e293b' },
                        { label: 'Transparent', color: 'transparent' },
                      ].map((swatch) => (
                        <button
                          key={swatch.color}
                          type="button"
                          onClick={() => applyBackgroundColor(swatch.color)}
                          className={`h-7 rounded-md border shadow-2xs hover:scale-105 transition-transform flex items-center justify-center cursor-pointer ${
                            selectedBgColor === swatch.color && !selectedThemeId
                              ? 'ring-2 ring-primary ring-offset-1'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                          style={{
                            backgroundColor: swatch.color === 'transparent' ? '#ffffff' : swatch.color,
                          }}
                          title={swatch.label}
                        >
                          {swatch.color === 'transparent' && (
                            <span className="text-[8px] text-slate-500 font-bold">None</span>
                          )}
                          {selectedBgColor === swatch.color && !selectedThemeId && swatch.color !== 'transparent' && (
                            <Check className="h-3 w-3 text-primary" />
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="color"
                        value={selectedBgColor.startsWith('#') ? selectedBgColor : '#ffffff'}
                        onChange={(e) => applyBackgroundColor(e.target.value)}
                        className="h-7 w-8 rounded border border-input p-0.5 cursor-pointer bg-background"
                      />
                      <input
                        type="text"
                        value={selectedBgColor}
                        onChange={(e) => applyBackgroundColor(e.target.value)}
                        placeholder="#ffffff"
                        className="h-7 flex-1 px-2 rounded border border-input bg-background font-mono text-[11px]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bottom Merge Field Hint & Action Icons */}
            {!sidebarCollapsed && (
              <div className="pt-3 mt-3 border-t border-slate-200 dark:border-border/60 space-y-2.5">
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  <span className="font-bold text-slate-800 dark:text-foreground block mb-0.5">HINT:</span>
                  Type <code className="bg-slate-200/80 dark:bg-muted px-1.5 py-0.5 rounded text-blue-600 dark:text-blue-400 font-mono font-bold">#</code> to insert merge field.{' '}
                  <button
                    type="button"
                    onClick={triggerHashMention}
                    className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                  >
                    More
                  </button>
                </div>

                {/* Bottom control icons */}
                <div className="flex items-center justify-around pt-1 text-slate-400 dark:text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => alert('Layro Pro Visual Designer: Drag any component from this drawer onto the paper canvas to insert it. Type # inside any text area to browse and insert dynamic placeholder tokens.')}
                    className="hover:text-foreground p-1 rounded cursor-pointer"
                    title="Designer Help"
                  >
                    <HelpCircle className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode(viewMode === 'split' ? 'visual' : 'split')}
                    className="hover:text-foreground p-1 rounded cursor-pointer"
                    title="Toggle Split View"
                  >
                    <Columns className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(!isFullscreen)}
                    className="hover:text-foreground p-1 rounded cursor-pointer"
                    title="Toggle Fullscreen"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Interactive Drag Resize Splitter on Right Border */}
            {!sidebarCollapsed && (
              <div
                onPointerDown={handleSidebarResizeStart}
                onPointerMove={handleSidebarResizeMove}
                onPointerUp={handleSidebarResizeEnd}
                onPointerCancel={handleSidebarResizeEnd}
                onDoubleClick={() => {
                  setSidebarWidth(null);
                  try {
                    localStorage.removeItem('layro_template_editor_sidebar_width');
                  } catch (_) {}
                }}
                className={`absolute top-0 -right-1.5 bottom-0 w-3 cursor-col-resize z-40 group flex items-center justify-center select-none ${
                  isResizingSidebar ? 'bg-blue-600/20' : 'hover:bg-blue-500/15'
                }`}
                title="Drag to resize All Components panel (Double-click to reset to auto)"
              >
                <div
                  className={`w-[2px] h-10 rounded-full transition-colors ${
                    isResizingSidebar
                      ? 'bg-blue-600 shadow-sm'
                      : 'bg-transparent group-hover:bg-blue-500'
                  }`}
                />
              </div>
            )}
          </aside>
        )}

        {/* Center: Responsive Paper Canvas */}
        <div
          ref={canvasScrollRef}
          className="flex-1 min-h-0 min-w-0 overflow-auto p-1.5 sm:p-2 bg-slate-100/70 dark:bg-muted/20 relative z-10 overscroll-contain"
        >
          <div className="min-w-full w-fit flex flex-col items-center pt-8 pb-16 px-4">
            {/* Hidden file input for image placeholder uploads */}
            <input
              ref={placeholderFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePlaceholderFileChange}
            />

            {/* Zoom-Scaled Stage Wrapper (Keeps visual paper surface permanently mounted in DOM) */}
            <div
              className={viewMode === 'visual' ? 'block shrink-0' : 'hidden'}
              style={{
                width: `${editorLayout.stageWidthPx}px`,
                minHeight: `${editorLayout.stageMinHeightPx}px`,
                height: paperMeasuredHeight > 0 && zoomLevel !== 100 ? `${editorLayout.stageMinHeightPx}px` : undefined,
                position: 'relative',
              }}
            >
            {/* Visual Canvas Surface (Kept permanently in DOM so references, styles, and inner elements never get wiped) */}
            <div
              ref={paperRef}
              data-canvas-paper="true"
              data-expanded-canvas={!isThermalRoll && canvasWidthMode === 'expanded' ? 'true' : undefined}
              onDragOver={handleCanvasDragOver}
              onDragLeave={handleCanvasDragLeave}
              onDrop={handleCanvasDrop}
              className="relative bg-white dark:bg-card text-foreground shadow-2xl transition-colors border border-slate-200 dark:border-border select-text shrink-0 box-border"
                style={{
                  width: `${editorLayout.paperWidthPx}px`,
                  minHeight: `${canvasMinHeightPx}px`,
                  boxSizing: 'border-box',
                  transform: zoomLevel !== 100 ? `scale(${editorLayout.zoomScale})` : undefined,
                  transformOrigin: 'top left',
                  padding: `${documentPaddingPx}px`,
                  fontFamily: resolveCssFontFamily(currentFont),
                  lineHeight: 1.5,
                }}
              >
                {/* Slim Visual Drag Drop Indicator Line (Supports vertical before/after, horizontal left/right, and inside column/cell) */}
                {dropTargetInfo && dropTargetInfo.position === 'inside' && dropTargetInfo.rect ? (
                  <div
                    className="absolute z-40 pointer-events-none transition-all duration-100 ease-out border-2 border-dashed border-blue-500 bg-blue-500/10 rounded-lg flex items-center justify-center select-none"
                    style={{
                      top: `${dropTargetInfo.rect.top}px`,
                      left: `${dropTargetInfo.rect.left}px`,
                      width: `${dropTargetInfo.rect.width}px`,
                      height: `${dropTargetInfo.rect.height}px`,
                    }}
                  >
                    <div className="px-3 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold shadow-md flex items-center gap-1.5 border-2 border-white dark:border-slate-900 shrink-0">
                      <span>⬇ Drop inside column</span>
                    </div>
                  </div>
                ) : dropTargetInfo && (dropTargetInfo.position === 'left' || dropTargetInfo.position === 'right') && dropTargetInfo.rect ? (
                  <div
                    className="absolute z-40 pointer-events-none flex flex-col items-center justify-center transition-all duration-100 ease-out"
                    style={{
                      top: `${dropTargetInfo.rect.top}px`,
                      left: `${dropTargetInfo.position === 'left' ? dropTargetInfo.rect.left : dropTargetInfo.rect.left + dropTargetInfo.rect.width}px`,
                      height: `${dropTargetInfo.rect.height}px`,
                      transform: 'translateX(-50%)',
                      width: '0px',
                    }}
                  >
                    <div className="h-full relative flex flex-col items-center justify-center w-0">
                      <div className="flex-1 w-0.5 bg-blue-500 dark:bg-blue-400 shadow-xs" />
                      <div className="relative px-3 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold shadow-md flex items-center gap-1.5 border-2 border-white dark:border-slate-900 select-none my-1 shrink-0 animate-in fade-in zoom-in-95 duration-100 whitespace-nowrap">
                        <span>{dropTargetInfo.position === 'left' ? '⬅ Place Next To' : 'Place Next To ➡'}</span>
                      </div>
                      <div className="flex-1 w-0.5 bg-blue-500 dark:bg-blue-400 shadow-xs" />
                    </div>
                  </div>
                ) : dropTargetInfo ? (
                  <div
                    className="absolute left-6 right-6 z-40 pointer-events-none flex items-center justify-center transition-all duration-100 ease-out"
                    style={{
                      top: `${dropTargetInfo.yOffset}px`,
                      transform: 'translateY(-50%)',
                    }}
                  >
                    <div className="w-full relative flex items-center justify-center h-0">
                      <div className="flex-1 h-0.5 bg-blue-500 dark:bg-blue-400 shadow-xs" />
                      <div className="relative px-3.5 py-1 rounded-full bg-blue-600 text-white text-[11px] font-bold shadow-md flex items-center gap-1.5 border-2 border-white dark:border-slate-900 select-none mx-2 shrink-0 animate-in fade-in zoom-in-95 duration-100">
                        <span className="text-[10px]">⬇</span>
                        <span>Drop it here</span>
                      </div>
                      <div className="flex-1 h-0.5 bg-blue-500 dark:bg-blue-400 shadow-xs" />
                    </div>
                  </div>
                ) : null}

                {/* Scalloped paper tear styling for thermal rolls */}
                {isThermalRoll && (
                  <div className="absolute top-0 left-0 right-0 h-1.5 bg-repeat-x bg-[radial-gradient(circle,_#cbd5e1_1px,_transparent_1px)] bg-[size:8px_4px]" />
                )}

                {/* Injected custom CSS strictly scoped to editable canvas container */}
                <style>{scopedCss}</style>

                {/* 
                  THE WYSIWYG EDITABLE ROOT
                */}
                <div
                  ref={editableRef}
                  data-canvas-root="true"
                  contentEditable
                  suppressContentEditableWarning
                  onBeforeInput={handleBeforeInput}
                  onInput={handleInput}
                  onKeyDown={handleKeyDown}
                  onKeyUp={handleKeyUp}
                  onMouseUp={saveSelection}
                  onCut={() => {
                    isDeletingRef.current = true;
                    setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
                    setTimeout(() => {
                      isDeletingRef.current = false;
                      syncDomContent();
                    }, 50);
                  }}
                  onPaste={handlePaste}
                  onClick={handleCanvasClick}
                  onDoubleClick={(e) => {
                    const target = e.target as HTMLElement;
                    // 1. Double clicking on table cell (cell box) selects its whole content
                    const cell = target.closest('td, th') as HTMLTableCellElement | null;
                    if (cell && editableRef.current?.contains(cell)) {
                      e.preventDefault();
                      const sel = window.getSelection();
                      if (sel) {
                        const range = document.createRange();
                        range.selectNodeContents(cell);
                        sel.removeAllRanges();
                        sel.addRange(range);
                        saveSelection();
                      }
                      return;
                    }
                    // 2. Double clicking on checkbox or label selects its content
                    const checkboxEl = target.closest('[data-block="checkbox"], input[type="checkbox"], label') as HTMLElement | null;
                    if (checkboxEl && editableRef.current?.contains(checkboxEl)) {
                      e.preventDefault();
                      const sel = window.getSelection();
                      if (sel) {
                        const range = document.createRange();
                        range.selectNodeContents(checkboxEl);
                        sel.removeAllRanges();
                        sel.addRange(range);
                        saveSelection();
                      }
                      return;
                    }
                  }}
                  onFocus={saveSelection}
                  onDragStart={() => {
                    // Instantly hide stale component overlays whenever content is dragged
                    setBlockOverlayRect(null);
                    setActiveBlockEl(null);
                    setActiveButtonEl(null);
                    setSelectedImageEl(null);
                  }}
                  onDragOver={handleCanvasDragOver}
                  onDragLeave={handleCanvasDragLeave}
                  onDrop={handleCanvasDrop}
                  onMouseMove={(e) => {
                    const target = e.target as HTMLElement;
                    if (!target.closest('table') && !target.closest('[data-table-toolbar="true"]')) {
                      if (hoveredTableEl && activeBlockType !== 'table' && !activeTableEl) {
                        setHoveredTableEl(null);
                        setTableOverlayRect(null);
                      }
                    }
                  }}
                  onMouseLeave={(e) => {
                    const related = e.relatedTarget as HTMLElement | null;
                    if (related && !related.closest('table') && !related.closest('[data-table-toolbar="true"]')) {
                      if (activeBlockType !== 'table' && !activeTableEl) {
                        setHoveredTableEl(null);
                        setTableOverlayRect(null);
                      }
                    }
                  }}
                  className="outline-none w-full max-w-full box-border"
                  style={{
                    width: '100%',
                    maxWidth: '100%',
                    minHeight: `${Math.max(500, canvasMinHeightPx - documentPaddingPx * 2)}px`,
                    boxSizing: 'border-box',
                    margin: 0,
                    padding: 0,
                  }}
                />

                {/* Interactive Image Resize Overlay with 4 Corner Dots & Action Bar */}
                {selectedImageEl && imageOverlayRect && (
                  <div
                    data-image-overlay="true"
                    className="absolute pointer-events-none z-50 border-2 border-blue-500 rounded-xs select-none"
                    style={{
                      top: `${imageOverlayRect.top}px`,
                      left: `${imageOverlayRect.left}px`,
                      width: `${imageOverlayRect.width}px`,
                      height: `${imageOverlayRect.height}px`,
                    }}
                  >
                    {/* Floating Action Bar */}
                    {(() => {
                      const paperW = paperWidthRef.current || canvasWidthPx || 794;
                      const estimatedImageBarW = 390;
                      const minPaperLeft = 12;
                      const maxPaperLeft = Math.max(minPaperLeft, paperW - estimatedImageBarW - 12);
                      const targetPaperLeft = Math.max(minPaperLeft, Math.min(maxPaperLeft, imageOverlayRect.left));
                      const imageToolbarLeft = targetPaperLeft - imageOverlayRect.left;
                      const isImageInTable = Boolean(selectedImageEl?.closest('table'));
                      const imageBarTop = isImageInTable || imageOverlayRect.top < 45
                        ? `${imageOverlayRect.height + 8}px`
                        : '-42px';

                      return (
                        <div
                          className="absolute bg-white/95 dark:bg-slate-800/95 text-slate-800 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700/90 rounded-lg px-1.5 py-1 flex items-center gap-1 shadow-xl text-xs z-60 pointer-events-auto backdrop-blur-md whitespace-nowrap"
                          style={{
                            left: `${imageToolbarLeft}px`,
                            top: imageBarTop,
                          }}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseMove={(e) => e.stopPropagation()}
                          onMouseEnter={(e) => {
                            e.stopPropagation();
                            setHoveredColIndex(null);
                            setHoveredRowIndex(null);
                            setHoveredTableEl(null);
                          }}
                        >
                      {/* Group 1: Image Quick Actions */}
                      <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={handleSetImageFullRow}
                          className="h-5.5 px-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1 cursor-pointer text-[10px] transition-colors"
                          title="Place Image in Full Row (100% width)"
                        >
                          <Maximize2 className="h-2.5 w-2.5" />
                          <span>Full Row</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openImageSettingsForElement(selectedImageEl)}
                          className="h-5.5 px-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1 cursor-pointer text-[10px] transition-colors"
                          title="Edit Image Properties (Crop, Border, Transparency, Full Page)"
                        >
                          <Settings className="h-2.5 w-2.5 text-emerald-600" />
                          <span>Settings</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            openImageSettingsForElement(selectedImageEl);
                            setIsCroppingManual(true);
                          }}
                          className="h-5.5 px-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1 cursor-pointer text-[10px] transition-colors"
                          title="Crop Image (Square, 4:3, 16:9, or Manual Area)"
                        >
                          <Crop className="h-2.5 w-2.5" />
                          <span>Crop</span>
                        </button>
                      </div>

                      {/* Group 2: Size, Align, Layout Dropdowns */}
                      <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-0.5 shrink-0">
                        {/* Size Dropdown */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setFloatingImageSizeOpen(!floatingImageSizeOpen);
                              setFloatingImageAlignOpen(false);
                              setFloatingImageLayoutOpen(false);
                            }}
                            className="h-5.5 px-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1 cursor-pointer text-[10px] transition-colors"
                            title="Image Width & Column Presets"
                          >
                            <span>{selectedImageEl.style.width || 'Size'}</span>
                            <ChevronDown className="h-2.5 w-2.5 text-slate-400" />
                          </button>

                          {floatingImageSizeOpen && (
                            <div
                              className="absolute top-full mt-1.5 left-0 bg-white border border-slate-200 text-slate-800 rounded-xl shadow-2xl p-2 z-70 text-xs w-48 animate-in fade-in-50 duration-100 flex flex-col gap-2 select-none"
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseMove={(e) => e.stopPropagation()}
                              onMouseEnter={(e) => {
                                e.stopPropagation();
                                setHoveredColIndex(null);
                                setHoveredRowIndex(null);
                                setHoveredTableEl(null);
                              }}
                            >
                              <div>
                                <div className="text-[10px] text-slate-500 font-semibold uppercase mb-1">Image Size</div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSetImageFullRow();
                                    setFloatingImageSizeOpen(false);
                                  }}
                                  className="w-full py-1 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-center cursor-pointer text-[11px] flex items-center justify-center gap-1 shadow-xs mb-1.5"
                                >
                                  <Maximize2 className="h-3 w-3" />
                                  <span>Full Row (100% Width)</span>
                                </button>
                                <div className="grid grid-cols-4 gap-1">
                                  {(['25%', '50%', '75%', '100%'] as const).map((w) => (
                                    <button
                                      key={w}
                                      type="button"
                                      onClick={() => {
                                        if (w === '100%') {
                                          handleSetImageFullRow();
                                        } else {
                                          const parentCol = (selectedImageEl.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"], td, th') as HTMLElement | null);
                                          selectedImageEl.style.width = w;
                                          selectedImageEl.style.maxWidth = '100%';
                                          selectedImageEl.style.height = 'auto';
                                          selectedImageEl.style.aspectRatio = 'auto';
                                          if (!parentCol) {
                                            const parentBlock = (selectedImageEl.closest('[data-block="image"]') as HTMLElement) || selectedImageEl.parentElement;
                                            if (parentBlock && parentBlock !== selectedImageEl && parentBlock !== editableRef.current) {
                                              parentBlock.style.width = w;
                                              parentBlock.style.maxWidth = '100%';
                                              parentBlock.style.minWidth = '0px';
                                              parentBlock.style.display = 'inline-block';
                                              parentBlock.style.aspectRatio = 'auto';
                                            }
                                          }
                                          setImageOverlayRect(getRelativeRect(selectedImageEl));
                                          syncDomContent();
                                        }
                                        setFloatingImageSizeOpen(false);
                                      }}
                                      className="px-1 py-1 rounded bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-[10.5px] font-medium text-center cursor-pointer"
                                    >
                                      {w}
                                    </button>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const w = selectedImageEl.offsetWidth || 100;
                                    selectedImageEl.style.width = `${w}px`;
                                    selectedImageEl.style.height = `${w}px`;
                                    selectedImageEl.style.aspectRatio = '1 / 1';
                                    selectedImageEl.style.objectFit = 'contain';
                                    setImageOverlayRect(getRelativeRect(selectedImageEl));
                                    syncDomContent();
                                    setFloatingImageSizeOpen(false);
                                  }}
                                  className="w-full mt-1.5 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200/60 font-medium text-center cursor-pointer text-[11px]"
                                  title="Force 1:1 square aspect ratio"
                                >
                                  1:1 Square
                                </button>
                              </div>

                              {/* Column Presets if inside a column */}
                              {(() => {
                                const parentCol = selectedImageEl.closest('[data-block="columns"] > div, [data-block="image-text"] > div, [data-col="true"]') as HTMLElement | null;
                                const parentRow = parentCol ? getActiveRowContainer(parentCol) : null;
                                if (!parentCol || !parentRow) return null;
                                return (
                                  <div>
                                    <div className="text-[10px] text-slate-500 font-semibold uppercase mb-1">Column Width</div>
                                    <div className="grid grid-cols-2 gap-1 mb-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          parentCol.style.flex = '0 0 25%';
                                          parentCol.style.maxWidth = '25%';
                                          parentCol.style.width = '25%';
                                          const siblings = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
                                          if (siblings.length === 2) {
                                            const other = siblings.find((c) => c !== parentCol);
                                            if (other) {
                                              other.style.flex = '0 0 75%';
                                              other.style.maxWidth = '75%';
                                              other.style.width = '75%';
                                            }
                                          }
                                          setImageOverlayRect(getRelativeRect(selectedImageEl));
                                          syncDomContent();
                                          setFloatingImageSizeOpen(false);
                                        }}
                                        className="px-1.5 py-1 rounded bg-slate-100 hover:bg-blue-600 hover:text-white text-[11px] font-medium text-center cursor-pointer text-slate-700"
                                      >
                                        Col 25%
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          parentCol.style.flex = '0 0 33.33%';
                                          parentCol.style.maxWidth = '33.33%';
                                          parentCol.style.width = '33.33%';
                                          const siblings = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
                                          if (siblings.length === 2) {
                                            const other = siblings.find((c) => c !== parentCol);
                                            if (other) {
                                              other.style.flex = '0 0 66.67%';
                                              other.style.maxWidth = '66.67%';
                                              other.style.width = '66.67%';
                                            }
                                          }
                                          setImageOverlayRect(getRelativeRect(selectedImageEl));
                                          syncDomContent();
                                          setFloatingImageSizeOpen(false);
                                        }}
                                        className="px-1.5 py-1 rounded bg-slate-100 hover:bg-blue-600 hover:text-white text-[11px] font-medium text-center cursor-pointer text-slate-700"
                                      >
                                        Col 33%
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveBlockEl(parentCol);
                                        updateElementSelectionAttrs(null, null, parentCol);
                                        setSelectedImageEl(null);
                                        setImageOverlayRect(null);
                                        setFloatingImageSizeOpen(false);
                                      }}
                                      className="w-full py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium text-center cursor-pointer"
                                    >
                                      Select Column
                                    </button>
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>

                        {/* Group 2: Single Option: Image Alignment & Spacing Menu */}
                        <div className="relative shrink-0" data-toolbar-dropdown="image-spacing-align">
                          <button
                            type="button"
                            onClick={() => {
                              setFloatingImageAlignOpen(!floatingImageAlignOpen);
                              setFloatingImageSizeOpen(false);
                              setFloatingImageLayoutOpen(false);
                            }}
                            className={`h-5.5 px-2 rounded-md flex items-center gap-1.5 text-[10px] font-semibold cursor-pointer transition-colors border ${
                              floatingImageAlignOpen
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                : 'border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                            title="Image Alignment & Spacing Menu"
                          >
                            <AlignCenter className={`h-3 w-3 ${floatingImageAlignOpen ? 'text-white' : 'text-blue-600 dark:text-blue-400'}`} />
                            <span>Align & Spacing</span>
                            <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                          </button>

                          {floatingImageAlignOpen && (
                            <div
                              className="absolute top-full mt-1.5 left-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl shadow-2xl p-2.5 z-70 text-xs w-56 animate-in fade-in-50 duration-100 flex flex-col gap-2.5 select-none"
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseMove={(e) => e.stopPropagation()}
                              onMouseEnter={(e) => {
                                e.stopPropagation();
                                setHoveredColIndex(null);
                                setHoveredRowIndex(null);
                                setHoveredTableEl(null);
                              }}
                            >
                              {/* Section 1: Horizontal Alignment */}
                              <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase mb-1.5">Horizontal Alignment</div>
                                <div className="grid grid-cols-3 gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectedImageEl.style.display = 'block';
                                      selectedImageEl.style.margin = '8px auto 8px 0';
                                      setImageOverlayRect(getRelativeRect(selectedImageEl));
                                      syncDomContent();
                                    }}
                                    className="py-1 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                                    title="Left"
                                  >
                                    <AlignLeft className="h-3 w-3" />
                                    <span>Left</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectedImageEl.style.display = 'block';
                                      selectedImageEl.style.margin = '8px auto';
                                      setImageOverlayRect(getRelativeRect(selectedImageEl));
                                      syncDomContent();
                                    }}
                                    className="py-1 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                                    title="Center"
                                  >
                                    <AlignCenter className="h-3 w-3" />
                                    <span>Center</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectedImageEl.style.display = 'block';
                                      selectedImageEl.style.margin = '8px 0 8px auto';
                                      setImageOverlayRect(getRelativeRect(selectedImageEl));
                                      syncDomContent();
                                    }}
                                    className="py-1 px-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                                    title="Right"
                                  >
                                    <AlignRight className="h-3 w-3" />
                                    <span>Right</span>
                                  </button>
                                </div>
                              </div>

                              {/* Section 2: Vertical Alignment & Placement */}
                              <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase mb-1.5">Vertical Alignment</div>
                                <div className="grid grid-cols-3 gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSetVerticalAlign('top');
                                    }}
                                    className="py-1 px-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer text-[10.5px] transition-colors"
                                    title="Align Top"
                                  >
                                    <AlignStartVertical className="h-3 w-3" />
                                    <span>Top</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSetVerticalAlign('middle');
                                    }}
                                    className="py-1 px-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer text-[10.5px] transition-colors"
                                    title="Align Middle"
                                  >
                                    <AlignCenterVertical className="h-3 w-3" />
                                    <span>Mid</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleSetVerticalAlign('bottom');
                                    }}
                                    className="py-1 px-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 cursor-pointer text-[10.5px] transition-colors"
                                    title="Align Bottom"
                                  >
                                    <AlignEndVertical className="h-3 w-3" />
                                    <span>Bot</span>
                                  </button>
                                </div>
                                {getActiveRowContainer(selectedImageEl) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handlePlaceBlockAboveRow();
                                      setFloatingImageAlignOpen(false);
                                    }}
                                    className="w-full mt-1.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white flex items-center gap-1.5 cursor-pointer text-[11px] text-left text-slate-700 dark:bg-slate-700 dark:text-slate-200 transition-colors"
                                    title="Extract image from row and place above it"
                                  >
                                    <ArrowUpToLine className="h-3 w-3 text-emerald-600" />
                                    <span>Place Above Row</span>
                                  </button>
                                )}
                              </div>

                              {/* Section 3: Vertical Spacing */}
                              <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                                <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                                  <span>Vertical Spacing</span>
                                  {/* Target Side Selector Pill: Bottom (Default) | Top | Both */}
                                  <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
                                    <button
                                      type="button"
                                      onClick={() => setSpacingTargetSide('bottom')}
                                      title="Apply vertical spacing to Bottom only"
                                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                        spacingTargetSide === 'bottom'
                                          ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                      }`}
                                    >
                                      Bottom
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSpacingTargetSide('top')}
                                      title="Apply vertical spacing to Top only"
                                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                        spacingTargetSide === 'top'
                                          ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                      }`}
                                    >
                                      Top
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSpacingTargetSide('both')}
                                      title="Apply vertical spacing to both Top and Bottom"
                                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                        spacingTargetSide === 'both'
                                          ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                      }`}
                                    >
                                      Both
                                    </button>
                                  </div>
                                </div>

                                {/* Current Spacing Indicator */}
                                {(() => {
                                  const curSpacing = getActiveBlockSpacing();
                                  return (
                                    <div className="flex items-center justify-between text-[9px] text-slate-400 dark:text-slate-500 mb-1.5 px-0.5">
                                      <span>
                                        Target: <strong className="text-blue-600 dark:text-blue-400 uppercase">{spacingTargetSide}</strong>
                                      </span>
                                      <span>
                                        {spacingTargetSide === 'bottom'
                                          ? `Current: ${curSpacing.bottom}px`
                                          : spacingTargetSide === 'top'
                                          ? `Current: ${curSpacing.top}px`
                                          : `Top: ${curSpacing.top}px · Bot: ${curSpacing.bottom}px`}
                                      </span>
                                    </div>
                                  );
                                })()}

                                <div className="grid grid-cols-2 gap-1 mb-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustBlockSpacing(-4)}
                                    className="py-1 px-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-700/50 dark:hover:bg-blue-950 flex items-center justify-center gap-1 text-[10.5px] font-medium border border-slate-200/60 dark:border-slate-600 cursor-pointer transition-colors"
                                    title={`Reduce ${spacingTargetSide} vertical space (-4px)`}
                                  >
                                    <FoldVertical className="h-2.5 w-2.5 text-blue-600" />
                                    <span>-4px Reduce</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustBlockSpacing(4)}
                                    className="py-1 px-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-700/50 dark:hover:bg-blue-950 flex items-center justify-center gap-1 text-[10.5px] font-medium border border-slate-200/60 dark:border-slate-600 cursor-pointer transition-colors"
                                    title={`Expand ${spacingTargetSide} vertical space (+4px)`}
                                  >
                                    <FoldVertical className="h-2.5 w-2.5 text-blue-600 rotate-180" />
                                    <span>+4px Expand</span>
                                  </button>
                                </div>
                                <div className="grid grid-cols-3 gap-1 text-[11px]">
                                  {[
                                    { label: '0px (None)', val: 0 },
                                    { label: '4px', val: 4 },
                                    { label: '8px', val: 8 },
                                    { label: '16px', val: 16 },
                                    { label: '24px', val: 24 },
                                    { label: '36px', val: 36 },
                                  ].map((s) => {
                                    const curSpacing = getActiveBlockSpacing();
                                    const isCurrent =
                                      spacingTargetSide === 'bottom'
                                        ? curSpacing.bottom === s.val
                                        : spacingTargetSide === 'top'
                                        ? curSpacing.top === s.val
                                        : curSpacing.top === s.val && curSpacing.bottom === s.val;

                                    return (
                                      <button
                                        key={s.label}
                                        type="button"
                                        onClick={() => {
                                          if (spacingTargetSide === 'bottom') {
                                            handleSetBlockSpacing(null, s.val);
                                          } else if (spacingTargetSide === 'top') {
                                            handleSetBlockSpacing(s.val, null);
                                          } else {
                                            handleSetBlockSpacing(s.val, s.val);
                                          }
                                          setFloatingImageAlignOpen(false);
                                        }}
                                        className={`py-1 px-1 rounded text-center border text-[10.5px] cursor-pointer transition-colors ${
                                          isCurrent
                                            ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold dark:bg-blue-950 dark:border-blue-600 dark:text-blue-300'
                                            : 'border-slate-100 dark:border-slate-700 hover:bg-blue-50/60 hover:text-blue-600 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-200'
                                        }`}
                                      >
                                        {s.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Group 3: Layout Dropdown */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => {
                              setFloatingImageLayoutOpen(!floatingImageLayoutOpen);
                              setFloatingImageSizeOpen(false);
                              setFloatingImageAlignOpen(false);
                            }}
                            className="h-5.5 px-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1 cursor-pointer text-[10px] transition-colors"
                            title="Layout Mode"
                          >
                            <Columns className="h-2.5 w-2.5" />
                            <span>Layout</span>
                            <ChevronDown className="h-2.5 w-2.5 text-slate-400" />
                          </button>

                          {floatingImageLayoutOpen && (
                            <div
                              className="absolute top-full mt-1.5 left-0 bg-white border border-slate-200 text-slate-800 rounded-xl shadow-2xl p-1.5 z-70 text-xs w-40 animate-in fade-in-50 duration-100 flex flex-col gap-1 select-none"
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => e.stopPropagation()}
                              onMouseMove={(e) => e.stopPropagation()}
                              onMouseEnter={(e) => {
                                e.stopPropagation();
                                setHoveredColIndex(null);
                                setHoveredRowIndex(null);
                                setHoveredTableEl(null);
                              }}
                            >
                              {getActiveRowContainer(selectedImageEl) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handlePlaceBlockAboveRow();
                                    setFloatingImageLayoutOpen(false);
                                  }}
                                  className="px-2 py-1.5 rounded hover:bg-blue-600 hover:text-white text-slate-700 flex items-center gap-1.5 text-[11px] font-medium cursor-pointer text-left"
                                  title="Extract image from row and place above it"
                                >
                                  <ArrowUpToLine className="h-3 w-3 text-emerald-600" />
                                  <span>Place Above Row</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const parentBlock = (selectedImageEl.closest('[data-block]') as HTMLElement) || selectedImageEl;
                                  const nextBlock = parentBlock.nextElementSibling as HTMLElement | null;
                                  if (nextBlock) {
                                    combineBlocksIntoRow(parentBlock, nextBlock, '25-75');
                                    setImageOverlayRect(null);
                                    syncDomContent();
                                  }
                                  setFloatingImageLayoutOpen(false);
                                }}
                                className="px-2 py-1.5 rounded hover:bg-blue-600 hover:text-white text-slate-700 flex items-center gap-1.5 text-[11px] font-medium cursor-pointer text-left"
                              >
                                <Columns className="h-3 w-3 text-blue-600" />
                                <span>Same Row</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  selectedImageEl.style.float = 'left';
                                  selectedImageEl.style.display = 'inline-block';
                                  selectedImageEl.style.margin = '0 18px 12px 0';
                                  setImageOverlayRect(getRelativeRect(selectedImageEl));
                                  syncDomContent();
                                  setFloatingImageLayoutOpen(false);
                                }}
                                className="px-2 py-1.5 rounded hover:bg-blue-600 hover:text-white text-slate-700 text-[11px] font-medium cursor-pointer text-left"
                              >
                                Wrap Text
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  selectedImageEl.style.float = 'none';
                                  selectedImageEl.style.display = 'block';
                                  selectedImageEl.style.margin = '8px 0';
                                  setImageOverlayRect(getRelativeRect(selectedImageEl));
                                  syncDomContent();
                                  setFloatingImageLayoutOpen(false);
                                }}
                                className="px-2 py-1.5 rounded hover:bg-blue-600 hover:text-white text-slate-700 text-[11px] font-medium cursor-pointer text-left"
                              >
                                Block (No wrap)
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Group 4: Delete */}
                      <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 shrink-0">
                        <button
                          type="button"
                          title="Delete image (or press Backspace)"
                          onClick={() => {
                            selectedImageEl.remove();
                            setSelectedImageEl(null);
                            setImageOverlayRect(null);
                            syncDomContent();
                          }}
                          className="h-5.5 w-5.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 hover:text-red-700 flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })()}

                    {/* 4 Corner Resize Handles ("Dots to Expand") */}
                    <div
                      onPointerDown={(e) => handleStartResize(e, 'nw')}
                      className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-full cursor-nwse-resize hover:scale-125 transition-transform shadow-md pointer-events-auto"
                      title="Drag to resize"
                    />
                    <div
                      onPointerDown={(e) => handleStartResize(e, 'ne')}
                      className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-full cursor-nesw-resize hover:scale-125 transition-transform shadow-md pointer-events-auto"
                      title="Drag to resize"
                    />
                    <div
                      onPointerDown={(e) => handleStartResize(e, 'sw')}
                      className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-full cursor-nesw-resize hover:scale-125 transition-transform shadow-md pointer-events-auto"
                      title="Drag to resize"
                    />
                    <div
                      onPointerDown={(e) => handleStartResize(e, 'se')}
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-full cursor-nwse-resize hover:scale-125 transition-transform shadow-md pointer-events-auto"
                      title="Drag to resize"
                    />
                  </div>
                )}

                {/* Interactive Table Row & Column Controls and Column Resizing Splitters */}
                {(() => {
                  if (selectedImageEl) return null;
                  const tableEl = (activeBlockType === 'table' && activeBlockEl ? (activeBlockEl.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl.closest('table') as HTMLTableElement | null)) : null) ||
                    (activeTableEl && editableRef.current?.contains(activeTableEl) ? activeTableEl : null);
                  if (!tableEl) return null;
                  const currentTableRect = getRelativeRect(tableEl) || tableOverlayRect || blockOverlayRect;
                  if (!currentTableRect) return null;
                  const directRows = Array.from(tableEl.rows);
                  if (directRows.length === 0) return null;
                  const firstRowCells = Array.from(directRows[0].cells);
                  const effectiveRect = currentTableRect;

                  const isAnyPopoverOpen = blockSpacingOpen || tableHeightMenuOpen || floatingImageAlignOpen || floatingImageSizeOpen || floatingImageLayoutOpen || floatingWidthDropdownOpen || floatingAlignDropdownOpen;

                  return (
                    <div
                      data-table-toolbar="true"
                      className={`z-30 ${isAnyPopoverOpen ? 'pointer-events-none' : 'pointer-events-auto'}`}
                    >
                      {/* Top Column Hover Controls */}
                      <div className={`absolute z-35 flex ${isAnyPopoverOpen ? 'pointer-events-none' : 'pointer-events-auto'}`} style={{ top: `${effectiveRect.top - 28}px`, left: `${effectiveRect.left}px`, width: `${effectiveRect.width}px` }}>
                        {firstRowCells.map((cell, cIdx) => {
                          const cRect = getRelativeRect(cell);
                          if (!cRect) return null;
                          const isHovered = !isAnyPopoverOpen && hoveredColIndex === cIdx;
                          return (
                            <div
                              key={`col-arrow-${cIdx}`}
                              className={`absolute flex items-center justify-center transition-all ${
                                isHovered ? 'z-35 overflow-visible' : 'z-30 overflow-hidden'
                              }`}
                              style={{
                                left: `${cRect.left - effectiveRect.left}px`,
                                width: `${cRect.width}px`,
                                height: '26px',
                              }}
                              onMouseEnter={() => !isAnyPopoverOpen && setHoveredColIndex(cIdx)}
                              onMouseLeave={() => setHoveredColIndex(null)}
                            >
                              <div
                                className={`flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-t-md shadow-xs px-1 py-0.5 text-[10px] text-slate-700 dark:text-slate-200 transition-all ${
                                  isHovered ? 'ring-2 ring-blue-400 shadow-md scale-105 z-50' : 'max-w-full'
                                }`}
                              >
                                <span className="font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-0.5 shrink-0 px-0.5">
                                  <ArrowDown className="h-3 w-3 shrink-0" />
                                  <span>{cIdx + 1}</span>
                                </span>
                                {/* Column Delete Button - Always accessible! */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteColumnAtIndex(cIdx);
                                  }}
                                  title={`Delete Column ${cIdx + 1}`}
                                  className="p-0.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 hover:text-red-700 transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="h-3 w-3 shrink-0" />
                                </button>
                                {/* Column Vertical Align Toggle - Always accessible! */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const curV = cell.style.verticalAlign;
                                    const nextV = curV === 'top' ? 'middle' : curV === 'middle' ? 'bottom' : 'top';
                                    Array.from(directRows).forEach((row) => {
                                      if (row.cells[cIdx]) {
                                        row.cells[cIdx].style.verticalAlign = nextV;
                                        row.cells[cIdx].querySelectorAll('img, p, div').forEach((child) => {
                                          if (child instanceof HTMLElement) {
                                            child.style.verticalAlign = nextV;
                                            if (nextV === 'top') child.style.marginTop = '0';
                                          }
                                        });
                                      }
                                    });
                                    syncDomContent();
                                    showEditorToast(`Column ${cIdx + 1} vertical align: ${nextV}`, true);
                                  }}
                                  title={`Vertical Align Column ${cIdx + 1} (Top / Middle / Bottom)`}
                                  className="p-0.5 rounded text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer shrink-0"
                                >
                                  <AlignStartVertical className="h-3 w-3 shrink-0" />
                                </button>
                                {/* Add Column Right */}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAddColumnAtIndex(cIdx, 'right');
                                  }}
                                  title="Add Column to the Right"
                                  className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 px-1 py-0.2 rounded font-bold cursor-pointer shrink-0 text-xs"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Left Row Hover Arrows */}
                      <div className={`absolute z-35 ${isAnyPopoverOpen ? 'pointer-events-none' : 'pointer-events-auto'}`} style={{ top: `${effectiveRect.top}px`, left: `${effectiveRect.left - 72}px`, width: '70px', height: `${effectiveRect.height}px` }}>
                        {directRows.map((r, rIdx) => {
                          const rRect = getRelativeRect(r);
                          if (!rRect) return null;
                          return (
                            <div
                              key={`row-arrow-${rIdx}`}
                              className="absolute right-0 flex items-center justify-end pr-1 transition-all"
                              style={{ top: `${rRect.top - effectiveRect.top}px`, height: `${rRect.height}px`, width: '70px' }}
                              onMouseEnter={() => !isAnyPopoverOpen && setHoveredRowIndex(rIdx)}
                              onMouseLeave={() => setHoveredRowIndex(null)}
                            >
                              <div className="flex items-center gap-0.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-l-md shadow-xs px-1 py-0.5 text-[10px] text-slate-700 dark:text-slate-200">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteRowAtIndex(rIdx);
                                  }}
                                  title={`Delete Row ${rIdx + 1}`}
                                  className="flex items-center gap-1 hover:text-red-600 dark:hover:text-red-400 font-semibold cursor-pointer px-1 py-0.2 rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                >
                                  <ArrowRight className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                                  <span>{rIdx + 1}</span>
                                  <Trash2 className="h-3 w-3 text-red-500 hover:text-red-700" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAddRowAtIndex(rIdx, 'below');
                                  }}
                                  title="Add Row Below"
                                  className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 px-1 py-0.2 rounded font-bold cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Interactive Column Resize Handles (Splitters between and at edges of columns) */}
                      {firstRowCells.map((cell, cIdx) => {
                        const cRect = getRelativeRect(cell);
                        if (!cRect) return null;
                        const handleX = cRect.left + cRect.width;
                        const isResizingThis = activeResizingColIndex === cIdx;
                        const isLastCol = cIdx === firstRowCells.length - 1;
                        return (
                          <div
                            key={`col-resize-${cIdx}`}
                            className={`absolute z-35 group cursor-col-resize select-none transition-opacity ${
                              isAnyPopoverOpen || (activeResizingColIndex !== null && !isResizingThis) ? 'pointer-events-none opacity-30' : 'pointer-events-auto'
                            }`}
                            style={{
                              left: `${handleX - 8}px`,
                              top: `${effectiveRect.top - 24}px`,
                              width: '16px',
                              height: `${effectiveRect.height + 24}px`,
                            }}
                            title={isLastCol ? 'Drag to resize table width' : `Drag to resize between Column ${cIdx + 1} and Column ${cIdx + 2}`}
                            onPointerDown={(e) => handleTableColResizeStart(e, tableEl, cIdx)}
                          >
                            {/* Vertical splitter line */}
                            <div
                              className={`w-[2px] h-full mx-auto transition-colors ${
                                isResizingThis
                                  ? 'bg-blue-600 shadow-sm'
                                  : 'bg-transparent group-hover:bg-blue-500 group-active:bg-blue-600'
                              }`}
                            />

                            {/* Top Floating Expand Badge with MoveHorizontal (<->) icon */}
                            <div
                              className={`absolute -top-3 left-1/2 -translate-x-1/2 h-5.5 px-1.5 rounded-md bg-blue-600 text-white shadow-md border border-white dark:border-slate-800 transition-all flex items-center justify-center gap-0.5 pointer-events-none z-35 ${
                                isResizingThis
                                  ? 'opacity-100 scale-105 ring-2 ring-blue-300'
                                  : 'opacity-0 group-hover:opacity-100 group-active:opacity-100 scale-90 group-hover:scale-100'
                              }`}
                            >
                              <MoveHorizontal className="h-3 w-3 text-white stroke-[2.5]" />
                            </div>

                            {/* Center Floating Expand Badge along the vertical table border */}
                            <div
                              className={`absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-blue-600 text-white shadow-lg border-2 border-white dark:border-slate-800 transition-all flex items-center justify-center pointer-events-none z-35 ${
                                isResizingThis
                                  ? 'opacity-100 scale-110 ring-2 ring-blue-300'
                                  : 'opacity-0 group-hover:opacity-100 group-active:opacity-100 scale-90 group-hover:scale-100'
                              }`}
                            >
                              <MoveHorizontal className="h-3.5 w-3.5 text-white stroke-[2.5]" />
                            </div>
                          </div>
                        );
                      })}

                      {/* Interactive Row / Column Height Resize Handles (Horizontal Splitters between and at bottom of rows) */}
                      {directRows.map((row, rIdx) => {
                        const rRect = getRelativeRect(row);
                        if (!rRect) return null;
                        const handleY = rRect.top + rRect.height - effectiveRect.top;
                        const isResizingThis = activeResizingRowIndex === rIdx;
                        return (
                          <div
                            key={`row-resize-${rIdx}`}
                            className={`absolute z-35 group cursor-row-resize select-none transition-opacity ${
                              isAnyPopoverOpen || (activeResizingRowIndex !== null && !isResizingThis) ? 'pointer-events-none opacity-30' : 'pointer-events-auto'
                            }`}
                            style={{
                              left: `${effectiveRect.left - 24}px`,
                              top: `${effectiveRect.top + handleY - 8}px`,
                              width: `${effectiveRect.width + 24}px`,
                              height: '16px',
                            }}
                            title={`Drag to resize Row ${rIdx + 1} & Column height`}
                            onPointerDown={(e) => handleTableRowResizeStart(e, tableEl, rIdx)}
                          >
                            {/* Horizontal splitter line */}
                            <div
                              className={`h-[2px] w-full my-auto transition-colors ${
                                isResizingThis
                                  ? 'bg-blue-600 shadow-sm'
                                  : 'bg-transparent group-hover:bg-blue-500 group-active:bg-blue-600'
                              }`}
                            />

                            {/* Left Floating Expand Badge with MoveVertical icon */}
                            <div
                              className={`absolute top-1/2 -translate-y-1/2 -left-3 w-5.5 h-5.5 rounded-md bg-blue-600 text-white shadow-md border border-white dark:border-slate-800 transition-all flex items-center justify-center pointer-events-none z-50 ${
                                isResizingThis
                                  ? 'opacity-100 scale-105 ring-2 ring-blue-300'
                                  : 'opacity-0 group-hover:opacity-100 group-active:opacity-100 scale-90 group-hover:scale-100'
                              }`}
                            >
                              <MoveVertical className="h-3 w-3 text-white stroke-[2.5]" />
                            </div>

                            {/* Center Floating Expand Badge along the horizontal row border */}
                            <div
                              className={`absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-blue-600 text-white shadow-lg border-2 border-white dark:border-slate-800 transition-all flex items-center justify-center pointer-events-none z-50 ${
                                isResizingThis
                                  ? 'opacity-100 scale-110 ring-2 ring-blue-300'
                                  : 'opacity-0 group-hover:opacity-100 group-active:opacity-100 scale-90 group-hover:scale-100'
                              }`}
                            >
                              <MoveVertical className="h-3.5 w-3.5 text-white stroke-[2.5]" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Interactive Component / Block Resize Overlay with Handles & Dimensions */}
                {activeBlockEl && blockOverlayRect && !selectedImageEl && (
                  <div
                    data-block-resize-overlay="true"
                    className="absolute pointer-events-none z-50 select-none border-2 border-blue-500 rounded-xs"
                    style={{
                      top: `${blockOverlayRect.top - 2}px`,
                      left: `${blockOverlayRect.left - 2}px`,
                      width: `${blockOverlayRect.width + 4}px`,
                      height: `${blockOverlayRect.height + 4}px`,
                    }}
                  >
                    {/* Floating Action Bar OUTSIDE of the editable content area */}
                    {(() => {
                      const paperW = paperWidthRef.current || canvasWidthPx || 794;
                      const estimatedToolbarWidth = 360;
                      const minPaperLeft = 12;
                      const maxPaperLeft = Math.max(minPaperLeft, paperW - estimatedToolbarWidth - 12);
                      const targetPaperLeft = Math.max(minPaperLeft, Math.min(maxPaperLeft, blockOverlayRect.left));
                      const barLeft = targetPaperLeft - (blockOverlayRect.left - 2);

                      const tableTarget = (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || activeTableEl;
                      const isLineItems = activeBlockType === 'line-items' || !!(
                        (activeBlockEl && (activeBlockEl.getAttribute('data-line-items') === 'true' || activeBlockEl.getAttribute('data-block') === 'line-items' || activeBlockEl.querySelector('[data-line-items="true"]'))) ||
                        (tableTarget && (tableTarget.getAttribute('data-line-items') === 'true' || (tableTarget.innerHTML || '').includes('lines.')))
                      );
                      const isTableComponent = activeBlockType === 'table' || isLineItems || !!tableTarget || activeBlockEl?.tagName === 'TABLE' || !!activeBlockEl?.closest('table');

                      // For table components, toolbar comes at the bottom side as column customization option is at the top
                      const barTop = isTableComponent
                        ? `${blockOverlayRect.height + 8}px`
                        : (blockOverlayRect.top < 44 ? `${blockOverlayRect.height + 8}px` : '-42px');

                      return (
                        <div
                          data-block-toolbar="true"
                          className="absolute flex items-center gap-1 bg-white/95 dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/90 shadow-xl rounded-lg px-1.5 py-1 pointer-events-auto z-60 backdrop-blur-md text-slate-700 dark:text-slate-200 whitespace-nowrap"
                          style={{
                            top: barTop,
                            left: `${barLeft}px`,
                          }}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                          onMouseMove={(e) => e.stopPropagation()}
                          onMouseEnter={(e) => {
                            e.stopPropagation();
                            setHoveredColIndex(null);
                            setHoveredRowIndex(null);
                            setHoveredTableEl(null);
                          }}
                        >
                          {/* Group 1: Drag & Drop Move + Component Type Badge */}
                          <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-1 shrink-0">
                            <div
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                e.dataTransfer.setData('text/plain', 'canvas-block-move');
                                e.dataTransfer.effectAllowed = 'copyMove';
                                draggedCanvasBlockRef.current = activeBlockEl;
                                try {
                                  const target = e.currentTarget as HTMLElement;
                                  if (target && e.dataTransfer.setDragImage) {
                                    e.dataTransfer.setDragImage(target, Math.round(target.offsetWidth / 2), Math.round(target.offsetHeight / 2));
                                  }
                                } catch {}
                                setBlockOverlayRect(null);
                                setActiveBlockEl(null);
                              }}
                              onDragEnd={() => {
                                draggedCanvasBlockRef.current = null;
                                setDropTargetInfo(null);
                                setBlockOverlayRect(null);
                                setActiveBlockEl(null);
                              }}
                              className="h-5.5 px-1.5 rounded bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white flex items-center gap-1 text-[10px] font-semibold cursor-grab active:cursor-grabbing shadow-2xs pointer-events-auto transition-transform hover:scale-102"
                              title="Drag and drop to reorder this component"
                            >
                              <Move className="h-2.5 w-2.5" />
                              <span>Move</span>
                            </div>

                            {(() => {
                              const tableTarget = (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || activeTableEl;
                              const isLineItems = activeBlockType === 'line-items' || !!(
                                (activeBlockEl && (activeBlockEl.getAttribute('data-line-items') === 'true' || activeBlockEl.getAttribute('data-block') === 'line-items' || activeBlockEl.querySelector('[data-line-items="true"]'))) ||
                                (tableTarget && (tableTarget.getAttribute('data-line-items') === 'true' || (tableTarget.innerHTML || '').includes('lines.')))
                              );
                              return (
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                                  {isLineItems ? 'Line Items' : (activeBlockType === 'table' ? 'Table' : /^h[1-6]$/i.test(activeBlockType) ? activeBlockType.toUpperCase() : activeBlockType)}
                                </span>
                              );
                            })()}
                          </div>

                          {/* Group 2: Contextual Tools (Specific to Component Type) */}
                          {(activeBlockType === 'table' || isTableComponent) && (
                            <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-0.5 shrink-0">
                              <div className="relative shrink-0" data-toolbar-dropdown="table-height">
                                <button
                                  type="button"
                                  onClick={() => setTableHeightMenuOpen(!tableHeightMenuOpen)}
                                  title="Table Row / Column Height Options Menu"
                                  className={`h-5.5 px-2 rounded-md flex items-center gap-1.5 text-[10px] font-semibold cursor-pointer transition-colors border ${
                                    tableHeightMenuOpen
                                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                      : 'border-transparent hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400'
                                  }`}
                                >
                                  <MoveVertical className={tableHeightMenuOpen ? "h-2.5 w-2.5 text-white" : "h-2.5 w-2.5 text-blue-600 dark:text-blue-400"} />
                                  <span>Height</span>
                                  <ChevronDown className="h-2 w-2 opacity-60" />
                                </button>

                                {tableHeightMenuOpen && (() => {
                                  const table = (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.querySelector('table') as HTMLTableElement | null)) || activeTableEl;
                                  const rows = table ? Array.from(table.rows) : [];
                                  const targetRow = (activeTableCellEl?.closest('tr') as HTMLTableRowElement | null) || rows[0];
                                  const curHeight = targetRow ? (targetRow.offsetHeight || parseFloat(targetRow.style.height) || 40) : 40;
                                  const selectedRowIdx = targetRow && rows.indexOf(targetRow) >= 0 ? rows.indexOf(targetRow) + 1 : 1;

                                  return (
                                    <div
                                      className="absolute top-full left-0 mt-1.5 w-60 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2.5 z-70 text-xs space-y-2.5 animate-in fade-in-50 duration-100 select-none"
                                      onClick={(e) => e.stopPropagation()}
                                      onPointerDown={(e) => e.stopPropagation()}
                                      onMouseMove={(e) => e.stopPropagation()}
                                      onMouseEnter={(e) => {
                                        e.stopPropagation();
                                        setHoveredColIndex(null);
                                        setHoveredRowIndex(null);
                                        setHoveredTableEl(null);
                                      }}
                                    >
                                      {/* Header: Title and Active Height */}
                                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                                        <span>Row Height</span>
                                        <span className="text-[10px] text-blue-600 dark:text-blue-400 font-mono font-bold">
                                          {curHeight}px
                                        </span>
                                      </div>

                                      {/* Section 1: Quick Adjust (Increase & Decrease) */}
                                      <div>
                                        <div className="text-[9.5px] uppercase font-semibold text-slate-400 dark:text-slate-500 mb-1">
                                          Quick Adjust
                                        </div>
                                        <div className="grid grid-cols-2 gap-1 mb-1">
                                          <button
                                            type="button"
                                            onClick={() => handleAdjustTableRowHeight(-20)}
                                            title="Decrease Column / Row Height (-20px)"
                                            className="py-1 px-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-700/50 dark:hover:bg-blue-950 flex items-center justify-center gap-1 text-[10.5px] font-medium border border-slate-200/60 dark:border-slate-600 cursor-pointer"
                                          >
                                            <FoldVertical className="h-2.5 w-2.5 text-blue-600" />
                                            <span>-20px Reduce</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleAdjustTableRowHeight(20)}
                                            title="Increase Column / Row Height (+20px)"
                                            className="py-1 px-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-700/50 dark:hover:bg-blue-950 flex items-center justify-center gap-1 text-[10.5px] font-medium border border-slate-200/60 dark:border-slate-600 cursor-pointer"
                                          >
                                            <ArrowUpToLine className="h-2.5 w-2.5 text-blue-600 rotate-180" />
                                            <span>+20px Expand</span>
                                          </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-1">
                                          <button
                                            type="button"
                                            onClick={() => handleAdjustTableRowHeight(-5)}
                                            title="Fine Decrease (-5px)"
                                            className="py-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1 text-[10px] border border-slate-200/50 dark:border-slate-600 cursor-pointer"
                                          >
                                            <Minus className="h-2.5 w-2.5 text-slate-500" />
                                            <span>-5px Fine</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleAdjustTableRowHeight(5)}
                                            title="Fine Increase (+5px)"
                                            className="py-1 px-1.5 rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1 text-[10px] border border-slate-200/50 dark:border-slate-600 cursor-pointer"
                                          >
                                            <Plus className="h-2.5 w-2.5 text-slate-500" />
                                            <span>+5px Fine</span>
                                          </button>
                                        </div>
                                      </div>

                                      {/* Section 2: Height Presets */}
                                      <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                                        <div className="text-[9.5px] uppercase font-semibold text-slate-400 dark:text-slate-500 mb-1">
                                          Presets
                                        </div>
                                        <div className="grid grid-cols-3 gap-1">
                                          {[
                                            { label: '24px', sub: 'Compact', val: 24 },
                                            { label: '32px', sub: 'Tight', val: 32 },
                                            { label: '40px', sub: 'Default', val: 40 },
                                            { label: '48px', sub: 'Normal', val: 48 },
                                            { label: '64px', sub: 'Spacious', val: 64 },
                                            { label: '80px', sub: 'Tall', val: 80 },
                                          ].map((p) => (
                                            <button
                                              key={p.label}
                                              type="button"
                                              onClick={() => {
                                                handleSetTableRowHeight(p.val);
                                                setTableHeightMenuOpen(false);
                                              }}
                                              className={`py-1 px-1 rounded-md text-center border cursor-pointer transition-colors ${
                                                curHeight === p.val
                                                  ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold dark:bg-blue-950 dark:border-blue-600 dark:text-blue-300'
                                                  : 'border-slate-100 dark:border-slate-700 hover:bg-blue-50/60 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                              }`}
                                            >
                                              <div className="text-[10.5px] font-semibold">{p.label}</div>
                                              <div className="text-[8.5px] text-slate-400 dark:text-slate-500">{p.sub}</div>
                                            </button>
                                          ))}
                                        </div>
                                      </div>

                                      {/* Section 3: Custom Exact Height */}
                                      <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                                        <div className="text-[9.5px] uppercase font-semibold text-slate-400 dark:text-slate-500 mb-1">
                                          Custom Height (px)
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                          <Input
                                            type="number"
                                            min={15}
                                            max={600}
                                            placeholder={`${curHeight}`}
                                            value={customTableRowHeightInput}
                                            onChange={(e) => setCustomTableRowHeightInput(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                const val = parseInt(customTableRowHeightInput, 10);
                                                if (!isNaN(val) && val >= 15) {
                                                  handleSetTableRowHeight(val);
                                                  setTableHeightMenuOpen(false);
                                                }
                                              }
                                            }}
                                            className="h-7 text-xs flex-1"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const val = parseInt(customTableRowHeightInput, 10);
                                              if (!isNaN(val) && val >= 15) {
                                                handleSetTableRowHeight(val);
                                                setTableHeightMenuOpen(false);
                                              }
                                            }}
                                            className="h-7 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] cursor-pointer"
                                          >
                                            Set
                                          </button>
                                        </div>
                                      </div>

                                      {/* Section 4: Target Scope Toggle */}
                                      <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                        <span>Target Scope</span>
                                        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
                                          <button
                                            type="button"
                                            onClick={() => setTableHeightApplyAll(false)}
                                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                              !tableHeightApplyAll ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                                            }`}
                                          >
                                            Row {selectedRowIdx} Only
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setTableHeightApplyAll(true)}
                                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                              tableHeightApplyAll ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs' : 'text-slate-600 dark:text-slate-400'
                                            }`}
                                          >
                                            All Rows
                                          </button>
                                        </div>
                                      </div>

                                      {/* Section 5: Reset Button */}
                                      <div className="pt-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleSetTableRowHeight(40);
                                            setTableHeightMenuOpen(false);
                                          }}
                                          className="w-full py-1 rounded-md text-[10px] text-slate-600 dark:text-slate-400 hover:text-blue-600 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center justify-center gap-1 border border-dashed border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                                        >
                                          <RotateCcw className="h-2.5 w-2.5" />
                                          <span>Reset to Default (40px)</span>
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  const t = activeTableEl || (activeBlockEl.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl.closest('table') as HTMLTableElement | null));
                                  if (t) openTableSettingsForElement(t);
                                  else setSidebarView('table');
                                }}
                                title="Table Properties"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Table className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {activeBlockType === 'columns' && (
                            <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openColumnsModalForEdit(activeBlockEl)}
                                title="Column Layout & Gap Settings"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <LayoutGrid className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {activeBlockType === 'button' && (
                            <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setSidebarView('button')}
                                title="Button Styles"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <RectangleHorizontal className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {(activeBlockType === 'image' || activeBlockType === 'image-placeholder') && (
                            <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={handleSetImageFullRow}
                                title="Place Image in Full Row (100% width)"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Maximize2 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const img = selectedImageEl || activeBlockEl.querySelector('img') || (activeBlockEl.tagName === 'IMG' ? activeBlockEl as HTMLImageElement : null);
                                  if (img) {
                                    openImageSettingsForElement(img);
                                    setIsCroppingManual(true);
                                  }
                                }}
                                title="Crop Image"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Crop className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {(activeBlockType === 'text' || activeBlockType === 'p' || /^h[1-6]$/i.test(activeBlockType)) && (
                            <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeBlockEl) {
                                    activeBlockEl.style.width = '100%';
                                    activeBlockEl.style.maxWidth = '100%';
                                    activeBlockEl.style.marginLeft = '0';
                                    activeBlockEl.style.marginRight = '0';
                                    setBlockOverlayRect(getRelativeRect(activeBlockEl));
                                    syncDomContent();
                                    showEditorToast('Text component set to Full Row (100%)', true);
                                  }
                                }}
                                title="Set Text to Full Row (100% width)"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Maximize2 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openTextSettingsForElement(activeBlockEl)}
                                title="Text Settings (Heading Level, Font Size, Alignment, Width)"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Type className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectBgTargetScope('block');
                                  setBackgroundModalOpen(true);
                                }}
                                title="Block Theme & Background Fill"
                                className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-purple-600 dark:text-purple-400 flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <PaintBucket className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {/* Group 3: Component Settings Gear */}
                          <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const tableTarget = (activeBlockEl?.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl?.closest('table') as HTMLTableElement | null)) || activeTableEl;
                                const isLineItems = activeBlockType === 'line-items' || !!(
                                  (activeBlockEl && (activeBlockEl.getAttribute('data-line-items') === 'true' || activeBlockEl.getAttribute('data-block') === 'line-items' || activeBlockEl.querySelector('[data-line-items="true"]'))) ||
                                  (tableTarget && (tableTarget.getAttribute('data-line-items') === 'true' || (tableTarget.innerHTML || '').includes('lines.')))
                                );
                                if (isLineItems) {
                                  openLineItemSettingsForElement(activeBlockEl || tableTarget);
                                } else if (activeBlockType === 'table') {
                                  const t = activeTableEl || (activeBlockEl.tagName === 'TABLE' ? (activeBlockEl as HTMLTableElement) : (activeBlockEl.closest('table') as HTMLTableElement | null));
                                  if (t) openTableSettingsForElement(t);
                                  else {
                                    setTableModalMode('insert');
                                    setTableModalOpen(true);
                                  }
                                } else if (activeBlockType === 'button') {
                                  const btn = activeButtonEl || activeBlockEl.querySelector('a') || (activeBlockEl.tagName === 'A' ? activeBlockEl as HTMLElement : null);
                                  if (btn) openButtonSettingsForElement(btn);
                                  else setButtonModalOpen(true);
                                } else if (activeBlockType === 'image' || activeBlockType === 'image-placeholder') {
                                  const img = selectedImageEl || activeBlockEl.querySelector('img') || (activeBlockEl.tagName === 'IMG' ? activeBlockEl as HTMLImageElement : null);
                                  if (img) openImageSettingsForElement(img);
                                  else openImageModalForInsert(resolveImagePlaceholderTarget(activeBlockEl) || activeBlockEl);
                                } else if (activeBlockType === 'spacer') {
                                  setSpacerModalOpen(true);
                                } else if (activeBlockType === 'columns') {
                                  openColumnsModalForEdit(activeBlockEl);
                                } else if (activeBlockType === 'text' || activeBlockType === 'p' || /^h[1-6]$/i.test(activeBlockType)) {
                                  openTextSettingsForElement(activeBlockEl);
                                } else {
                                  openTextSettingsForElement(activeBlockEl);
                                }
                              }}
                              title="Component Settings"
                              className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Settings className="h-3 w-3" />
                            </button>
                          </div>

                          {/* Group 4: Single Option: Alignment & Spacing Menu */}
                          {(() => {
                            const curBlock = (activeBlockEl?.closest('[data-block="text"]') as HTMLElement) || activeBlockEl;
                            const curAttr = curBlock?.getAttribute('data-block-align');
                            const curMl = curBlock?.style.marginLeft || '';
                            const curMr = curBlock?.style.marginRight || '';
                            const curAs = curBlock?.style.alignSelf || '';
                            const isCenter = curAttr === 'center' || (curMl === 'auto' && curMr === 'auto') || curAs === 'center';
                            const isRight = curAttr === 'right' || (curMl === 'auto' && (curMr === '0' || curMr === '0px')) || curAs === 'flex-end';
                            const isLeft = !isCenter && !isRight;
                            const iconClass = blockSpacingOpen ? "h-3 w-3 text-white" : "h-3 w-3 text-blue-600 dark:text-blue-400";

                            return (
                              <div className="relative shrink-0" data-toolbar-dropdown="block-spacing-align">
                                <button
                                  type="button"
                                  onClick={() => setBlockSpacingOpen(!blockSpacingOpen)}
                                  title="Component Alignment & Spacing Menu"
                                  className={`h-5.5 px-2 rounded-md flex items-center gap-1.5 text-[10px] font-semibold cursor-pointer transition-colors border ${
                                    blockSpacingOpen
                                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                      : 'border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {isCenter ? (
                                    <AlignCenter className={iconClass} />
                                  ) : isRight ? (
                                    <AlignRight className={iconClass} />
                                  ) : (
                                    <AlignLeft className={iconClass} />
                                  )}
                                  <span>Align & Spacing</span>
                                  <ChevronDown className="h-2.5 w-2.5 opacity-60" />
                                </button>

                                {blockSpacingOpen && (
                                  <div
                                    className="absolute top-full right-0 mt-1.5 w-56 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-2.5 z-70 text-xs space-y-2.5 animate-in fade-in-50 duration-100 select-none"
                                    onClick={(e) => e.stopPropagation()}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    onMouseMove={(e) => e.stopPropagation()}
                                    onMouseEnter={(e) => {
                                      e.stopPropagation();
                                      setHoveredColIndex(null);
                                      setHoveredRowIndex(null);
                                      setHoveredTableEl(null);
                                    }}
                                  >
                                    {/* Section 1: Horizontal Alignment */}
                                    <div>
                                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                                        <span>Alignment</span>
                                        <span className="text-[9px] text-blue-600 dark:text-blue-400 font-medium capitalize">
                                          {isCenter ? 'Center' : isRight ? 'Right' : 'Left'}
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-3 gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleSetBlockHorizontalAlign('left')}
                                          className={`py-1 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                                            isLeft
                                              ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950 dark:border-blue-700 dark:text-blue-300 font-bold'
                                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          <AlignLeft className="h-3.5 w-3.5" />
                                          <span>Left</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleSetBlockHorizontalAlign('center')}
                                          className={`py-1 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                                            isCenter
                                              ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950 dark:border-blue-700 dark:text-blue-300 font-bold'
                                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          <AlignCenter className="h-3.5 w-3.5" />
                                          <span>Center</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleSetBlockHorizontalAlign('right')}
                                          className={`py-1 px-1.5 rounded-lg flex items-center justify-center gap-1 text-[11px] font-medium border cursor-pointer transition-colors ${
                                            isRight
                                              ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950 dark:border-blue-700 dark:text-blue-300 font-bold'
                                              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                          }`}
                                        >
                                          <AlignRight className="h-3.5 w-3.5" />
                                          <span>Right</span>
                                        </button>
                                      </div>
                                    </div>

                                    {/* Section 2: Vertical Spacing */}
                                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400 mb-1.5">
                                        <span>Vertical Spacing</span>
                                        {/* Target Side Selector Pill: Bottom (Default) | Top | Both */}
                                        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
                                          <button
                                            type="button"
                                            onClick={() => setSpacingTargetSide('bottom')}
                                            title="Apply vertical spacing to Bottom only (Recommended)"
                                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                              spacingTargetSide === 'bottom'
                                                ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                            }`}
                                          >
                                            Bottom
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setSpacingTargetSide('top')}
                                            title="Apply vertical spacing to Top only"
                                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                              spacingTargetSide === 'top'
                                                ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                            }`}
                                          >
                                            Top
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setSpacingTargetSide('both')}
                                            title="Apply vertical spacing to both Top and Bottom"
                                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold cursor-pointer transition-colors ${
                                              spacingTargetSide === 'both'
                                                ? 'bg-white dark:bg-slate-700 text-blue-600 shadow-xs'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                            }`}
                                          >
                                            Both
                                          </button>
                                        </div>
                                      </div>

                                      {/* Current Spacing Value Indicator */}
                                      {(() => {
                                        const curSpacing = getActiveBlockSpacing();
                                        return (
                                          <div className="flex items-center justify-between text-[9px] text-slate-400 dark:text-slate-500 mb-1.5 px-0.5">
                                            <span>
                                              Target: <strong className="text-blue-600 dark:text-blue-400 uppercase">{spacingTargetSide}</strong>
                                            </span>
                                            <span>
                                              {spacingTargetSide === 'bottom'
                                                ? `Current: ${curSpacing.bottom}px`
                                                : spacingTargetSide === 'top'
                                                ? `Current: ${curSpacing.top}px`
                                                : `Top: ${curSpacing.top}px · Bot: ${curSpacing.bottom}px`}
                                            </span>
                                          </div>
                                        );
                                      })()}

                                      {/* Quick Nudge Steppers */}
                                      <div className="grid grid-cols-2 gap-1 mb-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustBlockSpacing(-4)}
                                          className="py-1 px-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-700/50 dark:hover:bg-blue-950 flex items-center justify-center gap-1 text-[10.5px] font-medium border border-slate-200/60 dark:border-slate-600 cursor-pointer"
                                          title={`Reduce ${spacingTargetSide} vertical margin by 4px`}
                                        >
                                          <FoldVertical className="h-2.5 w-2.5 text-blue-600" />
                                          <span>-4px Reduce</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleAdjustBlockSpacing(4)}
                                          className="py-1 px-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 hover:text-blue-600 dark:bg-slate-700/50 dark:hover:bg-blue-950 flex items-center justify-center gap-1 text-[10.5px] font-medium border border-slate-200/60 dark:border-slate-600 cursor-pointer"
                                          title={`Increase ${spacingTargetSide} vertical margin by 4px`}
                                        >
                                          <FoldVertical className="h-2.5 w-2.5 text-blue-600 rotate-180" />
                                          <span>+4px Expand</span>
                                        </button>
                                      </div>

                                      {/* Spacing Presets */}
                                      <div className="grid grid-cols-3 gap-1">
                                        {[
                                          { label: '0px (None)', val: 0 },
                                          { label: '4px', val: 4 },
                                          { label: '8px', val: 8 },
                                          { label: '16px', val: 16 },
                                          { label: '24px', val: 24 },
                                          { label: '36px', val: 36 },
                                        ].map((s) => {
                                          const curSpacing = getActiveBlockSpacing();
                                          const isCurrent =
                                            spacingTargetSide === 'bottom'
                                              ? curSpacing.bottom === s.val
                                              : spacingTargetSide === 'top'
                                              ? curSpacing.top === s.val
                                              : curSpacing.top === s.val && curSpacing.bottom === s.val;

                                          return (
                                            <button
                                              key={s.label}
                                              type="button"
                                              onClick={() => {
                                                if (spacingTargetSide === 'bottom') {
                                                  handleSetBlockSpacing(null, s.val);
                                                } else if (spacingTargetSide === 'top') {
                                                  handleSetBlockSpacing(s.val, null);
                                                } else {
                                                  handleSetBlockSpacing(s.val, s.val);
                                                }
                                                setBlockSpacingOpen(false);
                                              }}
                                              className={`py-1 px-1 rounded text-center border text-[10.5px] cursor-pointer transition-colors ${
                                                isCurrent
                                                  ? 'bg-blue-50 border-blue-400 text-blue-700 font-bold dark:bg-blue-950 dark:border-blue-600 dark:text-blue-300'
                                                  : 'border-slate-100 dark:border-slate-700 hover:bg-blue-50/60 hover:text-blue-600 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-200'
                                              }`}
                                            >
                                              {s.label}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* Group 6: Component Actions (Duplicate & Delete) */}
                          <div className="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 p-0.5 gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={handleDuplicateActiveBlock}
                              title="Duplicate Component"
                              className="h-5.5 w-5.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={handleDeleteActiveBlock}
                              title="Delete Component"
                              className="h-5.5 w-5.5 rounded hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 hover:text-red-700 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                  );
                })()}

                    {/* Right Edge Resize Handle (East) */}
                    <div
                      onPointerDown={(e) => handleStartBlockResize(e, 'e')}
                      className="absolute top-1/2 -right-2.5 -translate-y-1/2 w-4 h-9 bg-white dark:bg-slate-800 border-2 border-blue-600 rounded-md shadow-md cursor-ew-resize hover:scale-110 transition-transform pointer-events-auto flex items-center justify-center z-40"
                      title="Drag to resize component width"
                    >
                      <div className="w-0.5 h-3.5 bg-blue-600 rounded-full" />
                    </div>

                    {/* Left Edge Resize Handle (West) */}
                    <div
                      onPointerDown={(e) => handleStartBlockResize(e, 'w')}
                      className="absolute top-1/2 -left-2.5 -translate-y-1/2 w-4 h-9 bg-white dark:bg-slate-800 border-2 border-blue-600 rounded-md shadow-md cursor-ew-resize hover:scale-110 transition-transform pointer-events-auto flex items-center justify-center z-40"
                      title="Drag to resize component width"
                    >
                      <div className="w-0.5 h-3.5 bg-blue-600 rounded-full" />
                    </div>

                    {/* Bottom Edge Resize Handle (South) */}
                    <div
                      onPointerDown={(e) => handleStartBlockResize(e, 's')}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleFitContentHeight();
                      }}
                      className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-9 h-4 bg-white dark:bg-slate-800 border-2 border-blue-600 rounded-md shadow-md cursor-ns-resize hover:scale-110 transition-transform pointer-events-auto flex items-center justify-center z-40 group"
                      title="Drag to resize height, or double-click to shrink to content"
                    >
                      <div className="h-0.5 w-3.5 bg-blue-600 rounded-full" />
                    </div>

                    {/* Bottom-Right Corner Resize Handle (South-East) */}
                    <div
                      onPointerDown={(e) => handleStartBlockResize(e, 'se')}
                      className="absolute -bottom-2 -right-2 w-4 h-4 bg-white dark:bg-slate-800 border-2 border-blue-600 rounded-full shadow-md cursor-nwse-resize hover:scale-125 transition-transform pointer-events-auto z-40"
                      title="Drag to resize component"
                    />

                    {/* Bottom-Left Corner Resize Handle (South-West) */}
                    <div
                      onPointerDown={(e) => handleStartBlockResize(e, 'sw')}
                      className="absolute -bottom-2 -left-2 w-4 h-4 bg-white dark:bg-slate-800 border-2 border-blue-600 rounded-full shadow-md cursor-nesw-resize hover:scale-125 transition-transform pointer-events-auto z-40"
                      title="Drag to resize component"
                    />
                  </div>
                )}

                {/* Interactive Draggable Column Splitter Handle between adjacent columns */}
                {(() => {
                  const parentRow = getActiveRowContainer(activeBlockEl);
                  if (!parentRow || !paperRef.current) return null;
                  const cols = (Array.from(parentRow.children) as HTMLElement[]).filter((c) => c.nodeType === 1);
                  if (cols.length < 2) return null;

                  const col0Rect = getRelativeRect(cols[0]);
                  const col1Rect = getRelativeRect(cols[1]);
                  const rowRect = getRelativeRect(parentRow);
                  if (!col0Rect || !col1Rect || !rowRect) return null;

                  const splitterX = (col0Rect.left + col0Rect.width + col1Rect.left) / 2;
                  const splitterY = rowRect.top;
                  const splitterH = rowRect.height;

                  return (
                    <div
                      onPointerDown={(e) => handleStartColumnSplitter(e, parentRow, cols[0], cols[1])}
                      className="absolute z-40 -translate-x-1/2 flex items-center justify-center cursor-col-resize group pointer-events-auto select-none"
                      style={{
                        top: `${splitterY}px`,
                        left: `${splitterX}px`,
                        width: '28px',
                        height: `${splitterH}px`,
                      }}
                      title="Drag to adjust column widths smoothly"
                    >
                      {/* Subtle guide line */}
                      <div className="w-0.5 h-full bg-blue-500/40 group-hover:bg-blue-600 transition-colors" />
                      {/* Central drag pill */}
                      <div className="absolute top-1/2 -translate-y-1/2 w-5 h-9 bg-white dark:bg-slate-800 border-2 border-blue-600 rounded-md shadow-md flex items-center justify-center group-hover:scale-110 transition-transform">
                        <GripVertical className="h-3.5 w-3.5 text-blue-600" />
                      </div>
                      {/* Real-time percentage badge during drag */}
                      {splitterDragRatio && (
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-blue-600 text-white font-mono font-bold text-[10px] px-2 py-0.5 rounded shadow-lg whitespace-nowrap">
                          {splitterDragRatio.left}% | {splitterDragRatio.right}%
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Bottom tear indicator for thermal */}
                {isThermalRoll && (
                  <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-repeat-x bg-[radial-gradient(circle,_#cbd5e1_1px,_transparent_1px)] bg-[size:8px_4px]" />
                )}
              </div>
            </div>

              {/* Raw HTML Code Editor Mode */}
              {viewMode === 'code' && (
                <div className="w-full max-w-5xl bg-card border border-border/80 rounded-xl overflow-hidden shadow-xl p-4 space-y-4 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Code className="h-4 w-4 text-primary" />
                      <span>Raw HTML Template Structure</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-muted-foreground hidden sm:inline">Tokens like {'${document.document_number}'} are evaluated safely.</span>
                      <button
                        type="button"
                        onClick={handleToggleCodeView}
                        className="px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer shadow-xs"
                      >
                        Return to Visual Editor
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={htmlContent}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHtmlContent(val);
                      if (editableRef.current) editableRef.current.innerHTML = val;
                      lastLoadedHtmlRef.current = val;
                      debouncedOnChange(val, cssContent);
                      if (typingHistoryTimerRef.current) clearTimeout(typingHistoryTimerRef.current);
                      typingHistoryTimerRef.current = setTimeout(() => {
                        pushHistory(val, cssContent);
                      }, 400);
                    }}
                    rows={22}
                    className="w-full font-mono text-xs p-4 rounded-lg border border-input bg-background text-foreground focus:ring-1 focus:ring-primary leading-relaxed"
                  />
                </div>
              )}
          </div>
        </div>
      </div>

      {/* =========================================================================
          INLINE AUTOCOMPLETE POPUP (Triggered when typing '#' or clicking # Token)
          Module followed by fields -> Enter or clicking field inserts placeholder
      ========================================================================= */}
      {inlineMention.active && (
        <div
          id="inline-hash-mention-popup"
          style={{
            position: 'fixed',
            left: `${inlineMention.x}px`,
            top: `${inlineMention.y}px`,
            zIndex: 9999,
          }}
          className="w-72 max-h-[380px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-visible flex flex-col text-xs animate-in fade-in zoom-in-95 duration-150 select-none"
          onMouseDown={(e) => e.preventDefault()}
        >
          {/* Pointer Arrow pointing directly to # */}
          {inlineMention.isAbove ? (
            <div className="absolute -bottom-1.5 left-7 w-3 h-3 bg-white dark:bg-slate-900 border-b border-r border-slate-200 dark:border-slate-800 rotate-45 z-10 shadow-xs" />
          ) : (
            <div className="absolute -top-1.5 left-7 w-3 h-3 bg-white dark:bg-slate-900 border-t border-l border-slate-200 dark:border-slate-800 rotate-45 z-10 shadow-xs" />
          )}

          {/* Top Module Dropdown Selector matching UI & Reference */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60 rounded-t-xl relative z-20" data-mention-module-dropdown="true">
            <button
              type="button"
              onClick={() => setIsMentionModuleOpen((prev) => !prev)}
              className="w-full h-8.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-750 dark:bg-slate-800 dark:hover:bg-slate-750 text-white flex items-center justify-between text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="truncate pr-2 font-medium">{activeModuleName}</span>
              <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform text-slate-300 ${isMentionModuleOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Module Dropdown Menu matching screenshot */}
            {isMentionModuleOpen && (
              <div
                className="absolute top-11.5 left-2 right-2 bg-slate-800 dark:bg-slate-800 text-white border border-slate-700/80 rounded-lg shadow-2xl py-1 z-50 max-h-56 overflow-y-auto"
                onMouseDown={(e) => e.stopPropagation()}
              >
                {availableModules.map((mod) => {
                  const isSelected = (inlineMention.selectedModule || (currentMod?.id || 'all_context')) === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        setInlineMention((prev) => ({
                          ...prev,
                          selectedModule: mod.id,
                          selectedIndex: 0,
                        }));
                        setIsMentionModuleOpen(false);
                      }}
                      className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-slate-700/80 transition-colors cursor-pointer ${
                        isSelected ? 'bg-slate-700/60 font-semibold text-white' : 'text-slate-200'
                      }`}
                    >
                      <div className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                        {isSelected && <Check className="h-3.5 w-3.5 text-blue-400 stroke-[2.5]" />}
                      </div>
                      <span className="truncate">{mod.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Filter Status Indicator if query typed */}
          {inlineMention.query && (
            <div className="px-3 py-1 bg-blue-50/70 dark:bg-blue-950/30 border-b border-blue-100 dark:border-blue-900/40 flex items-center justify-between text-[11px] text-blue-600 dark:text-blue-400">
              <span className="truncate">Filter: &ldquo;{inlineMention.query}&rdquo;</span>
              <button
                type="button"
                onClick={() => setInlineMention((prev) => ({ ...prev, query: '', selectedIndex: 0 }))}
                className="hover:text-blue-800 dark:hover:text-blue-300 ml-1 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Fields List matching screenshot */}
          <div className="overflow-y-auto max-h-[260px] p-1.5 space-y-0.5 relative z-10 [scrollbar-width:thin]">
            {displayedTokens.length === 0 ? (
              <div className="p-5 text-center text-xs text-muted-foreground">
                <p className="font-medium">No fields found</p>
                <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                  Try another search or pick a different module.
                </p>
              </div>
            ) : (
              displayedTokens.map((t, idx) => {
                const isSelected = idx === inlineMention.selectedIndex;
                return (
                  <div
                    key={t.token}
                    onClick={() => handleInsertInlineToken(t.token)}
                    className={`px-3 py-2 rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/30 font-medium'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <span className="text-xs font-medium truncate pr-2">
                      {t.label}
                    </span>
                    <span className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                      {t.token.replace(/^\${/, '').replace(/}$/, '')}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: "Set a Table" Modal (Matching Zoho CRM video design)
      ========================================================================= */}
      {tableModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleSaveTableSettings}
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-5 animate-in zoom-in-95 duration-150 text-foreground"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <Table className="h-5 w-5 text-blue-600" />
                Set a Table
              </h3>
              <button
                type="button"
                onClick={() => setTableModalOpen(false)}
                className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Rows & Columns with Quick Add/Remove */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">Rows</label>
                  {tableModalMode === 'edit' && activeTableEl && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAddTableRow('below')}
                        className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 font-bold text-[10px] cursor-pointer"
                        title="Add row below"
                      >
                        + Row
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteTableRow}
                        className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 font-bold text-[10px] cursor-pointer"
                        title="Delete current row"
                      >
                        - Row
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={tableRows}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') setTableRows('');
                    else {
                      const num = parseInt(val, 10);
                      setTableRows(isNaN(num) ? '' : Math.min(50, Math.max(1, num)));
                    }
                  }}
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">Columns</label>
                  {tableModalMode === 'edit' && activeTableEl && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAddTableColumn('right')}
                        className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 font-bold text-[10px] cursor-pointer"
                        title="Add column right"
                      >
                        + Col
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteTableColumn}
                        className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 font-bold text-[10px] cursor-pointer"
                        title="Delete current column"
                      >
                        - Col
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  value={tableCols}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') setTableCols('');
                    else {
                      const num = parseInt(val, 10);
                      setTableCols(isNaN(num) ? '' : Math.min(12, Math.max(1, num)));
                    }
                  }}
                  className="h-9 text-xs"
                  required
                />
              </div>
            </div>

            {/* Width & Align */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Width</label>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={1}
                    max={tableWidthUnit === 'Percentage' ? 100 : 1200}
                    value={tableWidthValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') setTableWidthValue('');
                      else {
                        const num = parseInt(val, 10);
                        const maxVal = tableWidthUnit === 'Percentage' ? 100 : 1200;
                        setTableWidthValue(isNaN(num) ? '' : Math.min(maxVal, Math.max(1, num)));
                      }
                    }}
                    className="h-9 text-xs flex-1"
                  />
                  <select
                    value={tableWidthUnit}
                    onChange={(e) => setTableWidthUnit(e.target.value as any)}
                    className="h-9 px-2 text-xs rounded-md border border-input bg-background font-medium"
                  >
                    <option value="Percentage">Percentage</option>
                    <option value="Pixels">Pixels</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Align</label>
                <div className="flex items-center gap-1 border border-border rounded-lg p-0.5 bg-muted/30 h-9">
                  {(['Left', 'Center', 'Right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => setTableAlign(align)}
                      className={`flex-1 h-7.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                        tableAlign === align
                          ? 'bg-white dark:bg-slate-800 text-blue-600 font-bold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {align}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row / Column Height Control */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                <span>Row / Column Height (px)</span>
                <span className="text-[10px] text-muted-foreground">Sets minimum vertical height of table cells</span>
              </label>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={20}
                  max={600}
                  value={tableRowHeight}
                  placeholder="e.g. 40"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') setTableRowHeight('');
                    else {
                      const num = parseInt(val, 10);
                      setTableRowHeight(isNaN(num) ? '' : Math.min(600, Math.max(15, num)));
                    }
                  }}
                  className="h-9 text-xs flex-1"
                />
                <div className="flex items-center gap-1">
                  {[32, 48, 72, 100].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setTableRowHeight(h)}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                        tableRowHeight === h
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'border-border bg-background hover:bg-muted text-foreground'
                      }`}
                    >
                      {h}px
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Header Style (4 Cards: None, Top, Left, Both) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Header</label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'none', label: 'None', top: false, left: false },
                  { id: 'top', label: 'Top', top: true, left: false },
                  { id: 'left', label: 'Left', top: false, left: true },
                  { id: 'both', label: 'Both', top: true, left: true },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTableHeaderMode(item.id as any)}
                    className={`p-2 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-all ${
                      tableHeaderMode === item.id
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-600'
                        : 'border-border bg-background hover:bg-muted/50'
                    }`}
                  >
                    <div className="w-10 h-7 border border-slate-300 dark:border-slate-600 rounded grid grid-cols-2 grid-rows-2 gap-0.5 p-0.5 bg-white dark:bg-slate-900">
                      <div className={`rounded-2xs ${item.top || item.left ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
                      <div className={`rounded-2xs ${item.top ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
                      <div className={`rounded-2xs ${item.left ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
                      <div className="rounded-2xs bg-slate-200 dark:bg-slate-700" />
                    </div>
                    <span className="text-[11px] font-semibold">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Colors Section */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Header Background Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tableHeaderBgColor}
                    onChange={(e) => setTableHeaderBgColor(e.target.value)}
                    className="h-8 w-8 rounded-lg border border-border cursor-pointer p-0.5 bg-background"
                  />
                  <Input
                    type="text"
                    value={tableHeaderBgColor}
                    onChange={(e) => setTableHeaderBgColor(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Row Background Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tableRowBgColor}
                    onChange={(e) => setTableRowBgColor(e.target.value)}
                    className="h-8 w-8 rounded-lg border border-border cursor-pointer p-0.5 bg-background"
                  />
                  <Input
                    type="text"
                    value={tableRowBgColor}
                    onChange={(e) => setTableRowBgColor(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Alternating Row Color (Zebra Striping) */}
            <div className="flex items-center justify-between p-2.5 rounded-xl border border-border bg-muted/20">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={tableApplyAltRows}
                  onChange={(e) => setTableApplyAltRows(e.target.checked)}
                  className="rounded border-input text-blue-600 focus:ring-blue-500 h-4 w-4"
                />
                <span>Apply to alternative rows</span>
              </label>
              {tableApplyAltRows && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tableAltRowBgColor}
                    onChange={(e) => setTableAltRowBgColor(e.target.value)}
                    className="h-7 w-7 rounded border border-border cursor-pointer p-0.5 bg-background"
                  />
                  <span className="text-xs font-mono text-muted-foreground">{tableAltRowBgColor}</span>
                </div>
              )}
            </div>

            {/* Borders */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground block">Border</label>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tableShowHorizontalBorder}
                    onChange={(e) => setTableShowHorizontalBorder(e.target.checked)}
                    className="rounded border-input text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span>Show Horizontal Border</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tableShowVerticalBorder}
                    onChange={(e) => setTableShowVerticalBorder(e.target.checked)}
                    className="rounded border-input text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span>Show Vertical Border</span>
                </label>
                <div className="flex items-center gap-1.5 ml-auto">
                  <span className="text-[11px] text-muted-foreground">Color:</span>
                  <input
                    type="color"
                    value={tableBorderColor}
                    onChange={(e) => setTableBorderColor(e.target.value)}
                    className="h-6 w-6 rounded border border-border cursor-pointer p-0.5 bg-background"
                  />
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTableModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4"
              >
                {tableModalMode === 'edit' ? 'Save' : 'Insert'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          MODAL: Customizable Line Items Table Engine & Inserter
      ========================================================================= */}
      {lineItemsModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150 overflow-y-auto">
          <div
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-5xl xl:max-w-6xl w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 text-foreground max-h-[92vh] h-[92vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border pb-3 shrink-0">
              <div className="space-y-0.5">
                <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-blue-600" />
                  {editingLineItemTableElRef.current ? 'Customize Line Items Component' : 'Add Customizable Line Items Component'}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Configure layout (Table or Without Table), GST mode (Without GST / With GST), column reordering, and Totals format (Total, Discount, Net total).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  editingLineItemTableElRef.current = null;
                  pendingLineItemDropRef.current = null;
                  setLineItemsModalOpen(false);
                }}
                className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Layout & Mode Switchers Bar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 shrink-0">
              {/* Display Layout Switcher */}
              <div className="flex items-center gap-2 p-2 rounded-xl bg-muted/40 border border-border/60">
                <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 ml-1 shrink-0">
                  <Grid className="h-3.5 w-3.5 text-blue-600" />
                  Layout:
                </span>
                <div className="flex items-center gap-1.5 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLineItemsDisplayMode('table');
                      setLineItemsActivePreset('custom');
                    }}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      lineItemsDisplayMode === 'table'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-background hover:bg-muted border border-border text-foreground'
                    }`}
                  >
                    <Table className="h-3.5 w-3.5" />
                    Table Layout
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLineItemsDisplayMode('without-table');
                      setLineItemsActivePreset('custom');
                    }}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      lineItemsDisplayMode === 'without-table'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-background hover:bg-muted border border-border text-foreground'
                    }`}
                  >
                    <Rows className="h-3.5 w-3.5" />
                    Without Table (Card Rows)
                  </button>
                </div>
              </div>

              {/* GST / Tax Mode Switcher */}
              <div className="flex items-center gap-2 p-2 rounded-xl bg-muted/40 border border-border/60">
                <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 ml-1 shrink-0">
                  <Receipt className="h-3.5 w-3.5 text-blue-600" />
                  Tax / GST:
                </span>
                <div className="flex items-center gap-1.5 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLineItemsGstMode('without-gst');
                      setLineItemsTotalsFormat('standard-discount');
                      setLineItemsColumns((prev) =>
                        prev.map((c) => {
                          if (['hsn_code', 'tax_rate', 'tax_amount'].includes(c.id)) {
                            return { ...c, enabled: false };
                          }
                          return c;
                        })
                      );
                      setLineItemsActivePreset('custom');
                    }}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      lineItemsGstMode === 'without-gst'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-background hover:bg-muted border border-border text-foreground'
                    }`}
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Without GST
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLineItemsGstMode('with-gst');
                      setLineItemsTotalsFormat('gst-breakdown');
                      setLineItemsColumns((prev) =>
                        prev.map((c) => {
                          if (c.id === 'tax_rate' || c.id === 'hsn_code') {
                            return { ...c, enabled: true };
                          }
                          return c;
                        })
                      );
                      setLineItemsActivePreset('custom');
                    }}
                    className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      lineItemsGstMode === 'with-gst'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-background hover:bg-muted border border-border text-foreground'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    With GST
                  </button>
                </div>
              </div>
            </div>

            {/* Presets Bar */}
            <div className="flex items-center gap-2 p-2 rounded-xl bg-muted/40 border border-border/60 shrink-0 flex-wrap">
              <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 ml-1">
                <Sliders className="h-3.5 w-3.5 text-blue-600" />
                Presets:
              </span>
              <button
                type="button"
                onClick={() => applyLineItemPreset('non-gst')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  lineItemsActivePreset === 'non-gst'
                    ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                    : 'bg-background hover:bg-muted border border-border text-foreground'
                }`}
              >
                Without GST (Standard)
              </button>
              <button
                type="button"
                onClick={() => applyLineItemPreset('without-table')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  lineItemsActivePreset === 'without-table'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-background hover:bg-muted border border-border text-foreground'
                }`}
              >
                Without Table (Cards)
              </button>
              <button
                type="button"
                onClick={() => applyLineItemPreset('gst')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  lineItemsActivePreset === 'gst'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-background hover:bg-muted border border-border text-foreground'
                }`}
              >
                Standard GST (7 Cols)
              </button>
              <button
                type="button"
                onClick={() => applyLineItemPreset('simple')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  lineItemsActivePreset === 'simple'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-background hover:bg-muted border border-border text-foreground'
                }`}
              >
                Simple (4 Cols)
              </button>
              <button
                type="button"
                onClick={() => applyLineItemPreset('detailed')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  lineItemsActivePreset === 'detailed'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-background hover:bg-muted border border-border text-foreground'
                }`}
              >
                Detailed Breakdown (9 Cols)
              </button>
              <button
                type="button"
                onClick={() => applyLineItemPreset('service')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  lineItemsActivePreset === 'service'
                    ? 'bg-blue-600 text-white shadow-xs font-semibold'
                    : 'bg-background hover:bg-muted border border-border text-foreground'
                }`}
              >
                Service Invoice (5 Cols)
              </button>
            </div>

            {/* Two-Column Main Content (Scrollable Left Settings, Fixed Live Preview) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto lg:overflow-hidden pr-1 flex-1 min-h-0">
              {/* Left Column: Column Settings & Styling (7 Cols - Independently Scrollable) */}
              <div className="lg:col-span-7 space-y-4 lg:overflow-y-auto lg:pr-3 min-h-0 h-full [scrollbar-width:thin]">
                {/* Column Chooser, Reordering & Rename Table (Collapsible) */}
                <div className="space-y-2">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setLineItemsColumnsCollapsed(!lineItemsColumnsCollapsed)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setLineItemsColumnsCollapsed(!lineItemsColumnsCollapsed);
                      }
                    }}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-border bg-card hover:bg-muted/40 cursor-pointer transition-all select-none group"
                    title={lineItemsColumnsCollapsed ? "Click to expand columns customization" : "Click to collapse columns customization"}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                        lineItemsColumnsCollapsed
                          ? 'bg-muted text-muted-foreground group-hover:bg-blue-50 group-hover:text-blue-600 dark:group-hover:bg-blue-950'
                          : 'bg-blue-50 dark:bg-blue-950 text-blue-600'
                      }`}>
                        <Table className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                          <span>Reorder Columns &amp; Header Titles</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {lineItemsColumns.filter(c => c.enabled).length} of {lineItemsColumns.length} columns active
                          {!lineItemsColumnsCollapsed && ' (Drag or use ↑ ↓ to reorder)'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        {lineItemsColumnsCollapsed ? 'Expand' : 'Collapse'}
                      </span>
                      <div className="h-6 w-6 rounded-md bg-muted/60 group-hover:bg-muted flex items-center justify-center text-muted-foreground transition-colors">
                        {lineItemsColumnsCollapsed ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronUp className="h-3.5 w-3.5" />
                        )}
                      </div>
                    </div>
                  </div>

                  {!lineItemsColumnsCollapsed && (
                    <div className="border border-border rounded-xl overflow-hidden divide-y divide-border bg-background animate-in fade-in-50 duration-150">
                    {lineItemsColumns.map((col, idx) => (
                      <div
                        key={col.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', idx.toString());
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const fromIdx = parseInt(e.dataTransfer.getData('text/plain'), 10);
                          if (!isNaN(fromIdx) && fromIdx !== idx) {
                            handleMoveLineItemColumn(fromIdx, idx);
                          }
                        }}
                        className={`p-2 flex items-center gap-2.5 transition-colors ${
                          col.enabled ? 'bg-card' : 'bg-muted/20 opacity-60'
                        }`}
                      >
                        {/* Drag Handle & Reorder Arrows */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <span
                            className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground/60 hover:text-foreground"
                            title="Drag to reorder column"
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </span>
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveLineItemColumn(idx, idx - 1)}
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                              title="Move column up"
                            >
                              <ChevronUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === lineItemsColumns.length - 1}
                              onClick={() => handleMoveLineItemColumn(idx, idx + 1)}
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                              title="Move column down"
                            >
                              <ChevronDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        {/* Enabled Checkbox */}
                        <input
                          type="checkbox"
                          id={`col-enabled-${col.id}`}
                          checked={col.enabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setLineItemsColumns((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, enabled: checked } : c))
                            );
                            setLineItemsActivePreset('custom');
                          }}
                          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                        />

                        {/* Header Title Input */}
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            disabled={!col.enabled}
                            value={col.label}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLineItemsColumns((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, label: val } : c))
                              );
                              setLineItemsActivePreset('custom');
                            }}
                            className="w-full h-7 px-2 text-xs font-medium rounded-md border border-border bg-background focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
                            placeholder="Column title"
                          />
                        </div>

                        {/* Alignment Switcher */}
                        <div className="flex items-center border border-border rounded-md overflow-hidden shrink-0 bg-muted/40">
                          {(['left', 'center', 'right'] as const).map((align) => (
                            <button
                              key={align}
                              type="button"
                              disabled={!col.enabled}
                              onClick={() => {
                                setLineItemsColumns((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, align } : c))
                                );
                                setLineItemsActivePreset('custom');
                              }}
                              className={`px-2 py-0.5 text-[10px] font-semibold uppercase transition-colors disabled:opacity-40 cursor-pointer ${
                                col.align === align
                                  ? 'bg-blue-600 text-white'
                                  : 'text-muted-foreground hover:bg-muted'
                              }`}
                              title={`Align ${align}`}
                            >
                              {align[0].toUpperCase()}
                            </button>
                          ))}
                        </div>

                        {/* Token tag */}
                        <span className="text-[10px] font-mono text-muted-foreground/80 bg-muted px-1.5 py-0.5 rounded shrink-0">
                          {col.token}
                        </span>
                      </div>
                    ))}
                  </div>
                  )}
                </div>

                {/* Additional Item Options */}
                <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                    Item Details Options
                  </label>
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lineItemsShowDescription}
                        onChange={(e) => setLineItemsShowDescription(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Include item description subtext under product name (<code className="text-[10px] font-mono">{'${lines.description}'}</code>)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={lineItemsIncludeUom}
                        onChange={(e) => setLineItemsIncludeUom(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Append Unit of Measure (UOM) to quantity (<code className="text-[10px] font-mono">{'${lines.uom}'}</code>)</span>
                    </label>
                  </div>
                </div>

                {/* Theme, Table Borders & Alternating Row Colors */}
                <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Palette className="h-3.5 w-3.5 text-blue-600" />
                      Table Formatting, Lines &amp; Row Colors
                    </label>
                    {lineItemsDisplayMode === 'table' && (
                      <button
                        type="button"
                        onClick={applySwipeTableFormattingShortcut}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                          lineItemsBorderStyle === 'vertical' && lineItemsZebra && lineItemsHeaderTheme === 'classic'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-background hover:bg-blue-50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                        }`}
                        title="Apply crisp white header, vertical dividers only (no horizontal lines between rows), and alternating row shading"
                      >
                        <Sparkles className="h-3 w-3" />
                        No Row Lines + Alt Colors
                      </button>
                    )}
                  </div>

                  {/* Compact Header Color Picker & Quick Swatches */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground font-medium">Header Colors:</span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[
                          { bg: '#f1f5f9', color: '#0f172a', label: 'Slate', theme: 'slate' },
                          { bg: '#ffffff', color: '#0f172a', label: 'White', theme: 'classic' },
                          { bg: '#1e3a8a', color: '#ffffff', label: 'Navy', theme: 'navy' },
                          { bg: '#2563eb', color: '#ffffff', label: 'Blue', theme: 'blue' },
                          { bg: '#065f46', color: '#ffffff', label: 'Emerald', theme: 'emerald' },
                          { bg: '#0f172a', color: '#ffffff', label: 'Dark', theme: 'dark' },
                          { bg: '#4f46e5', color: '#ffffff', label: 'Indigo', theme: 'indigo' },
                          { bg: '#dc2626', color: '#ffffff', label: 'Crimson', theme: 'crimson' },
                        ].map((preset) => (
                          <button
                            key={preset.bg}
                            type="button"
                            onClick={() => {
                              setLineItemsHeaderBgColor(preset.bg);
                              setLineItemsHeaderTextColor(preset.color);
                              setLineItemsHeaderTheme(preset.theme as LineItemsHeaderThemeId);
                            }}
                            title={preset.label}
                            className={`w-4 h-4 rounded-full border cursor-pointer transition-transform hover:scale-110 ${
                              lineItemsHeaderBgColor.toLowerCase() === preset.bg.toLowerCase()
                                ? 'ring-2 ring-blue-500 scale-110 border-white'
                                : 'border-slate-300'
                            }`}
                            style={{ backgroundColor: preset.bg }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Header Background Picker */}
                      <div className="flex items-center gap-2 p-1.5 rounded-lg border border-border bg-card">
                        <div className="relative shrink-0 w-6 h-6 rounded border border-border overflow-hidden cursor-pointer shadow-xs">
                          <input
                            type="color"
                            value={lineItemsHeaderBgColor.startsWith('#') ? lineItemsHeaderBgColor : '#f1f5f9'}
                            onChange={(e) => setLineItemsHeaderBgColor(e.target.value)}
                            className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer border-0 p-0"
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col">
                          <span className="text-[10px] text-muted-foreground font-medium">Header BG</span>
                          <input
                            type="text"
                            value={lineItemsHeaderBgColor}
                            onChange={(e) => setLineItemsHeaderBgColor(e.target.value)}
                            className="text-xs font-mono bg-transparent border-0 p-0 focus:outline-none text-foreground w-full"
                            placeholder="#f1f5f9"
                          />
                        </div>
                      </div>

                      {/* Header Text Color Picker */}
                      <div className="flex items-center gap-2 p-1.5 rounded-lg border border-border bg-card">
                        <div className="relative shrink-0 w-6 h-6 rounded border border-border overflow-hidden cursor-pointer shadow-xs">
                          <input
                            type="color"
                            value={lineItemsHeaderTextColor.startsWith('#') ? lineItemsHeaderTextColor : '#0f172a'}
                            onChange={(e) => setLineItemsHeaderTextColor(e.target.value)}
                            className="absolute -top-2 -left-2 w-10 h-10 cursor-pointer border-0 p-0"
                          />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col">
                          <span className="text-[10px] text-muted-foreground font-medium">Header Text</span>
                          <input
                            type="text"
                            value={lineItemsHeaderTextColor}
                            onChange={(e) => setLineItemsHeaderTextColor(e.target.value)}
                            className="text-xs font-mono bg-transparent border-0 p-0 focus:outline-none text-foreground w-full"
                            placeholder="#0f172a"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Inside-Table Line & Grid Presets (For Table layout) */}
                  {lineItemsDisplayMode === 'table' && (
                    <div className="space-y-2.5 pt-2 border-t border-border/60">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground font-medium">Inside Table Borders / Lines:</span>
                        <span className="text-[10px] text-muted-foreground font-medium capitalize">
                          Mode: {lineItemsBorderStyle === 'vertical' ? 'Vertical Only (No Row Lines)' : lineItemsBorderStyle}
                        </span>
                      </div>

                      {/* 5 Visual Mini-Diagram Border Preset Cards */}
                      <div className="grid grid-cols-5 gap-1.5">
                        {(Object.entries(LINE_ITEMS_BORDER_PRESETS) as Array<
                          [Exclude<LineItemsBorderPreset, 'custom'>, typeof LINE_ITEMS_BORDER_PRESETS['grid']]
                        >).map(([key, preset]) => {
                          const isSelected = lineItemsBorderStyle === key;
                          const previewLine = isSelected ? '#2563eb' : '#64748b';
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => applyLineItemsBorderPreset(key)}
                              className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/60 dark:bg-blue-950/30'
                                  : 'border-border bg-card hover:bg-muted/50'
                              }`}
                            >
                              {/* Mini SVG Table Icon */}
                              <svg viewBox="0 0 40 28" className="w-9 h-6">
                                <rect
                                  x="2"
                                  y="2"
                                  width="36"
                                  height="24"
                                  rx="1.5"
                                  fill="#ffffff"
                                  stroke={preset.showOuterBorder ? previewLine : 'none'}
                                  strokeWidth="1.5"
                                />
                                {preset.showHeaderBottomBorder && (
                                  <line x1="2" y1="9" x2="38" y2="9" stroke={previewLine} strokeWidth="1.4" />
                                )}
                                {preset.showVerticalLines && (
                                  <>
                                    <line x1="14" y1="2" x2="14" y2="26" stroke={previewLine} strokeWidth="1.1" />
                                    <line x1="27" y1="2" x2="27" y2="26" stroke={previewLine} strokeWidth="1.1" />
                                  </>
                                )}
                                {preset.showHorizontalLines && (
                                  <>
                                    <line x1="2" y1="15" x2="38" y2="15" stroke={previewLine} strokeWidth="1" />
                                    <line x1="2" y1="20.5" x2="38" y2="20.5" stroke={previewLine} strokeWidth="1" />
                                  </>
                                )}
                              </svg>
                              <span className="text-[10px] font-semibold text-foreground leading-tight">{preset.label}</span>
                              <span className="text-[9px] text-muted-foreground leading-tight">{preset.desc}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Granular Line Toggles + Border Color */}
                      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pt-1">
                        <label className="flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsShowHorizontalLines}
                            onChange={(e) => handleToggleLineItemsBorderFlag('horizontal', e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Row lines in between</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsShowVerticalLines}
                            onChange={(e) => handleToggleLineItemsBorderFlag('vertical', e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Column lines</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsShowOuterBorder}
                            onChange={(e) => handleToggleLineItemsBorderFlag('outer', e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Outer border</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsShowHeaderBottomBorder}
                            onChange={(e) => handleToggleLineItemsBorderFlag('headerBottom', e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Header line</span>
                        </label>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-muted-foreground font-medium">Border / Line Color:</span>
                        <div className="flex items-center gap-1.5">
                          {['#e2e8f0', '#cbd5e1', '#94a3b8', '#334155', '#0f172a'].map((clr) => (
                            <button
                              key={clr}
                              type="button"
                              onClick={() => setLineItemsBorderColor(clr)}
                              className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                                lineItemsBorderColor.toLowerCase() === clr
                                  ? 'ring-2 ring-blue-500 scale-110 border-white'
                                  : 'border-slate-300'
                              }`}
                              style={{ backgroundColor: clr }}
                              title={`Line color ${clr}`}
                            />
                          ))}
                          <input
                            type="color"
                            value={lineItemsBorderColor}
                            onChange={(e) => setLineItemsBorderColor(e.target.value)}
                            className="h-6 w-6 rounded border border-border cursor-pointer p-0.5 bg-background ml-1"
                            title="Custom border color"
                          />
                          <span className="text-[10px] font-mono text-muted-foreground w-14">{lineItemsBorderColor}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Row Colors & Alternating Row Shading */}
                  <div className="space-y-2 pt-2 border-t border-border/60">
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lineItemsZebra}
                          onChange={(e) => setLineItemsZebra(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span>Alternating row colors inside table</span>
                      </label>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-muted-foreground">Odd Rows:</span>
                        <input
                          type="color"
                          value={lineItemsRowBgColor}
                          onChange={(e) => setLineItemsRowBgColor(e.target.value)}
                          className="h-6 w-6 rounded border border-border cursor-pointer p-0.5 bg-background"
                          title="Primary / Odd Row Background"
                        />
                        <span className="text-[10px] font-mono text-muted-foreground">{lineItemsRowBgColor}</span>
                      </div>
                    </div>

                    {lineItemsZebra && (
                      <div className="flex items-center justify-between gap-2 p-2 rounded-lg border border-border/70 bg-background">
                        <span className="text-[11px] font-medium text-muted-foreground">Even Row Color:</span>
                        <div className="flex items-center gap-1.5">
                          {[
                            { hex: '#f8fafc', label: 'Ice White' },
                            { hex: '#f1f5f9', label: 'Soft Grey' },
                            { hex: '#e2e8f0', label: 'Cool Slate' },
                            { hex: '#eff6ff', label: 'Soft Blue' },
                            { hex: '#f0fdf4', label: 'Soft Mint' },
                            { hex: '#fffbeb', label: 'Soft Cream' },
                          ].map((sw) => (
                            <button
                              key={sw.hex}
                              type="button"
                              onClick={() => setLineItemsAltRowBgColor(sw.hex)}
                              className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                                lineItemsAltRowBgColor.toLowerCase() === sw.hex
                                  ? 'ring-2 ring-blue-500 scale-110 border-blue-600'
                                  : 'border-slate-300'
                              }`}
                              style={{ backgroundColor: sw.hex }}
                              title={`${sw.label} (${sw.hex})`}
                            />
                          ))}
                          <input
                            type="color"
                            value={lineItemsAltRowBgColor}
                            onChange={(e) => setLineItemsAltRowBgColor(e.target.value)}
                            className="h-6 w-6 rounded border border-border cursor-pointer p-0.5 bg-background ml-1"
                            title="Custom alternate row color"
                          />
                          <span className="text-[10px] font-mono text-muted-foreground w-14">{lineItemsAltRowBgColor}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Row Spacing, Outer Section Gaps & Filler Row Extension */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border/60 items-end">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground font-medium">Row Spacing</label>
                      <select
                        value={lineItemsDensity}
                        onChange={(e) => setLineItemsDensity(e.target.value as any)}
                        className="w-full h-8 px-2 text-xs rounded-lg border border-border bg-background cursor-pointer"
                      >
                        <option value="compact">Compact (6px padding)</option>
                        <option value="normal">Normal (8px padding)</option>
                        <option value="relaxed">Spacious (12px padding)</option>
                      </select>
                    </div>
                    {lineItemsDisplayMode === 'table' && (
                      <div className="flex items-center justify-between gap-2 pb-1">
                        <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsIncludeFillerRow}
                            onChange={(e) => setLineItemsIncludeFillerRow(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Bottom filler space</span>
                        </label>
                        {lineItemsIncludeFillerRow && (
                          <select
                            value={lineItemsFillerHeight}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setLineItemsFillerHeight(Number.isFinite(v) && v >= 0 ? v : 40);
                            }}
                            className="h-7 px-1.5 text-[11px] rounded border border-border bg-background cursor-pointer"
                            title="Filler height extending column lines below items"
                          >
                            <option value={16}>16px</option>
                            <option value={24}>24px</option>
                            <option value={40}>40px</option>
                            <option value={80}>80px</option>
                            <option value={120}>120px</option>
                            <option value={160}>160px</option>
                          </select>
                        )}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs text-muted-foreground font-medium">Space Before Table</label>
                        <div className="flex items-center gap-1">
                          {[0, 4, 8, 12].map((px) => (
                            <button
                              key={px}
                              type="button"
                              onClick={() => setLineItemsSpaceBefore(px)}
                              className={`px-1.5 py-0.5 text-[10px] rounded border transition-colors cursor-pointer ${
                                lineItemsSpaceBefore === px
                                  ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                  : 'border-border hover:bg-muted text-muted-foreground bg-card'
                              }`}
                            >
                              {px === 0 ? 'None' : `${px}px`}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={lineItemsSpaceBefore}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setLineItemsSpaceBefore(Number.isFinite(v) && v >= 0 ? v : 0);
                          }}
                          className="w-full h-8 px-2.5 text-xs rounded-lg border border-border bg-background focus:ring-1 focus:ring-blue-500"
                          placeholder="0"
                        />
                        <span className="text-xs text-muted-foreground font-mono">px</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs text-muted-foreground font-medium">Space After Table</label>
                        <div className="flex items-center gap-1">
                          {[0, 4, 8, 12].map((px) => (
                            <button
                              key={px}
                              type="button"
                              onClick={() => setLineItemsSpaceAfter(px)}
                              className={`px-1.5 py-0.5 text-[10px] rounded border transition-colors cursor-pointer ${
                                lineItemsSpaceAfter === px
                                  ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                  : 'border-border hover:bg-muted text-muted-foreground bg-card'
                              }`}
                            >
                              {px === 0 ? 'None' : `${px}px`}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={lineItemsSpaceAfter}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setLineItemsSpaceAfter(Number.isFinite(v) && v >= 0 ? v : 0);
                          }}
                          className="w-full h-8 px-2.5 text-xs rounded-lg border border-border bg-background focus:ring-1 focus:ring-blue-500"
                          placeholder="0"
                        />
                        <span className="text-xs text-muted-foreground font-mono">px</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Summary & Totals Block */}
                <div className="p-3 rounded-xl border border-border bg-muted/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5 text-blue-600" />
                      Summary &amp; Totals Section
                    </label>
                    <label className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={lineItemsIncludeTotals}
                        onChange={(e) => setLineItemsIncludeTotals(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <span>Include Totals</span>
                    </label>
                  </div>

                  {lineItemsIncludeTotals && (
                    <div className="space-y-2.5 pt-1 border-t border-border/60">
                      {/* Format Selector: Total -> Discount -> Net total VS GST breakdown */}
                      <div className="space-y-1">
                        <span className="text-xs font-semibold text-muted-foreground">Totals Breakdown Format:</span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setLineItemsTotalsFormat('standard-discount')}
                            className={`p-2 rounded-lg border text-left text-xs transition-all cursor-pointer ${
                              lineItemsTotalsFormat === 'standard-discount'
                                ? 'border-emerald-600 ring-2 ring-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-950/20 font-semibold text-foreground'
                                : 'border-border hover:bg-muted/50 bg-card text-muted-foreground'
                            }`}
                          >
                            <div className="font-bold text-[11px] text-emerald-700 dark:text-emerald-300">Total &rarr; Discount &rarr; Net total</div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">Recommended for non-GST &amp; clean invoices</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setLineItemsTotalsFormat('gst-breakdown')}
                            className={`p-2 rounded-lg border text-left text-xs transition-all cursor-pointer ${
                              lineItemsTotalsFormat === 'gst-breakdown'
                                ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/50 dark:bg-blue-950/20 font-semibold text-foreground'
                                : 'border-border hover:bg-muted/50 bg-card text-muted-foreground'
                            }`}
                          >
                            <div className="font-bold text-[11px] text-blue-700 dark:text-blue-300">Subtotal &rarr; GST &rarr; Grand Total</div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">Standard for GST &amp; tax compliance</div>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-1">
                        <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsIncludeWords}
                            onChange={(e) => setLineItemsIncludeWords(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Include Total Amount in Words (<code className="text-[10px] font-mono">{'${document.amount_in_words}'}</code>)</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lineItemsIncludeBank}
                            onChange={(e) => setLineItemsIncludeBank(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          />
                          <span>Include Bank Details Box alongside Totals</span>
                        </label>

                        {/* Spacing between line items table and bank details / totals */}
                        <div className="pt-2 border-t border-border/60 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground">Gap before Bank Details &amp; Totals:</span>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={lineItemsTotalsTopGap}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  setLineItemsTotalsTopGap(isNaN(val) ? 0 : Math.max(0, Math.min(100, val)));
                                }}
                                className="w-14 h-7 px-1.5 text-center font-mono text-xs border border-border rounded-lg bg-background focus:ring-1 focus:ring-blue-500"
                              />
                              <span className="text-xs text-muted-foreground font-mono">px</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 flex-wrap">
                            {[
                              { label: 'None', val: 0 },
                              { label: 'Compact', val: 8 },
                              { label: 'Normal', val: 16 },
                              { label: 'Relaxed', val: 24 },
                              { label: 'Loose', val: 32 },
                            ].map((preset) => (
                              <button
                                key={preset.val}
                                type="button"
                                onClick={() => setLineItemsTotalsTopGap(preset.val)}
                                className={`px-2 py-0.5 text-[10px] rounded border transition-colors cursor-pointer ${
                                  lineItemsTotalsTopGap === preset.val
                                    ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                                    : 'border-border bg-card text-muted-foreground hover:bg-muted'
                                }`}
                              >
                                {preset.label} ({preset.val}px)
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Live Real-Time Preview (5 Cols - Fixed & Stationary) */}
              <div className="lg:col-span-5 space-y-2 flex flex-col min-h-0 h-full">
                <div className="flex items-center justify-between shrink-0">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5 text-blue-600" />
                    Live Interactive Preview
                  </label>
                  <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                    {lineItemsDisplayMode === 'table' ? 'Table Mode' : 'Card Rows Mode'}
                  </span>
                </div>

                <div className="flex-1 border border-border rounded-xl bg-white dark:bg-slate-950 p-4 shadow-sm overflow-y-auto overflow-x-auto space-y-3 min-h-0 [scrollbar-width:thin]">
                  {/* Render Preview Content */}
                  {(() => {
                    const { curTheme, lineColor, tableBorderCss, getThBorder, getTdBorder } = buildLineItemsTableBorders({
                      headerTheme: lineItemsHeaderTheme,
                      showOuterBorder: lineItemsShowOuterBorder,
                      showHorizontalLines: lineItemsShowHorizontalLines,
                      showVerticalLines: lineItemsShowVerticalLines,
                      showHeaderBottomBorder: lineItemsShowHeaderBottomBorder,
                      borderColor: lineItemsBorderColor,
                      headerBgColor: lineItemsHeaderBgColor,
                      headerTextColor: lineItemsHeaderTextColor,
                    });
                    const padding = lineItemsDensity === 'compact' ? '6px 8px' : lineItemsDensity === 'relaxed' ? '12px 14px' : '8px 10px';
                    const fontSize = lineItemsDensity === 'compact' ? '10px' : lineItemsDensity === 'relaxed' ? '12px' : '11px';
                    const activeCols = lineItemsColumns.filter(c => c.enabled);
                    const samplePreviewRows = [
                      { num: '1', name: 'Pottukadai Laddu Box', desc: 'Roasted gram sweet box', hsn: '19041090', qty: '2', uom: 'BOX', price: '₹125.00', disc: '20%', taxRate: '5%', taxAmt: '₹10.00', total: '₹200.00' },
                      { num: '2', name: 'Pachai Payaru Laddu Box', desc: 'Green gram jaggery laddu', hsn: '19041090', qty: '2', uom: 'BOX', price: '₹125.00', disc: '20%', taxRate: '5%', taxAmt: '₹10.00', total: '₹200.00' },
                      { num: '3', name: 'Red Rice Aval Laddu Box', desc: 'Traditional aval mix', hsn: '19053100', qty: '2', uom: 'BOX', price: '₹125.00', disc: '20%', taxRate: '5%', taxAmt: '₹10.00', total: '₹200.00' },
                      { num: '4', name: 'Kollu Mixture 150g', desc: 'Crispy horsegram savory', hsn: '21069099', qty: '2', uom: 'PKT', price: '₹90.00', disc: '20%', taxRate: '5%', taxAmt: '₹7.20', total: '₹144.00' },
                    ];

                    if (activeCols.length === 0) {
                      return (
                        <div className="h-48 flex items-center justify-center text-xs text-muted-foreground italic">
                          Enable at least one column on the left to preview items.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-4">
                        {lineItemsDisplayMode === 'without-table' ? (
                          /* Without Table Preview: Modern Itemized Card Rows */
                          <div
                            className="overflow-hidden rounded-lg text-slate-800"
                            style={{ border: lineItemsShowOuterBorder ? `1px solid ${lineColor}` : 'none' }}
                          >
                            {/* Header Bar */}
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                padding: '8px 12px',
                                backgroundColor: curTheme.bg,
                                color: curTheme.color,
                                borderBottom: lineItemsShowHeaderBottomBorder ? `1px solid ${curTheme.border}` : 'none',
                                fontWeight: 600,
                                fontSize,
                              }}
                            >
                              <div>Item &amp; Description</div>
                              <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                                {activeCols
                                  .filter((c) => c.id !== 'item_number' && c.id !== 'product_name')
                                  .map((c) => (
                                    <span key={c.id} style={{ minWidth: '45px', textAlign: c.align, fontWeight: 600 }}>
                                      {c.label}
                                    </span>
                                  ))}
                              </div>
                            </div>
                            {samplePreviewRows.map((row, rIdx) => (
                              <div
                                key={row.num}
                                className="p-2.5 text-xs space-y-1"
                                style={{
                                  backgroundColor: lineItemsZebra && rIdx % 2 === 1 ? lineItemsAltRowBgColor : lineItemsRowBgColor,
                                  borderBottom:
                                    lineItemsShowHorizontalLines && rIdx < samplePreviewRows.length - 1
                                      ? `1px solid ${lineColor}`
                                      : 'none',
                                }}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="font-bold text-slate-900">{row.name}</div>
                                    {lineItemsShowDescription && (
                                      <div className="text-[11px] text-slate-500">{row.desc}</div>
                                    )}
                                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                      HSN: {row.hsn} &bull; Qty: {lineItemsIncludeUom ? `${row.qty} ${row.uom}` : row.qty} &times; {row.price}
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <div className="font-bold text-sm text-slate-900">{row.total}</div>
                                    <div className="text-[10px] text-emerald-600 font-semibold">Disc: {row.disc}</div>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          /* Table Layout Preview */
                          <table
                            style={{
                              width: '100%',
                              borderCollapse: 'collapse',
                              border: tableBorderCss,
                              fontSize,
                              backgroundColor: lineItemsRowBgColor,
                            }}
                          >
                            <thead>
                              <tr style={{ backgroundColor: curTheme.bg, color: curTheme.color }}>
                                {activeCols.map((c, idx) => {
                                  const b = getThBorder(idx, activeCols.length);
                                  return (
                                    <th
                                      key={c.id}
                                      style={{
                                        padding,
                                        borderTop: b.borderTop,
                                        borderBottom: b.borderBottom,
                                        borderLeft: b.borderLeft,
                                        borderRight: b.borderRight,
                                        textAlign: c.align,
                                        fontWeight: 600,
                                      }}
                                    >
                                      {c.label}
                                    </th>
                                  );
                                })}
                              </tr>
                            </thead>
                            <tbody>
                              {samplePreviewRows.map((row, rIdx) => {
                                const rowBg = lineItemsZebra && rIdx % 2 === 1 ? lineItemsAltRowBgColor : lineItemsRowBgColor;
                                return (
                                  <tr key={row.num} style={{ backgroundColor: rowBg, color: '#1e293b' }}>
                                    {activeCols.map((c, idx) => {
                                      const b = getTdBorder(idx, activeCols.length, false);
                                      return (
                                        <td
                                          key={c.id}
                                          style={{
                                            padding,
                                            borderTop: b.borderTop,
                                            borderBottom: b.borderBottom,
                                            borderLeft: b.borderLeft,
                                            borderRight: b.borderRight,
                                            textAlign: c.align,
                                          }}
                                        >
                                          {c.id === 'item_number' && row.num}
                                          {c.id === 'product_name' && (
                                            <div>
                                              <span className="font-semibold">{row.name}</span>
                                              {lineItemsShowDescription && (
                                                <div className="text-[10px] text-slate-500">{row.desc}</div>
                                              )}
                                            </div>
                                          )}
                                          {c.id === 'hsn_code' && row.hsn}
                                          {c.id === 'quantity' && (lineItemsIncludeUom ? `${row.qty} ${row.uom}` : row.qty)}
                                          {c.id === 'unit_price' && row.price}
                                          {c.id === 'discount' && row.disc}
                                          {c.id === 'tax_rate' && row.taxRate}
                                          {c.id === 'tax_amount' && row.taxAmt}
                                          {c.id === 'line_total' && <span className="font-semibold">{row.total}</span>}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                              {lineItemsIncludeFillerRow && (
                                <tr style={{ backgroundColor: lineItemsRowBgColor, height: `${Math.min(lineItemsFillerHeight, 48)}px` }}>
                                  {activeCols.map((c, idx) => {
                                    const b = getTdBorder(idx, activeCols.length, true);
                                    return (
                                      <td
                                        key={c.id}
                                        style={{
                                          padding: '0 8px',
                                          borderTop: b.borderTop,
                                          borderBottom: b.borderBottom,
                                          borderLeft: b.borderLeft,
                                          borderRight: b.borderRight,
                                          height: `${Math.min(lineItemsFillerHeight, 48)}px`,
                                        }}
                                      >
                                        &nbsp;
                                      </td>
                                    );
                                  })}
                                </tr>
                              )}
                            </tbody>
                          </table>
                        )}

                        {/* Totals & Bank Details Row Preview */}
                        {lineItemsIncludeTotals && (
                          <div
                            style={{ marginTop: `${lineItemsTotalsTopGap}px` }}
                            className={`pt-3 border-t border-slate-200 ${lineItemsIncludeBank ? 'flex justify-between items-start gap-4' : 'flex justify-end'}`}
                          >
                            {lineItemsIncludeBank && (
                              <div className="flex-1 max-w-[48%] p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-[11px] space-y-0.5 text-slate-700 shadow-2xs">
                                <span className="font-bold text-[10px] uppercase text-slate-500 tracking-wider block">Bank Details:</span>
                                <div><strong>Bank:</strong> HDFC Bank Ltd</div>
                                <div><strong>A/C:</strong> 50200012345678</div>
                                <div><strong>IFSC:</strong> HDFC0001234</div>
                              </div>
                            )}

                            {/* Format 1: Total -> Discount -> Net total */}
                            {lineItemsTotalsFormat === 'standard-discount' ? (
                              <div className={`space-y-1 text-xs text-slate-700 ${lineItemsIncludeBank ? 'w-[48%] shrink-0' : 'max-w-[220px] ml-auto'}`}>
                                <div className="flex justify-between pb-1 border-b border-slate-100">
                                  <span className="text-slate-500 font-medium">Total:</span>
                                  <span className="font-semibold">₹1,100.00</span>
                                </div>
                                <div className="flex justify-between pb-1 border-b border-slate-100 text-emerald-600">
                                  <span className="font-medium">Discount:</span>
                                  <span className="font-semibold">- ₹55.00</span>
                                </div>
                                <div
                                  className="flex justify-between pt-1.5 font-bold text-sm text-slate-900 border-t-[1.5px]"
                                  style={{ borderColor: curTheme.bg === 'transparent' || curTheme.bg === '#ffffff' ? '#0f172a' : curTheme.bg }}
                                >
                                  <span>Net total:</span>
                                  <span className="text-slate-900 font-extrabold">₹1,045.00</span>
                                </div>
                                {lineItemsIncludeWords && (
                                  <div className="text-[10px] text-slate-500 pt-0.5">
                                    <span className="font-semibold text-slate-600">Amount in words:</span> One Thousand Forty-Five Rupees Only
                                  </div>
                                )}
                              </div>
                            ) : (
                              /* Format 2: Subtotal -> CGST -> SGST -> Total */
                              <div className={`space-y-1 text-xs text-slate-700 ${lineItemsIncludeBank ? 'w-[48%] shrink-0' : 'max-w-[220px] ml-auto'}`}>
                                <div className="flex justify-between pb-1 border-b border-slate-100">
                                  <span className="text-slate-500 font-medium">Subtotal:</span>
                                  <span className="font-semibold">₹1,100.00</span>
                                </div>
                                <div className="flex justify-between pb-1 border-b border-slate-100 text-slate-600">
                                  <span className="text-slate-500">CGST (2.5%):</span>
                                  <span>₹27.50</span>
                                </div>
                                <div className="flex justify-between pb-1 border-b border-slate-100 text-slate-600">
                                  <span className="text-slate-500">SGST (2.5%):</span>
                                  <span>₹27.50</span>
                                </div>
                                <div
                                  className="flex justify-between pt-1.5 font-bold text-sm text-slate-900 border-t-[1.5px]"
                                  style={{ borderColor: curTheme.bg === 'transparent' || curTheme.bg === '#ffffff' ? '#0f172a' : curTheme.bg }}
                                >
                                  <span>Total:</span>
                                  <span className="font-extrabold">₹1,155.00</span>
                                </div>
                                {lineItemsIncludeWords && (
                                  <div className="text-[10px] text-slate-500 pt-0.5">
                                    <span className="font-semibold text-slate-600">Amount in words:</span> One Thousand One Hundred Fifty-Five Rupees Only
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  editingLineItemTableElRef.current = null;
                  pendingLineItemDropRef.current = null;
                  setLineItemsModalOpen(false);
                }}
                className="h-8 text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => handleSaveLineItems()}
                size="sm"
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 cursor-pointer flex items-center gap-1.5"
              >
                <Check className="h-3.5 w-3.5" />
                {editingLineItemTableElRef.current ? 'Update Line Items Component' : 'Insert Line Items Component'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          Button Settings & Properties Modal (Prompted on drop, insert & edit)
      ========================================================================= */}
      {buttonModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleSaveButtonSettings}
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 text-foreground"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <RectangleHorizontal className="h-5 w-5 text-blue-600" />
                {buttonModalMode === 'edit' ? 'Edit Button Properties' : 'Button Properties & Customization'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  pendingButtonDropRef.current = null;
                  setButtonModalOpen(false);
                }}
                className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Live Interactive Button Preview Card */}
            <div className="rounded-xl border border-border bg-slate-50 dark:bg-muted/30 p-3 space-y-1.5">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                Live Preview:
              </div>
              <div
                className="flex items-center p-3 rounded-lg bg-background border border-border/60 transition-all"
                style={{
                  justifyContent: buttonFullWidth ? 'center' : buttonAlign === 'left' ? 'flex-start' : buttonAlign === 'right' ? 'flex-end' : 'center',
                }}
              >
                <div
                  style={{
                    backgroundColor: buttonVariant === 'outline' ? 'transparent' : buttonVariant === 'soft' ? colorWithOpacity(buttonBgColor, 0.15) : buttonBgColor,
                    color: buttonVariant === 'outline' ? buttonBgColor : buttonVariant === 'soft' ? buttonBgColor : buttonTextColor,
                    border: buttonVariant === 'outline' ? `2px solid ${buttonBgColor}` : buttonVariant === 'soft' ? `1px solid ${colorWithOpacity(buttonBgColor, 0.35)}` : 'none',
                    borderRadius: buttonRadius === 'square' ? '0px' : buttonRadius === 'pill' ? '9999px' : '6px',
                    padding: buttonSize === 'small' ? '6px 14px' : buttonSize === 'large' ? '14px 30px' : buttonSize === 'xlarge' ? '18px 38px' : '10px 22px',
                    fontSize: buttonSize === 'small' ? '11px' : buttonSize === 'large' ? '15px' : buttonSize === 'xlarge' ? '17px' : '13px',
                    fontWeight: 600,
                    width: buttonFullWidth ? '100%' : 'auto',
                    textAlign: 'center',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                    boxSizing: 'border-box',
                  }}
                >
                  {buttonLabel || 'Button Text'}
                </div>
              </div>
            </div>

            {/* Button Label & Action URL */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Button Label</label>
                <Input
                  type="text"
                  value={buttonLabel}
                  onChange={(e) => setButtonLabel(e.target.value)}
                  placeholder="e.g. Pay Invoice / View Online →"
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Link / Action URL</label>
                <Input
                  type="text"
                  value={buttonUrl}
                  onChange={(e) => setButtonUrl(e.target.value)}
                  placeholder="https://... or ${Invoices.Payment Link}"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Button Size Presets */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">Button Size</label>
                <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer text-foreground">
                  <input
                    type="checkbox"
                    checked={buttonFullWidth}
                    onChange={(e) => setButtonFullWidth(e.target.checked)}
                    className="rounded border-border text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                  />
                  <span>Full Width (100% Row)</span>
                </label>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {([
                  { id: 'small', label: 'Small', sub: '11px' },
                  { id: 'medium', label: 'Medium', sub: '13px (Std)' },
                  { id: 'large', label: 'Large', sub: '15px' },
                  { id: 'xlarge', label: 'X-Large', sub: '17px' },
                ] as const).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setButtonSize(s.id)}
                    className={`py-1.5 px-2 rounded-lg border text-center transition-all cursor-pointer ${
                      buttonSize === s.id
                        ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-700 dark:text-blue-300 font-bold shadow-xs'
                        : 'border-border bg-background hover:bg-muted text-foreground'
                    }`}
                  >
                    <div className="text-xs leading-none">{s.label}</div>
                    <div className="text-[9.5px] text-muted-foreground mt-0.5">{s.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Button Style / Variant */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Button Style Variant</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'solid', label: 'Solid Fill', desc: 'Bold & opaque' },
                  { id: 'outline', label: 'Outline', desc: 'Clean border' },
                  { id: 'soft', label: 'Soft Tint', desc: 'Subtle background' },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setButtonVariant(v.id as any)}
                    className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                      buttonVariant === v.id
                        ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-700 dark:text-blue-300 font-semibold shadow-xs'
                        : 'border-border bg-background hover:bg-muted text-foreground'
                    }`}
                  >
                    <div className="text-xs font-bold leading-none">{v.label}</div>
                    <div className="text-[9.5px] text-muted-foreground mt-0.5">{v.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Colors: Background & Text */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Button Theme Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={buttonBgColor}
                    onChange={(e) => setButtonBgColor(e.target.value)}
                    className="h-8 w-8 rounded-lg border border-border cursor-pointer p-0.5 bg-background"
                  />
                  <Input
                    type="text"
                    value={buttonBgColor}
                    onChange={(e) => setButtonBgColor(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Text Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={buttonTextColor}
                    onChange={(e) => setButtonTextColor(e.target.value)}
                    className="h-8 w-8 rounded-lg border border-border cursor-pointer p-0.5 bg-background"
                  />
                  <Input
                    type="text"
                    value={buttonTextColor}
                    onChange={(e) => setButtonTextColor(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Corner Radius & Alignment */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Corner Radius</label>
                <select
                  value={buttonRadius}
                  onChange={(e) => setButtonRadius(e.target.value as any)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="rounded">Rounded (6px)</option>
                  <option value="pill">Pill (Full Rounded)</option>
                  <option value="square">Square (0px)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Alignment in Row</label>
                <div className="flex items-center gap-1 border border-border rounded-lg p-0.5 bg-muted/30 h-9">
                  {(['left', 'center', 'right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      disabled={buttonFullWidth}
                      onClick={() => setButtonAlign(align)}
                      className={`flex-1 h-7.5 rounded text-xs font-medium capitalize cursor-pointer transition-colors ${
                        buttonAlign === align && !buttonFullWidth
                          ? 'bg-white dark:bg-slate-800 text-blue-600 font-bold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground disabled:opacity-50'
                      }`}
                    >
                      {align}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Open Link in New Tab Toggle */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer text-foreground">
                <input
                  type="checkbox"
                  checked={buttonOpenNewTab}
                  onChange={(e) => setButtonOpenNewTab(e.target.checked)}
                  className="rounded border-border text-blue-600 focus:ring-blue-500 h-3.5 w-3.5"
                />
                <span>Open Link in New Tab (target="_blank")</span>
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  pendingButtonDropRef.current = null;
                  setButtonModalOpen(false);
                }}
                className="h-8 text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 cursor-pointer"
              >
                {buttonModalMode === 'edit' ? 'Update Button' : 'Place Button'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          Spacer Bar Settings Modal
      ========================================================================= */}
      {spacerModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleSaveSpacerSettings}
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 text-foreground"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <MoveHorizontal className="h-5 w-5 text-blue-600" />
                Spacer Bar Settings
              </h3>
              <button
                type="button"
                onClick={() => setSpacerModalOpen(false)}
                className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">Height (px)</label>
                <span className="text-xs font-mono font-bold text-blue-600">{spacerHeight}px</span>
              </div>
              <div className="flex items-center gap-1.5">
                {[10, 20, 30, 40, 60].map((px) => (
                  <button
                    key={px}
                    type="button"
                    onClick={() => setSpacerHeight(px)}
                    className={`flex-1 h-7.5 rounded text-xs font-semibold border cursor-pointer transition-colors ${
                      spacerHeight === px ? 'bg-blue-600 text-white border-blue-600' : 'border-border bg-background hover:bg-muted text-foreground'
                    }`}
                  >
                    {px}px
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={5}
                max={120}
                step={5}
                value={spacerHeight}
                onChange={(e) => setSpacerHeight(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer mt-1"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Divider Line Style</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['blank', 'dashed', 'solid', 'dotted'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setSpacerStyle(style)}
                    className={`h-8 rounded-lg text-xs font-medium capitalize border cursor-pointer transition-colors ${
                      spacerStyle === style ? 'bg-blue-600 text-white border-blue-600 font-bold' : 'border-border bg-background hover:bg-muted text-foreground'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSpacerModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4"
              >
                Apply Spacer
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          Columns & Layout Settings Modal
      ========================================================================= */}
      {columnsModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 text-foreground max-h-[92vh] flex flex-col overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-3 shrink-0">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <LayoutGrid className="h-5 w-5 text-blue-600" />
                {columnsModalMode === 'insert' ? 'Insert Column Layout' : 'Column & Layout Settings'}
              </h3>
              <button
                type="button"
                onClick={() => setColumnsModalOpen(false)}
                className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 1. Number of Columns */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Number of Columns</label>
              <div className="grid grid-cols-3 gap-2">
                {[2, 3, 4].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setColumnCount(count);
                      if (count === 2 && !['50-50', '33-67', '67-33', '25-75', '75-25'].includes(columnRatio)) {
                        setColumnRatio('50-50');
                      } else if (count === 3 && !['equal', '25-50-25', '50-25-25'].includes(columnRatio)) {
                        setColumnRatio('equal');
                      } else if (count === 4) {
                        setColumnRatio('equal');
                      }
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                      columnCount === count
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'border-border bg-background hover:bg-muted text-foreground'
                    }`}
                  >
                    <Columns className="h-3.5 w-3.5" />
                    <span>{count} Columns</span>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Gap Between Columns */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">Gap Between Columns</label>
                <span className="text-xs font-mono font-bold text-blue-600">{columnGap}px</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[0, 8, 12, 16, 20, 24, 32].map((gap) => (
                  <button
                    key={gap}
                    type="button"
                    onClick={() => setColumnGap(gap)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer transition-colors ${
                      columnGap === gap
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'border-border bg-background hover:bg-muted text-foreground'
                    }`}
                  >
                    {gap}px
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={48}
                step={2}
                value={columnGap}
                onChange={(e) => setColumnGap(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer mt-1"
              />
            </div>

            {/* 3. Column Width Ratios */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted-foreground">Column Width Proportions</label>
              {columnCount === 2 && (
                <div className="grid grid-cols-5 gap-1.5">
                  {([
                    { label: '50/50', key: '50-50' },
                    { label: '33/67', key: '33-67' },
                    { label: '67/33', key: '67-33' },
                    { label: '25/75', key: '25-75' },
                    { label: '75/25', key: '75-25' },
                  ] as const).map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setColumnRatio(r.key)}
                      className={`p-2 rounded-lg border text-xs font-medium cursor-pointer text-center transition-colors ${
                        columnRatio === r.key
                          ? 'bg-blue-600 text-white border-blue-600 font-bold'
                          : 'border-border bg-background hover:bg-muted text-foreground'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              )}
              {columnCount === 3 && (
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: 'Equal (33%)', key: 'equal' },
                    { label: '25 / 50 / 25', key: '25-50-25' },
                    { label: '50 / 25 / 25', key: '50-25-25' },
                  ].map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setColumnRatio(r.key)}
                      className={`p-2 rounded-lg border text-xs font-medium cursor-pointer text-center transition-colors ${
                        columnRatio === r.key
                          ? 'bg-blue-600 text-white border-blue-600 font-bold'
                          : 'border-border bg-background hover:bg-muted text-foreground'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              )}
              {columnCount === 4 && (
                <div className="p-2 rounded-lg border border-border bg-muted/30 text-xs text-center text-muted-foreground">
                  4 Equal Columns (25% each)
                </div>
              )}
            </div>

            {/* 4. Live Visual Layout Preview */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-semibold text-muted-foreground">Preview</label>
              <div
                className="w-full p-2.5 rounded-lg border border-border bg-muted/20 flex items-center"
                style={{ gap: `${Math.round(columnGap / 2)}px` }}
              >
                {(() => {
                  let previewWidths: string[] = [];
                  if (columnCount === 2) {
                    if (columnRatio === '33-67') previewWidths = ['33%', '67%'];
                    else if (columnRatio === '67-33') previewWidths = ['67%', '33%'];
                    else if (columnRatio === '25-75') previewWidths = ['25%', '75%'];
                    else if (columnRatio === '75-25') previewWidths = ['75%', '25%'];
                    else previewWidths = ['50%', '50%'];
                  } else if (columnCount === 3) {
                    if (columnRatio === '25-50-25') previewWidths = ['25%', '50%', '25%'];
                    else if (columnRatio === '50-25-25') previewWidths = ['50%', '25%', '25%'];
                    else previewWidths = ['33%', '33%', '33%'];
                  } else if (columnCount === 4) {
                    previewWidths = ['25%', '25%', '25%', '25%'];
                  }
                  return previewWidths.map((w, idx) => (
                    <div
                      key={idx}
                      style={{ flex: `0 0 calc(${w} - ${Math.round(columnGap / 2)}px)` }}
                      className="h-10 rounded bg-blue-100 dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 flex items-center justify-center text-[10px] font-mono text-blue-700 dark:text-blue-300 font-bold"
                    >
                      Col {idx + 1} ({w})
                    </div>
                  ));
                })()}
              </div>
            </div>

            {/* Quick Presets for existing row in edit mode */}
            {columnsModalMode === 'edit' && (() => {
              const parentRow = getActiveRowContainer(activeBlockEl);
              return parentRow ? (
                <div className="pt-2 border-t border-border flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      handleBreakRow();
                      setColumnsModalOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 text-xs font-medium cursor-pointer flex items-center gap-1.5"
                  >
                    <Split className="h-3.5 w-3.5" />
                    <span>Stack Columns Vertically</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleFitContentHeight();
                      setColumnsModalOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer flex items-center gap-1.5"
                  >
                    <FoldVertical className="h-3.5 w-3.5" />
                    <span>Fit Height</span>
                  </button>
                </div>
              ) : null;
            })()}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setColumnsModalOpen(false)}
                className="h-8 text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveColumnsModal}
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 cursor-pointer"
              >
                {columnsModalMode === 'insert' ? 'Insert Columns' : 'Apply Column Settings'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          Text Block Settings Modal (Toggle Heading, Typography, Alignment)
      ========================================================================= */}
      {textModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150 overflow-y-auto">
          <form
            onSubmit={handleSaveTextSettings}
            className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 text-foreground max-h-[92vh] flex flex-col"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-border pb-3 shrink-0">
              <div className="space-y-0.5">
                <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                  <Type className="h-5 w-5 text-blue-600" />
                  Text &amp; Typography Properties
                </h3>
                <p className="text-xs text-muted-foreground">
                  Edit text content, paragraph font size, typography weights, color, alignment, and headings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTextModalOpen(false)}
                className="p-1 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1">
              {/* Text Content Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground flex items-center justify-between">
                  <span>{textHasHeading ? 'Body / Paragraph Content' : 'Text Content'}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">Plain text or HTML</span>
                </label>
                <textarea
                  rows={3}
                  value={textBodyContent}
                  onChange={(e) => setTextBodyContent(e.target.value)}
                  placeholder="Enter your text content here..."
                  className="w-full p-2.5 text-xs rounded-lg border border-input bg-background font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 resize-y"
                />
              </div>

              {/* Heading Option (Controlled here, default: no heading) */}
              <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-3">
                <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={textHasHeading}
                    onChange={(e) => setTextHasHeading(e.target.checked)}
                    className="rounded border-input text-blue-600 focus:ring-blue-500 h-4 w-4"
                  />
                  <span>Include Heading Title</span>
                </label>

                {textHasHeading && (
                  <div className="space-y-3 pt-2 border-t border-border/60 animate-in fade-in-50 duration-100">
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['h1', 'h2', 'h3'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setTextHeadingLevel(lvl)}
                          className={`h-7.5 rounded text-xs font-semibold uppercase border cursor-pointer transition-colors ${
                            textHeadingLevel === lvl
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                              : 'border-border bg-background hover:bg-muted text-foreground'
                          }`}
                        >
                          {lvl.toUpperCase()} {lvl === 'h1' ? '(24px)' : lvl === 'h2' ? '(20px)' : '(16px)'}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Heading Text</label>
                      <Input
                        type="text"
                        value={textHeadingTitle}
                        onChange={(e) => setTextHeadingTitle(e.target.value)}
                        placeholder="Heading Title"
                        className="h-8.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Font Size with Direct Number Input & Extended Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">Font Size (px)</label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={8}
                      max={96}
                      value={textFontSize}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) setTextFontSize(Math.min(96, Math.max(8, val)));
                      }}
                      className="w-16 h-7 text-xs font-mono font-bold text-center text-blue-600"
                    />
                    <span className="text-xs text-muted-foreground font-mono">px</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {[10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 48].map((px) => (
                    <button
                      key={px}
                      type="button"
                      onClick={() => setTextFontSize(px)}
                      className={`px-2 py-1 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                        textFontSize === px
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'border-border bg-background hover:bg-muted text-foreground'
                      }`}
                    >
                      {px}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Styling: Weight, Color, Transform */}
              <div className="grid grid-cols-2 gap-3">
                {/* Font Weight */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">Weight</label>
                  <div className="flex items-center gap-1 border border-border rounded-lg p-0.5 bg-muted/30 h-8.5">
                    <button
                      type="button"
                      onClick={() => setTextFontWeight('normal')}
                      className={`flex-1 h-7 rounded text-xs font-medium cursor-pointer transition-colors ${
                        textFontWeight === 'normal'
                          ? 'bg-white dark:bg-slate-800 text-blue-600 font-bold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Regular
                    </button>
                    <button
                      type="button"
                      onClick={() => setTextFontWeight('bold')}
                      className={`flex-1 h-7 rounded text-xs font-bold cursor-pointer transition-colors ${
                        textFontWeight === 'bold'
                          ? 'bg-white dark:bg-slate-800 text-blue-600 font-bold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Bold
                    </button>
                  </div>
                </div>

                {/* Text Color */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground">Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={textColorVal}
                      onChange={(e) => setTextColorVal(e.target.value)}
                      className="h-8.5 w-9 rounded-lg border border-border cursor-pointer p-0.5 bg-background shrink-0"
                    />
                    <Input
                      type="text"
                      value={textColorVal}
                      onChange={(e) => setTextColorVal(e.target.value)}
                      className="h-8.5 text-xs font-mono"
                      placeholder="#1e293b"
                    />
                  </div>
                </div>
              </div>

              {/* Text Alignment */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Text Alignment</label>
                <div className="flex items-center gap-1 border border-border rounded-lg p-0.5 bg-muted/30 h-9">
                  {(['left', 'center', 'right', 'justify'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => {
                        setTextAlignment(align);
                        if (align !== 'justify') setTextBlockAlign(align);
                      }}
                      className={`flex-1 h-7.5 rounded text-xs font-medium capitalize cursor-pointer transition-colors ${
                        textAlignment === align
                          ? 'bg-white dark:bg-slate-800 text-blue-600 font-bold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {align}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Transform */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground">Case / Transform</label>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { id: 'none', label: 'None' },
                    { id: 'uppercase', label: 'UPPER' },
                    { id: 'lowercase', label: 'lower' },
                    { id: 'capitalize', label: 'Title' },
                  ].map((tt) => (
                    <button
                      key={tt.id}
                      type="button"
                      onClick={() => setTextTransformVal(tt.id as any)}
                      className={`h-7 rounded text-xs font-medium border cursor-pointer transition-colors ${
                        textTransformVal === tt.id
                          ? 'bg-blue-600 text-white border-blue-600 font-semibold shadow-xs'
                          : 'border-border bg-background hover:bg-muted text-foreground'
                      }`}
                    >
                      {tt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Component Width & Position */}
              <div className="space-y-2 border-t pt-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-muted-foreground">Component Width</label>
                  <span className="text-xs font-mono font-medium text-blue-600">{textBlockWidth}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'Full Row (100%)', val: '100%' },
                    { label: '75% Width', val: '75%' },
                    { label: '50% Width', val: '50%' },
                    { label: '33% Width', val: '33.33%' },
                  ].map((w) => (
                    <button
                      key={w.val}
                      type="button"
                      onClick={() => setTextBlockWidth(w.val)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer transition-colors ${
                        textBlockWidth === w.val
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs font-semibold'
                          : 'border-border bg-background hover:bg-muted text-foreground'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1 pt-1">
                  <label className="text-[11px] font-medium text-muted-foreground">Block Position on Row / Page</label>
                  <div className="flex items-center rounded-lg border border-input p-0.5 h-8 bg-background max-w-xs">
                    {(['left', 'center', 'right'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          setTextBlockAlign(pos);
                          if (pos !== 'left' && (!textBlockWidth || textBlockWidth === '100%')) {
                            setTextBlockWidth('60%');
                          }
                          if (textBlockWidth === '100%' || textAlignment === 'left' || textAlignment === 'center' || textAlignment === 'right') {
                            setTextAlignment(pos);
                          }
                        }}
                        className={`flex-1 h-6 rounded text-xs font-medium capitalize cursor-pointer transition-colors ${
                          textBlockAlign === pos ? 'bg-blue-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Preview */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">Live Preview</span>
                <div className="p-3 rounded-xl border border-border bg-slate-50 dark:bg-slate-900 shadow-2xs">
                  <div
                    style={{
                      width: textBlockWidth || '100%',
                      maxWidth: '100%',
                      marginLeft: textBlockAlign === 'center' || textBlockAlign === 'right' ? 'auto' : '0',
                      marginRight: textBlockAlign === 'center' ? 'auto' : textBlockAlign === 'right' ? '0' : 'auto',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {textHasHeading && (
                      <div
                        style={{
                          fontSize: `${Math.max(textFontSize, textHeadingLevel === 'h1' ? 24 : textHeadingLevel === 'h2' ? 20 : 16)}px`,
                          fontWeight: '700',
                          color: textColorVal,
                          textAlign: textAlignment,
                          textTransform: textTransformVal,
                          marginBottom: '6px',
                        }}
                      >
                        {textHeadingTitle || 'Heading Title'}
                      </div>
                    )}
                    <div
                      style={{
                        fontSize: `${textFontSize}px`,
                        fontWeight: textFontWeight === 'bold' ? '700' : '400',
                        color: textColorVal,
                        textAlign: textAlignment,
                        textTransform: textTransformVal,
                        lineHeight: 1.5,
                      }}
                    >
                      {textBodyContent || 'Preview text showing typography, font size, weight, and alignment...'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTextModalOpen(false)}
                className="h-8 text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 cursor-pointer"
              >
                Apply Changes
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          Bottom-Right Editor Toast (with Undo action)
      ========================================================================= */}
      {editorToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-3 text-xs animate-in slide-in-from-bottom-2 duration-150">
          <span>{editorToast.message}</span>
          {editorToast.showUndo && (
            <button
              type="button"
              onClick={() => {
                handleUndo();
                setEditorToast(null);
              }}
              className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 font-bold text-white cursor-pointer"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditorToast(null)}
            className="text-slate-400 hover:text-white cursor-pointer ml-1"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: Customizable Image Properties Engine & Inserter
      ========================================================================= */}
      {imageModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150 overflow-y-auto">
          <form
            onSubmit={handleSaveImageModal}
            className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                  <ImageIcon className="h-5 w-5 text-emerald-600" />
                  <span>{imageModalMode === 'edit' ? 'Edit Image Properties' : 'Image Properties & Placement'}</span>
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Configure image file, border size, full page or standard, transparency, and crop
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImageModalOpen(false);
                  activePlaceholderRef.current = null;
                }}
                className="p-1 hover:bg-muted rounded text-muted-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Target indicator if inside a table column */}
            {activeTableCellRef.current && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Target: Image will be inserted directly inside the active Table Cell.</span>
              </div>
            )}

            {/* Source Mode Selector: Upload File vs Public URL */}
            <div className="flex items-center rounded-lg border border-border p-1 bg-muted/30">
              <button
                type="button"
                onClick={() => setImageSourceMode('upload')}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  imageSourceMode === 'upload'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Image File</span>
              </button>
              <button
                type="button"
                onClick={() => setImageSourceMode('url')}
                className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  imageSourceMode === 'url'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Public URL &amp; Presets</span>
              </button>
            </div>

            {imageSourceMode === 'upload' ? (
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleImageFileChange(e.target.files[0]);
                    }
                  }}
                />
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.[0]) {
                      handleImageFileChange(e.dataTransfer.files[0]);
                    }
                  }}
                  className="border-2 border-dashed border-border hover:border-emerald-500 rounded-xl p-5 text-center cursor-pointer transition-colors hover:bg-emerald-50/20 group"
                >
                  <Upload className="h-7 w-7 text-muted-foreground group-hover:text-emerald-600 mx-auto mb-2 transition-colors" />
                  <p className="text-xs font-semibold text-foreground">Click to choose image or drag &amp; drop</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">PNG, JPG, SVG, WebP, GIF</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Quick Logo Presets */}
                <div>
                  <span className="text-[11px] font-semibold text-muted-foreground block mb-1.5">
                    Quick Asset Presets:
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&q=80');
                        setImageAlt('Brand Logo');
                        setImageWidth('180px');
                        setImageAlignment('center');
                      }}
                      className="p-2 text-xs rounded border border-border hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left font-medium cursor-pointer"
                    >
                      🏢 Company Logo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImageUrl('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" stroke="%231e40af" stroke-width="3" fill="none"/><text x="50" y="55" font-size="12" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="%231e40af">VERIFIED</text></svg>');
                        setImageAlt('Authorized Digital Stamp');
                        setImageWidth('120px');
                        setImageAlignment('center');
                      }}
                      className="p-2 text-xs rounded border border-border hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left font-medium cursor-pointer"
                    >
                      🛡️ Official Stamp
                    </button>
                  </div>
                </div>

                {/* Image URL input & Embedded Base64 Asset Card */}
                {imageUrl.trim().startsWith('data:image/') ? (() => {
                  const dataUriSizeKb = Math.round((imageUrl.length * 0.75) / 1024);
                  return (
                    <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                            <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Embedded Asset</span>
                          </span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                            dataUriSizeKb > 80 
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' 
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}>
                            {dataUriSizeKb > 1024 ? `${(dataUriSizeKb / 1024).toFixed(1)} MB` : `${dataUriSizeKb} KB`}
                          </span>
                          {dataUriSizeKb <= 80 ? (
                            <span className="text-[10px] text-emerald-600 font-medium">✓ Web Optimized</span>
                          ) : (
                            <span className="text-[10px] text-amber-600 font-medium">⚠️ Large Asset</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {dataUriSizeKb > 40 && (
                            <button
                              type="button"
                              onClick={async () => {
                                const compressed = await compressDataUrl(imageUrl, 600, 0.75);
                                setImageUrl(compressed);
                                setOriginalImageUrl(compressed);
                                showEditorToast(`Optimized! Compressed down to ${Math.round((compressed.length * 0.75) / 1024)} KB`, true);
                              }}
                              className="text-[11px] font-semibold px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white cursor-pointer flex items-center gap-1 shadow-xs transition-colors"
                              title="Downscale and compress data URI to lightweight web format"
                            >
                              <span>⚡ Compress Now</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setImageUrl('');
                              setOriginalImageUrl('');
                              setIsCroppingManual(false);
                            }}
                            className="text-[11px] font-medium px-2.5 py-1 rounded bg-background hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-muted-foreground border border-border cursor-pointer transition-colors"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      {/* Collapsible raw data URI details (prevents UI freeze from 500,000+ char inputs) */}
                      <details className="text-[11px] text-muted-foreground pt-1.5 border-t border-border/50">
                        <summary className="cursor-pointer hover:text-foreground font-medium select-none">
                          Inspect or edit raw Base64 data URI ({imageUrl.length.toLocaleString()} characters)
                        </summary>
                        <div className="mt-2 space-y-1">
                          <textarea
                            rows={3}
                            value={imageUrl}
                            onChange={async (e) => {
                              let val = normalizeImageSource(e.target.value.trim());
                              if (val.startsWith('data:image/') && val.length > 30000 && !val.startsWith('data:image/svg+xml')) {
                                val = await compressDataUrl(val, 600, 0.75);
                              }
                              setImageUrl(val);
                              setOriginalImageUrl(val);
                            }}
                            className="w-full font-mono text-[10px] p-2 bg-background border border-border rounded text-foreground resize-y break-all"
                            placeholder="data:image/png;base64,..."
                          />
                          <p className="text-[10px] text-muted-foreground">
                            Base64 data strings are automatically compressed to lightweight format so templates save instantaneously and never exceed HTTP limits.
                          </p>
                        </div>
                      </details>
                    </div>
                  );
                })() : (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">Image Source URL or Data URI</label>
                    <Input
                      value={imageUrl}
                      onChange={async (e) => {
                        let val = normalizeImageSource(e.target.value.trim());
                        if (val.startsWith('data:image/') && val.length > 30000 && !val.startsWith('data:image/svg+xml')) {
                          val = await compressDataUrl(val, 600, 0.75);
                        }
                        setImageUrl(val);
                        setOriginalImageUrl(val);
                        setIsCroppingManual(false);
                        setCropBox({ x: 0, y: 0, width: 100, height: 100 });
                        setImageCrop('original');
                        setImageRadius('none');
                      }}
                      placeholder="https://example.com/logo.png or paste image / data URI"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Live Interactive Preview & Crop Studio Card */}
            {imageUrl.trim() && (
              <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{isCroppingManual ? 'Manual Crop Workspace:' : 'Live Image Preview:'}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {originalImageUrl && originalImageUrl !== imageUrl && (
                      <button
                        type="button"
                        onClick={resetToOriginalImage}
                        title="Reset to original uncropped image"
                        className="text-[10px] flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800 cursor-pointer font-medium"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>Revert to Original</span>
                      </button>
                    )}
                    {imageNaturalDims && (
                      <span className="text-[10px] font-mono bg-background border px-1.5 py-0.5 rounded text-foreground">
                        {imageNaturalDims.width} × {imageNaturalDims.height} px
                      </span>
                    )}
                  </div>
                </div>

                {/* If Interactive Manual Crop Studio is Active */}
                {isCroppingManual ? (() => {
                  const natW = imageNaturalDims?.width || cropImageRef.current?.naturalWidth || 100;
                  const natH = imageNaturalDims?.height || cropImageRef.current?.naturalHeight || 100;
                  const curPixelW = Math.max(1, Math.round((cropBox.width / 100) * natW));
                  const curPixelH = Math.max(1, Math.round((cropBox.height / 100) * natH));

                  return (
                    <div className="space-y-3 bg-slate-950 text-white rounded-xl p-3 border border-slate-800 shadow-inner">
                      {/* Crop Studio Header */}
                      <div className="flex items-center justify-between text-[11px] pb-1 border-b border-slate-800/80">
                        <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                          <Crop className="h-3.5 w-3.5" />
                          <span>Interactive Crop Studio</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono bg-emerald-950/80 text-emerald-300 border border-emerald-800/60 px-2 py-0.5 rounded">
                            {curPixelW} × {curPixelH} px ({Math.round(cropBox.width)}% × {Math.round(cropBox.height)}%)
                          </span>
                        </div>
                      </div>

                      {/* Aspect Ratio Preset Buttons */}
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-[10px] text-slate-400 font-medium mr-1">Ratios:</span>
                        {[
                          { label: 'Max (100%)', w: 0, h: 0 },
                          { label: '1:1 Square', w: 1, h: 1 },
                          { label: '4:3 Photo', w: 4, h: 3 },
                          { label: '16:9 Wide', w: 16, h: 9 },
                          { label: '3:4 Portrait', w: 3, h: 4 },
                        ].map((btn) => (
                          <button
                            key={btn.label}
                            type="button"
                            onClick={() => {
                              if (btn.w === 0) {
                                setCropBox({ x: 0, y: 0, width: 100, height: 100 });
                              } else {
                                setCropBoxToRatio(btn.w, btn.h);
                              }
                            }}
                            className="px-2 py-0.5 text-[10px] rounded-md bg-slate-800 hover:bg-slate-700 active:bg-emerald-600 text-slate-200 hover:text-white border border-slate-700 cursor-pointer font-medium transition-colors"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>

                      {/* Visual Crop Box Preview Area */}
                      <div className="relative w-full min-h-[200px] max-h-[300px] bg-slate-900 rounded-lg overflow-hidden flex items-center justify-center select-none border border-slate-800 p-2">
                        <div
                          ref={cropWrapperRef}
                          className="relative inline-block select-none max-w-full"
                          style={{ maxHeight: '270px' }}
                        >
                          <img
                            ref={cropImageRef}
                            src={originalImageUrl || imageUrl}
                            alt="Crop target"
                            className="block max-h-[270px] max-w-full object-contain pointer-events-none select-none rounded-xs"
                            draggable={false}
                            onLoad={(e) => {
                              const nw = e.currentTarget.naturalWidth;
                              const nh = e.currentTarget.naturalHeight;
                              setImageNaturalDims({ width: nw, height: nh });
                              if (!originalNaturalDims) {
                                setOriginalNaturalDims({ width: nw, height: nh });
                              }
                            }}
                          />

                          {/* Active Crop Box with Rule-of-Thirds Grid, Move Drag, and Resize Handles */}
                          <div
                            className="absolute border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] select-none cursor-move z-20"
                            style={{
                              left: `${cropBox.x}%`,
                              top: `${cropBox.y}%`,
                              width: `${cropBox.width}%`,
                              height: `${cropBox.height}%`,
                            }}
                            onPointerDown={(e) => handleCropPointerDown(e, 'move')}
                          >
                            {/* Rule of Thirds Grid Lines */}
                            <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 opacity-30">
                              <div className="border-r border-b border-emerald-300" />
                              <div className="border-r border-b border-emerald-300" />
                              <div className="border-b border-emerald-300" />
                              <div className="border-r border-b border-emerald-300" />
                              <div className="border-r border-b border-emerald-300" />
                              <div className="border-b border-emerald-300" />
                              <div className="border-r border-b border-emerald-300" />
                              <div className="border-r border-b border-emerald-300" />
                              <div />
                            </div>

                            {/* Center Grab Badge */}
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[9px] font-mono bg-emerald-950/90 text-emerald-300 px-1.5 py-0.5 rounded shadow pointer-events-none border border-emerald-500/50 whitespace-nowrap">
                              {curPixelW} × {curPixelH}
                            </div>

                            {/* 4 Corner Handles (NW, NE, SE, SW) */}
                            <div
                              className="absolute -top-2 -left-2 w-4 h-4 bg-white border-2 border-emerald-500 rounded-full cursor-nwse-resize shadow-md hover:scale-125 transition-transform z-30"
                              onPointerDown={(e) => handleCropPointerDown(e, 'nw')}
                              title="Resize top-left"
                            />
                            <div
                              className="absolute -top-2 -right-2 w-4 h-4 bg-white border-2 border-emerald-500 rounded-full cursor-nesw-resize shadow-md hover:scale-125 transition-transform z-30"
                              onPointerDown={(e) => handleCropPointerDown(e, 'ne')}
                              title="Resize top-right"
                            />
                            <div
                              className="absolute -bottom-2 -left-2 w-4 h-4 bg-white border-2 border-emerald-500 rounded-full cursor-nesw-resize shadow-md hover:scale-125 transition-transform z-30"
                              onPointerDown={(e) => handleCropPointerDown(e, 'sw')}
                              title="Resize bottom-left"
                            />
                            <div
                              className="absolute -bottom-2 -right-2 w-4 h-4 bg-white border-2 border-emerald-500 rounded-full cursor-nwse-resize shadow-md hover:scale-125 transition-transform z-30"
                              onPointerDown={(e) => handleCropPointerDown(e, 'se')}
                              title="Resize bottom-right"
                            />

                            {/* 4 Edge Handles (N, S, W, E) */}
                            <div
                              className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-6 h-2 bg-emerald-400 rounded-full cursor-ns-resize z-30 opacity-80 hover:opacity-100"
                              onPointerDown={(e) => handleCropPointerDown(e, 'n')}
                            />
                            <div
                              className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-6 h-2 bg-emerald-400 rounded-full cursor-ns-resize z-30 opacity-80 hover:opacity-100"
                              onPointerDown={(e) => handleCropPointerDown(e, 's')}
                            />
                            <div
                              className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2 h-6 bg-emerald-400 rounded-full cursor-ew-resize z-30 opacity-80 hover:opacity-100"
                              onPointerDown={(e) => handleCropPointerDown(e, 'w')}
                            />
                            <div
                              className="absolute -right-1.5 top-1/2 -translate-y-1/2 w-2 h-6 bg-emerald-400 rounded-full cursor-ew-resize z-30 opacity-80 hover:opacity-100"
                              onPointerDown={(e) => handleCropPointerDown(e, 'e')}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Precision Crop Sliders */}
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div>
                          <div className="flex justify-between text-slate-400 mb-0.5">
                            <span>Left Position (X)</span>
                            <span>{cropBox.x}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="90"
                            value={cropBox.x}
                            onChange={(e) => {
                              const newX = parseFloat(e.target.value);
                              setCropBox((prev) => ({
                                ...prev,
                                x: newX,
                                width: Math.min(prev.width, 100 - newX),
                              }));
                            }}
                            className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-slate-400 mb-0.5">
                            <span>Top Position (Y)</span>
                            <span>{cropBox.y}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="90"
                            value={cropBox.y}
                            onChange={(e) => {
                              const newY = parseFloat(e.target.value);
                              setCropBox((prev) => ({
                                ...prev,
                                y: newY,
                                height: Math.min(prev.height, 100 - newY),
                              }));
                            }}
                            className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-slate-400 mb-0.5">
                            <span>Crop Width</span>
                            <span>{cropBox.width}%</span>
                          </div>
                          <input
                            type="range"
                            min="5"
                            max={100 - cropBox.x}
                            value={cropBox.width}
                            onChange={(e) => {
                              setCropBox((prev) => ({
                                ...prev,
                                width: parseFloat(e.target.value),
                              }));
                            }}
                            className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-slate-400 mb-0.5">
                            <span>Crop Height</span>
                            <span>{cropBox.height}%</span>
                          </div>
                          <input
                            type="range"
                            min="5"
                            max={100 - cropBox.y}
                            value={cropBox.height}
                            onChange={(e) => {
                              setCropBox((prev) => ({
                                ...prev,
                                height: parseFloat(e.target.value),
                              }));
                            }}
                            className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded"
                          />
                        </div>
                      </div>

                      {/* Crop Action Buttons */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                        <div className="flex items-center gap-1.5">
                          {originalImageUrl && originalImageUrl !== imageUrl && (
                            <button
                              type="button"
                              onClick={resetToOriginalImage}
                              className="px-2 py-1 text-[10px] rounded bg-amber-950/60 hover:bg-amber-900/80 text-amber-300 border border-amber-700/60 font-medium cursor-pointer flex items-center gap-1"
                              title="Revert back to uncropped original"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Revert Original</span>
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setIsCroppingManual(false)}
                            className="h-7 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={applyCropToCanvas}
                            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer shadow-md flex items-center gap-1"
                          >
                            <Crop className="h-3.5 w-3.5" />
                            <span>Apply Crop ({curPixelW} × {curPixelH} px)</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })() : (
                  /* Standard Image Preview */
                  <div className="flex items-center justify-center min-h-[110px] max-h-48 overflow-hidden rounded-lg bg-background/60 border border-border/80 p-3 relative">
                    <img
                      src={imageUrl.trim()}
                      alt={imageAlt || 'Preview'}
                      onLoad={(e) => {
                        setImagePreviewStatus('success');
                        const natW = e.currentTarget.naturalWidth;
                        const natH = e.currentTarget.naturalHeight;
                        setImageNaturalDims({ width: natW, height: natH });
                        if (!originalNaturalDims) {
                          setOriginalNaturalDims({ width: natW, height: natH });
                        }
                        if (!originalImageUrl) {
                          setOriginalImageUrl(imageUrl);
                        }
                        if (imageModalMode === 'insert' && (imageWidthVal === 180 || imageWidthVal === 220 || imageWidthVal === 240)) {
                          const defaultW = Math.max(10, Math.min(natW || 240, 260));
                          setImageWidthVal(defaultW);
                          setImageWidth(`${defaultW}px`);
                          if (natW > 0 && natH > 0) {
                            const calcH = Math.max(10, Math.round(defaultW * (natH / natW)));
                            setImageHeightVal(calcH);
                            setImageHeight(`${calcH}px`);
                          }
                        }
                      }}
                      onError={() => {
                        setImagePreviewStatus('error');
                        setImageNaturalDims(null);
                      }}
                      style={{
                        maxWidth: '100%',
                        maxHeight: '140px',
                        opacity: imageOpacity / 100,
                        borderRadius: imageCrop === 'circle' || imageRadius === 'circle' ? '9999px' : imageRadius === 'card' ? '14px' : imageRadius === 'rounded' ? '6px' : '0px',
                        border: imageBorderSize !== 'none' ? `${imageBorderSize} ${imageBorderStyle} ${imageBorderColor}` : 'none',
                        aspectRatio: imageCrop === 'square' || imageCrop === 'circle' ? '1 / 1' : imageCrop === '4:3' ? '4 / 3' : imageCrop === '16:9' ? '16 / 9' : 'auto',
                        objectFit: imageCrop === 'original' ? 'contain' : 'cover',
                      }}
                    />
                  </div>
                )}

                {imagePreviewStatus === 'error' && (
                  <p className="text-[11px] text-destructive font-medium">
                    ⚠️ Failed to load image preview. Please check your URL or choose another file.
                  </p>
                )}
              </div>
            )}

            {/* Sizing & Dimensions Studio */}
            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Dimensions &amp; Sizing</label>
                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setImagePlacementMode('standard')}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      imagePlacementMode === 'standard'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-400'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Custom Size
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImagePlacementMode('full');
                      setImageWidthUnit('%');
                      setImageWidthVal(100);
                      setImageHeightVal('auto');
                    }}
                    className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                      imagePlacementMode === 'full'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-400'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Full Row (100%)
                  </button>
                </div>
              </div>

              {imagePlacementMode === 'standard' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-3 items-end">
                    {/* Width input */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-medium text-muted-foreground">Width</label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setImageWidthUnit('px')}
                            className={`text-[10px] px-1.5 py-0.2 rounded font-mono cursor-pointer ${imageWidthUnit === 'px' ? 'bg-primary text-primary-foreground font-bold' : 'bg-muted text-muted-foreground'}`}
                          >
                            px
                          </button>
                          <button
                            type="button"
                            onClick={() => setImageWidthUnit('%')}
                            className={`text-[10px] px-1.5 py-0.2 rounded font-mono cursor-pointer ${imageWidthUnit === '%' ? 'bg-primary text-primary-foreground font-bold' : 'bg-muted text-muted-foreground'}`}
                          >
                            %
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min={10}
                          max={imageWidthUnit === '%' ? 100 : 2500}
                          value={imageWidthVal}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10) || 0;
                            setImageWidthVal(val);
                            setImageWidth(`${val}${imageWidthUnit}`);
                            if (imageLockAspectRatio && imageNaturalDims && imageNaturalDims.width > 0 && imageNaturalDims.height > 0 && imageHeightVal !== 'auto') {
                              const ratio = imageNaturalDims.height / imageNaturalDims.width;
                              const newH = Math.round(val * ratio);
                              setImageHeightVal(newH);
                              setImageHeight(`${newH}px`);
                            }
                          }}
                          className="h-8 text-xs font-mono"
                        />
                        <span className="text-xs text-muted-foreground font-mono shrink-0">{imageWidthUnit}</span>
                      </div>
                    </div>

                    {/* Height input */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-medium text-muted-foreground">Height</label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (imageHeightVal === 'auto') {
                                if (imageNaturalDims && imageNaturalDims.width > 0) {
                                  const ratio = imageNaturalDims.height / imageNaturalDims.width;
                                  const newH = Math.round((imageWidthVal || 240) * ratio);
                                  setImageHeightVal(newH);
                                  setImageHeight(`${newH}px`);
                                } else {
                                  setImageHeightVal(180);
                                  setImageHeight('180px');
                                }
                              } else {
                                setImageHeightVal('auto');
                                setImageHeight('auto');
                              }
                            }}
                            className={`text-[10px] px-1.5 py-0.2 rounded cursor-pointer ${imageHeightVal === 'auto' ? 'bg-primary text-primary-foreground font-bold' : 'bg-muted text-muted-foreground'}`}
                          >
                            Auto
                          </button>
                          <button
                            type="button"
                            onClick={() => setImageLockAspectRatio(!imageLockAspectRatio)}
                            className={`text-[10px] p-1 rounded cursor-pointer ${imageLockAspectRatio ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' : 'text-muted-foreground'}`}
                            title={imageLockAspectRatio ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
                          >
                            {imageLockAspectRatio ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {imageHeightVal === 'auto' ? (
                          <div className="h-8 flex-1 flex items-center px-2.5 border border-input rounded-md bg-muted/40 text-xs text-muted-foreground italic">
                            Auto (Proportional)
                          </div>
                        ) : (
                          <>
                            <Input
                              type="number"
                              min={10}
                              max={2500}
                              value={imageHeightVal}
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setImageHeightVal(val);
                                setImageHeight(`${val}px`);
                                if (imageLockAspectRatio && imageNaturalDims && imageNaturalDims.width > 0 && imageNaturalDims.height > 0) {
                                  const ratio = imageNaturalDims.width / imageNaturalDims.height;
                                  const newW = Math.round(val * ratio);
                                  setImageWidthVal(newW);
                                  setImageWidth(`${newW}${imageWidthUnit}`);
                                }
                              }}
                              className="h-8 text-xs font-mono"
                            />
                            <span className="text-xs text-muted-foreground font-mono shrink-0">px</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Preset Size Chips */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[10px] text-muted-foreground font-medium">Quick Sizes:</span>
                    {[
                      { label: '120px', w: 120 },
                      { label: '180px', w: 180 },
                      { label: '240px', w: 240 },
                      { label: '360px', w: 360 },
                      { label: '500px', w: 500 },
                    ].map((chip) => (
                      <button
                        key={chip.w}
                        type="button"
                        onClick={() => {
                          setImageWidthUnit('px');
                          setImageWidthVal(chip.w);
                          setImageWidth(`${chip.w}px`);
                          if (imageLockAspectRatio && imageNaturalDims && imageNaturalDims.width > 0 && imageNaturalDims.height > 0) {
                            const ratio = imageNaturalDims.height / imageNaturalDims.width;
                            const newH = Math.round(chip.w * ratio);
                            if (imageHeightVal !== 'auto') {
                              setImageHeightVal(newH);
                              setImageHeight(`${newH}px`);
                            }
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer transition-colors ${
                          imageWidthUnit === 'px' && imageWidthVal === chip.w
                            ? 'bg-emerald-600 text-white border-emerald-600 font-semibold'
                            : 'bg-background hover:bg-muted text-foreground border-border'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  {/* Horizontal & Vertical Alignment */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Horizontal Align</label>
                      <div className="flex items-center rounded-lg border border-input p-0.5 h-8 bg-background">
                        <button
                          type="button"
                          onClick={() => setImageAlignment('left')}
                          className={`flex-1 h-6 rounded text-xs font-medium cursor-pointer transition-colors ${imageAlignment === 'left' ? 'bg-emerald-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'}`}
                        >
                          Left
                        </button>
                        <button
                          type="button"
                          onClick={() => setImageAlignment('center')}
                          className={`flex-1 h-6 rounded text-xs font-medium cursor-pointer transition-colors ${imageAlignment === 'center' ? 'bg-emerald-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'}`}
                        >
                          Center
                        </button>
                        <button
                          type="button"
                          onClick={() => setImageAlignment('right')}
                          className={`flex-1 h-6 rounded text-xs font-medium cursor-pointer transition-colors ${imageAlignment === 'right' ? 'bg-emerald-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'}`}
                        >
                          Right
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-muted-foreground">Vertical Align (In Row / Col)</label>
                      <div className="flex items-center rounded-lg border border-input p-0.5 h-8 bg-background">
                        <button
                          type="button"
                          onClick={() => setImageVerticalAlignment('top')}
                          className={`flex-1 h-6 rounded text-xs font-medium cursor-pointer transition-colors ${imageVerticalAlignment === 'top' ? 'bg-emerald-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'}`}
                        >
                          Top
                        </button>
                        <button
                          type="button"
                          onClick={() => setImageVerticalAlignment('middle')}
                          className={`flex-1 h-6 rounded text-xs font-medium cursor-pointer transition-colors ${imageVerticalAlignment === 'middle' ? 'bg-emerald-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'}`}
                        >
                          Middle
                        </button>
                        <button
                          type="button"
                          onClick={() => setImageVerticalAlignment('bottom')}
                          className={`flex-1 h-6 rounded text-xs font-medium cursor-pointer transition-colors ${imageVerticalAlignment === 'bottom' ? 'bg-emerald-600 text-white shadow-xs font-semibold' : 'text-foreground hover:bg-muted'}`}
                        >
                          Bottom
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Crop & Ratio Options */}
            <div className="space-y-1.5 border-t pt-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Crop className="h-3.5 w-3.5 text-blue-600" />
                  <span>Crop Image Options</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIsCroppingManual(!isCroppingManual)}
                  className={`text-[11px] font-medium px-2 py-0.5 rounded cursor-pointer transition-colors flex items-center gap-1 ${
                    isCroppingManual
                      ? 'bg-blue-600 text-white font-bold'
                      : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100'
                  }`}
                >
                  <Crop className="h-3 w-3" />
                  <span>{isCroppingManual ? 'Close Crop Tool' : 'Open Manual Crop Tool'}</span>
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { id: 'original', label: 'Original', desc: 'No Crop / Natural' },
                  { id: 'square', label: '1:1', desc: 'Square' },
                  { id: '4:3', label: '4:3', desc: 'Photo' },
                  { id: '16:9', label: '16:9', desc: 'Wide' },
                  { id: 'circle', label: 'Circle', desc: 'Round' },
                ].map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      if (c.id === 'original') {
                        resetToOriginalImage();
                      } else if (c.id === 'circle') {
                        setImageCrop('circle');
                        setImageRadius('circle');
                        setIsCroppingManual(true);
                        setCropBoxToRatio(1, 1);
                      } else {
                        setImageCrop(c.id as any);
                        if (imageRadius === 'circle') {
                          setImageRadius('none');
                        }
                        setIsCroppingManual(true);
                        if (c.id === 'square') setCropBoxToRatio(1, 1);
                        else if (c.id === '4:3') setCropBoxToRatio(4, 3);
                        else if (c.id === '16:9') setCropBoxToRatio(16, 9);
                      }
                    }}
                    className={`py-1.5 px-1 rounded-lg border text-center cursor-pointer transition-all ${
                      imageCrop === c.id
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold shadow-xs'
                        : 'bg-background border-border text-slate-600 dark:text-slate-400 hover:text-foreground'
                    }`}
                  >
                    <div className="text-xs font-semibold">{c.label}</div>
                    <div className="text-[9px] text-muted-foreground">{c.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Border Size, Style & Corner Radius */}
            <div className="space-y-2 border-t pt-3">
              <label className="text-xs font-semibold text-foreground block">Border Frame &amp; Corner Shape</label>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">Border Thickness</label>
                  <select
                    value={imageBorderSize}
                    onChange={(e) => setImageBorderSize(e.target.value as any)}
                    className="w-full h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <option value="none">No Border</option>
                    <option value="1px">1 px (Thin)</option>
                    <option value="2px">2 px (Medium)</option>
                    <option value="3px">3 px (Accent)</option>
                    <option value="4px">4 px (Thick)</option>
                    <option value="6px">6 px (Bold Frame)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">Corner Radius</label>
                  <select
                    value={imageRadius}
                    onChange={(e) => setImageRadius(e.target.value as any)}
                    className="w-full h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <option value="none">Sharp Corners (0px - Natural)</option>
                    <option value="rounded">Rounded (6px)</option>
                    <option value="card">Card (14px)</option>
                    <option value="circle">Circular / Capsule (9999px)</option>
                  </select>
                </div>

                {imageBorderSize !== 'none' && (
                  <div className="col-span-2 space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Border Color &amp; Style</label>
                    <div className="flex items-center gap-2 h-8">
                      <input
                        type="color"
                        value={imageBorderColor}
                        onChange={(e) => setImageBorderColor(e.target.value)}
                        className="w-8 h-8 rounded border border-border cursor-pointer shrink-0 p-0"
                      />
                      <select
                        value={imageBorderStyle}
                        onChange={(e) => setImageBorderStyle(e.target.value as any)}
                        className="flex-1 h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Transparency (Opacity) */}
            <div className="space-y-1.5 border-t pt-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Transparency (Opacity)</label>
                <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {imageOpacity}% {imageOpacity === 100 ? '(Opaque)' : imageOpacity < 50 ? '(Very Translucent)' : '(Subtle)'}
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                value={imageOpacity}
                onChange={(e) => setImageOpacity(parseInt(e.target.value, 10))}
                className="w-full accent-emerald-600 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
              />
            </div>

            {/* Alt text */}
            <div className="space-y-1 border-t pt-3">
              <label className="text-xs font-semibold text-foreground">Alt Text (Accessibility &amp; SEO)</label>
              <Input
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                placeholder="e.g. Tax Invoice Header Logo"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setImageModalOpen(false);
                  activePlaceholderRef.current = null;
                }}
                className="h-9 text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!imageUrl.trim()}
                className="h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer px-4 shadow-sm"
              >
                {imageModalMode === 'edit' ? 'Update Image' : 'Done / Insert Image'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          MODAL 3: Customizable Link Inserter (Text, URL, Target, Styles)
      ========================================================================= */}
      {linkModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleInsertCustomLink}
            className="bg-card border border-border rounded-xl shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-base text-foreground flex items-center gap-1.5">
                <Link className="h-4 w-4 text-blue-600" />
                Insert Hyperlink
              </h3>
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Display Text</label>
                <Input
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="e.g. Terms &amp; Conditions or Pay Online"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Destination URL</label>
                <Input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com or mailto:support@..."
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Visual Style</label>
                <select
                  value={linkStyle}
                  onChange={(e) => setLinkStyle(e.target.value as any)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="underline">Standard Blue Underline</option>
                  <option value="button">CTA Button Pill (Primary Blue)</option>
                  <option value="muted">Muted Footnote Link</option>
                </select>
              </div>

              <label className="text-xs text-foreground flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={linkTargetBlank}
                  onChange={(e) => setLinkTargetBlank(e.target.checked)}
                  className="rounded text-blue-600 cursor-pointer"
                />
                <span>Open in new window / tab (target="_blank")</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <Button
                type="submit"
                size="sm"
                disabled={!linkUrl.trim()}
                className="btn-save h-8 text-xs font-semibold cursor-pointer"
              >
                Insert Link
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setLinkModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          MODAL 4: Pre-Designed Document Sections Inserter
      ========================================================================= */}
      {blockModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-xl w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-500" />
                Insert Pre-Designed Document Section
              </h3>
              <button
                type="button"
                onClick={() => setBlockModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1">
              {[
                {
                  id: 'HEADER_MODERN',
                  title: 'Header & Invoice Meta',
                  desc: 'Two-column layout with business info and invoice number/date.',
                },
                {
                  id: 'BILLING_GRID',
                  title: 'Billed To & Supply Grid',
                  desc: 'Customer address, place of supply, and GSTIN panel.',
                },
                {
                  id: 'ITEMS_TABLE',
                  title: 'Standard GST Items Table',
                  desc: 'Repeating line-items with HSN, Qty, Rate, and GST % columns.',
                },
                {
                  id: 'TOTALS_BLOCK',
                  title: 'Totals & Bank Details',
                  desc: 'Split summary with NEFT/RTGS bank box and CGST/SGST total.',
                },
                {
                  id: 'SIGNATURE_BLOCK',
                  title: 'Declaration & Signature',
                  desc: 'Legal declaration and authorized signatory stamp area.',
                },
              ].map((s) => (
                <div
                  key={s.id}
                  onClick={() => handleInsertSection(s.id)}
                  className="p-3.5 rounded-lg border border-border/70 hover:border-primary hover:bg-primary/5 transition-all cursor-pointer space-y-1 group"
                >
                  <div className="font-semibold text-xs text-foreground group-hover:text-primary flex items-center justify-between">
                    <span>{s.title}</span>
                    <Plus className="h-3.5 w-3.5 text-primary" />
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-normal">{s.desc}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end border-t pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setBlockModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 5: Background Fill Options (Entire Document, Selected Block, Invoice Sheet)
      ========================================================================= */}
      {backgroundModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-xl w-full max-h-[88vh] flex flex-col p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <PaintBucket className="h-5 w-5 text-purple-600" />
                <span>Background &amp; Pattern Customization</span>
              </h3>
              <button
                type="button"
                onClick={() => setBackgroundModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Target Scope Selection */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Apply Background To:</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectBgTargetScope('document')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${bgTargetScope === 'document' ? 'border-primary bg-primary/10 text-primary font-bold shadow-xs' : 'border-border bg-background hover:bg-muted text-foreground'}`}
                >
                  <div className="text-xs font-semibold">Entire Document</div>
                  <div className="text-[10px] text-muted-foreground">Full canvas sheet</div>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectBgTargetScope('block')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${bgTargetScope === 'block' ? 'border-primary bg-primary/10 text-primary font-bold shadow-xs' : 'border-border bg-background hover:bg-muted text-foreground'}`}
                >
                  <div className="text-xs font-semibold">Selected Block</div>
                  <div className="text-[10px] text-muted-foreground">Active element card</div>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectBgTargetScope('sheet')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${bgTargetScope === 'sheet' ? 'border-primary bg-primary/10 text-primary font-bold shadow-xs' : 'border-border bg-background hover:bg-muted text-foreground'}`}
                >
                  <div className="text-xs font-semibold">Invoice Card</div>
                  <div className="text-[10px] text-muted-foreground">Inner paper container</div>
                </button>
              </div>
            </div>

            {/* Background Transparency / Opacity Control */}
            <div className="rounded-xl border border-border p-3 bg-muted/30 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Sliders className="h-3.5 w-3.5 text-primary" />
                  <span>Background Opacity / Transparency</span>
                </span>
                <span className="font-mono text-primary font-bold px-2 py-0.5 rounded bg-primary/10">
                  {bgOpacity}% Opacity
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={bgOpacity}
                onChange={(e) => handleOpacityChange(Number(e.target.value))}
                className="w-full accent-primary h-2 bg-muted rounded-lg cursor-pointer"
                title={`Background opacity: ${bgOpacity}%`}
              />
              <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                <span>0% (Transparent)</span>
                <div className="flex gap-1">
                  {[25, 50, 75, 100].map((presetVal) => (
                    <button
                      key={presetVal}
                      type="button"
                      onClick={() => handleOpacityChange(presetVal)}
                      className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                        bgOpacity === presetVal
                          ? 'bg-primary text-primary-foreground font-bold shadow-2xs'
                          : 'bg-background hover:bg-muted text-foreground border border-border'
                      }`}
                    >
                      {presetVal}%
                    </button>
                  ))}
                </div>
                <span>100% (Solid)</span>
              </div>
            </div>

            {/* Sub-tab Switcher: Pattern Themes vs Solid Colors */}
            <div className="flex items-center rounded-lg border border-border p-0.5 bg-background">
              <button
                type="button"
                onClick={() => setBgPaletteTab('themes')}
                className={`flex-1 h-7 rounded text-xs font-semibold transition-all cursor-pointer ${bgPaletteTab === 'themes' ? 'bg-purple-600 text-white shadow-2xs' : 'text-muted-foreground hover:text-foreground'}`}
              >
                Patterns &amp; Textures (24 Themes)
              </button>
              <button
                type="button"
                onClick={() => setBgPaletteTab('colors')}
                className={`flex-1 h-7 rounded text-xs font-semibold transition-all cursor-pointer ${bgPaletteTab === 'colors' ? 'bg-purple-600 text-white shadow-2xs' : 'text-muted-foreground hover:text-foreground'}`}
              >
                Solid Colors &amp; Custom Hex
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {bgPaletteTab === 'themes' ? (
                /* 4-Column Pattern Gallery in Modal */
                <div className="space-y-3">
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 py-1">
                    {BACKGROUND_THEME_PRESETS.map((theme) => {
                      const isSelected = selectedThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => applyBackgroundTheme(theme)}
                          className={`aspect-square rounded-xl border shadow-2xs hover:scale-105 transition-all relative overflow-hidden group cursor-pointer ${
                            isSelected
                              ? 'border-primary ring-2 ring-primary ring-offset-2'
                              : 'border-slate-300 dark:border-slate-700 hover:border-primary'
                          }`}
                          style={{
                            backgroundColor: theme.style.backgroundColor,
                            backgroundImage: theme.style.backgroundImage || 'none',
                            backgroundSize: theme.style.backgroundSize || 'auto',
                            backgroundPosition: theme.style.backgroundPosition || '0 0',
                            backgroundRepeat: theme.style.backgroundRepeat || 'repeat',
                          }}
                          title={theme.name}
                        >
                          {isSelected && (
                            <div className="absolute top-1.5 right-1.5 h-4 w-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                              <Check className="h-2.5 w-2.5" />
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-slate-900/85 text-white text-[9px] font-semibold px-1 py-1 truncate opacity-0 group-hover:opacity-100 transition-opacity text-center backdrop-blur-2xs">
                            {theme.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Solid Colors */
                <div className="space-y-3">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-foreground">Color Palette Presets</label>
                    <div className="grid grid-cols-6 gap-2">
                      {[
                        { label: 'White', color: '#ffffff', border: 'border-slate-300' },
                        { label: 'Cool Gray', color: '#f8fafc', border: 'border-slate-300' },
                        { label: 'Slate Soft', color: '#f1f5f9', border: 'border-slate-300' },
                        { label: 'Subtle Blue', color: '#eff6ff', border: 'border-blue-200' },
                        { label: 'Soft Indigo', color: '#eef2ff', border: 'border-indigo-200' },
                        { label: 'Mint Green', color: '#f0fdf4', border: 'border-emerald-200' },
                        { label: 'Warm Amber', color: '#fffbeb', border: 'border-amber-200' },
                        { label: 'Soft Rose', color: '#fff1f2', border: 'border-rose-200' },
                        { label: 'Lavender', color: '#faf5ff', border: 'border-purple-200' },
                        { label: 'Dark Navy', color: '#0f172a', border: 'border-slate-900' },
                        { label: 'Charcoal', color: '#1e293b', border: 'border-slate-800' },
                        { label: 'Transparent', color: 'transparent', border: 'border-dashed border-slate-400' },
                      ].map((swatch) => (
                        <button
                          key={swatch.color}
                          type="button"
                          onClick={() => applyBackgroundColor(swatch.color)}
                          className={`h-9 rounded-lg border ${swatch.border} shadow-2xs hover:scale-105 transition-transform flex items-center justify-center cursor-pointer ${selectedBgColor === swatch.color && !selectedThemeId ? 'ring-2 ring-primary ring-offset-2' : ''}`}
                          style={{ backgroundColor: swatch.color === 'transparent' ? '#ffffff' : swatch.color }}
                          title={swatch.label}
                        >
                          {swatch.color === 'transparent' && <span className="text-[10px] text-slate-500 font-bold">None</span>}
                          {selectedBgColor === swatch.color && !selectedThemeId && swatch.color !== 'transparent' && (
                            <Check className={`h-4 w-4 ${swatch.color === '#0f172a' || swatch.color === '#1e293b' ? 'text-white' : 'text-primary'}`} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Color Input */}
                  <div className="space-y-1.5 pt-1">
                    <label className="text-xs font-semibold text-foreground">Custom Color Hex</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={selectedBgColor.startsWith('#') ? selectedBgColor : '#ffffff'}
                        onChange={(e) => applyBackgroundColor(e.target.value)}
                        className="h-9 w-12 rounded border border-input p-1 cursor-pointer bg-background"
                      />
                      <Input
                        value={selectedBgColor}
                        onChange={(e) => applyBackgroundColor(e.target.value)}
                        placeholder="#ffffff or rgba(...)"
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRemoveBackground}
                className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 border-red-200 dark:border-red-900/40 flex items-center gap-1.5 cursor-pointer font-medium"
              >
                <Ban className="h-3.5 w-3.5 text-red-500" />
                <span>Remove Background</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setBackgroundModalOpen(false)}
                className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold cursor-pointer"
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
