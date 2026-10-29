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
  Printer,
  Code,
  Maximize2,
  Minimize2,
  Undo,
  Redo,
  PaintBucket,
  Highlighter,
  Table,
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
  FileSpreadsheet,
  HelpCircle,
  Scissors,
  FilePlus,
  Eye,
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
      { token: '${company.bank_name}', field: 'bank_name', label: 'Bank Name', example: 'Indian Bank' },
      { token: '${company.bank_account_holder}', field: 'bank_account_holder', label: 'Bank Account Holder', example: 'Karunakaran Srinivasan' },
      { token: '${company.bank_account_no}', field: 'bank_account_no', label: 'Bank Account Number', example: '788368647' },
      { token: '${company.bank_ifsc}', field: 'bank_ifsc', label: 'Bank IFSC Code', example: 'IDIB000R053' },
      { token: '${company.bank_branch}', field: 'bank_branch', label: 'Bank Branch', example: 'RAJAKILPAKKAM' },
      { token: '${company.bank_gpay}', field: 'bank_gpay', label: 'GPay Number', example: '9841788855' },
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

/**
 * Safely scopes template CSS so that rules only apply inside the visual canvas
 * and never contaminate the application's root document.body, header, or sidebars.
 */
export function scopeCssToCanvas(css: string, scopeSelector: string = '[data-canvas-paper]'): string {
  if (!css || typeof css !== 'string') return '';

  const cleanCss = css.replace(/\/\*[\s\S]*?\*\//g, '');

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

  return transformBlock(cleanCss);
}

export function RichDocumentEditor({
  initialHtml,
  initialCss,
  pageSize,
  orientation,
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
}: RichDocumentEditorProps) {
  const [htmlContent, setHtmlContent] = useState<string>(initialHtml || '');
  const [cssContent, setCssContent] = useState<string>(initialCss || '');

  // Safely scope template CSS so it strictly targets data-canvas-paper without polluting document.body
  const scopedCss = useMemo(() => {
    return scopeCssToCanvas(cssContent, '[data-canvas-paper]');
  }, [cssContent]);

  const [viewMode, setViewMode] = useState<'visual' | 'code' | 'split'>('visual');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  // Active Formatting States
  const [currentFont, setCurrentFont] = useState('Segoe UI');
  const [currentFontSize, setCurrentFontSize] = useState('12 pt');
  const [currentBlock, setCurrentBlock] = useState('Paragraph');
  const [currentAlign, setCurrentAlign] = useState<'left' | 'center' | 'right' | 'justify'>('left');
  const [textColor, setTextColor] = useState('#1e293b');
  const [highlightColor, setHighlightColor] = useState('#fef08a');

  // Popover Toggles
  const [fontDropdownOpen, setFontDropdownOpen] = useState(false);
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [highlightPickerOpen, setHighlightPickerOpen] = useState(false);
  const [blockDropdownOpen, setBlockDropdownOpen] = useState(false);
  const [alignDropdownOpen, setAlignDropdownOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);

  // Property Modals
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableCols, setTableCols] = useState(4);
  const [tableRows, setTableRows] = useState(3);
  const [tableIncludeHeader, setTableIncludeHeader] = useState(true);
  const [tableHeaders, setTableHeaders] = useState(['Item Description', 'HSN/SAC', 'Qty', 'Total (₹)']);
  const [tableWidth, setTableWidth] = useState('100%');
  const [tableBorderStyle, setTableBorderStyle] = useState<'modern' | 'striped' | 'minimal' | 'grid' | 'borderless'>('modern');
  const [tablePadding, setTablePadding] = useState<'compact' | 'standard' | 'spacious'>('standard');
  const [tableHeaderBg, setTableHeaderBg] = useState('#f1f5f9');
  const [tableHeaderColor, setTableHeaderColor] = useState('#0f172a');

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [imageAlt, setImageAlt] = useState('Tax Invoice Asset');
  const [imageWidth, setImageWidth] = useState('180px');
  const [imageCustomWidth, setImageCustomWidth] = useState('');
  const [imageHeight, setImageHeight] = useState('auto');
  const [imageAlignment, setImageAlignment] = useState<'left' | 'center' | 'right'>('left');
  const [imageDisplay, setImageDisplay] = useState<'block' | 'inline'>('block');
  const [imageRadius, setImageRadius] = useState<'none' | 'rounded' | 'circle' | 'card'>('rounded');
  const [imageBorder, setImageBorder] = useState<'none' | 'thin' | 'shadow'>('none');

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkTargetBlank, setLinkTargetBlank] = useState(true);
  const [linkStyle, setLinkStyle] = useState<'underline' | 'button' | 'muted'>('underline');

  // Inline Token Autocomplete State (Triggered on typing '#')
  const [inlineMention, setInlineMention] = useState<{
    active: boolean;
    x: number;
    y: number;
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
    query: '',
    selectedModule: 'all_context',
    selectedIndex: 0,
    hashNode: null,
    hashOffset: -1,
    caretOffset: -1,
  });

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
  const lastLoadedHtmlRef = useRef<string>('');
  const debounceTimerRef = useRef<any>(null);

  // Setup initial content safely without reset loop
  useEffect(() => {
    if (editableRef.current) {
      editableRef.current.innerHTML = initialHtml || '';
      lastLoadedHtmlRef.current = initialHtml || '';
      setHtmlContent(initialHtml || '');
    }
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // Synchronize incoming html ONLY on external changes (e.g. preset selection or template switch)
  useEffect(() => {
    if (!isInternalEditRef.current && initialHtml !== lastLoadedHtmlRef.current) {
      if (editableRef.current) {
        editableRef.current.innerHTML = initialHtml || '';
      }
      lastLoadedHtmlRef.current = initialHtml || '';
      setHtmlContent(initialHtml || '');
    }
    isInternalEditRef.current = false;
  }, [initialHtml]);

  useEffect(() => {
    if (initialCss !== cssContent) {
      setCssContent(initialCss);
    }
  }, [initialCss]);

  // Auto-close popovers on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.relative')) {
        setFontDropdownOpen(false);
        setSizeDropdownOpen(false);
        setColorPickerOpen(false);
        setHighlightPickerOpen(false);
        setBlockDropdownOpen(false);
        setAlignDropdownOpen(false);
      }
      if (!target.closest('#inline-hash-mention-popup') && inlineMention.active) {
        setInlineMention((prev) => ({ ...prev, active: false }));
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
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (sel && savedSelectionRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
    }
  };

  // Helper to execute document commands safely without losing caret
  const execCmd = (cmd: string, val: string | undefined = undefined) => {
    restoreSelection();
    document.execCommand(cmd, false, val);
    if (editableRef.current) {
      isInternalEditRef.current = true;
      const updated = editableRef.current.innerHTML;
      lastLoadedHtmlRef.current = updated;
      setHtmlContent(updated);
      saveSelection();
      onChange(updated, cssContent);
    }
  };

  // Insert arbitrary HTML fragment at cursor position
  const insertHtmlAtCursor = (htmlSnippet: string) => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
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
      editableRef.current.innerHTML += htmlSnippet;
    }
    if (editableRef.current) {
      isInternalEditRef.current = true;
      const updated = editableRef.current.innerHTML;
      lastLoadedHtmlRef.current = updated;
      setHtmlContent(updated);
      saveSelection();
      onChange(updated, cssContent);
    }
  };

  // Debounced parent sync for smooth typing without DOM re-render disruption
  const debouncedOnChange = (html: string, css: string) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      onChange(html, css);
    }, 250);
  };

  // Detect and track '#' keystrokes for inline autocomplete
  const checkInlineHashMention = () => {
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
        const query = textBefore.slice(lastHash + 1);
        if (!query.includes(' ') && query.length <= 25) {
          const rect = range.getBoundingClientRect();
          let posX = Math.max(16, Math.min(window.innerWidth - 340, rect.left));
          let posY = rect.bottom + 8;
          if (posY + 320 > window.innerHeight) {
            posY = Math.max(16, rect.top - 328);
          }

          setInlineMention({
            active: true,
            x: posX,
            y: posY,
            query: query.toLowerCase(),
            selectedModule: query.includes('.') ? query.split('.')[0] : 'all_context',
            selectedIndex: 0,
            hashNode: node,
            hashOffset: lastHash,
            caretOffset: offset,
          });
          return;
        }
      }
    }

    setInlineMention((prev) => (prev.active ? { ...prev, active: false } : prev));
  };

  // Handle typing input without React wiping the innerHTML
  const handleInput = () => {
    if (!editableRef.current) return;
    isInternalEditRef.current = true;
    const currentHtml = editableRef.current.innerHTML;
    lastLoadedHtmlRef.current = currentHtml;
    setHtmlContent(currentHtml);
    saveSelection();
    checkInlineHashMention();
    debouncedOnChange(currentHtml, cssContent);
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

  // Keyboard navigation inside inline mention and shortcuts
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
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

  const handleKeyUp = () => {
    saveSelection();
    checkInlineHashMention();
  };

  // Formatting Actions
  const handleBold = () => execCmd('bold');
  const handleItalic = () => execCmd('italic');
  const handleUnderline = () => execCmd('underline');
  const handleStrikethrough = () => execCmd('strikeThrough');

  const handleFontFamily = (font: string) => {
    setCurrentFont(font);
    setFontDropdownOpen(false);
    execCmd('fontName', font);
  };

  const handleFontSize = (sizePt: string, sizeLevel: string) => {
    setCurrentFontSize(sizePt);
    setSizeDropdownOpen(false);
    execCmd('fontSize', sizeLevel);
  };

  const handleTextColor = (color: string) => {
    setTextColor(color);
    setColorPickerOpen(false);
    execCmd('foreColor', color);
  };

  const handleHighlightColor = (color: string) => {
    setHighlightColor(color);
    setHighlightPickerOpen(false);
    execCmd('hiliteColor', color);
  };

  const handleFormatBlock = (blockTag: string, label: string) => {
    setCurrentBlock(label);
    setBlockDropdownOpen(false);
    execCmd('formatBlock', `<${blockTag}>`);
  };

  const handleAlign = (align: 'left' | 'center' | 'right' | 'justify') => {
    setCurrentAlign(align);
    setAlignDropdownOpen(false);
    if (align === 'left') execCmd('justifyLeft');
    else if (align === 'center') execCmd('justifyCenter');
    else if (align === 'right') execCmd('justifyRight');
    else if (align === 'justify') execCmd('justifyFull');
  };

  const handleListNumbered = () => execCmd('insertOrderedList');
  const handleListBullet = () => execCmd('insertUnorderedList');
  const handleOutdent = () => execCmd('outdent');
  const handleIndent = () => execCmd('indent');
  const handleClearFormat = () => execCmd('removeFormat');
  const handleUndo = () => execCmd('undo');
  const handleRedo = () => execCmd('redo');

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

  // 1. Customized Table Inserter with Properties
  const handleInsertCustomTable = (e: React.FormEvent) => {
    e.preventDefault();
    const cols = Math.max(1, Math.min(10, tableCols));
    const rows = Math.max(1, Math.min(30, tableRows));

    let borderStyleCss = 'border: 1px solid #cbd5e1;';
    let cellBorderCss = 'border: 1px solid #e2e8f0;';
    let thBorderCss = 'border: 1px solid #cbd5e1;';

    if (tableBorderStyle === 'striped') {
      borderStyleCss = 'border: 1px solid #e2e8f0;';
      cellBorderCss = 'border: 1px solid #e2e8f0;';
    } else if (tableBorderStyle === 'minimal') {
      borderStyleCss = 'border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a;';
      cellBorderCss = 'border-bottom: 1px solid #e2e8f0; border-top: none; border-left: none; border-right: none;';
      thBorderCss = 'border-bottom: 2px solid #0f172a; border-top: none; border-left: none; border-right: none;';
    } else if (tableBorderStyle === 'grid') {
      borderStyleCss = 'border: 2px solid #0f172a;';
      cellBorderCss = 'border: 1px solid #cbd5e1;';
      thBorderCss = 'border: 1px solid #0f172a;';
    } else if (tableBorderStyle === 'borderless') {
      borderStyleCss = 'border: none;';
      cellBorderCss = 'border: none;';
      thBorderCss = 'border: none;';
    }

    let padCss = 'padding: 8px 10px;';
    if (tablePadding === 'compact') padCss = 'padding: 5px 8px; font-size: 11px;';
    if (tablePadding === 'spacious') padCss = 'padding: 12px 14px; font-size: 13px;';

    let tableHtml = `<table style="width: ${tableWidth}; border-collapse: collapse; margin: 16px 0; font-size: 12px; ${borderStyleCss}">\n`;

    if (tableIncludeHeader) {
      tableHtml += `  <thead>\n    <tr style="background-color: ${tableHeaderBg}; color: ${tableHeaderColor};">\n`;
      for (let c = 0; c < cols; c++) {
        const headerName = tableHeaders[c] || `Column ${c + 1}`;
        tableHtml += `      <th style="${padCss} ${thBorderCss} text-align: left; font-weight: 600;">${headerName}</th>\n`;
      }
      tableHtml += `    </tr>\n  </thead>\n`;
    }

    tableHtml += `  <tbody>\n`;
    for (let r = 1; r <= rows; r++) {
      const isAlt = tableBorderStyle === 'striped' && r % 2 === 0;
      const rowBg = isAlt ? 'background-color: #f8fafc;' : '';
      tableHtml += `    <tr style="${rowBg}">\n`;
      for (let c = 0; c < cols; c++) {
        tableHtml += `      <td style="${padCss} ${cellBorderCss}">Data ${r},${c + 1}</td>\n`;
      }
      tableHtml += `    </tr>\n`;
    }
    tableHtml += `  </tbody>\n</table>\n<p><br/></p>`;

    insertHtmlAtCursor(tableHtml);
    setTableModalOpen(false);
  };

  // Insert Component from "All Components" sidebar (Matching Image 2)
  const handleInsertComponentTile = (type: 'TEXT' | 'IMAGE' | 'SPACER' | 'COLUMNS' | 'TABLE' | 'BACKGROUND' | 'PAGE_BREAK') => {
    switch (type) {
      case 'TEXT':
        insertHtmlAtCursor('<p style="font-size: 13px; color: #334155; line-height: 1.6; margin: 8px 0;">New text section. Double-click or type to edit...</p>');
        break;
      case 'IMAGE':
        setImageModalOpen(true);
        break;
      case 'SPACER':
        insertHtmlAtCursor('<div style="height: 24px; width: 100%; border-top: 1px dashed #cbd5e1; margin: 16px 0;"></div>');
        break;
      case 'COLUMNS':
        insertHtmlAtCursor(
          '<div style="display: flex; gap: 20px; margin: 16px 0;">' +
            '<div style="flex: 1; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">' +
              '<strong style="font-size: 12px; color: #0f172a;">Left Column</strong>' +
              '<p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">Add content here...</p>' +
            '</div>' +
            '<div style="flex: 1; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">' +
              '<strong style="font-size: 12px; color: #0f172a;">Right Column</strong>' +
              '<p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">Add content here...</p>' +
            '</div>' +
          '</div>'
        );
        break;
      case 'TABLE':
        setTableModalOpen(true);
        break;
      case 'BACKGROUND':
        setColorPickerOpen(true);
        break;
      case 'PAGE_BREAK':
        insertHtmlAtCursor(
          '<div style="page-break-after: always; height: 1px; border-top: 2px dashed #94a3b8; margin: 32px 0; text-align: center;">' +
            '<span style="background: #ffffff; padding: 2px 8px; font-size: 10px; color: #94a3b8; font-weight: bold; text-transform: uppercase;">PAGE BREAK</span>' +
          '</div>'
        );
        break;
    }
  };

  const triggerHashMention = () => {
    setInlineMention({
      active: true,
      x: 240,
      y: 200,
      query: '',
      selectedModule: null,
      selectedIndex: 0,
      hashNode: null,
      hashOffset: 0,
      caretOffset: 0,
    });
  };

  // 2. Customized Image Inserter with Properties
  const handleInsertCustomImage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrl.trim()) return;

    let radiusCss = 'border-radius: 6px;';
    if (imageRadius === 'none') radiusCss = 'border-radius: 0px;';
    if (imageRadius === 'circle') radiusCss = 'border-radius: 9999px;';
    if (imageRadius === 'card') radiusCss = 'border-radius: 12px;';

    let borderCss = '';
    if (imageBorder === 'thin') borderCss = 'border: 1px solid #cbd5e1;';
    if (imageBorder === 'shadow') borderCss = 'box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); border: 1px solid #e2e8f0;';

    const widthStyle = imageWidth === 'custom' && imageCustomWidth ? imageCustomWidth : imageWidth;
    const heightStyle = imageHeight || 'auto';

    const imgTag = `<img src="${imageUrl.trim()}" alt="${imageAlt || 'Document Image'}" style="width: ${widthStyle}; height: ${heightStyle}; max-width: 100%; ${radiusCss} ${borderCss} display: inline-block;" />`;

    let finalHtml = imgTag;
    if (imageDisplay === 'block') {
      finalHtml = `<div style="text-align: ${imageAlignment}; margin: 12px 0;">${imgTag}</div><p><br/></p>`;
    }

    insertHtmlAtCursor(finalHtml);
    setImageModalOpen(false);
    setImageUrl('');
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
      sectionHtml = `
<table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 12px;">
  <thead>
    <tr style="background: #f1f5f9;">
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 6%;">#</th>
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 38%;">Item Description</th>
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left; width: 12%;">HSN/SAC</th>
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 10%;">Qty</th>
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 12%;">Rate (₹)</th>
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 10%;">GST (%)</th>
      <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; width: 12%;">Total (₹)</th>
    </tr>
  </thead>
  <tbody>
    {{#lines}}
    <tr>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">\${lines.item_number}</td>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0;"><strong>\${lines.product_name}</strong><br/><small style="color: #64748b;">\${lines.description}</small></td>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0;">\${lines.hsn_code}</td>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right;">\${lines.quantity} \${lines.uom}</td>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right;">₹\${lines.unit_price}</td>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right;">\${lines.tax_rate}%</td>
      <td style="padding: 8px 10px; border: 1px solid #e2e8f0; text-align: right; font-weight: 600;">₹\${lines.line_total}</td>
    </tr>
    {{/lines}}
  </tbody>
</table>`;
    } else if (sectionType === 'TOTALS_BLOCK') {
      sectionHtml = `
<div style="display: flex; justify-content: space-between; margin-bottom: 24px;">
  <div style="width: 48%; background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 6px; font-size: 11px;">
    <h4 style="margin: 0 0 6px; font-size: 12px; color: #0f172a;">Bank Details for Payment:</h4>
    <p style="margin: 2px 0;"><strong>Bank:</strong> \${company.bank_name}</p>
    <p style="margin: 2px 0;"><strong>Account No:</strong> \${company.bank_account_no}</p>
    <p style="margin: 2px 0;"><strong>IFSC Code:</strong> \${company.bank_ifsc}</p>
    <p style="margin: 2px 0;"><strong>Branch:</strong> \${company.bank_branch}</p>
  </div>
  <div style="width: 46%;">
    <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #cbd5e1; font-size: 12px;"><span>Taxable Value:</span><span>₹\${document.subtotal}</span></div>
    <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #cbd5e1; font-size: 12px;"><span>CGST:</span><span>₹\${document.cgst_total}</span></div>
    <div style="display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #cbd5e1; font-size: 12px;"><span>SGST:</span><span>₹\${document.sgst_total}</span></div>
    <div style="display: flex; justify-content: space-between; padding: 8px 0; border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; margin-top: 6px; font-size: 15px; font-weight: 700; color: #0f172a;">
      <span>Grand Total:</span><span>₹\${document.grand_total}</span>
    </div>
    <p style="font-size: 11px; color: #64748b; margin: 6px 0 0;"><em>Amount in words: \${document.amount_in_words}</em></p>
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

            {onPdfPreview && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onPdfPreview}
                className="h-8 px-3 text-xs font-semibold cursor-pointer"
              >
                PDF Preview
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
                <ChevronDown className="h-3 w-3 opacity-80" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          UNIFIED SINGLE TOOLBAR: Complete Rich Document Controls in One Rule Bar
      ========================================================================= */}
      <div className="shrink-0 bg-card border-b border-border/70 px-2.5 py-1.5 flex items-center gap-1 select-none text-foreground overflow-x-auto [scrollbar-width:none]">
        {/* History: Undo, Redo */}
        <div className="flex items-center bg-muted/40 p-0.5 rounded border border-border/50 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Undo (Ctrl+Z)"
          >
            <Undo className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Redo (Ctrl+Y)"
          >
            <Redo className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Paragraph / Heading Format Dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setBlockDropdownOpen(!blockDropdownOpen);
              setAlignDropdownOpen(false);
              setFontDropdownOpen(false);
              setSizeDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
            }}
            className="h-7.5 px-2 rounded border border-border/60 bg-background hover:bg-muted/50 text-xs font-medium flex items-center gap-1.5 min-w-[95px] justify-between shadow-2xs cursor-pointer"
          >
            <span>{currentBlock}</span>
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

        {/* Font Family Dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setFontDropdownOpen(!fontDropdownOpen);
              setSizeDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="h-7.5 px-2 rounded border border-border/60 bg-background hover:bg-muted/50 text-xs font-medium flex items-center gap-1.5 min-w-[100px] justify-between shadow-2xs cursor-pointer"
          >
            <span className="truncate">{currentFont}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
          </button>

          {fontDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-44 bg-popover border border-border rounded-lg shadow-xl z-50 py-1 text-xs">
              {[
                'Segoe UI',
                'Inter',
                'Roboto',
                'Arial',
                'Times New Roman',
                'Georgia',
                'Courier New',
                'Verdana',
              ].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => handleFontFamily(f)}
                  className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between cursor-pointer"
                  style={{ fontFamily: f }}
                >
                  <span>{f}</span>
                  {currentFont === f && <Check className="h-3 w-3 text-primary" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Font Size Dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setSizeDropdownOpen(!sizeDropdownOpen);
              setFontDropdownOpen(false);
              setColorPickerOpen(false);
              setHighlightPickerOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="h-7.5 px-2 rounded border border-border/60 bg-background hover:bg-muted/50 text-xs font-medium flex items-center gap-1 min-w-[65px] justify-between shadow-2xs cursor-pointer"
          >
            <span>{currentFontSize}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
          </button>

          {sizeDropdownOpen && (
            <div className="absolute top-full left-0 mt-1 w-28 bg-popover border border-border rounded-lg shadow-xl z-50 py-1 text-xs">
              {[
                { label: '9 pt', val: '1' },
                { label: '10 pt', val: '2' },
                { label: '12 pt', val: '3' },
                { label: '14 pt', val: '4' },
                { label: '18 pt', val: '5' },
                { label: '24 pt', val: '6' },
                { label: '32 pt', val: '7' },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleFontSize(s.label, s.val)}
                  className="w-full text-left px-3 py-1.5 hover:bg-muted flex items-center justify-between cursor-pointer"
                >
                  <span>{s.label}</span>
                  {currentFontSize === s.label && <Check className="h-3 w-3 text-primary" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-5 w-[1px] bg-border mx-0.5 shrink-0" />

        {/* Bold, Italic, Underline, Strikethrough */}
        <div className="flex items-center bg-muted/40 p-0.5 rounded border border-border/50 shrink-0">
          <button
            type="button"
            onClick={handleBold}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted font-bold text-xs transition-colors text-foreground cursor-pointer"
            title="Bold (Ctrl+B)"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleItalic}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted italic text-xs transition-colors text-foreground cursor-pointer"
            title="Italic (Ctrl+I)"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleUnderline}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted underline text-xs transition-colors text-foreground cursor-pointer"
            title="Underline (Ctrl+U)"
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleStrikethrough}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted line-through text-xs transition-colors text-foreground cursor-pointer"
            title="Strikethrough"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Text Color Picker */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              saveSelection();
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
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => {
              saveSelection();
              setHighlightPickerOpen(!highlightPickerOpen);
              setColorPickerOpen(false);
              setFontDropdownOpen(false);
              setSizeDropdownOpen(false);
              setAlignDropdownOpen(false);
              setBlockDropdownOpen(false);
            }}
            className="h-7.5 px-1.5 rounded hover:bg-muted flex items-center gap-0.5 transition-colors border border-transparent hover:border-border/60 cursor-pointer"
            title="Highlight Color"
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
        <div className="relative shrink-0">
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
              setImageModalOpen(true);
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Insert Image (Configure dimensions, alignment & style)"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
          </button>

          <button
            type="button"
            onClick={() => {
              saveSelection();
              setTableModalOpen(true);
            }}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Insert Table (Choose rows, columns, borders & padding)"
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

        {/* Source Code, Print, Fullscreen */}
        <div className="flex items-center gap-0.5 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'code' ? 'visual' : 'code')}
            className={`w-7.5 h-7.5 rounded flex items-center justify-center transition-colors cursor-pointer ${
              viewMode === 'code' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-foreground'
            }`}
            title="Toggle HTML Source Code (</>)"
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="w-7.5 h-7.5 rounded flex items-center justify-center hover:bg-muted transition-colors text-foreground cursor-pointer"
            title="Print Canvas"
          >
            <Printer className="h-3.5 w-3.5" />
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
      <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
        {/* Left Sidebar: All Components (Matching Image 2) */}
        {showAllComponentsSidebar && (
          <aside className="w-44 sm:w-48 shrink-0 bg-slate-50/80 dark:bg-card/60 border-r border-border/80 flex flex-col justify-between p-3 select-none overflow-y-auto">
            <div>
              <div className="text-xs font-bold text-foreground mb-3 px-1">
                All Components
              </div>

              {/* Stacked Component Cards */}
              <div className="space-y-2">
                {/* 1. TEXT */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('TEXT')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Insert Text Paragraph"
                >
                  <Type className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">TEXT</span>
                </button>

                {/* 2. IMAGE */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('IMAGE')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Insert Image / Logo"
                >
                  <ImageIcon className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">IMAGE</span>
                </button>

                {/* 3. SPACER */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('SPACER')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Insert Horizontal Divider / Spacer"
                >
                  <MoveHorizontal className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">SPACER</span>
                </button>

                {/* 4. COLUMNS */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('COLUMNS')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Insert 2-Column Split Section"
                >
                  <Columns className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">COLUMNS</span>
                </button>

                {/* 5. TABLE */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('TABLE')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Insert Itemized Table"
                >
                  <Table className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">TABLE</span>
                </button>

                {/* 6. BACKGROUND */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('BACKGROUND')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Change Document Background Color"
                >
                  <PaintBucket className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">BACKGROUND</span>
                </button>

                {/* 7. PAGE BREAK */}
                <button
                  type="button"
                  onClick={() => handleInsertComponentTile('PAGE_BREAK')}
                  className="w-full relative group border border-slate-200 dark:border-border rounded-xl bg-white dark:bg-card hover:border-blue-500 hover:shadow-md transition-all p-3 flex flex-col items-center justify-center cursor-pointer shadow-2xs before:absolute before:-bottom-1 before:right-1.5 before:left-1.5 before:h-1 before:bg-slate-200/80 dark:before:bg-muted before:rounded-b-lg before:-z-10"
                  title="Insert Printable Page Break"
                >
                  <Scissors className="h-5 w-5 text-slate-700 dark:text-slate-200 group-hover:text-blue-600 transition-colors mb-1" />
                  <span className="text-[10px] font-bold tracking-wider text-slate-700 dark:text-slate-300">PAGE BREAK</span>
                </button>
              </div>
            </div>

            {/* Bottom Merge Field Hint & Action Icons */}
            <div className="pt-4 mt-4 border-t border-slate-200 dark:border-border/60 space-y-3">
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                <span className="font-bold text-slate-800 dark:text-foreground block mb-0.5">HINT:</span>
                Type <code className="bg-slate-200/70 dark:bg-muted px-1 py-0.5 rounded text-blue-600 dark:text-blue-400 font-mono font-bold">#</code> to insert merge field.{' '}
                <button
                  type="button"
                  onClick={triggerHashMention}
                  className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                >
                  More
                </button>
              </div>

              {/* Bottom control icons */}
              <div className="flex items-center justify-around pt-2 border-t border-slate-200/60 dark:border-border/40 text-slate-400">
                <button
                  type="button"
                  onClick={() => alert('Layro Pro Visual Designer: Click any component on the left to insert it, or type # anywhere in the document to search merge tokens.')}
                  className="hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded cursor-pointer"
                  title="Designer Help"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode(viewMode === 'split' ? 'visual' : 'split')}
                  className="hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded cursor-pointer"
                  title="Toggle Split View"
                >
                  <Columns className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded cursor-pointer"
                  title="Toggle Fullscreen"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </aside>
        )}

        {/* Center: Responsive Paper Canvas */}
        <div className="flex-1 min-h-0 min-w-0 overflow-auto p-2 sm:p-4 bg-slate-100/70 dark:bg-muted/20 relative">
          <div className="min-w-full w-fit flex justify-center py-2">
            {viewMode === 'visual' ? (
              <div
                data-canvas-paper="true"
                className="relative bg-white dark:bg-card text-foreground shadow-2xl transition-all border border-slate-200 dark:border-border select-text shrink-0"
                style={{
                  width: `${canvasWidthPx}px`,
                  minHeight: `${canvasMinHeightPx}px`,
                  transformOrigin: 'top center',
                  padding: isThermalRoll ? '16px' : '48px',
                  fontFamily: currentFont,
                  lineHeight: 1.5,
                }}
              >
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
                  onInput={handleInput}
                  onKeyDown={handleKeyDown}
                  onKeyUp={handleKeyUp}
                  onClick={saveSelection}
                  onFocus={saveSelection}
                  className="outline-none min-h-[500px]"
                />

                {/* Bottom tear indicator for thermal */}
                {isThermalRoll && (
                  <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-repeat-x bg-[radial-gradient(circle,_#cbd5e1_1px,_transparent_1px)] bg-[size:8px_4px]" />
                )}
              </div>
            ) : (
              /* Raw HTML Code Editor Mode */
              <div className="w-full max-w-4xl bg-card border border-border/80 rounded-xl overflow-hidden shadow-xl p-4 space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Code className="h-4 w-4 text-primary" />
                    Raw HTML Template Structure
                  </div>
                  <span className="text-xs text-muted-foreground">Tokens like {'${document.document_number}'} are evaluated safely.</span>
                </div>
                <textarea
                  value={htmlContent}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHtmlContent(val);
                    if (editableRef.current) editableRef.current.innerHTML = val;
                    lastLoadedHtmlRef.current = val;
                    debouncedOnChange(val, cssContent);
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
          Module followed by fields -> Enter or Insert button inserts placeholder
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
          className="w-96 max-h-[460px] bg-white dark:bg-card border border-slate-200 dark:border-border rounded-xl shadow-2xl overflow-hidden flex flex-col text-xs animate-in fade-in zoom-in-95 duration-150 select-none"
          onMouseDown={(e) => e.preventDefault()}
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-muted border-b border-slate-200 dark:border-border flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-foreground">
              <Hash className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Insert Field Token</span>
              <span className="text-[10px] font-normal text-muted-foreground ml-1">
                ({displayedTokens.length} available)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInlineMention((prev) => ({ ...prev, active: false }))}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Module Dropdown & Quick Search Filter */}
          <div className="p-3 bg-slate-50/70 dark:bg-muted/40 border-b border-slate-200 dark:border-border space-y-2">
            <div className="space-y-1">
              <label htmlFor="token-module-dropdown" className="text-[11px] font-bold text-slate-700 dark:text-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Package className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Select Module (Dropdown)
                </span>
                {inlineMention.selectedModule && inlineMention.selectedModule !== 'all_context' && (
                  <button
                    type="button"
                    onClick={() => setInlineMention((prev) => ({ ...prev, selectedModule: 'all_context', query: '', selectedIndex: 0 }))}
                    className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                  >
                    Reset to All Context
                  </button>
                )}
              </label>

              <select
                id="token-module-dropdown"
                value={inlineMention.selectedModule || 'all_context'}
                onChange={(e) => {
                  const val = e.target.value;
                  setInlineMention((prev) => ({
                    ...prev,
                    selectedModule: val,
                    selectedIndex: 0,
                  }));
                }}
                className="w-full h-8.5 px-2.5 rounded-lg border border-slate-300 dark:border-border bg-white dark:bg-background text-xs font-semibold text-slate-900 dark:text-foreground focus:ring-2 focus:ring-blue-500 focus:outline-hidden cursor-pointer"
              >
                <option value="all_context">⭐ All Context Fields (Module, Related, Org, User)</option>
                <optgroup label="Core Template Context">
                  {currentMod && (
                    <option value={currentMod.id}>📌 Current Module ({currentMod.name})</option>
                  )}
                  {relatedMods.length > 0 && (
                    <option value="related_all">
                      🔗 All Related Fields ({relatedMods.map((m) => m.name).join(', ')})
                    </option>
                  )}
                  {relatedMods.map((m) => (
                    <option key={m.id} value={m.id}>
                      ↳ Related: {m.name}
                    </option>
                  ))}
                  <option value="company">🏢 Organization (Company Profile &amp; Bank)</option>
                  <option value="current_user">👤 Current User (Staff / Operator)</option>
                  <option value="signature">✍️ Signatures &amp; Verification</option>
                </optgroup>

                {otherMods.length > 0 && (
                  <optgroup label="Other Available Modules">
                    {otherMods.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            {/* Quick field search filter input */}
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                autoFocus
                placeholder="Filter fields (e.g. number, name, gstin, total, bank)..."
                value={inlineMention.query}
                onChange={(e) =>
                  setInlineMention((prev) => ({
                    ...prev,
                    query: e.target.value.toLowerCase(),
                    selectedIndex: 0,
                  }))
                }
                className="w-full pl-8 pr-7 py-1.5 bg-white dark:bg-background border border-slate-200 dark:border-border rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500 text-foreground"
              />
              {inlineMention.query && (
                <button
                  type="button"
                  onClick={() => setInlineMention((prev) => ({ ...prev, query: '', selectedIndex: 0 }))}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Body List of Fields */}
          <div className="overflow-y-auto max-h-[280px] p-2 space-y-2.5">
            {displayedTokens.length === 0 ? (
              <div className="p-6 text-center space-y-1">
                <p className="text-xs font-medium text-muted-foreground">
                  No fields match &ldquo;{inlineMention.query}&rdquo;
                </p>
                <p className="text-[11px] text-muted-foreground/70">
                  Try another keyword or select a different module from the dropdown.
                </p>
              </div>
            ) : (
              sectionsToRender.map((sec) => (
                <div key={sec.title} className="space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between bg-muted/50 rounded-md">
                    <span className="flex items-center gap-1.5">
                      {sec.icon}
                      <span>{sec.title}</span>
                    </span>
                    <span className="text-[9.5px] font-semibold text-muted-foreground/70">
                      {sec.tokens.length}
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    {sec.tokens.map((t) => {
                      const globalIdx = displayedTokens.findIndex((dt) => dt.token === t.token);
                      const isSelected = globalIdx === inlineMention.selectedIndex;
                      return (
                        <div
                          key={t.token}
                          onClick={() => handleInsertInlineToken(t.token)}
                          className={`p-2 rounded-lg cursor-pointer flex items-center justify-between group transition-colors ${
                            isSelected
                              ? 'bg-blue-100/90 dark:bg-primary/20 ring-1 ring-blue-500/50'
                              : 'hover:bg-blue-50 dark:hover:bg-primary/10'
                          }`}
                        >
                          <div className="min-w-0 flex-1 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 truncate">
                                {t.token}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-muted-foreground truncate">
                              <span className="font-medium text-slate-700 dark:text-slate-300">{t.label}</span>
                              {t.example && (
                                <>
                                  {' '}•{' '}
                                  <span className="italic text-slate-400 dark:text-slate-500">
                                    &ldquo;{t.example}&rdquo;
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant={isSelected ? 'primary' : 'ghost'}
                            className={`h-6 px-2 text-[10px] font-semibold shrink-0 cursor-pointer ${
                              isSelected
                                ? 'btn-save'
                                : 'text-primary hover:bg-primary/10'
                            }`}
                          >
                            Insert
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="px-3 py-1.5 bg-slate-50 dark:bg-muted/50 border-t border-slate-100 dark:border-border text-[10px] text-slate-400 flex items-center justify-between">
            <span className="flex items-center gap-1">
              <span>Use</span>
              <kbd className="font-mono bg-white dark:bg-card px-1 py-0.2 rounded border border-slate-200 text-[9px]">↑↓</kbd>
              <span>+</span>
              <kbd className="font-mono bg-white dark:bg-card px-1 py-0.2 rounded border border-slate-200 text-[9px]">Enter</kbd>
              <span>or click Insert</span>
            </span>
            <kbd className="font-mono bg-white dark:bg-card px-1 py-0.5 rounded border border-slate-200">ESC to close</kbd>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: Customizable Table Inserter (Asking dimensions, headers, styles)
      ========================================================================= */}
      {tableModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleInsertCustomTable}
            className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <Table className="h-5 w-5 text-indigo-600" />
                Insert Customizable Table
              </h3>
              <button
                type="button"
                onClick={() => setTableModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Quick Templates */}
            <div>
              <span className="text-[11px] font-semibold text-muted-foreground block mb-1.5">
                Quick Table Presets:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTableCols(5);
                    setTableRows(4);
                    setTableIncludeHeader(true);
                    setTableHeaders(['#', 'Item Description', 'HSN/SAC', 'Qty', 'Total (₹)']);
                    setTableBorderStyle('modern');
                  }}
                  className="p-1.5 text-[11px] rounded border border-border hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-left font-medium"
                >
                  🧾 Invoice Items
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableCols(4);
                    setTableRows(3);
                    setTableIncludeHeader(true);
                    setTableHeaders(['Tax Type', 'Rate (%)', 'Taxable (₹)', 'Tax Total (₹)']);
                    setTableBorderStyle('minimal');
                  }}
                  className="p-1.5 text-[11px] rounded border border-border hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-left font-medium"
                >
                  📊 Tax Summary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableCols(2);
                    setTableRows(4);
                    setTableIncludeHeader(true);
                    setTableHeaders(['Bank Detail', 'Particulars']);
                    setTableBorderStyle('striped');
                  }}
                  className="p-1.5 text-[11px] rounded border border-border hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-left font-medium"
                >
                  🏦 Bank Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTableCols(3);
                    setTableRows(3);
                    setTableIncludeHeader(true);
                    setTableHeaders(['Col 1', 'Col 2', 'Col 3']);
                    setTableBorderStyle('grid');
                  }}
                  className="p-1.5 text-[11px] rounded border border-border hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-left font-medium"
                >
                  📦 Simple 3x3
                </button>
              </div>
            </div>

            {/* Dimensions */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Number of Columns</label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={tableCols}
                  onChange={(e) => {
                    const c = parseInt(e.target.value) || 1;
                    setTableCols(c);
                    // Resize headers array
                    setTableHeaders((prev) => {
                      const updated = [...prev];
                      while (updated.length < c) updated.push(`Header ${updated.length + 1}`);
                      return updated.slice(0, c);
                    });
                  }}
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Number of Rows</label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={tableRows}
                  onChange={(e) => setTableRows(parseInt(e.target.value) || 1)}
                  required
                />
              </div>
            </div>

            {/* Header Options */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tableIncludeHeader}
                    onChange={(e) => setTableIncludeHeader(e.target.checked)}
                    className="rounded text-indigo-600 cursor-pointer"
                  />
                  <span>Include Header Row</span>
                </label>
              </div>

              {tableIncludeHeader && (
                <div className="p-3 rounded-lg bg-muted/40 border border-border/60 space-y-2">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    Custom Column Header Names:
                  </span>
                  <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                    {Array.from({ length: tableCols }).map((_, idx) => (
                      <Input
                        key={idx}
                        size="sm"
                        value={tableHeaders[idx] || ''}
                        onChange={(e) => {
                          const updated = [...tableHeaders];
                          updated[idx] = e.target.value;
                          setTableHeaders(updated);
                        }}
                        placeholder={`Col ${idx + 1}`}
                        className="text-xs"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Layout & Style Properties */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Border Style</label>
                <select
                  value={tableBorderStyle}
                  onChange={(e) => setTableBorderStyle(e.target.value as any)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="modern">Modern Clean Border</option>
                  <option value="striped">Striped Alternating Rows</option>
                  <option value="minimal">Minimal Underlined</option>
                  <option value="grid">Full Boxed Grid</option>
                  <option value="borderless">Borderless (Layout only)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Cell Padding</label>
                <select
                  value={tablePadding}
                  onChange={(e) => setTablePadding(e.target.value as any)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="compact">Compact (6px)</option>
                  <option value="standard">Standard (10px)</option>
                  <option value="spacious">Spacious (14px)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Table Width</label>
                <select
                  value={tableWidth}
                  onChange={(e) => setTableWidth(e.target.value)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="100%">100% (Full Width)</option>
                  <option value="80%">80% Width</option>
                  <option value="60%">60% Width</option>
                  <option value="500px">Fixed 500px</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <Button type="submit" size="sm" className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">
                Insert Table
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setTableModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: Customizable Image Inserter (Dimensions, alignment, styling)
      ========================================================================= */}
      {imageModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <form
            onSubmit={handleInsertCustomImage}
            className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-base text-foreground flex items-center gap-2">
                <ImageIcon className="h-5 w-5 text-emerald-600" />
                Insert Image &amp; Graphics
              </h3>
              <button
                type="button"
                onClick={() => setImageModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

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
                    setImageAlt('AK Millet Snacks Brand Logo');
                    setImageWidth('160px');
                    setImageAlignment('left');
                  }}
                  className="p-2 text-xs rounded border border-border hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left font-medium"
                >
                  🏢 Company Logo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" stroke="%231e40af" stroke-width="3" fill="none"/><text x="50" y="55" font-size="12" font-family="sans-serif" font-weight="bold" text-anchor="middle" fill="%231e40af">VERIFIED</text></svg>');
                    setImageAlt('Authorized Digital Stamp');
                    setImageWidth('110px');
                    setImageAlignment('right');
                  }}
                  className="p-2 text-xs rounded border border-border hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left font-medium"
                >
                  🛡️ Official Stamp
                </button>
              </div>
            </div>

            {/* Image URL input */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Image Source URL or Data URI</label>
              <Input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/logo.png or data:image/..."
                required
              />
            </div>

            {/* Alt text */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Alt Text (Accessibility &amp; SEO)</label>
              <Input
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                placeholder="e.g. Tax Invoice Header Logo"
              />
            </div>

            {/* Sizing & Dimensions */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Width</label>
                <select
                  value={imageWidth}
                  onChange={(e) => setImageWidth(e.target.value)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="120px">120 px (Small)</option>
                  <option value="160px">160 px (Medium)</option>
                  <option value="220px">220 px (Large)</option>
                  <option value="300px">300 px (Banner)</option>
                  <option value="100%">100% Full Width</option>
                  <option value="custom">Custom Size</option>
                </select>
                {imageWidth === 'custom' && (
                  <Input
                    value={imageCustomWidth}
                    onChange={(e) => setImageCustomWidth(e.target.value)}
                    placeholder="e.g. 175px or 40%"
                    className="mt-1"
                  />
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Alignment</label>
                <div className="flex items-center rounded-lg border border-input p-0.5 h-9 bg-background">
                  <button
                    type="button"
                    onClick={() => setImageAlignment('left')}
                    className={`flex-1 h-7 rounded text-xs font-medium ${imageAlignment === 'left' ? 'bg-emerald-500 text-white' : 'text-foreground'}`}
                  >
                    Left
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageAlignment('center')}
                    className={`flex-1 h-7 rounded text-xs font-medium ${imageAlignment === 'center' ? 'bg-emerald-500 text-white' : 'text-foreground'}`}
                  >
                    Center
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageAlignment('right')}
                    className={`flex-1 h-7 rounded text-xs font-medium ${imageAlignment === 'right' ? 'bg-emerald-500 text-white' : 'text-foreground'}`}
                  >
                    Right
                  </button>
                </div>
              </div>
            </div>

            {/* Corner Radius & Border Style */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Corner Radius</label>
                <select
                  value={imageRadius}
                  onChange={(e) => setImageRadius(e.target.value as any)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="none">Sharp Corners (0px)</option>
                  <option value="rounded">Rounded (6px)</option>
                  <option value="card">Card (12px)</option>
                  <option value="circle">Circular / Pill</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Border Effect</label>
                <select
                  value={imageBorder}
                  onChange={(e) => setImageBorder(e.target.value as any)}
                  className="w-full h-9 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="none">None</option>
                  <option value="thin">Thin Border (1px)</option>
                  <option value="shadow">Drop Shadow</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <Button
                type="submit"
                size="sm"
                disabled={!imageUrl.trim()}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Insert Image
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setImageModalOpen(false)}
                className="h-8 text-xs"
              >
                Cancel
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
    </div>
  );
}
