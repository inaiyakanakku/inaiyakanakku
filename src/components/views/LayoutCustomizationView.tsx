import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Eye,
  Sliders,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Tag,
  Check,
  ChevronUp,
  ChevronDown,
  LayoutTemplate,
  Zap,
  FileText,
  Search,
  Move,
  RotateCcw,
  Save,
  HelpCircle,
  Truck,
  CreditCard,
  ShoppingBag,
  Grid,
  Columns,
  Settings2,
  Link2,
  Unlink,
  Palette,
  MousePointerClick,
  Maximize2,
  LayoutDashboard,
  Copy,
  Split,
  ChevronRight,
  Database,
  ArrowDownUp,
  X,
  Hash,
  Users,
  Package,
  FileSpreadsheet,
  Receipt,
  GripVertical,
  LayoutList,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appAlert, appConfirm } from '@/lib/appDialog';
import { DocumentLayoutSettingsContent, DocumentSettingsModal } from '@/components/common/DocumentSettingsModal';
import { DraggableFieldReorder, type ReorderableField } from '@/components/common/DraggableFieldReorder';
import {
  ENTITY_FIELD_TO_VIEW_ALIASES,
  LIST_VIEW_LAYOUT_UPDATED_EVENT,
} from '@/lib/listViewLayout';

export type LayoutMode = 'CREATE' | 'QUICK_CREATE' | 'QUICK_VIEW' | 'DETAILED_VIEW' | 'LIST_VIEW' | 'CANVAS_DESIGNER' | 'DOCUMENT_SETTINGS';

export interface LayoutFieldItem {
  key: string;
  label: string;
  type: string;
  required: boolean;
  visible: boolean;
  section?: string;
  colSpan?: number; // 1 = half/normal, 2 = full, 3 = custom thirds/quarters
  order: number;
  placeholder?: string;
  defaultValue?: any;
  customWidth?: '1/1' | '1/2' | '1/3' | '1/4';
  widgetStyle?: 'KEY_VALUE' | 'FORM_INPUT' | 'STAT_CARD' | 'BADGE' | 'ITEMS_TABLE' | 'CARD_PANEL' | 'TEXTAREA_BLOCK';
}

export interface LayoutSectionItem {
  id: string;
  title: string;
  description?: string;
  layoutDensity?: 'single' | 'two_columns' | 'custom';
}

export interface CanvasSlot {
  id: string;
  fieldKey?: string;
  labelOverride?: string;
  widget: 'KEY_VALUE' | 'FORM_INPUT' | 'STAT_CARD' | 'BADGE' | 'ITEMS_TABLE' | 'CARD_PANEL' | 'TEXTAREA_BLOCK';
  colSpan?: number; // span inside row (1, 2, 3)
  readOnly?: boolean;
  prefix?: string;
  suffix?: string;
}

export interface CanvasRow {
  id: string;
  title: string;
  layout: '1-col' | '2-col' | '3-col' | 'asymmetric';
  slots: CanvasSlot[];
}

export interface DynamicFieldMapping {
  key: string;
  label: string;
  type: string;
  source: 'SYSTEM' | 'COLUMN' | 'CALCULATED' | 'CUSTOM_META';
  sampleValue?: string;
  description?: string;
}

export interface EntityLayoutData {
  id?: string;
  entity_type: string;
  layout_type: string;
  name: string;
  fields: LayoutFieldItem[];
  sections: LayoutSectionItem[];
  settings?: {
    density?: 'single' | 'two_columns' | 'custom';
    canvas?: {
      linkedView: string;
      rows: CanvasRow[];
      dynamicMappings?: DynamicFieldMapping[];
    };
    [key: string]: any;
  };
}

interface LayoutCustomizationViewProps {
  token: string;
  companyId: string;
  activeCompany?: any;
}

// 10 Supported Modules with comprehensive business descriptions
export const MODULE_OPTIONS = [
  { id: 'INVOICES', label: 'Sales Invoices', icon: Receipt, desc: 'Billed invoices, line items, taxes & settlements' },
  { id: 'QUOTATIONS', label: 'Estimates & Quotes', icon: FileSpreadsheet, desc: 'Proforma proposals, discounts & validity dates' },
  { id: 'ORDERS', label: 'Sales Orders', icon: ShoppingBag, desc: 'Order fulfillment, delivery status & line items' },
  { id: 'PAYMENTS', label: 'Payments Received', icon: CreditCard, desc: 'Receipts, bank transactions & invoice allocations' },
  { id: 'DELIVERY_CHALLANS', label: 'Delivery Challans', icon: Truck, desc: 'Dispatch notes, quantities & E-Way bills' },
  { id: 'CREDIT_NOTES', label: 'Credit Notes', icon: RotateCcw, desc: 'Sales returns, price adjustments & refunds' },
  { id: 'PURCHASE_ORDERS', label: 'Purchase Orders', icon: Layers, desc: 'Vendor orders, received goods & procurement' },
  { id: 'EXPENSES', label: 'Expenses', icon: Receipt, desc: 'Operational expenditures, vouchers & vendor bills' },
  { id: 'CUSTOMERS', label: 'Customers & CRM', icon: Users, desc: 'B2B/B2C accounts, GSTIN, contacts & credit terms' },
  { id: 'PRODUCTS', label: 'Products & Inventory', icon: Package, desc: 'SKUs, HSN codes, tax rates & stock levels' },
];

// Module-specific schema dictionary for Dynamic Field Mapping & Palette
const MODULE_FIELD_DICTIONARY: Record<string, DynamicFieldMapping[]> = {
  INVOICES: [
    { key: 'invoice_number', label: 'Invoice Number', type: 'TEXT', source: 'SYSTEM', sampleValue: 'INV-2026-0042' },
    { key: 'customer_id', label: 'Customer Account', type: 'SELECT', source: 'COLUMN', sampleValue: 'Aathav Millets Pvt Ltd' },
    { key: 'customer_name', label: 'Customer Name', type: 'TEXT', source: 'COLUMN', sampleValue: 'Aathav Millets Pvt Ltd' },
    { key: 'customer_gstin', label: 'Customer GSTIN', type: 'TEXT', source: 'COLUMN', sampleValue: '33AABCU9603R1ZM' },
    { key: 'issue_date', label: 'Invoice Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-10-25' },
    { key: 'due_date', label: 'Payment Due Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-11-24' },
    { key: 'sales_person', label: 'Sales Person', type: 'TEXT', source: 'COLUMN', sampleValue: 'Rajesh Kumar' },
    { key: 'place_of_supply', label: 'Place of Supply', type: 'SELECT', source: 'COLUMN', sampleValue: 'Tamil Nadu (33)' },
    { key: 'billing_address', label: 'Billing Address', type: 'TEXTAREA', source: 'COLUMN', sampleValue: '45 Anna Salai, Chennai, TN 600002' },
    { key: 'shipping_address', label: 'Shipping Address', type: 'TEXTAREA', source: 'COLUMN', sampleValue: 'Plot 12 Industrial Estate, Madurai' },
    { key: 'items_table', label: 'Itemized Breakdown Table', type: 'ITEMS_TABLE', source: 'SYSTEM', sampleValue: 'Line items, HSN & taxes' },
    { key: 'subtotal', label: 'Subtotal Amount', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹45,200.00' },
    { key: 'discount_total', label: 'Total Discount', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹2,260.00' },
    { key: 'tax_total', label: 'Total GST Amount', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹5,152.80' },
    { key: 'grand_total', label: 'Grand Total Amount', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹48,092.80' },
    { key: 'amount_paid', label: 'Amount Paid', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹25,000.00' },
    { key: 'balance_due', label: 'Balance Outstanding', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹23,092.80' },
    { key: 'status', label: 'Payment Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'PARTIALLY_PAID' },
    { key: 'payment_method', label: 'Default Payment Mode', type: 'SELECT', source: 'COLUMN', sampleValue: 'NEFT / RTGS Bank Transfer' },
    { key: 'notes', label: 'Customer Notes', type: 'TEXTAREA', source: 'COLUMN', sampleValue: 'Thank you for your business.' },
    { key: 'terms_conditions', label: 'Terms & Conditions', type: 'TEXTAREA', source: 'COLUMN', sampleValue: 'Payment due within 30 days.' },
  ],
  QUOTATIONS: [
    { key: 'quotation_number', label: 'Quotation #', type: 'TEXT', source: 'SYSTEM', sampleValue: 'EST-2026-0019' },
    { key: 'customer_name', label: 'Client / Lead Name', type: 'TEXT', source: 'COLUMN', sampleValue: 'Green Harvest Organics' },
    { key: 'issue_date', label: 'Proposal Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-10-25' },
    { key: 'validity_date', label: 'Valid Until Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-11-10' },
    { key: 'sales_person', label: 'Sales Representative', type: 'TEXT', source: 'COLUMN', sampleValue: 'Kavitha M.' },
    { key: 'grand_total', label: 'Proposed Total Amount', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹78,400.00' },
    { key: 'status', label: 'Proposal Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'PENDING_APPROVAL' },
    { key: 'items_table', label: 'Proposed Items & Services', type: 'ITEMS_TABLE', source: 'SYSTEM', sampleValue: '3 Items Listed' },
    { key: 'notes', label: 'Commercial Notes', type: 'TEXTAREA', source: 'COLUMN', sampleValue: 'Prices valid for 15 days.' },
  ],
  CUSTOMERS: [
    { key: 'display_name', label: 'Primary Contact / Name', type: 'TEXT', source: 'COLUMN', sampleValue: 'Muthu Organic Stores' },
    { key: 'company_name', label: 'Company / Trade Name', type: 'TEXT', source: 'COLUMN', sampleValue: 'Muthu Retail Enterprises LLP' },
    { key: 'gstin', label: 'GSTIN (15 Digits)', type: 'TEXT', source: 'COLUMN', sampleValue: '33AABCT1234D1ZP' },
    { key: 'pan', label: 'PAN Number', type: 'TEXT', source: 'COLUMN', sampleValue: 'AABCT1234D' },
    { key: 'email', label: 'Billing Email Address', type: 'TEXT', source: 'COLUMN', sampleValue: 'billing@muthuorganics.com' },
    { key: 'phone', label: 'Phone Number', type: 'TEXT', source: 'COLUMN', sampleValue: '+91 98400 12345' },
    { key: 'billing_address', label: 'Billing Address', type: 'TEXTAREA', source: 'COLUMN', sampleValue: '12 Trichy Road, Coimbatore, TN' },
    { key: 'shipping_address', label: 'Shipping Address', type: 'TEXTAREA', source: 'COLUMN', sampleValue: 'Warehouse 4, Gandhipuram, TN' },
    { key: 'credit_limit', label: 'Credit Limit (₹)', type: 'NUMBER', source: 'COLUMN', sampleValue: '₹2,00,000.00' },
    { key: 'current_balance', label: 'Current Outstanding', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹42,500.00' },
    { key: 'status', label: 'Account Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'ACTIVE' },
  ],
  PRODUCTS: [
    { key: 'name', label: 'Product Name', type: 'TEXT', source: 'COLUMN', sampleValue: 'Kodo Millet Crisps 200g' },
    { key: 'sku', label: 'SKU / Barcode', type: 'TEXT', source: 'COLUMN', sampleValue: 'SKU-MIL-002' },
    { key: 'hsn_sac', label: 'HSN / SAC Code', type: 'TEXT', source: 'COLUMN', sampleValue: '1904' },
    { key: 'selling_price', label: 'Selling Price (₹)', type: 'NUMBER', source: 'COLUMN', sampleValue: '₹165.00' },
    { key: 'purchase_price', label: 'Purchase Cost (₹)', type: 'NUMBER', source: 'COLUMN', sampleValue: '₹110.00' },
    { key: 'tax_rate_percent', label: 'GST Rate (%)', type: 'NUMBER', source: 'COLUMN', sampleValue: '5%' },
    { key: 'unit_of_measure', label: 'Unit of Measure (UOM)', type: 'SELECT', source: 'COLUMN', sampleValue: 'BOX' },
    { key: 'current_stock', label: 'Available Stock', type: 'NUMBER', source: 'CALCULATED', sampleValue: '82 BOX' },
    { key: 'description', label: 'Product Description', type: 'TEXTAREA', source: 'COLUMN', sampleValue: 'Healthy roasted millet snacks' },
  ],
  DELIVERY_CHALLANS: [
    { key: 'challan_number', label: 'Challan #', type: 'TEXT', source: 'SYSTEM', sampleValue: 'DC-2026-0014' },
    { key: 'customer_name', label: 'Consignee / Client', type: 'TEXT', source: 'COLUMN', sampleValue: 'Supreme Mart Hub' },
    { key: 'issue_date', label: 'Dispatch Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-10-25' },
    { key: 'e_way_bill_no', label: 'E-Way Bill Number', type: 'TEXT', source: 'COLUMN', sampleValue: '341098452011' },
    { key: 'vehicle_number', label: 'Vehicle Number', type: 'TEXT', source: 'COLUMN', sampleValue: 'TN 37 AB 9081' },
    { key: 'items', label: 'Dispatched Goods Table', type: 'ITEMS_TABLE', source: 'SYSTEM', sampleValue: '120 Cartons Dispatched' },
    { key: 'status', label: 'Dispatch Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'IN_TRANSIT' },
  ],
  PAYMENTS: [
    { key: 'payment_number', label: 'Receipt #', type: 'TEXT', source: 'SYSTEM', sampleValue: 'REC-2026-0089' },
    { key: 'customer_name', label: 'Received From', type: 'TEXT', source: 'COLUMN', sampleValue: 'Aathav Millets Pvt Ltd' },
    { key: 'payment_date', label: 'Payment Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-10-25' },
    { key: 'amount', label: 'Amount Collected (₹)', type: 'NUMBER', source: 'COLUMN', sampleValue: '₹25,000.00' },
    { key: 'payment_mode', label: 'Payment Mode', type: 'SELECT', source: 'COLUMN', sampleValue: 'IMPS / Online Transfer' },
    { key: 'reference_number', label: 'UTR / Transaction Ref', type: 'TEXT', source: 'COLUMN', sampleValue: 'UTR9841029410' },
    { key: 'status', label: 'Receipt Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'CLEARED' },
  ],
  CREDIT_NOTES: [
    { key: 'credit_note_number', label: 'Credit Note #', type: 'TEXT', source: 'SYSTEM', sampleValue: 'CN-2026-0005' },
    { key: 'invoice_number', label: 'Original Invoice #', type: 'TEXT', source: 'COLUMN', sampleValue: 'INV-2026-0038' },
    { key: 'customer_name', label: 'Customer Name', type: 'TEXT', source: 'COLUMN', sampleValue: 'Green Harvest Organics' },
    { key: 'issue_date', label: 'Credit Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-10-24' },
    { key: 'amount', label: 'Adjusted Amount (₹)', type: 'NUMBER', source: 'COLUMN', sampleValue: '₹4,500.00' },
    { key: 'reason', label: 'Reason for Credit', type: 'TEXT', source: 'COLUMN', sampleValue: 'Damaged packaging during transit' },
    { key: 'status', label: 'Note Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'APPLIED' },
  ],
  PURCHASE_ORDERS: [
    { key: 'po_number', label: 'Purchase Order #', type: 'TEXT', source: 'SYSTEM', sampleValue: 'PO-2026-0012' },
    { key: 'vendor_name', label: 'Vendor / Supplier', type: 'TEXT', source: 'COLUMN', sampleValue: 'Delta Grain Mills Ltd' },
    { key: 'order_date', label: 'PO Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-10-20' },
    { key: 'expected_delivery', label: 'Expected Delivery Date', type: 'DATE', source: 'COLUMN', sampleValue: '2026-11-05' },
    { key: 'grand_total', label: 'PO Total Value (₹)', type: 'NUMBER', source: 'CALCULATED', sampleValue: '₹1,45,000.00' },
    { key: 'status', label: 'Order Status', type: 'BADGE', source: 'SYSTEM', sampleValue: 'CONFIRMED' },
    { key: 'items', label: 'Raw Materials Table', type: 'ITEMS_TABLE', source: 'SYSTEM', sampleValue: '5 Metric Tons Millets' },
  ],
};

export const LayoutCustomizationView: React.FC<LayoutCustomizationViewProps> = ({
  token,
  companyId,
  activeCompany,
}) => {
  // 1. Module selection (dropdown)
  const [selectedEntity, setSelectedEntity] = useState<string>('INVOICES');
  // 2. Active layout mode (Create, Quick Create, Quick View, Detailed View, Canvas Designer, or Document Settings)
  const [activeLayoutMode, setActiveLayoutMode] = useState<LayoutMode>('CREATE');
  const [isDocumentDrawerOpen, setIsDocumentDrawerOpen] = useState<boolean>(false);

  // Loading & notification states
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Active Layout State (Form Table Mode)
  const [layout, setLayout] = useState<EntityLayoutData>({
    entity_type: 'INVOICES',
    layout_type: 'CREATE',
    name: 'Standard Invoice Creation Form',
    fields: [],
    sections: [],
    settings: { density: 'two_columns' },
  });

  // Saved snapshot to detect dirty / revert on Cancel
  const [savedSnapshot, setSavedSnapshot] = useState<EntityLayoutData | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  // New Custom Field Modal
  const [addFieldModalOpen, setAddFieldModalOpen] = useState<boolean>(false);
  const [newFieldKey, setNewFieldKey] = useState<string>('');
  const [newFieldLabel, setNewFieldLabel] = useState<string>('');
  const [newFieldType, setNewFieldType] = useState<string>('TEXT');
  const [newFieldRequired, setNewFieldRequired] = useState<boolean>(false);
  const [newFieldSection, setNewFieldSection] = useState<string>('general');
  const [newFieldColSpan, setNewFieldColSpan] = useState<number>(1);
  const [newFieldCustomWidth, setNewFieldCustomWidth] = useState<'1/1' | '1/2' | '1/3' | '1/4'>('1/2');

  // Drag and drop reordering states for fields
  const [draggedRowIndex, setDraggedRowIndex] = useState<number | null>(null);
  const [dragOverRowIndex, setDragOverRowIndex] = useState<number | null>(null);
  const [rowDropPosition, setRowDropPosition] = useState<'above' | 'below' | null>(null);
  const [fieldReorderView, setFieldReorderView] = useState<'dnd' | 'table'>('dnd');

  // Canvas Designer State
  const [canvasRows, setCanvasRows] = useState<CanvasRow[]>([]);
  const [canvasLinkedView, setCanvasLinkedView] = useState<string>('DETAILED_VIEW');
  const [canvasPreviewMode, setCanvasPreviewMode] = useState<boolean>(false);
  const [savedCanvasSnapshot, setSavedCanvasSnapshot] = useState<CanvasRow[] | null>(null);
  const [isCanvasDirty, setIsCanvasDirty] = useState<boolean>(false);

  // Dynamic Field Mapping Modal (For Canvas)
  const [newDynamicFieldModalOpen, setNewDynamicFieldModalOpen] = useState<boolean>(false);
  const [dynamicKey, setDynamicKey] = useState<string>('');
  const [dynamicLabel, setDynamicLabel] = useState<string>('');
  const [dynamicType, setDynamicType] = useState<string>('TEXT');
  const [dynamicSource, setDynamicSource] = useState<'SYSTEM' | 'COLUMN' | 'CALCULATED' | 'CUSTOM_META'>('CUSTOM_META');
  const [dynamicSample, setDynamicSample] = useState<string>('');

  // Slot Inspector Modal
  const [inspectSlot, setInspectSlot] = useState<{ rowIdx: number; slotIdx: number; slot: CanvasSlot } | null>(null);

  // Palette Search Filter
  const [paletteSearch, setPaletteSearch] = useState<string>('');

  // 1. Fetch layout for selected entity and layout type
  const fetchLayout = async (entity: string, mode: LayoutMode) => {
    if (mode === 'DOCUMENT_SETTINGS') {
      return; // Handled directly by DocumentLayoutSettingsContent
    }
    // If in canvas designer mode, we query DETAILED_VIEW to grab its canvas settings
    const targetMode = mode === 'CANVAS_DESIGNER' ? 'DETAILED_VIEW' : mode;

    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/v1/layouts?entityType=${entity}&layoutType=${targetMode}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && json.data) {
        const layoutData: EntityLayoutData = {
          ...json.data,
          fields: json.data.fields || [],
          sections: json.data.sections || [],
          settings: json.data.settings || { density: 'two_columns' },
        };
        setLayout(layoutData);
        setSavedSnapshot(JSON.parse(JSON.stringify(layoutData)));
        setIsDirty(false);

        // Load Canvas Rows from settings if available or build default canvas
        if (layoutData.settings?.canvas?.rows && layoutData.settings.canvas.rows.length > 0) {
          setCanvasRows(layoutData.settings.canvas.rows);
          setCanvasLinkedView(layoutData.settings.canvas.linkedView || 'DETAILED_VIEW');
          setSavedCanvasSnapshot(JSON.parse(JSON.stringify(layoutData.settings.canvas.rows)));
        } else {
          // Generate realistic default canvas rows from fields
          const generatedRows = generateDefaultCanvasRows(entity, layoutData.fields);
          setCanvasRows(generatedRows);
          setCanvasLinkedView('DETAILED_VIEW');
          setSavedCanvasSnapshot(JSON.parse(JSON.stringify(generatedRows)));
        }
        setIsCanvasDirty(false);
      }
    } catch (err: any) {
      console.error('Failed to fetch layout:', err);
      setErrorMessage(err.message || 'Failed to load layout configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLayout(selectedEntity, activeLayoutMode);
  }, [selectedEntity, activeLayoutMode]);

  // Generate initial Canvas rows if none stored
  const generateDefaultCanvasRows = (entity: string, fields: LayoutFieldItem[]): CanvasRow[] => {
    const visibleFields = fields.filter((f) => f.visible !== false);
    if (visibleFields.length === 0) {
      return [
        {
          id: 'row_1',
          title: 'Primary Overview',
          layout: '2-col',
          slots: [
            { id: 'slot_1', fieldKey: fields[0]?.key || 'invoice_number', widget: 'KEY_VALUE', colSpan: 1 },
            { id: 'slot_2', fieldKey: fields[1]?.key || 'customer_name', widget: 'KEY_VALUE', colSpan: 1 },
          ],
        },
      ];
    }

    const row1Slots: CanvasSlot[] = visibleFields.slice(0, 2).map((f, i) => ({
      id: `slot_1_${i}`,
      fieldKey: f.key,
      labelOverride: f.label,
      widget: (f.type === 'BADGE' ? 'BADGE' : 'KEY_VALUE') as any,
      colSpan: 1,
    }));

    const row2Slots: CanvasSlot[] = visibleFields.slice(2, 5).map((f, i) => ({
      id: `slot_2_${i}`,
      fieldKey: f.key,
      labelOverride: f.label,
      widget: (f.type === 'NUMBER' ? 'STAT_CARD' : 'KEY_VALUE') as any,
      colSpan: 1,
    }));

    const rows: CanvasRow[] = [
      {
        id: 'row_header',
        title: 'Core Document Particulars',
        layout: '2-col',
        slots: row1Slots.length > 0 ? row1Slots : [{ id: 'slot_h1', widget: 'KEY_VALUE', colSpan: 1 }],
      },
    ];

    if (row2Slots.length > 0) {
      rows.push({
        id: 'row_details',
        title: 'Key Metrics & Information',
        layout: row2Slots.length === 3 ? '3-col' : '2-col',
        slots: row2Slots,
      });
    }

    const tableField = visibleFields.find((f) => f.type === 'ITEMS_TABLE');
    if (tableField) {
      rows.push({
        id: 'row_items',
        title: 'Line Items Breakdown',
        layout: '1-col',
        slots: [
          {
            id: 'slot_items_1',
            fieldKey: tableField.key,
            labelOverride: tableField.label,
            widget: 'ITEMS_TABLE',
            colSpan: 1,
          },
        ],
      });
    }

    return rows;
  };

  // 2. Save layout changes for INDIVIDUAL VIEW
  const handleSaveCurrentView = async () => {
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const modeToSave = activeLayoutMode === 'CANVAS_DESIGNER' ? canvasLinkedView : activeLayoutMode;

      const payload = {
        entityType: selectedEntity,
        layoutType: modeToSave,
        name: layout.name,
        fields: layout.fields,
        sections: layout.sections,
        settings: {
          ...(layout.settings || {}),
          density: layout.settings?.density || 'two_columns',
          canvas: {
            linkedView: canvasLinkedView,
            rows: canvasRows,
          },
        },
      };

      const res = await fetch('/api/v1/layouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to save layout');
      }

      setSavedSnapshot(JSON.parse(JSON.stringify(layout)));
      setIsDirty(false);

      if (modeToSave === 'LIST_VIEW' && typeof window !== 'undefined') {
        const entityToViewKey: Record<string, string> = {
          INVOICES: 'invoices',
          PRODUCTS: 'products',
          CUSTOMERS: 'customers',
          QUOTATIONS: 'quotations',
          ORDERS: 'orders',
          PAYMENTS: 'payments',
          EXPENSES: 'expenses',
        };
        const targetViewKey = entityToViewKey[selectedEntity] || selectedEntity.toLowerCase();
        const aliasMap = ENTITY_FIELD_TO_VIEW_ALIASES[selectedEntity] || {};
        const sortedFields = [...(layout.fields || [])].sort(
          (a: any, b: any) => (a.order ?? 9999) - (b.order ?? 9999)
        );
        const mappedOrder = sortedFields.map((f: any) => aliasMap[f.key] || f.key);
        const mappedVisible = sortedFields
          .filter((f: any) => f.visible !== false)
          .map((f: any) => aliasMap[f.key] || f.key);
        try {
          localStorage.setItem(`view_col_order_${targetViewKey}`, JSON.stringify(mappedOrder));
          localStorage.setItem(`view_cols_${targetViewKey}`, JSON.stringify(mappedVisible));
          if (selectedEntity === 'INVOICES') {
            localStorage.setItem('invoices_column_order', JSON.stringify(mappedOrder));
            localStorage.setItem('invoices_column_visibility', JSON.stringify(mappedVisible));
          }
        } catch {}
        window.dispatchEvent(
          new CustomEvent(LIST_VIEW_LAYOUT_UPDATED_EVENT, {
            detail: {
              entityType: selectedEntity,
              viewKey: targetViewKey,
              fields: layout.fields,
              columnOrder: mappedOrder,
              visibleColumns: mappedVisible,
            },
          })
        );
      }

      const msg = `Layout "${layout.name}" saved successfully for ${selectedEntity} (${activeLayoutMode})!`;
      notifySuccess(msg);
    } catch (err: any) {
      const errMsg = err.message || 'Failed to save layout';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    } finally {
      setSaving(false);
    }
  };

  // 3. Cancel changes for INDIVIDUAL VIEW (revert to last saved snapshot)
  const handleCancelCurrentView = () => {
    if (savedSnapshot) {
      setLayout(JSON.parse(JSON.stringify(savedSnapshot)));
      setIsDirty(false);
      setStatusMessage(`Changes cancelled. Restored saved layout for ${activeLayoutMode}.`);
      setTimeout(() => setStatusMessage(null), 2500);
    }
  };

  // 4. Save Canvas Designer Layout
  const handleSaveCanvas = async () => {
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      // Save canvas state into layout settings and update linked view
      const updatedSettings = {
        ...(layout.settings || {}),
        canvas: {
          linkedView: canvasLinkedView,
          rows: canvasRows,
        },
      };

      const res = await fetch('/api/v1/layouts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entityType: selectedEntity,
          layoutType: canvasLinkedView || 'DETAILED_VIEW',
          name: `${selectedEntity} Canvas View (${canvasLinkedView})`,
          fields: layout.fields,
          sections: layout.sections,
          settings: updatedSettings,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to save canvas layout');
      }

      setSavedCanvasSnapshot(JSON.parse(JSON.stringify(canvasRows)));
      setIsCanvasDirty(false);
      const msg = `Canvas Layout successfully saved and linked to ${canvasLinkedView} for ${selectedEntity}!`;
      notifySuccess(msg);
    } catch (err: any) {
      const errMsg = err.message || 'Failed to save canvas layout';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    } finally {
      setSaving(false);
    }
  };

  // 5. Cancel Canvas Changes
  const handleCancelCanvas = () => {
    if (savedCanvasSnapshot) {
      setCanvasRows(JSON.parse(JSON.stringify(savedCanvasSnapshot)));
      setIsCanvasDirty(false);
      setStatusMessage('Canvas changes discarded. Restored saved blueprint.');
      setTimeout(() => setStatusMessage(null), 2500);
    }
  };

  // 6. Reset to Factory Defaults
  const handleResetLayout = async () => {
    const targetMode = activeLayoutMode === 'CANVAS_DESIGNER' ? canvasLinkedView : activeLayoutMode;
    if (!(await appConfirm({ title: 'Reset Layout', message: `Are you sure you want to reset the ${targetMode} layout for ${selectedEntity} to factory defaults?`, confirmLabel: 'Reset Layout' }))) {
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/v1/layouts/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          entityType: selectedEntity,
          layoutType: targetMode,
        }),
      });

      const json = await res.json();
      if (res.ok && json.data) {
        setLayout(json.data);
        setSavedSnapshot(JSON.parse(JSON.stringify(json.data)));
        setIsDirty(false);
        const genRows = generateDefaultCanvasRows(selectedEntity, json.data.fields || []);
        setCanvasRows(genRows);
        setSavedCanvasSnapshot(JSON.parse(JSON.stringify(genRows)));
        setIsCanvasDirty(false);
        setStatusMessage(`Layout reset to factory defaults.`);
        setTimeout(() => setStatusMessage(null), 3000);
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Grid Density Adjustment for Details & Quick View
  const handleSetDensity = (density: 'single' | 'two_columns' | 'custom') => {
    let updatedFields = [...layout.fields];

    if (density === 'single') {
      // 1 Field Per Row (Single Field)
      updatedFields = updatedFields.map((f) => ({
        ...f,
        colSpan: 2,
        customWidth: '1/1',
      }));
    } else if (density === 'two_columns') {
      // 2 Fields in One Row
      updatedFields = updatedFields.map((f) => ({
        ...f,
        colSpan: f.type === 'ITEMS_TABLE' || f.type === 'TEXTAREA' ? 2 : 1,
        customWidth: f.type === 'ITEMS_TABLE' || f.type === 'TEXTAREA' ? '1/1' : '1/2',
      }));
    }

    setLayout({
      ...layout,
      settings: {
        ...(layout.settings || {}),
        density,
      },
      fields: updatedFields,
    });
    setIsDirty(true);
  };

  // Field Reordering
  const moveField = (index: number, direction: 'UP' | 'DOWN') => {
    const updated = [...layout.fields];
    const targetIdx = direction === 'UP' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= updated.length) return;

    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;

    updated.forEach((f, idx) => {
      f.order = idx + 1;
    });

    setLayout({ ...layout, fields: updated });
    setIsDirty(true);
  };

  // Reorder field using Drag & Drop
  const reorderField = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const updated = [...layout.fields];
    const [moved] = updated.splice(fromIndex, 1);
    let target = toIndex;
    if (rowDropPosition === 'below' && fromIndex < toIndex) target = toIndex;
    else if (rowDropPosition === 'below' && fromIndex > toIndex) target = toIndex + 1;
    else if (rowDropPosition === 'above' && fromIndex < toIndex) target = toIndex - 1;
    if (target < 0) target = 0;
    if (target > updated.length) target = updated.length;

    updated.splice(target, 0, moved);
    updated.forEach((f, idx) => {
      f.order = idx + 1;
    });
    setLayout({ ...layout, fields: updated });
    setIsDirty(true);
  };

  // Handle reordering directly from DraggableFieldReorder component
  const handleCardsReorder = (newFields: ReorderableField[]) => {
    const updated = newFields.map((f, idx) => {
      const existing = layout.fields.find((field) => field.key === f.key);
      return {
        ...(existing || f),
        key: f.key,
        label: f.label,
        type: existing?.type || f.type || 'TEXT',
        required: f.required ?? existing?.required ?? false,
        visible: f.visible !== false,
        order: idx + 1,
      } as LayoutFieldItem;
    });
    setLayout({ ...layout, fields: updated });
    setIsDirty(true);
  };

  // Field Property Updates
  const updateFieldProperty = (key: string, prop: keyof LayoutFieldItem, value: any) => {
    const updated = layout.fields.map((f) => {
      if (f.key === key) {
        return { ...f, [prop]: value };
      }
      return f;
    });
    setLayout({ ...layout, fields: updated });
    setIsDirty(true);
  };

  // Add Custom Field to Form
  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldKey || !newFieldLabel) return;

    const cleanKey = newFieldKey.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const existing = layout.fields.find((f) => f.key === cleanKey);
    if (existing) {
      void appAlert({ title: 'Duplicate Field Key', message: `A field with key "${cleanKey}" already exists in this layout.`, variant: 'warning' });
      return;
    }

    const newField: LayoutFieldItem = {
      key: cleanKey,
      label: newFieldLabel.trim(),
      type: newFieldType,
      required: newFieldRequired,
      visible: true,
      section: newFieldSection,
      colSpan: newFieldColSpan,
      customWidth: newFieldCustomWidth,
      order: layout.fields.length + 1,
    };

    setLayout({
      ...layout,
      fields: [...layout.fields, newField],
    });
    setIsDirty(true);

    setAddFieldModalOpen(false);
    setNewFieldKey('');
    setNewFieldLabel('');
    setStatusMessage(`Field "${newField.label}" added to ${activeLayoutMode} layout.`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Remove Field from this layout
  const handleRemoveField = (key: string) => {
    const updated = layout.fields.filter((f) => f.key !== key);
    updated.forEach((f, idx) => {
      f.order = idx + 1;
    });
    setLayout({ ...layout, fields: updated });
    setIsDirty(true);
  };

  // -------------------------------------------------------------
  // CANVAS DESIGNER ACTIONS
  // -------------------------------------------------------------
  const handleAddCanvasRow = (layoutType: '1-col' | '2-col' | '3-col' | 'asymmetric') => {
    const count = canvasRows.length + 1;
    const newRow: CanvasRow = {
      id: `row_${Date.now()}`,
      title: `Section ${count}: Content Block`,
      layout: layoutType,
      slots:
        layoutType === '1-col'
          ? [{ id: `slot_${Date.now()}_1`, widget: 'KEY_VALUE', colSpan: 1 }]
          : layoutType === '2-col'
          ? [
              { id: `slot_${Date.now()}_1`, widget: 'KEY_VALUE', colSpan: 1 },
              { id: `slot_${Date.now()}_2`, widget: 'KEY_VALUE', colSpan: 1 },
            ]
          : layoutType === '3-col'
          ? [
              { id: `slot_${Date.now()}_1`, widget: 'KEY_VALUE', colSpan: 1 },
              { id: `slot_${Date.now()}_2`, widget: 'KEY_VALUE', colSpan: 1 },
              { id: `slot_${Date.now()}_3`, widget: 'KEY_VALUE', colSpan: 1 },
            ]
          : [
              { id: `slot_${Date.now()}_1`, widget: 'CARD_PANEL', colSpan: 2 },
              { id: `slot_${Date.now()}_2`, widget: 'STAT_CARD', colSpan: 1 },
            ],
    };

    setCanvasRows([...canvasRows, newRow]);
    setIsCanvasDirty(true);
  };

  const handleRemoveCanvasRow = (rowId: string) => {
    setCanvasRows(canvasRows.filter((r) => r.id !== rowId));
    setIsCanvasDirty(true);
  };

  const handleMoveCanvasRow = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIdx = direction === 'UP' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= canvasRows.length) return;
    const updated = [...canvasRows];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    setCanvasRows(updated);
    setIsCanvasDirty(true);
  };

  const handleAssignFieldToSlot = (rowIdx: number, slotIdx: number, fieldKey: string) => {
    const availableDict = MODULE_FIELD_DICTIONARY[selectedEntity] || [];
    const meta = availableDict.find((m) => m.key === fieldKey);

    const updated = [...canvasRows];
    const targetSlot = updated[rowIdx].slots[slotIdx];
    targetSlot.fieldKey = fieldKey;
    targetSlot.labelOverride = meta?.label || fieldKey;

    if (meta?.type === 'ITEMS_TABLE') targetSlot.widget = 'ITEMS_TABLE';
    else if (meta?.type === 'BADGE') targetSlot.widget = 'BADGE';
    else if (meta?.type === 'NUMBER' && meta.key.includes('total')) targetSlot.widget = 'STAT_CARD';
    else if (meta?.type === 'TEXTAREA') targetSlot.widget = 'TEXTAREA_BLOCK';
    else targetSlot.widget = 'KEY_VALUE';

    setCanvasRows(updated);
    setIsCanvasDirty(true);
  };

  const handleRemoveFieldFromSlot = (rowIdx: number, slotIdx: number) => {
    const updated = [...canvasRows];
    updated[rowIdx].slots[slotIdx].fieldKey = undefined;
    updated[rowIdx].slots[slotIdx].labelOverride = undefined;
    setCanvasRows(updated);
    setIsCanvasDirty(true);
  };

  const handleAddDynamicField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dynamicKey || !dynamicLabel) return;

    const cleanKey = dynamicKey.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const newMapping: DynamicFieldMapping = {
      key: cleanKey,
      label: dynamicLabel.trim(),
      type: dynamicType,
      source: dynamicSource,
      sampleValue: dynamicSample || 'Sample Value',
    };

    if (!MODULE_FIELD_DICTIONARY[selectedEntity]) {
      MODULE_FIELD_DICTIONARY[selectedEntity] = [];
    }
    MODULE_FIELD_DICTIONARY[selectedEntity].push(newMapping);

    setNewDynamicFieldModalOpen(false);
    setDynamicKey('');
    setDynamicLabel('');
    setDynamicSample('');
    setStatusMessage(`Dynamic field "${newMapping.label}" mapped to ${selectedEntity}.`);
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Get currently placed field keys on canvas
  const placedFieldKeys = new Set<string>();
  canvasRows.forEach((r) => {
    r.slots.forEach((s) => {
      if (s.fieldKey) placedFieldKeys.add(s.fieldKey);
    });
  });

  const availableModuleFields = (MODULE_FIELD_DICTIONARY[selectedEntity] || []).filter(
    (f) =>
      !paletteSearch ||
      f.label.toLowerCase().includes(paletteSearch.toLowerCase()) ||
      f.key.toLowerCase().includes(paletteSearch.toLowerCase())
  );

  const selectedModuleMeta = MODULE_OPTIONS.find((m) => m.id === selectedEntity) || MODULE_OPTIONS[0];

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* 1. TOP HEADER & MODULE SELECTOR DROPDOWN */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/10 text-primary">
                <LayoutDashboard className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  Page &amp; Form Layout Customization Studio
                </h3>
                <p className="text-xs text-muted-foreground">
                  Module-specific layout tailoring with granular grid density (single field / 2 fields / custom) and visual Canvas Designer.
                </p>
              </div>
            </div>
          </div>

          {/* Module Selector Dropdown */}
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
                Active Module
              </label>
              <div className="relative">
                <select
                  value={selectedEntity}
                  onChange={(e) => setSelectedEntity(e.target.value)}
                  className="h-10 pl-3 pr-9 py-1.5 text-xs font-semibold rounded-lg border border-border bg-background text-foreground shadow-xs focus:ring-2 focus:ring-primary focus:outline-none cursor-pointer min-w-[240px]"
                >
                  {MODULE_OPTIONS.map((mod) => (
                    <option key={mod.id} value={mod.id}>
                      {mod.label} ({mod.id})
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-muted-foreground">
                  <ChevronDown className="h-4 w-4" />
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetLayout}
              disabled={loading || saving}
              className="gap-1.5 text-xs h-10 mt-4 shrink-0"
              title="Reset layout for this module to factory defaults"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </Button>
          </div>
        </div>

        {/* Selected Module Summary Pill Bar */}
        <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge tone="outline" className="font-semibold text-primary bg-primary/5 px-2.5 py-1">
              Active Module: {selectedModuleMeta.label}
            </Badge>
            <span className="text-muted-foreground text-[11px]">{selectedModuleMeta.desc}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground font-mono">
              Available Schema: {MODULE_FIELD_DICTIONARY[selectedEntity]?.length || 0} fields
            </span>
          </div>
        </div>
      </div>

      {/* Notifications */}
      {statusMessage && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 rounded-xl text-xs text-emerald-900 dark:text-emerald-100 flex items-center justify-between shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button onClick={() => setStatusMessage(null)} className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200">
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 rounded-xl text-xs text-rose-900 dark:text-rose-100 flex items-center justify-between shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span className="font-medium">{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200">
            Dismiss
          </button>
        </div>
      )}

      {/* 2. MODE NAVIGATION TABS (CREATE, QUICK CREATE, QUICK VIEW, DETAILED VIEW, CANVAS DESIGNER) */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-5">
        <Tabs value={activeLayoutMode} onValueChange={(v: any) => setActiveLayoutMode(v)}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                Layout Customization View
              </span>
              <TabsList variant="segmented" className="flex-wrap">
                <TabsTrigger value="CREATE" className="gap-1.5 text-xs font-semibold">
                  <FileText className="h-3.5 w-3.5" />
                  <span>1. Create Page</span>
                </TabsTrigger>
                <TabsTrigger value="QUICK_CREATE" className="gap-1.5 text-xs font-semibold">
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  <span>2. Quick Create</span>
                </TabsTrigger>
                <TabsTrigger value="QUICK_VIEW" className="gap-1.5 text-xs font-semibold">
                  <Eye className="h-3.5 w-3.5 text-blue-500" />
                  <span>3. Quick View</span>
                </TabsTrigger>
                <TabsTrigger value="DETAILED_VIEW" className="gap-1.5 text-xs font-semibold">
                  <LayoutTemplate className="h-3.5 w-3.5 text-purple-500" />
                  <span>4. Detailed View</span>
                </TabsTrigger>
                <TabsTrigger value="LIST_VIEW" className="gap-1.5 text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <LayoutList className="h-3.5 w-3.5" />
                  <span>5. List View &amp; Columns</span>
                </TabsTrigger>
                <TabsTrigger value="CANVAS_DESIGNER" className="gap-1.5 text-xs font-semibold bg-primary/10 text-primary">
                  <Palette className="h-3.5 w-3.5" />
                  <span>6. Visual Canvas Designer</span>
                </TabsTrigger>
                <TabsTrigger value="DOCUMENT_SETTINGS" className="gap-1.5 text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                  <Sliders className="h-3.5 w-3.5" />
                  <span>7. Document &amp; Print Layout</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* INDIVIDUAL VIEW SAVE & CANCEL ACTIONS */}
            <div className="flex items-center gap-2 shrink-0">
              {activeLayoutMode === 'DOCUMENT_SETTINGS' ? null : activeLayoutMode !== 'CANVAS_DESIGNER' ? (
                <>
                  {isDirty && (
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1 mr-1">
                      <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                      Unsaved edits
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="save"
                    size="sm"
                    onClick={handleSaveCurrentView}
                    disabled={loading || saving || !isDirty}
                    className="gap-1.5 text-xs h-9 shadow-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? 'Saving...' : `Save ${activeLayoutMode} Layout`}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="cancel"
                    size="sm"
                    onClick={handleCancelCurrentView}
                    disabled={loading || saving || !isDirty}
                    className="gap-1.5 text-xs h-9"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel Changes</span>
                  </Button>
                </>
              ) : (
                <>
                  {isCanvasDirty && (
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1 mr-1">
                      <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                      Unsaved canvas
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="save"
                    size="sm"
                    onClick={handleSaveCanvas}
                    disabled={loading || saving || !isCanvasDirty}
                    className="gap-1.5 text-xs h-9 shadow-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? 'Saving...' : 'Save Canvas Layout'}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="cancel"
                    size="sm"
                    onClick={handleCancelCanvas}
                    disabled={loading || saving || !isCanvasDirty}
                    className="gap-1.5 text-xs h-9"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel Canvas</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* TAB CONTENT: 6. DOCUMENT & PRINT LAYOUT SETTINGS */}
          {/* ========================================================================= */}
          {activeLayoutMode === 'DOCUMENT_SETTINGS' && (
            <div className="pt-2 animate-in fade-in duration-150">
              <DocumentLayoutSettingsContent
                isEmbedded={true}
                selectedModule={selectedEntity}
                onModuleChange={setSelectedEntity}
                token={token}
                companyId={companyId}
                companyName={activeCompany?.name}
                onOpenDrawer={() => setIsDocumentDrawerOpen(true)}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB CONTENT: 1-4 STANDARD FORM VIEWS (WITH GRID DENSITY CONTROLS) */}
          {/* ========================================================================= */}
          {activeLayoutMode !== 'CANVAS_DESIGNER' && activeLayoutMode !== 'DOCUMENT_SETTINGS' && (
            <div className="space-y-5 pt-2">
              {/* Density / Spacing Bar (Specific user request for Quick View & Details Page) */}
              <div className="p-3.5 bg-muted/40 rounded-xl border border-border flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-primary" />
                    <span className="text-xs font-bold text-foreground">
                      Grid &amp; Row Customization for {activeLayoutMode}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Format fields as single field per row (stacked), 2 fields in one row, or custom configuration.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 bg-background p-1 rounded-lg border border-border">
                  <button
                    type="button"
                    onClick={() => handleSetDensity('single')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      layout.settings?.density === 'single'
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                    title="1 Field per row (Single Field full width)"
                  >
                    <Grid className="h-3.5 w-3.5" />
                    <span>Single Field (1/Row)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetDensity('two_columns')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      layout.settings?.density === 'two_columns'
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                    title="2 Fields in one row (50% / 50% split)"
                  >
                    <Columns className="h-3.5 w-3.5" />
                    <span>2 Fields / Row</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetDensity('custom')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      layout.settings?.density === 'custom'
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                    title="Custom configuration per field (1/1, 1/2, 1/3, 1/4)"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Custom Grid</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center p-0.5 bg-muted rounded-lg border border-border">
                    <button
                      type="button"
                      onClick={() => setFieldReorderView('dnd')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        fieldReorderView === 'dnd'
                          ? 'bg-card text-primary shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      title="Drag and Drop Component for fast visual field reordering"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                      <span>Drag &amp; Drop Component</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFieldReorderView('table')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        fieldReorderView === 'table'
                          ? 'bg-card text-primary shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                      title="Full properties table with width, type, and inline editing"
                    >
                      <Columns className="h-3.5 w-3.5" />
                      <span>Properties Table</span>
                    </button>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAddFieldModalOpen(true)}
                    className="gap-1.5 text-xs h-8 shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5 text-primary" />
                    <span>Add Field</span>
                  </Button>
                </div>
              </div>

              {/* View 1: Reusable Drag and Drop Field Component */}
              {fieldReorderView === 'dnd' ? (
                <div className="p-4 rounded-xl border border-border bg-card shadow-2xs">
                  <DraggableFieldReorder
                    title={`${layout.name || selectedEntity} Fields Sequence`}
                    subtitle="Drag and drop fields to set their exact order in this layout. Toggle checkboxes to hide or show fields."
                    fields={layout.fields}
                    onReorder={handleCardsReorder}
                    onToggleVisibility={(k, v) => updateFieldProperty(k, 'visible', v)}
                    showVisibilityToggle={true}
                    showSearch={true}
                    allowMoveButtons={true}
                    onReset={() => {
                      fetchLayout(selectedEntity, activeLayoutMode);
                    }}
                  />
                </div>
              ) : (
                /* View 2: Fields Configuration Table with Drag-and-Drop Rows */
                <div className="border border-border rounded-xl overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                        <tr>
                          <th className="py-2.5 px-3 w-20 text-center">Order</th>
                          <th className="py-2.5 px-4">Field Label &amp; Name</th>
                          <th className="py-2.5 px-3">Field Key</th>
                          <th className="py-2.5 px-3">Type</th>
                          <th className="py-2.5 px-3">Section</th>
                          <th className="py-2.5 px-3 text-center">Field Width</th>
                          <th className="py-2.5 px-3 text-center">Visible</th>
                          <th className="py-2.5 px-3 text-center">Required</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {layout.fields.map((field, idx) => {
                          const isDragging = draggedRowIndex === idx;
                          const isOver = dragOverRowIndex === idx;

                          return (
                            <tr
                              key={field.key}
                              draggable
                              onDragStart={(e) => {
                                setDraggedRowIndex(idx);
                                e.dataTransfer.setData('text/plain', String(idx));
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                const rect = e.currentTarget.getBoundingClientRect();
                                const isAbove = e.clientY < rect.top + rect.height / 2;
                                setDragOverRowIndex(idx);
                                setRowDropPosition(isAbove ? 'above' : 'below');
                              }}
                              onDragLeave={() => {
                                setDragOverRowIndex(null);
                                setRowDropPosition(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (draggedRowIndex !== null && draggedRowIndex !== idx) {
                                  reorderField(draggedRowIndex, idx);
                                }
                                setDraggedRowIndex(null);
                                setDragOverRowIndex(null);
                                setRowDropPosition(null);
                              }}
                              onDragEnd={() => {
                                setDraggedRowIndex(null);
                                setDragOverRowIndex(null);
                                setRowDropPosition(null);
                              }}
                              className={`transition-colors select-none ${
                                isDragging
                                  ? 'opacity-40 ring-2 ring-primary/40 bg-primary/5 cursor-grabbing'
                                  : 'hover:bg-muted/20'
                              } ${
                                isOver && rowDropPosition === 'above' ? 'border-t-2 border-t-primary' : ''
                              } ${
                                isOver && rowDropPosition === 'below' ? 'border-b-2 border-b-primary' : ''
                              }`}
                            >
                          {/* Order & Reorder Controls */}
                          <td className="py-2 px-3 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <div
                                className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-primary transition-colors p-0.5 rounded"
                                title="Drag & Drop row to reorder"
                              >
                                <GripVertical className="h-4 w-4" />
                              </div>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveField(idx, 'UP')}
                                className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30 cursor-pointer"
                                title="Move Up"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <span className="font-mono font-semibold text-muted-foreground text-[11px] w-4">
                                {idx + 1}
                              </span>
                              <button
                                type="button"
                                disabled={idx === layout.fields.length - 1}
                                onClick={() => moveField(idx, 'DOWN')}
                                className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30 cursor-pointer"
                                title="Move Down"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>

                          {/* Label Editable Input */}
                          <td className="py-2 px-4">
                            <input
                              type="text"
                              value={field.label}
                              onChange={(e) => updateFieldProperty(field.key, 'label', e.target.value)}
                              className="font-semibold text-foreground bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:bg-background rounded px-1.5 py-0.5 text-xs w-full focus:outline-none"
                            />
                          </td>

                          {/* Field Key */}
                          <td className="py-2 px-3 font-mono text-[11px] text-muted-foreground">
                            {field.key}
                          </td>

                          {/* Field Type */}
                          <td className="py-2 px-3">
                            <Badge tone="outline" className="text-[10px] font-mono">
                              {field.type}
                            </Badge>
                          </td>

                          {/* Section */}
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={field.section ?? 'general'}
                              placeholder="general"
                              onChange={(e) => updateFieldProperty(field.key, 'section', e.target.value)}
                              className="text-[11px] text-muted-foreground bg-transparent border-b border-transparent hover:border-border focus:border-primary rounded px-1.5 py-0.5 w-24 focus:outline-none"
                            />
                          </td>

                          {/* Column Width / Density Controls */}
                          <td className="py-2 px-3 text-center">
                            <select
                              value={field.customWidth || (field.colSpan === 2 ? '1/1' : '1/2')}
                              onChange={(e) => {
                                const val = e.target.value as any;
                                updateFieldProperty(field.key, 'customWidth', val);
                                updateFieldProperty(field.key, 'colSpan', val === '1/1' ? 2 : 1);
                              }}
                              className="bg-transparent border border-border text-[11px] rounded px-2 py-0.5 focus:outline-none"
                            >
                              <option value="1/1" className="bg-card text-foreground">1 Field / Row (100%)</option>
                              <option value="1/2" className="bg-card text-foreground">2 Fields / Row (50%)</option>
                              <option value="1/3" className="bg-card text-foreground">3 Fields / Row (33%)</option>
                              <option value="1/4" className="bg-card text-foreground">4 Fields / Row (25%)</option>
                            </select>
                          </td>

                          {/* Visibility Toggle */}
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={field.visible !== false}
                              onChange={(e) => updateFieldProperty(field.key, 'visible', e.target.checked)}
                              className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                            />
                          </td>

                          {/* Required Toggle */}
                          <td className="py-2 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={field.required === true}
                              onChange={(e) => updateFieldProperty(field.key, 'required', e.target.checked)}
                              className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                            />
                          </td>

                          {/* Actions */}
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveField(field.key)}
                              className="p-1 hover:bg-rose-50 text-rose-500 rounded transition-colors cursor-pointer"
                              title="Remove Field"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

              {/* LIVE SIMULATOR FOR CURRENT VIEW */}
              <div className="rounded-xl border border-border bg-muted/20 p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-primary" />
                    <h4 className="font-bold text-xs text-foreground uppercase tracking-wider">
                      Live Interactive Simulator ({activeLayoutMode} — Density: {layout.settings?.density || 'two_columns'})
                    </h4>
                  </div>
                  <Badge tone="outline" className="text-[10px] font-mono">
                    {selectedEntity} Form Preview
                  </Badge>
                </div>

                <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-border pb-2.5">
                    <div>
                      <span className="text-[11px] font-bold text-primary uppercase">{selectedEntity}</span>
                      <h5 className="font-bold text-sm text-foreground">{layout.name}</h5>
                    </div>
                    <Badge tone="outline" className="text-[10px]">
                      {activeLayoutMode} Live Preview
                    </Badge>
                  </div>

                  {/* Dynamic Grid Layout rendering Single, 2-Col or Custom widths */}
                  <div
                    className={
                      layout.settings?.density === 'single'
                        ? 'grid grid-cols-1 gap-3.5'
                        : layout.settings?.density === 'two_columns'
                        ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5'
                        : 'grid grid-cols-1 md:grid-cols-12 gap-3.5'
                    }
                  >
                    {layout.fields
                      .filter((f) => f.visible !== false)
                      .map((field) => {
                        let spanClass = '';
                        if (layout.settings?.density === 'custom') {
                          if (field.customWidth === '1/1') spanClass = 'md:col-span-12';
                          else if (field.customWidth === '1/2') spanClass = 'md:col-span-6';
                          else if (field.customWidth === '1/3') spanClass = 'md:col-span-4';
                          else if (field.customWidth === '1/4') spanClass = 'md:col-span-3';
                          else spanClass = field.colSpan === 2 ? 'md:col-span-12' : 'md:col-span-6';
                        } else if (layout.settings?.density === 'two_columns' && field.colSpan === 2) {
                          spanClass = 'md:col-span-2';
                        }

                        return (
                          <div key={field.key} className={`space-y-1.5 ${spanClass}`}>
                            <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                              <span>
                                {field.label} {field.required && <span className="text-rose-500">*</span>}
                              </span>
                              <span className="text-[10px] font-mono text-muted-foreground">{field.type}</span>
                            </label>

                            {field.type === 'ITEMS_TABLE' ? (
                              <div className="p-3 bg-muted/30 border border-border rounded-lg text-center text-xs text-muted-foreground">
                                Line Items breakdown table with rates, discounts, taxes &amp; amounts
                              </div>
                            ) : field.type === 'TEXTAREA' ? (
                              <textarea
                                rows={2}
                                readOnly
                                placeholder={`Enter ${field.label.toLowerCase()}...`}
                                className="w-full text-xs border border-border rounded-lg p-2 bg-background text-foreground"
                              />
                            ) : field.type === 'SELECT' ? (
                              <select className="w-full text-xs border border-border rounded-lg p-2 bg-background text-foreground">
                                <option>Select {field.label}...</option>
                              </select>
                            ) : field.type === 'BADGE' ? (
                              <div className="pt-1">
                                <Badge tone="outline" className="text-xs px-2.5 py-1">
                                  Sample Status Badge
                                </Badge>
                              </div>
                            ) : (
                              <Input
                                type={field.type === 'NUMBER' ? 'number' : field.type === 'DATE' ? 'date' : 'text'}
                                readOnly
                                placeholder={`Sample ${field.label.toLowerCase()}`}
                                className="text-xs h-9"
                              />
                            )}
                          </div>
                        );
                      })}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                    <Button type="button" variant="save" size="sm" disabled={true} className="text-xs h-8">
                      Submit {selectedEntity}
                    </Button>
                    <Button type="button" variant="cancel" size="sm" className="text-xs h-8">
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB CONTENT: 5. VISUAL CANVAS VIEW DESIGNER WITH DYNAMIC FIELD MAPPING */}
          {/* ========================================================================= */}
          {activeLayoutMode === 'CANVAS_DESIGNER' && (
            <div className="space-y-5 pt-2">
              {/* Top Canvas Bar: Link to View & Presets */}
              <div className="p-4 bg-muted/40 rounded-xl border border-border space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-lg bg-primary/10 text-primary">
                      <Palette className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground flex items-center gap-2">
                        Visual Canvas Layout Designer
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Design a tailored multi-column canvas view and link it directly to Detailed View or Quick View.
                      </p>
                    </div>
                  </div>

                  {/* Linking Canvas to Views */}
                  <div className="flex items-center gap-2 bg-background p-1.5 rounded-lg border border-border">
                    <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 pl-1">
                      <Link2 className="h-3.5 w-3.5 text-primary" />
                      Link Canvas to:
                    </span>
                    <select
                      value={canvasLinkedView}
                      onChange={(e) => {
                        setCanvasLinkedView(e.target.value);
                        setIsCanvasDirty(true);
                      }}
                      className="text-xs font-semibold bg-muted/50 border border-border rounded-md px-2 py-1 text-foreground focus:outline-none"
                    >
                      <option value="DETAILED_VIEW">Detailed View Page</option>
                      <option value="QUICK_VIEW">Quick View Glance Card</option>
                      <option value="CREATE">Create Page</option>
                      <option value="QUICK_CREATE">Quick Create Drawer</option>
                      <option value="NONE">Draft Canvas (Unlinked)</option>
                    </select>
                  </div>
                </div>

                {/* Canvas Row Generator Controls */}
                <div className="flex items-center justify-between border-t border-border pt-2.5 flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-semibold text-muted-foreground">Add Row Structure:</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleAddCanvasRow('1-col')}
                      className="text-xs h-7 gap-1"
                    >
                      <Grid className="h-3 w-3" />
                      <span>+ 1-Col Row</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleAddCanvasRow('2-col')}
                      className="text-xs h-7 gap-1"
                    >
                      <Columns className="h-3 w-3" />
                      <span>+ 2-Col (50/50)</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleAddCanvasRow('3-col')}
                      className="text-xs h-7 gap-1"
                    >
                      <Split className="h-3 w-3" />
                      <span>+ 3-Col (33%)</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleAddCanvasRow('asymmetric')}
                      className="text-xs h-7 gap-1"
                    >
                      <LayoutTemplate className="h-3 w-3" />
                      <span>+ Asymmetric (67/33)</span>
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCanvasPreviewMode(!canvasPreviewMode)}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border transition-all ${
                        canvasPreviewMode
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background text-foreground border-border hover:bg-muted'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{canvasPreviewMode ? 'Back to Blueprint' : 'Interactive Preview'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* CANVAS WORKSPACE: PALETTE (LEFT) + CANVAS BUILDER (RIGHT) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* LEFT PALETTE: Available Dynamic Schema Fields */}
                <div className="lg:col-span-4 rounded-xl border border-border bg-card p-4 space-y-3 h-fit">
                  <div className="flex items-center justify-between border-b border-border pb-2.5">
                    <div>
                      <h5 className="font-bold text-xs text-foreground flex items-center gap-1.5">
                        <Database className="h-3.5 w-3.5 text-primary" />
                        Dynamic Field Palette ({selectedEntity})
                      </h5>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        Schema fields &amp; dynamic mappings to drop on canvas
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setNewDynamicFieldModalOpen(true)}
                      className="text-[11px] h-7 px-2 gap-1 text-primary"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Map Field</span>
                    </Button>
                  </div>

                  {/* Search filter in palette */}
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                    <Input
                      placeholder="Search fields..."
                      value={paletteSearch}
                      onChange={(e) => setPaletteSearch(e.target.value)}
                      className="text-xs h-8 pl-8"
                    />
                  </div>

                  {/* Field Chips */}
                  <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
                    {availableModuleFields.map((field) => {
                      const isPlaced = placedFieldKeys.has(field.key);
                      return (
                        <div
                          key={field.key}
                          className={`p-2.5 rounded-lg border text-xs transition-all ${
                            isPlaced
                              ? 'border-emerald-500/30 bg-emerald-500/5'
                              : 'border-border bg-muted/20 hover:border-primary/50'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">{field.label}</span>
                            <div className="flex items-center gap-1">
                              <Badge tone="outline" className="text-[9px] font-mono uppercase">
                                {field.type}
                              </Badge>
                              {isPlaced && (
                                <Badge tone="outline" className="text-[9px] text-emerald-600 border-emerald-500">
                                  On Canvas
                                </Badge>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-1">
                            <span className="font-mono">{field.key}</span>
                            <span>{field.source}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* RIGHT CANVAS: VISUAL ROW / SLOT DESIGNER */}
                <div className="lg:col-span-8 space-y-4">
                  {!canvasPreviewMode ? (
                    // BLUEPRINT BUILDER MODE
                    <div className="space-y-4">
                      {canvasRows.map((row, rIdx) => (
                        <div
                          key={row.id}
                          className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-3 animate-in fade-in duration-150"
                        >
                          {/* Row Header & Controls */}
                          <div className="flex items-center justify-between border-b border-border pb-2.5">
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={row.title}
                                onChange={(e) => {
                                  const updated = [...canvasRows];
                                  updated[rIdx].title = e.target.value;
                                  setCanvasRows(updated);
                                  setIsCanvasDirty(true);
                                }}
                                className="font-bold text-xs text-foreground bg-transparent border-b border-transparent hover:border-border focus:border-primary rounded px-1.5 py-0.5 focus:outline-none"
                              />
                              <Badge tone="outline" className="text-[10px] font-mono uppercase">
                                {row.layout}
                              </Badge>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={rIdx === 0}
                                onClick={() => handleMoveCanvasRow(rIdx, 'UP')}
                                className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30 cursor-pointer"
                                title="Move Row Up"
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={rIdx === canvasRows.length - 1}
                                onClick={() => handleMoveCanvasRow(rIdx, 'DOWN')}
                                className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30 cursor-pointer"
                                title="Move Row Down"
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveCanvasRow(row.id)}
                                className="p-1 hover:bg-rose-50 text-rose-500 rounded cursor-pointer"
                                title="Delete Row"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Row Slots Grid */}
                          <div
                            className={
                              row.layout === '1-col'
                                ? 'grid grid-cols-1 gap-3'
                                : row.layout === '2-col'
                                ? 'grid grid-cols-1 md:grid-cols-2 gap-3'
                                : row.layout === '3-col'
                                ? 'grid grid-cols-1 md:grid-cols-3 gap-3'
                                : 'grid grid-cols-1 md:grid-cols-3 gap-3'
                            }
                          >
                            {row.slots.map((slot, sIdx) => {
                              const slotSpan =
                                row.layout === 'asymmetric' && sIdx === 0 ? 'md:col-span-2' : 'col-span-1';

                              return (
                                <div
                                  key={slot.id}
                                  className={`border-2 rounded-xl p-3.5 transition-all ${
                                    slot.fieldKey
                                      ? 'border-border bg-muted/15'
                                      : 'border-dashed border-border/80 bg-muted/5 flex flex-col items-center justify-center min-h-[90px]'
                                  } ${slotSpan}`}
                                >
                                  {slot.fieldKey ? (
                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between">
                                        <div className="space-y-0.5">
                                          <span className="font-bold text-xs text-foreground block">
                                            {slot.labelOverride || slot.fieldKey}
                                          </span>
                                          <span className="text-[10px] font-mono text-muted-foreground">
                                            mapped: {slot.fieldKey}
                                          </span>
                                        </div>

                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => setInspectSlot({ rowIdx: rIdx, slotIdx: sIdx, slot })}
                                            className="p-1 hover:bg-muted rounded text-muted-foreground"
                                            title="Configure Slot Inspector"
                                          >
                                            <Settings2 className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveFieldFromSlot(rIdx, sIdx)}
                                            className="p-1 hover:bg-rose-50 text-rose-500 rounded"
                                            title="Unassign Field"
                                          >
                                            <X className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>

                                      {/* Widget Style Selector */}
                                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-border/60">
                                        <span className="text-muted-foreground text-[10px]">Display Widget:</span>
                                        <select
                                          value={slot.widget}
                                          onChange={(e) => {
                                            const updated = [...canvasRows];
                                            updated[rIdx].slots[sIdx].widget = e.target.value as any;
                                            setCanvasRows(updated);
                                            setIsCanvasDirty(true);
                                          }}
                                          className="text-[10px] font-semibold bg-background border border-border rounded px-1.5 py-0.5 text-foreground"
                                        >
                                          <option value="KEY_VALUE">Key-Value Pair</option>
                                          <option value="STAT_CARD">Stat Box</option>
                                          <option value="BADGE">Colored Badge</option>
                                          <option value="FORM_INPUT">Input Field</option>
                                          <option value="CARD_PANEL">Card Panel</option>
                                          <option value="ITEMS_TABLE">Line Items Table</option>
                                          <option value="TEXTAREA_BLOCK">Multi-line Text</option>
                                        </select>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="text-center space-y-1">
                                      <span className="text-xs font-semibold text-muted-foreground">
                                        Empty Canvas Slot
                                      </span>
                                      <div>
                                        <select
                                          onChange={(e) => {
                                            if (e.target.value) {
                                              handleAssignFieldToSlot(rIdx, sIdx, e.target.value);
                                            }
                                          }}
                                          className="text-[11px] bg-background border border-border rounded-lg px-2 py-1 text-primary font-medium cursor-pointer"
                                        >
                                          <option value="">+ Assign Module Field...</option>
                                          {availableModuleFields.map((f) => (
                                            <option key={f.key} value={f.key}>
                                              {f.label} ({f.key})
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    // LIVE REALISTIC CANVAS PREVIEW
                    <div className="bg-card border border-border rounded-xl p-6 shadow-xs space-y-6 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between border-b border-border pb-3">
                        <div className="space-y-0.5">
                          <span className="text-[10px] font-bold text-primary uppercase tracking-wider">
                            Simulated Live Render • {selectedEntity}
                          </span>
                          <h4 className="text-base font-bold text-foreground">
                            Custom Canvas View (Linked: {canvasLinkedView})
                          </h4>
                        </div>
                        <Badge tone="outline" className="text-xs">
                          Live Sample State
                        </Badge>
                      </div>

                      <div className="space-y-5">
                        {canvasRows.map((row) => (
                          <div key={row.id} className="space-y-2.5">
                            <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                              {row.title}
                            </h5>

                            <div
                              className={
                                row.layout === '1-col'
                                  ? 'grid grid-cols-1 gap-3.5'
                                  : row.layout === '2-col'
                                  ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5'
                                  : row.layout === '3-col'
                                  ? 'grid grid-cols-1 md:grid-cols-3 gap-3.5'
                                  : 'grid grid-cols-1 md:grid-cols-3 gap-3.5'
                              }
                            >
                              {row.slots.map((slot, sIdx) => {
                                const meta = MODULE_FIELD_DICTIONARY[selectedEntity]?.find(
                                  (m) => m.key === slot.fieldKey
                                );
                                const slotSpan =
                                  row.layout === 'asymmetric' && sIdx === 0 ? 'md:col-span-2' : 'col-span-1';

                                return (
                                  <div
                                    key={slot.id}
                                    className={`p-3.5 rounded-xl border border-border bg-card shadow-2xs ${slotSpan}`}
                                  >
                                    <span className="text-[11px] font-semibold text-muted-foreground block mb-1">
                                      {slot.labelOverride || meta?.label || slot.fieldKey || 'Empty Slot'}
                                    </span>

                                    {slot.widget === 'STAT_CARD' ? (
                                      <div className="space-y-1">
                                        <div className="text-lg font-bold text-primary">
                                          {meta?.sampleValue || '₹48,092.80'}
                                        </div>
                                        <span className="text-[10px] text-muted-foreground">Reconciled Metric</span>
                                      </div>
                                    ) : slot.widget === 'BADGE' ? (
                                      <div className="pt-0.5">
                                        <Badge tone="outline" className="text-xs font-semibold px-2 py-0.5">
                                          {meta?.sampleValue || 'ACTIVE / ISSUED'}
                                        </Badge>
                                      </div>
                                    ) : slot.widget === 'ITEMS_TABLE' ? (
                                      <div className="p-3 bg-muted/30 border border-border rounded-lg text-xs text-muted-foreground text-center">
                                        Itemized charges, units, tax allocations &amp; totals
                                      </div>
                                    ) : slot.widget === 'TEXTAREA_BLOCK' ? (
                                      <p className="text-xs text-foreground bg-muted/20 p-2 rounded border border-border">
                                        {meta?.sampleValue || 'Sample multi-line note content rendered here.'}
                                      </p>
                                    ) : slot.widget === 'FORM_INPUT' ? (
                                      <Input
                                        readOnly
                                        value={meta?.sampleValue || 'Sample input'}
                                        className="text-xs h-8"
                                      />
                                    ) : (
                                      <div className="text-xs font-semibold text-foreground">
                                        {meta?.sampleValue || '—'}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                        <Button
                          type="button"
                          variant="cancel"
                          size="sm"
                          onClick={() => setCanvasPreviewMode(false)}
                          className="text-xs h-8"
                        >
                          Close Preview
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </Tabs>
      </div>

      {/* 3. MODAL: ADD CUSTOM FIELD (STANDARD FORM) */}
      {addFieldModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Plus className="h-5 w-5 text-primary" />
                <h3 className="font-bold text-base text-foreground">Add Field to {activeLayoutMode}</h3>
              </div>
              <button
                type="button"
                onClick={() => setAddFieldModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomField} className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">Field Label *</label>
                <Input
                  required
                  placeholder="e.g. Sales Rep, Delivery Reference, Po Number"
                  value={newFieldLabel}
                  onChange={(e) => {
                    setNewFieldLabel(e.target.value);
                    if (!newFieldKey) {
                      setNewFieldKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
                    }
                  }}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">API Identifier / Key *</label>
                <Input
                  required
                  placeholder="e.g. sales_rep, po_number"
                  value={newFieldKey}
                  onChange={(e) => setNewFieldKey(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Field Type</label>
                  <select
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value)}
                    className="w-full border border-border rounded-lg p-2 text-xs bg-background text-foreground"
                  >
                    <option value="TEXT">Text String</option>
                    <option value="NUMBER">Numeric Value</option>
                    <option value="DATE">Calendar Date</option>
                    <option value="SELECT">Picklist Select</option>
                    <option value="TEXTAREA">Multi-line Text</option>
                    <option value="BADGE">Status Badge</option>
                    <option value="BOOLEAN">Checkbox / Toggle</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">Row Density / Width</label>
                  <select
                    value={newFieldCustomWidth}
                    onChange={(e) => {
                      const w = e.target.value as any;
                      setNewFieldCustomWidth(w);
                      setNewFieldColSpan(w === '1/1' ? 2 : 1);
                    }}
                    className="w-full border border-border rounded-lg p-2 text-xs bg-background text-foreground"
                  >
                    <option value="1/1">1 Field / Row (100%)</option>
                    <option value="1/2">2 Fields / Row (50%)</option>
                    <option value="1/3">3 Fields / Row (33%)</option>
                    <option value="1/4">4 Fields / Row (25%)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Section Container</label>
                <Input
                  value={newFieldSection}
                  onChange={(e) => setNewFieldSection(e.target.value)}
                  placeholder="general, header, items, settlement"
                  className="text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="reqCheck"
                  checked={newFieldRequired}
                  onChange={(e) => setNewFieldRequired(e.target.checked)}
                  className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                />
                <label htmlFor="reqCheck" className="text-xs text-foreground cursor-pointer font-medium">
                  Mark as Required (Mandatory input)
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="submit"
                  variant="save"
                  size="sm"
                  disabled={!newFieldLabel.trim()}
                  className="text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Field</span>
                </Button>
                <Button
                  type="button"
                  variant="cancel"
                  size="sm"
                  onClick={() => setAddFieldModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. MODAL: DYNAMIC FIELD MAPPER (CANVAS) */}
      {newDynamicFieldModalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-primary" />
                <h3 className="font-bold text-base text-foreground">Map Dynamic Field ({selectedEntity})</h3>
              </div>
              <button
                type="button"
                onClick={() => setNewDynamicFieldModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddDynamicField} className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">Dynamic Field Label *</label>
                <Input
                  required
                  placeholder="e.g. Sales Territory, E-Sign Status, Warehouse Bay"
                  value={dynamicLabel}
                  onChange={(e) => {
                    setDynamicLabel(e.target.value);
                    if (!dynamicKey) {
                      setDynamicKey(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
                    }
                  }}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">API Key / Schema Binding *</label>
                <Input
                  required
                  placeholder="e.g. sales_territory, custom_meta.bay_id"
                  value={dynamicKey}
                  onChange={(e) => setDynamicKey(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Data Type</label>
                  <select
                    value={dynamicType}
                    onChange={(e) => setDynamicType(e.target.value)}
                    className="w-full border border-border rounded-lg p-2 text-xs bg-background text-foreground"
                  >
                    <option value="TEXT">Text String</option>
                    <option value="NUMBER">Number / Metric</option>
                    <option value="DATE">Calendar Date</option>
                    <option value="BADGE">Status Badge</option>
                    <option value="ITEMS_TABLE">Table Block</option>
                    <option value="TEXTAREA">Multi-line Text</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">Mapping Source</label>
                  <select
                    value={dynamicSource}
                    onChange={(e) => setDynamicSource(e.target.value as any)}
                    className="w-full border border-border rounded-lg p-2 text-xs bg-background text-foreground"
                  >
                    <option value="CUSTOM_META">Custom Metadata</option>
                    <option value="COLUMN">Database Column</option>
                    <option value="CALCULATED">Calculated Formula</option>
                    <option value="SYSTEM">System Variable</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Sample Display Value</label>
                <Input
                  placeholder="e.g. South Region, Bay 4B, ₹12,500"
                  value={dynamicSample}
                  onChange={(e) => setDynamicSample(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="submit"
                  variant="save"
                  size="sm"
                  disabled={!dynamicKey.trim()}
                  className="text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Map Field</span>
                </Button>
                <Button
                  type="button"
                  variant="cancel"
                  size="sm"
                  onClick={() => setNewDynamicFieldModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: SLOT INSPECTOR (CANVAS) */}
      {inspectSlot && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-primary" />
                <h4 className="font-bold text-sm text-foreground">Canvas Slot Inspector</h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectSlot(null)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">Mapped Field Key</label>
                <Input readOnly value={inspectSlot.slot.fieldKey || 'None'} className="text-xs font-mono bg-muted/40" />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Display Label Override</label>
                <Input
                  value={inspectSlot.slot.labelOverride || ''}
                  onChange={(e) => {
                    const updated = [...canvasRows];
                    updated[inspectSlot.rowIdx].slots[inspectSlot.slotIdx].labelOverride = e.target.value;
                    setCanvasRows(updated);
                    setInspectSlot({
                      ...inspectSlot,
                      slot: { ...inspectSlot.slot, labelOverride: e.target.value },
                    });
                    setIsCanvasDirty(true);
                  }}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Widget Display Type</label>
                <select
                  value={inspectSlot.slot.widget}
                  onChange={(e) => {
                    const val = e.target.value as any;
                    const updated = [...canvasRows];
                    updated[inspectSlot.rowIdx].slots[inspectSlot.slotIdx].widget = val;
                    setCanvasRows(updated);
                    setInspectSlot({
                      ...inspectSlot,
                      slot: { ...inspectSlot.slot, widget: val },
                    });
                    setIsCanvasDirty(true);
                  }}
                  className="w-full border border-border rounded-lg p-2 text-xs bg-background text-foreground"
                >
                  <option value="KEY_VALUE">Key-Value Inspection</option>
                  <option value="STAT_CARD">Stat Box</option>
                  <option value="BADGE">Colored Status Pill</option>
                  <option value="FORM_INPUT">Editable Form Input</option>
                  <option value="CARD_PANEL">Enclosed Card Panel</option>
                  <option value="ITEMS_TABLE">Line Items Breakdown</option>
                  <option value="TEXTAREA_BLOCK">Multi-line Text</option>
                </select>
              </div>

              <div className="flex items-center justify-end pt-3 border-t border-border">
                <Button
                  type="button"
                  variant="save"
                  size="sm"
                  onClick={() => setInspectSlot(null)}
                  className="text-xs"
                >
                  Done
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Drawer for Document Settings */}
      <DocumentSettingsModal
        isOpen={isDocumentDrawerOpen}
        onClose={() => setIsDocumentDrawerOpen(false)}
        moduleKey={selectedEntity}
        token={token}
        companyId={companyId}
        companyName={activeCompany?.name}
      />
    </div>
  );
};
