import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ArrowLeft,
  Search,
  Plus,
  Trash2,
  Calendar,
  Check,
  ChevronDown,
  X,
  Building,
  Building2,
  User,
  CreditCard,
  FileText,
  DollarSign,
  Printer,
  Sparkles,
  Tag,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  ShoppingBag,
  Sliders,
  Settings,
  HelpCircle,
  ShieldCheck,
  PenTool,
  ExternalLink,
  Edit2,
  QrCode,
  Eye,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { notifySuccess, notifyError, notifyWarning } from '@/lib/notify';
import { AddressFieldsGroup, AddressData, formatAddressToString } from '@/components/common/AddressFieldsGroup';
import { InlineError } from '@/components/ui/inline-error';
import { ProductImageUpload } from '@/components/ui/ProductImageUpload';
import { BarcodeDisplay } from '@/components/ui/BarcodeDisplay';
import { DatePicker } from '@/components/ui/date-picker';
import { formatAppDate } from '@/lib/dateTimeFormat';
import { getCurrencySymbol } from '@/lib/utils';
import { matchesCustomerQuery } from '@/lib/customerSearch';
import { buildSelectUnitOptions, resolveMeasurementTypeFromUnit } from '@/lib/productUnits';
import {
  formatSequenceNumber,
  readCachedInvoiceSequence,
  writeCachedInvoiceSequence,
} from '@/lib/invoiceSequenceCache';

export interface InvoiceItem {
  id: string;
  productId?: string;
  productName: string;
  description?: string;
  hsnSac?: string;
  quantity: number | string;
  unit: string;
  unitPrice: number | '';
  sellingPrice?: number;
  taxPercent: number;
  isTaxInclusive?: boolean;
  discountPercent: number | '';
  stock?: number;
  total: number;
}

/**
 * Checks whether a product already exists in the current invoice line items
 * by matching product ID first, then falling back to case-insensitive product name.
 */
export function findDuplicateInvoiceItem(
  items: InvoiceItem[],
  prod: any
): { index: number; item: InvoiceItem } | null {
  const prodId = prod?.id ? String(prod.id).trim() : '';
  const prodName = String(prod?.product_name || prod?.name || '').trim().toLowerCase();
  for (let i = 0; i < items.length; i++) {
    const existing = items[i];
    const existingId = existing.productId ? String(existing.productId).trim() : '';
    const existingName = String(existing.productName || '').trim().toLowerCase();
    if ((prodId && existingId && existingId === prodId) || (prodName && existingName && existingName === prodName)) {
      return { index: i, item: existing };
    }
  }
  return null;
}

/**
 * Adds a signed integer number of calendar days to a YYYY-MM-DD date string safely (UTC calendar math).
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = String(isoDate || '').split('T')[0].split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
    return dt.toISOString().split('T')[0];
  }
  const now = new Date();
  const dt = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days));
  return dt.toISOString().split('T')[0];
}

function getTodayLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalCalendarIsoDate(val: unknown): string {
  if (!val) return '';
  const formatted = formatAppDate(val as string | Date | number, 'YYYY-MM-DD');
  if (formatted) return formatted;
  return String(val).split('T')[0];
}

export interface PaymentMethodOption {
  id: string;
  name: string;
  type: 'BANK' | 'CASH' | 'UPI' | 'CARD' | 'CHEQUE' | 'OTHER';
  enabled: boolean;
  is_default: boolean;
  details?: string;
  bank_name?: string;
  account_number?: string;
  ifsc_code?: string;
  branch?: string;
  account_holder?: string;
  upi_id?: string;
  qr_code_url?: string;
  qr_code_data?: string;
}

const DEFAULT_PAYMENT_METHODS: PaymentMethodOption[] = [
  {
    id: 'bank',
    name: 'Bank',
    type: 'BANK',
    enabled: true,
    is_default: true,
    details: 'Direct bank transfer / NEFT / RTGS',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    branch: '',
    account_holder: '',
    upi_id: '',
  },
  { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: true, is_default: false, details: 'Cash on counter / delivery' },
  { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, is_default: false, details: 'Instant UPI / QR Code payment', upi_id: '' },
];

function parseInvoiceItems(raw: any): InvoiceItem[] {
  if (!raw) return [];
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map((it: any, idx: number) => {
    const q = it.quantity === '' || it.quantity === undefined || it.quantity === null ? 1 : Number(it.quantity);
    const p = it.unitPrice === '' || it.unitPrice === undefined ? Number(it.unit_price ?? it.rate ?? it.selling_price ?? 0) : Number(it.unitPrice);
    const d = it.discountPercent === '' || it.discountPercent === undefined ? Number(it.discount_percent ?? it.discount ?? 0) : Number(it.discountPercent);
    const sub = (isNaN(q) ? 0 : q) * (isNaN(p) ? 0 : p);
    const discount = sub * ((isNaN(d) ? 0 : d) / 100);
    const tot = it.total !== undefined && it.total !== null ? Number(it.total) : Math.max(0, sub - discount);
    return {
      id: it.id || `item-${Date.now()}-${idx}`,
      productId: it.productId || it.product_id,
      productName: it.productName || it.product_name || it.name || it.item_name || '',
      description: it.description || '',
      hsnSac: it.hsnSac || it.hsn_sac || it.hsn_code || '',
      quantity: isNaN(q) ? 1 : q,
      unit: it.unit || it.unit_of_measure || it.unit_label || 'NOS',
      unitPrice: isNaN(p) ? 0 : p,
      taxPercent: Number(it.taxPercent ?? it.tax_percent ?? it.taxRate ?? it.tax_rate ?? it.gst_rate ?? 0),
      // 3. Parse item-level tax inclusivity (preserve explicit flag if stored on invoice)
      isTaxInclusive: it.isTaxInclusive !== undefined
        ? Boolean(it.isTaxInclusive)
        : (it.is_tax_inclusive !== undefined ? Boolean(it.is_tax_inclusive) : undefined),
      discountPercent: isNaN(d) ? 0 : d,
      stock: it.stock,
      total: isNaN(tot) ? 0 : tot,
    };
  });
}

/** Normalize product rows from `/api/v1/products` for invoice line-item selection. */
function normalizeInvoiceProduct(p: any) {
  return {
    ...p,
    product_name: p.name || p.product_name || 'Ragi Laddu',
    hsn_code: p.hsn_sac || p.hsn_code || '1904',
    unit_of_measure: p.unit_label || p.unit_of_measure || 'BOX',
    selling_price: Number(p.unit_rate || p.per_kg_rate || p.selling_price || 165),
    billing_frequency: Number(p.billing_frequency || 0),
  };
}

interface CreateInvoiceViewProps {
  token: string;
  companyId: string;
  companyName: string;
  baseCurrency?: string;
  isGstRegistered?: boolean;
  initialInvoice?: any;
  onBack: () => void;
  onBackToList?: () => void;
  onCreated?: (invoice: any) => void;
  onUpdated?: (invoice: any) => void;
}

export function CreateInvoiceView({
  token,
  companyId,
  companyName,
  baseCurrency = '₹',
  isGstRegistered,
  initialInvoice,
  onBack,
  onBackToList,
  onCreated,
  onUpdated,
}: CreateInvoiceViewProps) {
  const isEditMode = Boolean(initialInvoice);
  const currencySymbol = getCurrencySymbol(baseCurrency);
  const [isRegisteredGst, setIsRegisteredGst] = useState<boolean>(isGstRegistered ?? true);

  useEffect(() => {
    if (isGstRegistered !== undefined) {
      setIsRegisteredGst(isGstRegistered);
      return;
    }
    const checkGstProfile = async () => {
      try {
        const res = await fetch(`/api/v1/companies/${companyId}/gst-profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json();
          setIsRegisteredGst(json.data?.registration_type !== 'UNREGISTERED');
        }
      } catch (err) {
        console.warn('[CreateInvoiceView] GST profile check failed:', err);
      }
    };
    checkGstProfile();
  }, [companyId, token, isGstRegistered]);

  // Master lists
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [signatures, setSignatures] = useState<any[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Invoice header states
  const initialCachedSeq = !initialInvoice ? readCachedInvoiceSequence(companyId) : null;
  const [invoiceType, setInvoiceType] = useState<'Regular' | 'Bill of Supply' | 'Export'>('Regular');
  const [sequenceReady, setSequenceReady] = useState<boolean>(() =>
    Boolean(initialInvoice?.invoice_number || initialCachedSeq)
  );
  const [invoiceSequencePrefix, setInvoiceSequencePrefix] = useState<string>(() => {
    if (initialInvoice?.invoice_number) return '';
    return initialCachedSeq?.prefix ?? '';
  });
  const [invoiceNumberSequence, setInvoiceNumberSequence] = useState(() => {
    if (initialInvoice?.invoice_number) {
      const match = String(initialInvoice.invoice_number).match(/(\d+)$/);
      return match ? match[1] : '1';
    }
    return initialCachedSeq
      ? formatSequenceNumber(initialCachedSeq.nextNumber, initialCachedSeq.paddingWidth)
      : '';
  });
  const [invoiceNumberEdited, setInvoiceNumberEdited] = useState(false);
  const [editableInvoiceNumber, setEditableInvoiceNumber] = useState(() => {
    return initialInvoice?.invoice_number || '';
  });
  const invoiceDateEditedRef = useRef(false);
  const [invoiceDate, setInvoiceDate] = useState(() => {
    if (initialInvoice?.issue_date) return toLocalCalendarIsoDate(initialInvoice.issue_date);
    if (initialInvoice?.invoice_date) return toLocalCalendarIsoDate(initialInvoice.invoice_date);
    if (initialInvoice?.created_at) return toLocalCalendarIsoDate(initialInvoice.created_at);
    return getTodayLocalIsoDate();
  });
  const [dueDateEdited, setDueDateEdited] = useState(() => Boolean(initialInvoice?.due_date));
  const dueDateEditedRef = useRef(Boolean(initialInvoice?.due_date));
  const [dueDate, setDueDate] = useState(() => {
    if (initialInvoice?.due_date) return toLocalCalendarIsoDate(initialInvoice.due_date);
    const baseInvoiceDate = initialInvoice?.issue_date
      ? toLocalCalendarIsoDate(initialInvoice.issue_date)
      : initialInvoice?.invoice_date
      ? toLocalCalendarIsoDate(initialInvoice.invoice_date)
      : initialInvoice?.created_at
      ? toLocalCalendarIsoDate(initialInvoice.created_at)
      : getTodayLocalIsoDate();
    return addDaysToIsoDate(baseInvoiceDate, 1);
  });
  const [salesPerson, setSalesPerson] = useState(() => {
    return initialInvoice?.custom_headers?.['Sales Person'] || initialInvoice?.sales_person || '';
  });
  const [salesPersonsList, setSalesPersonsList] = useState<any[]>([]);
  const [reference, setReference] = useState(() => {
    return initialInvoice?.reference || initialInvoice?.custom_headers?.Reference || '';
  });
  const [placeOfSupply, setPlaceOfSupply] = useState(() => {
    return initialInvoice?.place_of_supply || '33-Tamil Nadu';
  });

  // Selected customer
  const [selectedCustomer, setSelectedCustomer] = useState<any>(() => {
    if (!initialInvoice) return null;
    return {
      id: initialInvoice.customer_id || (initialInvoice.customer_name ? 'EXISTING_CUST' : null),
      org_record_id: initialInvoice.customer_org_record_id || undefined,
      public_id: initialInvoice.customer_public_id || undefined,
      display_name: initialInvoice.customer_name || '',
      name: initialInvoice.customer_name || '',
      phone: initialInvoice.customer_phone || initialInvoice.phone || '',
      email: initialInvoice.customer_email || initialInvoice.email || '',
      gstin: initialInvoice.customer_gstin || initialInvoice.gstin || '',
      billing_address: initialInvoice.billing_address || initialInvoice.customer_billing_address || '',
      shipping_address: initialInvoice.shipping_address || initialInvoice.customer_shipping_address || '',
      state: initialInvoice.place_of_supply || '33-Tamil Nadu',
    };
  });
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [searchedCustomers, setSearchedCustomers] = useState<any[] | null>(null);
  const [searchingCustomers, setSearchingCustomers] = useState(false);

  // Custom headers
  const [customHeaders, setCustomHeaders] = useState<Record<string, string>>(() => {
    return initialInvoice?.custom_headers || {};
  });
  const [activeHeaderKeys, setActiveHeaderKeys] = useState<string[]>(() => {
    return initialInvoice?.custom_headers ? Object.keys(initialInvoice.custom_headers) : [];
  });
  const availableHeaderOptions = [
    'Vehicle No',
    'PO Number',
    'Challan No.',
    'Delivery Date',
    'Sales Person',
    'Dispatch Number',
  ];

  // Line items
  const [items, setItems] = useState<InvoiceItem[]>(() => {
    if (initialInvoice?.items) {
      return parseInvoiceItems(initialInvoice.items);
    }
    return [];
  });
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [searchedProducts, setSearchedProducts] = useState<any[] | null>(null);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [stagedProduct, setStagedProduct] = useState<any | null>(null);
  const [quickQty, setQuickQty] = useState<number | string>(1);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [bulkDiscount, setBulkDiscount] = useState<number | ''>('');

  // Notes & terms
  const [notes, setNotes] = useState(() => {
    return initialInvoice?.notes ?? 'Thank you for your business. Please make payments via UPI or direct bank transfer.';
  });
  const [notesOpen, setNotesOpen] = useState(true);
  const [terms, setTerms] = useState(() => {
    return initialInvoice?.terms_conditions ?? '1. Goods once sold will not be taken back.\n2. Interest @ 18% p.a. will be charged for overdue payments.';
  });
  const [termsOpen, setTermsOpen] = useState(false);
  const [ewayBill, setEwayBill] = useState(() => Boolean(initialInvoice?.eway_bill));
  const [einvoice, setEinvoice] = useState(() => Boolean(initialInvoice?.einvoice));

  // Summary, taxes, charges
  const [extraDiscountMode, setExtraDiscountMode] = useState<'PERCENT' | 'FLAT'>(() =>
    initialInvoice ? 'FLAT' : 'PERCENT'
  );
  const [extraDiscount, setExtraDiscount] = useState<number | ''>(() => {
    return initialInvoice?.extra_discount !== undefined && initialInvoice?.extra_discount !== null ? Number(initialInvoice.extra_discount) : 0;
  });
  const [roundOff, setRoundOff] = useState(() => {
    return initialInvoice?.round_off !== undefined ? Boolean(initialInvoice.round_off) : true;
  });
  const [tdsApplicable, setTdsApplicable] = useState(() => Boolean(initialInvoice?.tds_applicable));
  const [tcsApplicable, setTcsApplicable] = useState(() => Boolean(initialInvoice?.tcs_applicable));

  // Banking & Settlement
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodOption[]>(DEFAULT_PAYMENT_METHODS);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<string>('bank');
  const [selectedBankId, setSelectedBankId] = useState<string>(() => initialInvoice?.bank_account_id || '');
  const [markFullyPaid, setMarkFullyPaid] = useState(() => initialInvoice?.status === 'PAID');
  const [paymentAmount, setPaymentAmount] = useState<number | ''>(() => {
    return initialInvoice?.amount_paid !== undefined && initialInvoice?.amount_paid !== null ? Number(initialInvoice.amount_paid) : 0;
  });
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState(() => initialInvoice?.payment_mode || 'Bank');
  const [paymentNotes, setPaymentNotes] = useState('');

  // Signatures
  const [selectedSignatureId, setSelectedSignatureId] = useState<string>(() => initialInvoice?.signature_id || '');

  // Slide-over drawers
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({
    name: '',
    phone: '',
    email: '',
    customerType: 'RETAIL',
    defaultDiscountPercent: '0',
    gstin: '',
    companyName: '',
    billingAddress: '',
    imageUrl: '',
  });

  const initialDrawerAddress: AddressData = {
    line1: '',
    line2: '',
    line3: '',
    line4: '',
    line5: '',
    pincode: '',
    city: '',
    state: '',
  };

  const [newCustomerBillingAddr, setNewCustomerBillingAddr] = useState<AddressData>(initialDrawerAddress);
  const [newCustomerShippingAddr, setNewCustomerShippingAddr] = useState<AddressData>(initialDrawerAddress);
  const [newCustomerSameAsBilling, setNewCustomerSameAsBilling] = useState(true);

  const [productDrawerOpen, setProductDrawerOpen] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    itemType: 'Product',
    name: '',
    sellingPrice: '',
    isTaxInclusive: true,
    taxPercent: '5',
    unit: 'BOX',
    hsnSac: '1904',
    purchasePrice: '',
    category: 'Sweets & Snacks',
  });

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [newCustomerErrors, setNewCustomerErrors] = useState<Record<string, string>>({});
  const [newItemErrors, setNewItemErrors] = useState<Record<string, string>>({});
  const [editProductErrors, setEditProductErrors] = useState<Record<string, string>>({});
  const [duplicateProductAlert, setDuplicateProductAlert] = useState<{
    productName: string;
    rowNumber: number;
    existingQty: number;
    unit: string;
    unitPrice: number;
    discountPercent: number;
    lineTotal: number;
  } | null>(null);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedItemId) return;
    const timer = setTimeout(() => setHighlightedItemId(null), 3200);
    return () => clearTimeout(timer);
  }, [highlightedItemId]);

  // Focus & scroll refs for validation errors
  const customerSearchInputRef = useRef<HTMLInputElement>(null);
  const customerCardRef = useRef<HTMLDivElement>(null);
  const invoiceDateContainerRef = useRef<HTMLDivElement>(null);
  const dueDateContainerRef = useRef<HTMLDivElement>(null);
  const productSearchInputRef = useRef<HTMLInputElement>(null);
  const quickQtyInputRef = useRef<HTMLInputElement>(null);
  const itemsSectionRef = useRef<HTMLDivElement>(null);

  // Drawer validation refs
  const newCustomerNameInputRef = useRef<HTMLInputElement>(null);
  const newCustomerPhoneInputRef = useRef<HTMLInputElement>(null);
  const newCustomerEmailInputRef = useRef<HTMLInputElement>(null);
  const newCustomerGstinInputRef = useRef<HTMLInputElement>(null);
  const newItemNameInputRef = useRef<HTMLInputElement>(null);
  const newItemPriceInputRef = useRef<HTMLInputElement>(null);
  const editProductNameInputRef = useRef<HTMLInputElement>(null);
  const editProductPriceInputRef = useRef<HTMLInputElement>(null);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setErrorMessage(null);
  };

  const clearNewCustomerError = (field: string) => {
    setNewCustomerErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearNewItemError = (field: string) => {
    setNewItemErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearEditProductError = (field: string) => {
    setEditProductErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Inline quickview & Right panel product update drawer
  const [quickViewItemIndex, setQuickViewItemIndex] = useState<number | null>(null);
  const [quickViewCoords, setQuickViewCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [productQuickViewLayout, setProductQuickViewLayout] = useState<{ fields?: any[]; name?: string } | null>(null);
  const [productEditDrawerOpen, setProductEditDrawerOpen] = useState(false);
  const [editingTargetItemIndex, setEditingTargetItemIndex] = useState<number | null>(null);
  const [editProductForm, setEditProductForm] = useState({
    id: '',
    name: '',
    sellingPrice: '',
    isTaxInclusive: false,
    taxPercent: '5',
    unit: 'BOX',
    hsnSac: '1904',
    sku: '',
    imageUrl: '',
    category: 'Sweets & Snacks',
    description: '',
  });
  const [initialProductForm, setInitialProductForm] = useState<any>(null);
  const [updatingProduct, setUpdatingProduct] = useState(false);
  const [successToastMessage, setSuccessToastMessage] = useState<string | null>(null);

  const isProductEditDirty = initialProductForm && (
    editProductForm.name !== initialProductForm.name ||
    editProductForm.sellingPrice !== initialProductForm.sellingPrice ||
    editProductForm.isTaxInclusive !== initialProductForm.isTaxInclusive ||
    editProductForm.taxPercent !== initialProductForm.taxPercent ||
    editProductForm.unit !== initialProductForm.unit ||
    editProductForm.hsnSac !== initialProductForm.hsnSac ||
    editProductForm.sku !== initialProductForm.sku ||
    editProductForm.imageUrl !== initialProductForm.imageUrl ||
    editProductForm.category !== initialProductForm.category ||
    editProductForm.description !== initialProductForm.description
  );

  // Sync full invoice details if editing an existing invoice whose line items aren't pre-loaded
  useEffect(() => {
    if (!initialInvoice?.id) return;
    if (!initialInvoice.items || (Array.isArray(initialInvoice.items) && initialInvoice.items.length === 0)) {
      fetch(`/api/v1/invoices/${initialInvoice.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((json) => {
          if (json.data) {
            if (json.data.invoice_number && !invoiceNumberEdited) {
              setEditableInvoiceNumber(json.data.invoice_number);
            }
            if ((json.data.issue_date || json.data.invoice_date) && !invoiceDateEditedRef.current) {
              const fetchedDate = toLocalCalendarIsoDate(json.data.issue_date || json.data.invoice_date);
              if (fetchedDate) setInvoiceDate(fetchedDate);
            }
            if (json.data.due_date && !dueDateEditedRef.current) {
              const fetchedDue = toLocalCalendarIsoDate(json.data.due_date);
              if (fetchedDue) setDueDate(fetchedDue);
            }
            if (json.data.items) {
              const parsed = parseInvoiceItems(json.data.items);
              if (parsed.length > 0) setItems(parsed);
            }
            if (json.data.notes) setNotes(json.data.notes);
            if (json.data.terms_conditions) setTerms(json.data.terms_conditions);
            if (json.data.customer_name && !selectedCustomer) {
              setSelectedCustomer({
                id: json.data.customer_id || 'EXISTING_CUST',
                org_record_id: json.data.customer_org_record_id || undefined,
                public_id: json.data.customer_public_id || undefined,
                display_name: json.data.customer_name,
                phone: json.data.customer_phone || '',
                email: json.data.customer_email || '',
                gstin: json.data.customer_gstin || '',
                billing_address: json.data.billing_address || '',
                shipping_address: json.data.shipping_address || '',
                state: json.data.place_of_supply || '33-Tamil Nadu',
              });
            }
          }
        })
        .catch((err) => console.warn('Could not fetch full invoice details for edit:', err));
    }
  }, [initialInvoice?.id, token]);

  // Dynamic server-side customer search across all contacts when typing
  useEffect(() => {
    const q = customerSearchQuery.trim();
    if (!q || !token) {
      setSearchedCustomers(null);
      setSearchingCustomers(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setSearchingCustomers(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/customers?search=${encodeURIComponent(q)}&status=ALL&limit=100`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        if (!res.ok) return;
        const json = await res.json();
        if (active) {
          setSearchedCustomers(Array.isArray(json.data) ? json.data : []);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.warn('Dynamic customer search failed:', err);
        }
      } finally {
        if (active) {
          setSearchingCustomers(false);
        }
      }
    }, 180);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [customerSearchQuery, token]);

  const visibleCustomers = useMemo(() => {
    const q = customerSearchQuery.trim();
    if (!q) return customers;

    const merged: any[] = [];
    const seenIds = new Set<string>();
    for (const c of searchedCustomers || []) {
      if (c?.id && !seenIds.has(String(c.id))) {
        seenIds.add(String(c.id));
        merged.push(c);
      }
    }
    for (const c of customers) {
      if (matchesCustomerQuery(c, q) && (!c?.id || !seenIds.has(String(c.id)))) {
        if (c?.id) seenIds.add(String(c.id));
        merged.push(c);
      }
    }
    return merged;
  }, [customers, searchedCustomers, customerSearchQuery]);

  // 1. Fetch initial data (customers, products, bank accounts, signatures)
  useEffect(() => {
    async function fetchMasterData() {
      setLoadingInitial(true);
      try {
        const headers = { Authorization: `Bearer ${token}` };

        // 1. Fetch customers
        const custRes = await fetch('/api/v1/customers?limit=100', { headers });
        if (custRes.ok) {
          const custData = await custRes.json();
          const customerList = custData.data || [];
          setCustomers(customerList);

          if (!initialInvoice) {
            // Customer selection is strictly EMPTY by default when creating a new invoice
            setSelectedCustomer(null);
          } else {
            const matching = customerList.find(
              (c: any) =>
                (initialInvoice.customer_id && String(c.id) === String(initialInvoice.customer_id)) ||
                (initialInvoice.customer_name && String(c.display_name || c.name).toLowerCase() === String(initialInvoice.customer_name).toLowerCase())
            );
            if (matching) {
              setSelectedCustomer(matching);
            }
          }
        }

        // 3. Fetch products ordered by frequent billing
        const prodRes = await fetch('/api/v1/products?frequent=true&limit=1000', { headers });

        // Fetch dynamic QUICK_VIEW layout for PRODUCTS from layout engine
        try {
          const layoutRes = await fetch('/api/v1/layouts?entityType=PRODUCTS&layoutType=QUICK_VIEW', { headers });
          if (layoutRes.ok) {
            const layoutJson = await layoutRes.json();
            if (layoutJson.data) {
              setProductQuickViewLayout(layoutJson.data);
            }
          }
        } catch (_) {
          // Fallback to standard defaults handled in getProductQuickViewFields
        }
        if (prodRes.ok) {
          const prodData = await prodRes.json();
          const rawProds = prodData.data || [];
          const normalized = rawProds.map(normalizeInvoiceProduct);
          setProducts(normalized);
          if (initialInvoice && normalized.length > 0) {
            setItems((prev) =>
              prev.map((it) => {
                if (it.isTaxInclusive !== undefined) return it;
                const matched = normalized.find(
                  (p: any) => p.id === it.productId || (p.product_name || p.name) === it.productName
                );
                return {
                  ...it,
                  isTaxInclusive: isRegisteredGst ? Boolean(matched?.is_tax_inclusive) : false,
                };
              })
            );
          }
        }

        // Fetch accounts for banking
        const accRes = await fetch('/api/v1/accounts', { headers });
        if (accRes.ok) {
          const accData = await accRes.json();
          const bankAccounts = (accData.data || []).filter(
            (a: any) => a.account_type === 'ASSET' && (a.classification === 'BANK' || a.classification === 'CASH')
          );
          setAccounts(bankAccounts.length > 0 ? bankAccounts : accData.data || []);
          if (bankAccounts.length > 0 && !initialInvoice?.bank_account_id) {
            setSelectedBankId(bankAccounts[0].id);
          }
        }

        // Fetch signatures
        const sigRes = await fetch('/api/v1/signatures', { headers });
        if (sigRes.ok) {
          const sigData = await sigRes.json();
          setSignatures(sigData.data || []);
          if (sigData.data && sigData.data.length > 0 && !initialInvoice?.signature_id) {
            setSelectedSignatureId(sigData.data[0].id);
          }
        }

        // Fetch company users for sales person assignment (users with Sales role prioritized)
        try {
          const usersRes = await fetch(`/api/v1/companies/${companyId}/users`, { headers });
          if (usersRes.ok) {
            const uData = await usersRes.json();
            const members = (uData.data || []).map((u: any) => {
              const roleName = typeof u.role === 'object' && u.role !== null
                ? (u.role.name || '')
                : (typeof u.role === 'string' ? u.role : (typeof u.role_name === 'string' ? u.role_name : ''));
              const displayName = (u.displayName || u.display_name || u.full_name || u.name || '').trim();
              const email = (u.email || u.email_normalized || '').trim();
              const resolvedName = displayName || email || 'User';

              return {
                id: u.id,
                name: resolvedName,
                email,
                displayName,
                role_name: roleName || 'Member',
              };
            });
            if (members.length > 0) {
              setSalesPersonsList(members);
              if (!initialInvoice?.custom_headers?.['Sales Person'] && !initialInvoice?.sales_person) {
                setSalesPerson((prev: string) => {
                  if (prev && members.some((m: any) => m.name === prev)) return prev;
                  const salesUser = members.find((m: any) => String(m.role_name).toLowerCase().includes('sales'));
                  return salesUser ? salesUser.name : members[0].name;
                });
              }
            }
          }
        } catch (uErr) {
          console.warn('Failed to load company users for sales person selection:', uErr);
        }

        // Fetch company payment methods from settings
        try {
          const settingsRes = await fetch(`/api/v1/companies/${companyId}/settings`, { headers });
          if (settingsRes.ok) {
            const sData = await settingsRes.json();
            const loadedMethods = sData.data?.payment_methods;
            if (Array.isArray(loadedMethods) && loadedMethods.length > 0) {
              setPaymentMethods(loadedMethods);
              const active = loadedMethods.filter((m: any) => m.enabled !== false);
              const def = active.find((m: any) => m.is_default) || active[0] || loadedMethods[0];
              if (def) {
                setSelectedPaymentMethodId(def.id);
                setPaymentMode(def.name);
              }
            }
          }
        } catch (sErr) {
          console.warn('Failed to load company payment methods in CreateInvoiceView:', sErr);
        }

        // Fetch active INVOICE document sequence so the create header previews the real prefix & next number
        if (!initialInvoice && companyId) {
          try {
            const seqRes = await fetch(`/api/v1/companies/${companyId}/sequences`, { headers });
            if (seqRes.ok) {
              const seqJson = await seqRes.json();
              const invSeq = (seqJson.data || []).find((s: any) => s.document_type === 'INVOICE' && s.active !== false);
              if (invSeq) {
                const cached = writeCachedInvoiceSequence(companyId, invSeq);
                const nextStr = formatSequenceNumber(
                  cached?.nextNumber ?? Number(invSeq.next_number ?? 1),
                  cached?.paddingWidth ?? Number(invSeq.padding_width ?? 4)
                );
                setInvoiceSequencePrefix(invSeq.prefix ?? 'INV-');
                setInvoiceNumberSequence(nextStr);
                setInvoiceNumberEdited(false);
              }
            }
          } catch (seqErr) {
            console.warn('Failed to load invoice sequence preview:', seqErr);
          } finally {
            setSequenceReady(true);
          }
        }
      } catch (err) {
        console.error('Error fetching invoice master data:', err);
      } finally {
        setLoadingInitial(false);
      }
    }
    fetchMasterData();
  }, [token, companyId]);

  useEffect(() => {
    if (initialInvoice || !companyId) return;
    const onSequenceUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ documentType?: string; sequence?: any }>)?.detail;
      if (detail?.documentType !== 'INVOICE' || !detail?.sequence) return;
      const seq = detail.sequence;
      const cached = writeCachedInvoiceSequence(companyId, seq);
      const nextStr = formatSequenceNumber(
        cached?.nextNumber ?? Number(seq.next_number ?? 1),
        cached?.paddingWidth ?? Number(seq.padding_width ?? 4)
      );
      setInvoiceSequencePrefix(seq.prefix ?? 'INV-');
      if (!invoiceNumberEdited) {
        setInvoiceNumberSequence(nextStr);
      }
      setSequenceReady(true);
    };
    window.addEventListener('document-sequence-updated', onSequenceUpdated);
    return () => window.removeEventListener('document-sequence-updated', onSequenceUpdated);
  }, [initialInvoice, companyId, invoiceNumberEdited]);

  // Recalculate item total when item fields change
  const updateItem = (index: number, updates: Partial<InvoiceItem>) => {
    setItems((prev) => {
      const copy = [...prev];
      const item = { ...copy[index], ...updates };
      const q = item.quantity === '' || isNaN(Number(item.quantity)) ? 0 : Number(item.quantity);
      const p = item.unitPrice === '' || isNaN(Number(item.unitPrice)) ? 0 : Number(item.unitPrice);
      const d = item.discountPercent === '' || isNaN(Number(item.discountPercent)) ? 0 : Number(item.discountPercent);
      const sub = q * p;
      const discount = sub * (d / 100);
      item.total = Math.max(0, sub - discount);
      copy[index] = item;
      return copy;
    });
  };

  const handleBulkDiscountChange = (valStr: string) => {
    if (valStr === '') {
      setBulkDiscount('');
      applyBulkDiscountToAll(0);
      return;
    }
    const val = Math.min(100, Math.max(0, parseFloat(valStr) || 0));
    setBulkDiscount(val);
    setItems((prev) =>
      prev.map((it) => {
        const q = it.quantity === '' || isNaN(Number(it.quantity)) ? 0 : Number(it.quantity);
        const p = it.unitPrice === '' || isNaN(Number(it.unitPrice)) ? 0 : Number(it.unitPrice);
        const sub = q * p;
        const discount = sub * (val / 100);
        return {
          ...it,
          discountPercent: val,
          total: Math.max(0, sub - discount),
        };
      })
    );
  };

  const applyBulkDiscountToAll = (valToApply: number | '') => {
    const val = valToApply === '' ? 0 : Math.min(100, Math.max(0, Number(valToApply) || 0));
    setItems((prev) =>
      prev.map((it) => {
        const q = it.quantity === '' || isNaN(Number(it.quantity)) ? 0 : Number(it.quantity);
        const p = it.unitPrice === '' || isNaN(Number(it.unitPrice)) ? 0 : Number(it.unitPrice);
        const sub = q * p;
        const discount = sub * (val / 100);
        return {
          ...it,
          discountPercent: val,
          total: Math.max(0, sub - discount),
        };
      })
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const selectProductForEntry = (prod: any) => {
    setStagedProduct(prod);
    setProductSearchQuery(prod.product_name || prod.name || '');
    setProductDropdownOpen(false);
    setTimeout(() => {
      quickQtyInputRef.current?.focus();
      quickQtyInputRef.current?.select();
    }, 20);
  };

  const addItemFromProduct = (prod: any) => {
    const duplicate = findDuplicateInvoiceItem(items, prod);
    if (duplicate) {
      const existingQty = Number(duplicate.item.quantity || 0);
      const existingUnit = duplicate.item.unit || prod.unit_of_measure || prod.unit_label || 'BOX';
      const existingName = duplicate.item.productName || prod.product_name || prod.name || 'Product Item';
      const existingTotal = Number(duplicate.item.total || 0);

      setProductSearchQuery('');
      setStagedProduct(null);
      setQuickQty(1);
      setProductDropdownOpen(false);
      setHighlightedItemId(duplicate.item.id);
      setDuplicateProductAlert({
        productName: existingName,
        rowNumber: duplicate.index + 1,
        existingQty,
        unit: existingUnit,
        unitPrice: Number(duplicate.item.unitPrice || prod.selling_price || prod.unit_rate || 0),
        discountPercent: Number(duplicate.item.discountPercent || 0),
        lineTotal: existingTotal,
      });
      return;
    }

    const productName = prod.product_name || prod.name || 'Product Item';
    const unitPrice = Number(prod.selling_price || prod.unit_rate || prod.per_kg_rate || 0);
    const qty = quickQty !== '' && Number(quickQty) > 0 ? Number(quickQty) : 1;
    const initialDiscount = bulkDiscount !== '' && Number(bulkDiscount) > 0 ? Number(bulkDiscount) : 0;
    const sub = qty * unitPrice;
    const discount = sub * (initialDiscount / 100);
    const newItem: InvoiceItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: prod.id,
      productName,
      description: prod.description || '',
      hsnSac: prod.hsn_code || prod.hsn_sac || '1904',
      quantity: qty,
      unit: prod.unit_of_measure || prod.unit_label || 'BOX',
      unitPrice,
      sellingPrice: Number(prod.selling_price ?? prod.unit_rate ?? prod.per_kg_rate ?? unitPrice),
      taxPercent: isRegisteredGst ? Number(prod.tax_rate || 0) : 0,
      isTaxInclusive: isRegisteredGst ? Boolean(prod.is_tax_inclusive) : false,
      discountPercent: initialDiscount,
      stock: prod.stock || 82,
      total: Math.max(0, sub - discount),
    };
    setItems((prev) => [...prev, newItem]);
    clearFieldError('items');
    setStagedProduct(null);
    setProductSearchQuery('');
    setQuickQty(1);
    setProductDropdownOpen(false);
  };

  const applySelectedCustomer = (custObj: any) => {
    setSelectedCustomer(custObj);
    const custDiscountPct = custObj
      ? Math.min(100, Math.max(0, Number(custObj.default_discount_percent ?? 0) || 0))
      : 0;
    setBulkDiscount(custDiscountPct > 0 ? custDiscountPct : '');
    applyBulkDiscountToAll(custDiscountPct);
    setExtraDiscountMode('PERCENT');
    setExtraDiscount(0);
  };

  // Calculations (GST After Discount, respecting inclusive "with Tax" prices without adding extra GST on top)
  const isInterState = !placeOfSupply.startsWith('33');
  const initialItemTaxBreakdowns = items.map((item) => {
    const qty = Math.max(0, Number(item.quantity || 0));
    const unitPrice = Math.max(0, Number(item.unitPrice || 0));
    const grossAmount = Math.round(qty * unitPrice * 100) / 100;
    const lineNet = Number(item.total || 0);
    const rate = isRegisteredGst ? Math.max(0, Number(item.taxPercent || 0)) : 0;
    const isTaxInclusive = isRegisteredGst ? Boolean(item.isTaxInclusive) : false;
    if (rate <= 0) {
      return { grossAmount, netAmount: lineNet, rate, isTaxInclusive, taxableValue: lineNet, taxAmount: 0, lineTotal: lineNet };
    }
    if (isTaxInclusive) {
      const taxableValue = Math.round((lineNet / (1 + rate / 100)) * 100) / 100;
      const taxAmount = Math.round((lineNet - taxableValue) * 100) / 100;
      return { grossAmount, netAmount: lineNet, rate, isTaxInclusive, taxableValue, taxAmount, lineTotal: lineNet };
    }
    const taxAmount = Math.round((lineNet * (rate / 100)) * 100) / 100;
    return {
      grossAmount,
      netAmount: lineNet,
      rate,
      isTaxInclusive,
      taxableValue: lineNet,
      taxAmount,
      lineTotal: Math.round((lineNet + taxAmount) * 100) / 100,
    };
  });

  const hasAnyTaxableItem = isRegisteredGst && initialItemTaxBreakdowns.some((b) => b.rate > 0);
  const eligiblePreExtraDiscountBase = initialItemTaxBreakdowns.reduce(
    (acc, b) => acc + (hasAnyTaxableItem ? (b.isTaxInclusive ? b.lineTotal : b.taxableValue) : b.lineTotal),
    0
  );
  const extraDiscountInputNum = Math.max(0, Number(extraDiscount || 0));
  const extraDiscountNum =
    extraDiscountMode === 'PERCENT'
      ? Math.round(eligiblePreExtraDiscountBase * (Math.min(100, extraDiscountInputNum) / 100) * 100) / 100
      : extraDiscountInputNum;
  let unappliedExtraDiscount = 0;
  const itemTaxBreakdowns = initialItemTaxBreakdowns.map((b) => ({ ...b }));
  if (extraDiscountNum > 0) {
    if (hasAnyTaxableItem) {
      const totalEligibleBase = itemTaxBreakdowns.reduce(
        (acc, b) => acc + (b.isTaxInclusive ? b.lineTotal : b.taxableValue),
        0
      );
      const effectiveExtra = Math.min(extraDiscountNum, totalEligibleBase);
      let remainingExtra = effectiveExtra;
      itemTaxBreakdowns.forEach((b, idx) => {
        const itemBase = b.isTaxInclusive ? b.lineTotal : b.taxableValue;
        const share =
          idx === itemTaxBreakdowns.length - 1
            ? Math.min(itemBase, Math.round(remainingExtra * 100) / 100)
            : totalEligibleBase > 0
              ? Math.min(itemBase, Math.round((effectiveExtra * (itemBase / totalEligibleBase)) * 100) / 100)
              : 0;
        remainingExtra = Math.max(0, Math.round((remainingExtra - share) * 100) / 100);
        if (b.rate <= 0) {
          b.taxableValue = Math.max(0, Math.round((b.taxableValue - share) * 100) / 100);
          b.lineTotal = b.taxableValue;
          return;
        }
        if (b.isTaxInclusive) {
          const postExtraIncl = Math.max(0, Math.round((b.lineTotal - share) * 100) / 100);
          b.taxableValue = Math.round((postExtraIncl / (1 + b.rate / 100)) * 100) / 100;
          b.taxAmount = Math.round((postExtraIncl - b.taxableValue) * 100) / 100;
          b.lineTotal = postExtraIncl;
        } else {
          b.taxableValue = Math.max(0, Math.round((b.taxableValue - share) * 100) / 100);
          b.taxAmount = Math.round((b.taxableValue * (b.rate / 100)) * 100) / 100;
          b.lineTotal = Math.round((b.taxableValue + b.taxAmount) * 100) / 100;
        }
      });
    } else {
      unappliedExtraDiscount = extraDiscountNum;
    }
  }

  const hasTaxInclusiveItems = isRegisteredGst && itemTaxBreakdowns.some((b) => b.isTaxInclusive);
  const itemsGrossTotal = Math.round(
    items.reduce(
      (sum, item) => sum + (Math.max(0, Number(item.quantity || 0)) * Math.max(0, Number(item.unitPrice || 0))),
      0
    ) * 100
  ) / 100;
  const itemsGrossTotalInclGst = Math.round(
    itemTaxBreakdowns.reduce(
      (sum, b) =>
        sum +
        (b.isTaxInclusive || b.rate <= 0
          ? b.grossAmount
          : Math.round((b.grossAmount * (1 + b.rate / 100)) * 100) / 100),
      0
    ) * 100
  ) / 100;
  const itemsDiscountTotal = Math.round(
    items.reduce((sum, item) => {
      const gross = Math.max(0, Number(item.quantity || 0)) * Math.max(0, Number(item.unitPrice || 0));
      const discPct = Math.max(0, Number(item.discountPercent || 0));
      return sum + (discPct > 0 ? Math.round(gross * (discPct / 100) * 100) / 100 : 0);
    }, 0) * 100
  ) / 100;
  const totalDiscountSummary = Math.round((itemsDiscountTotal + extraDiscountNum) * 100) / 100;
  const taxableAmount = Math.round(itemTaxBreakdowns.reduce((sum, b) => sum + b.taxableValue, 0) * 100) / 100;
  const taxTotal = isRegisteredGst
    ? Math.round(itemTaxBreakdowns.reduce((sum, b) => sum + b.taxAmount, 0) * 100) / 100
    : 0;
  const cgstDisplay = !isInterState && isRegisteredGst ? Math.round((taxTotal / 2) * 100) / 100 : 0;
  const sgstDisplay = !isInterState && isRegisteredGst ? Math.round((taxTotal - cgstDisplay) * 100) / 100 : 0;
  const rawTotal = Math.max(0, Math.round((taxableAmount + taxTotal - unappliedExtraDiscount) * 100) / 100);
  const roundedTotal = roundOff ? Math.round(rawTotal) : rawTotal;
  const roundOffAmount = roundOff ? Number((roundedTotal - rawTotal).toFixed(2)) : 0;

  // Sync payment amount when markFullyPaid toggles
  useEffect(() => {
    if (markFullyPaid) {
      setPaymentAmount(roundedTotal);
    }
  }, [markFullyPaid, roundedTotal]);

  // Toggle custom header chip
  const toggleHeaderKey = (key: string) => {
    if (activeHeaderKeys.includes(key)) {
      setActiveHeaderKeys(activeHeaderKeys.filter((k) => k !== key));
      const copy = { ...customHeaders };
      delete copy[key];
      setCustomHeaders(copy);
    } else {
      setActiveHeaderKeys([...activeHeaderKeys, key]);
    }
  };

  // Handle Save Customer from Drawer
  const handleCreateCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!newCustomerForm.name.trim()) {
      errs.name = 'Customer name is required.';
    }
    if (newCustomerForm.email && !newCustomerForm.email.includes('@')) {
      errs.email = 'Please enter a valid email address.';
    }
    if (newCustomerForm.gstin && newCustomerForm.gstin.trim().length !== 15) {
      errs.gstin = 'GSTIN must be exactly 15 characters.';
    }
    if (Object.keys(errs).length > 0) {
      setNewCustomerErrors(errs);
      notifyError(Object.values(errs)[0]);
      setTimeout(() => {
        if (errs.name) newCustomerNameInputRef.current?.focus();
        else if (errs.phone) newCustomerPhoneInputRef.current?.focus();
        else if (errs.email) newCustomerEmailInputRef.current?.focus();
        else if (errs.gstin) newCustomerGstinInputRef.current?.focus();
      }, 50);
      return;
    }
    try {
      const effectiveShippingAddr = newCustomerSameAsBilling ? newCustomerBillingAddr : newCustomerShippingAddr;
      const formattedBilling = formatAddressToString(newCustomerBillingAddr);
      const formattedShipping = formatAddressToString(effectiveShippingAddr);

      const res = await fetch('/api/v1/customers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          displayName: newCustomerForm.name,
          phone: newCustomerForm.phone,
          email: newCustomerForm.email,
          customerType: newCustomerForm.customerType,
          defaultDiscountPercent: Math.min(
            100,
            Math.max(0, Number(newCustomerForm.defaultDiscountPercent || 0) || 0)
          ),
          gstin: newCustomerForm.gstin,
          legalName: newCustomerForm.companyName || newCustomerForm.name,
          imageUrl: newCustomerForm.imageUrl || null,
          billingAddress: formattedBilling,
          shippingAddress: formattedShipping,
          billingAddressLine1: newCustomerBillingAddr.line1,
          billingAddressLine2: newCustomerBillingAddr.line2,
          billingAddressLine3: newCustomerBillingAddr.line3 || '',
          billingAddressLine4: newCustomerBillingAddr.line4 || '',
          billingAddressLine5: newCustomerBillingAddr.line5 || '',
          billingPincode: newCustomerBillingAddr.pincode,
          billingCity: newCustomerBillingAddr.city,
          billingState: newCustomerBillingAddr.state,
          shippingAddressLine1: effectiveShippingAddr.line1,
          shippingAddressLine2: effectiveShippingAddr.line2,
          shippingAddressLine3: effectiveShippingAddr.line3 || '',
          shippingAddressLine4: effectiveShippingAddr.line4 || '',
          shippingAddressLine5: effectiveShippingAddr.line5 || '',
          shippingPincode: effectiveShippingAddr.pincode,
          shippingCity: effectiveShippingAddr.city,
          shippingState: effectiveShippingAddr.state,
        }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setCustomers((prev) => [data.data, ...prev]);
        applySelectedCustomer(data.data);
        setCustomerDrawerOpen(false);
        setNewCustomerForm({
          name: '',
          phone: '',
          email: '',
          customerType: 'RETAIL',
          defaultDiscountPercent: '0',
          gstin: '',
          companyName: '',
          billingAddress: '',
          imageUrl: '',
        });
        setNewCustomerBillingAddr(initialDrawerAddress);
        setNewCustomerShippingAddr(initialDrawerAddress);
        setNewCustomerSameAsBilling(true);
      }
    } catch (err) {
      console.error('Error creating customer:', err);
    }
  };

  // Handle Save Item from Drawer
  const handleCreateProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!newItemForm.name.trim()) {
      errs.name = 'Item name is required.';
    }
    const priceNum = parseFloat(newItemForm.sellingPrice) || 0;
    if (!newItemForm.sellingPrice || priceNum <= 0) {
      errs.sellingPrice = 'Selling price is required and must be greater than 0.';
    }
    if (Object.keys(errs).length > 0) {
      setNewItemErrors(errs);
      notifyError(Object.values(errs)[0]);
      setTimeout(() => {
        if (errs.name) newItemNameInputRef.current?.focus();
        else if (errs.sellingPrice) newItemPriceInputRef.current?.focus();
      }, 50);
      return;
    }
    try {
      const taxNum = parseFloat(newItemForm.taxPercent) || 0;
      const purchaseNum = parseFloat(newItemForm.purchasePrice) || 0;
      const unitVal = newItemForm.unit || 'BOX';
      const unitType = resolveMeasurementTypeFromUnit(unitVal);

      const res = await fetch('/api/v1/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newItemForm.name.trim(),
          productName: newItemForm.name.trim(),
          sellingPrice: priceNum,
          taxRate: isRegisteredGst ? taxNum : 0,
          isTaxInclusive: isRegisteredGst ? Boolean(newItemForm.isTaxInclusive) : false,
          unitOfMeasure: unitVal,
          hsnSac: newItemForm.hsnSac.trim() || '1904',
          hsnCode: newItemForm.hsnSac.trim() || '1904',
          purchasePrice: purchaseNum,
          category: newItemForm.category,
          measurementType: unitType,
          pricingProfile: {
            sellingMode: 'UNIT_RATE',
            unitRate: priceNum,
            unitLabel: unitVal,
            isTaxInclusive: isRegisteredGst ? Boolean(newItemForm.isTaxInclusive) : false,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setProducts((prev) => [data.data, ...prev]);
        selectProductForEntry(data.data);
        setProductDrawerOpen(false);
        setNewItemForm({
          itemType: 'Product',
          name: '',
          sellingPrice: '',
          isTaxInclusive: true,
          taxPercent: '5',
          unit: 'BOX',
          hsnSac: '1904',
          purchasePrice: '',
          category: 'Sweets & Snacks',
        });
        notifySuccess(`Product "${newItemForm.name}" created and added to invoice.`);
      } else {
        const errorMsg = data.error?.message || 'Failed to create product. Please verify fields.';
        setNewItemErrors({ form: errorMsg });
        notifyError(errorMsg);
      }
    } catch (err: any) {
      console.error('Error creating product:', err);
      const errorMsg = err.message || 'Error communicating with product server.';
      setNewItemErrors({ form: errorMsg });
      notifyError(errorMsg);
    }
  };

  // Toggle floating quickview for line item (positioned on top without expanding UI)
  const handleToggleInlineQuickView = (idx: number, e?: React.MouseEvent) => {
    if (quickViewItemIndex === idx) {
      setQuickViewItemIndex(null);
      return;
    }
    if (e && typeof window !== 'undefined') {
      const rect = e.currentTarget.getBoundingClientRect();
      const popoverWidth = 360;
      const popoverHeight = 280;
      let left = rect.left;
      if (left + popoverWidth > window.innerWidth - 16) {
        left = window.innerWidth - popoverWidth - 16;
      }
      left = Math.max(16, left);

      let top = rect.bottom + 6;
      if (top + popoverHeight > window.innerHeight - 16) {
        top = Math.max(16, rect.top - popoverHeight - 6);
      }
      setQuickViewCoords({ top, left });
    }
    setQuickViewItemIndex(idx);
  };

  const findMatchedProduct = (item: InvoiceItem) => {
    const pid = item.productId ? String(item.productId).trim() : '';
    const pname = String(item.productName || '').trim().toLowerCase();
    return products.find(
      (p) =>
        (pid &&
          (String(p.id) === pid ||
            String(p.public_id || '') === pid ||
            String(p.org_record_id || '') === pid)) ||
        (pname && String(p.product_name || p.name || '').trim().toLowerCase() === pname)
    );
  };

  // Resolve product fields according to dynamic QUICK_VIEW layout option (field label and value one after another)
  const getProductQuickViewFields = (item: InvoiceItem) => {
    const matchedProd = findMatchedProduct(item);

    // If dynamic layout is loaded from settings, render according to configured visible fields & order
    if (productQuickViewLayout?.fields && Array.isArray(productQuickViewLayout.fields)) {
      const visibleFields = productQuickViewLayout.fields
        .filter((f: any) => f.visible !== false)
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0));

      if (visibleFields.length > 0) {
        return visibleFields.map((f: any) => {
          let val = '—';
          switch (f.key) {
            case 'name':
            case 'product_name':
              val = item.productName || matchedProd?.product_name || matchedProd?.name || '—';
              break;
            case 'sku':
              val = matchedProd?.sku || '—';
              break;
            case 'hsn_sac':
            case 'hsn_code':
              val = item.hsnSac || matchedProd?.hsn_sac || matchedProd?.hsn_code || '1904';
              break;
            case 'selling_price':
            case 'unit_price':
              val = `${currencySymbol}${Number(item.unitPrice ?? matchedProd?.selling_price ?? 0).toFixed(2)}`;
              break;
            case 'purchase_price':
              val = matchedProd?.purchase_price ? `${currencySymbol}${Number(matchedProd.purchase_price).toFixed(2)}` : '—';
              break;
            case 'tax_rate_percent':
            case 'tax_rate':
              val = `${item.taxPercent ?? matchedProd?.tax_rate ?? 0}%`;
              break;
            case 'unit_of_measure':
            case 'unit':
              val = item.unit || matchedProd?.unit_of_measure || matchedProd?.unit_label || 'BOX';
              break;
            case 'current_stock':
            case 'stock':
              val = `${item.stock ?? matchedProd?.current_stock ?? 82} ${item.unit || matchedProd?.unit_of_measure || 'BOX'}`;
              break;
            case 'description':
              val = item.description || matchedProd?.description || '—';
              break;
            case 'category':
            case 'category_name':
              val = matchedProd?.category_name || matchedProd?.category || '—';
              break;
            default:
              val = String(matchedProd?.[f.key] ?? (item as any)[f.key] ?? '—');
          }
          return {
            key: f.key,
            label: f.label || f.key,
            value: val,
          };
        }).filter((f) => isRegisteredGst || (f.key !== 'tax_rate_percent' && f.key !== 'tax_rate' && f.key !== 'hsn_sac' && f.key !== 'hsn_code'));
      }
    }

    // Standard fallback fields in one-after-another list format
    const fallbackFields: Array<{ key: string; label: string; value: React.ReactNode }> = [
      {
        key: 'name',
        label: 'Product Name',
        value: item.productName || matchedProd?.product_name || matchedProd?.name || '—',
      },
      {
        key: 'selling_price',
        label: 'Unit Price',
        value: `${currencySymbol}${Number(item.unitPrice ?? matchedProd?.selling_price ?? 0).toFixed(2)}`,
      },
      ...(isRegisteredGst ? [{
        key: 'tax_rate_percent',
        label: 'GST Rate',
        value: `${item.taxPercent ?? matchedProd?.tax_rate ?? 0}%`,
      }] : []),
      {
        key: 'current_stock',
        label: 'Stock & Unit',
        value: `${item.stock ?? matchedProd?.current_stock ?? 82} ${item.unit || matchedProd?.unit_of_measure || 'BOX'}`,
      },
      ...(isRegisteredGst ? [{
        key: 'hsn_sac',
        label: 'HSN / SAC',
        value: item.hsnSac || matchedProd?.hsn_sac || matchedProd?.hsn_code || '1904',
      }] : []),
      ...(matchedProd?.sku ? [{ key: 'sku', label: 'SKU / Barcode', value: matchedProd.sku }] : []),
      ...(item.description || matchedProd?.description
        ? [{ key: 'description', label: 'Description', value: item.description || matchedProd?.description }]
        : []),
    ];

    return fallbackFields;
  };

  // Open right panel product update drawer
  const handleOpenProductEditDrawer = (item: InvoiceItem, index: number) => {
    const matchedProd = findMatchedProduct(item);

    const formData = {
      id: matchedProd?.id || item.productId || '',
      name: item.productName || matchedProd?.product_name || matchedProd?.name || '',
      sellingPrice: String(
        item.unitPrice !== '' && item.unitPrice !== undefined
          ? item.unitPrice
          : (matchedProd?.selling_price ?? matchedProd?.unit_rate ?? 0)
      ),
      isTaxInclusive: Boolean(
        item.isTaxInclusive !== undefined
          ? item.isTaxInclusive
          : (matchedProd?.is_tax_inclusive ?? false)
      ),
      taxPercent: String(
        Number(
          item.taxPercent !== undefined
            ? item.taxPercent
            : (matchedProd?.tax_rate ?? 0)
        )
      ),
      unit: item.unit || matchedProd?.unit_of_measure || matchedProd?.unit_label || 'BOX',
      hsnSac: item.hsnSac || matchedProd?.hsn_sac || matchedProd?.hsn_code || '1904',
      sku: matchedProd?.sku || '',
      imageUrl: matchedProd?.image_url || '',
      category: matchedProd?.category_name || matchedProd?.category || 'Sweets & Snacks',
      description: item.description ?? matchedProd?.description ?? '',
    };

    const catalogBaseline = matchedProd
      ? {
          id: matchedProd.id || '',
          name: matchedProd.product_name || matchedProd.name || '',
          sellingPrice: String(matchedProd.selling_price ?? matchedProd.unit_rate ?? 0),
          isTaxInclusive: Boolean(matchedProd.is_tax_inclusive ?? false),
          taxPercent: String(Number(matchedProd.tax_rate ?? 0)),
          unit: matchedProd.unit_of_measure || matchedProd.unit_label || 'BOX',
          hsnSac: matchedProd.hsn_sac || matchedProd.hsn_code || '1904',
          sku: matchedProd.sku || '',
          imageUrl: matchedProd.image_url || '',
          category: matchedProd.category_name || matchedProd.category || 'Sweets & Snacks',
          description: matchedProd.description || '',
        }
      : { ...formData, name: '' };

    setEditProductForm(formData);
    setInitialProductForm(catalogBaseline);
    setEditProductErrors({});
    setEditingTargetItemIndex(index);
    setQuickViewItemIndex(null); // close inline quickview
    setProductEditDrawerOpen(true); // open right drawer
  };

  // Save product master update and sync with invoice line item & show confirmation
  const handleSaveProductMasterUpdate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const errs: Record<string, string> = {};
    if (!editProductForm.name.trim() || editProductForm.name.trim().length < 2) {
      errs.name = 'Product name must be at least 2 characters.';
    }
    if (!editProductForm.sellingPrice || (parseFloat(String(editProductForm.sellingPrice)) || 0) <= 0) {
      errs.sellingPrice = 'Selling price is required and must be greater than 0.';
    }
    if (Object.keys(errs).length > 0) {
      setEditProductErrors(errs);
      notifyError(Object.values(errs)[0]);
      setTimeout(() => {
        if (errs.name) editProductNameInputRef.current?.focus();
        else if (errs.sellingPrice) editProductPriceInputRef.current?.focus();
      }, 50);
      return;
    }

    setUpdatingProduct(true);
    const prodId = editProductForm.id;
    const newName = editProductForm.name.trim();
    const newPrice = parseFloat(String(editProductForm.sellingPrice)) || 0;
    const newTax = parseFloat(String(editProductForm.taxPercent)) || 0;
    const newUnit = editProductForm.unit || 'BOX';
    const newHsn = editProductForm.hsnSac.trim();
    const newSku = editProductForm.sku.trim();
    const newCategory = editProductForm.category || 'Sweets & Snacks';
    const newDesc = editProductForm.description || '';

    try {
      let resolvedProdId = prodId;
      let savedServerProduct: any = null;
      const requestHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(companyId ? { 'X-Company-Id': companyId } : {}),
      };

      if (prodId && !prodId.startsWith('item-') && !prodId.startsWith('temp-')) {
        const res = await fetch(`/api/v1/products/${encodeURIComponent(prodId)}`, {
          method: 'PUT',
          headers: requestHeaders,
          body: JSON.stringify({
            name: newName,
            productName: newName,
            sellingPrice: newPrice,
            unitPrice: newPrice,
            taxRate: isRegisteredGst ? newTax : 0,
            taxPercent: isRegisteredGst ? newTax : 0,
            isTaxInclusive: isRegisteredGst ? Boolean(editProductForm.isTaxInclusive) : false,
            unitOfMeasure: newUnit,
            unit: newUnit,
            measurementType: resolveMeasurementTypeFromUnit(newUnit),
            hsnSac: newHsn,
            hsnCode: newHsn,
            sku: newSku || null,
            imageUrl: editProductForm.imageUrl || null,
            category: newCategory,
            description: newDesc,
          }),
        });
        const updatedJson = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(updatedJson?.error?.message || 'Failed to update product details.');
        }
        savedServerProduct = updatedJson?.data || null;
        if (savedServerProduct?.id) {
          resolvedProdId = savedServerProduct.id;
        }
      } else {
        const res = await fetch('/api/v1/products', {
          method: 'POST',
          headers: requestHeaders,
          body: JSON.stringify({
            name: newName,
            productName: newName,
            sellingPrice: newPrice,
            taxRate: isRegisteredGst ? newTax : 0,
            isTaxInclusive: isRegisteredGst ? Boolean(editProductForm.isTaxInclusive) : false,
            unitOfMeasure: newUnit,
            hsnSac: newHsn,
            sku: newSku || undefined,
            imageUrl: editProductForm.imageUrl || undefined,
            category: newCategory,
            description: newDesc,
          }),
        });
        const createdData = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(createdData?.error?.message || 'Failed to save product details.');
        }
        if (createdData?.data) {
          savedServerProduct = createdData.data;
          resolvedProdId = createdData.data.id;
        }
      }

      const finalName = savedServerProduct?.name || newName;
      const finalPrice = Number(savedServerProduct?.selling_price ?? newPrice);
      const finalTax = isRegisteredGst ? Number(savedServerProduct?.tax_rate ?? newTax) : 0;
      const finalInclusive = isRegisteredGst
        ? Boolean(savedServerProduct?.is_tax_inclusive ?? editProductForm.isTaxInclusive)
        : false;
      const finalUnit = savedServerProduct?.unit_of_measure || newUnit;
      const finalHsn = savedServerProduct?.hsn_sac ?? newHsn;
      const finalSku = savedServerProduct?.sku ?? newSku;
      const finalCategory = savedServerProduct?.category_name || newCategory;
      const finalDesc = savedServerProduct?.description ?? newDesc;
      const finalImageUrl = savedServerProduct?.image_url ?? (editProductForm.imageUrl || '');

      // 1. Update master products list in state
      setProducts((prev) => {
        const existing = prev.find(
          (p) =>
            (resolvedProdId && (p.id === resolvedProdId || p.id === prodId)) ||
            String(p.product_name || p.name || '').trim().toLowerCase() === finalName.toLowerCase()
        );
        if (existing) {
          return prev.map((p) =>
            p === existing
              ? {
                  ...p,
                  ...(savedServerProduct || {}),
                  id: resolvedProdId || p.id,
                  name: finalName,
                  product_name: finalName,
                  selling_price: finalPrice,
                  unit_rate: finalPrice,
                  per_kg_rate: finalPrice,
                  tax_rate: finalTax,
                  is_tax_inclusive: finalInclusive,
                  unit_of_measure: finalUnit,
                  unit_label: finalUnit,
                  hsn_sac: finalHsn,
                  hsn_code: finalHsn,
                  sku: finalSku,
                  category_name: finalCategory,
                  description: finalDesc,
                  image_url: finalImageUrl,
                }
              : p
          );
        }
        return [
          {
            ...(savedServerProduct || {}),
            id: resolvedProdId,
            name: finalName,
            product_name: finalName,
            selling_price: finalPrice,
            unit_rate: finalPrice,
            per_kg_rate: finalPrice,
            tax_rate: finalTax,
            is_tax_inclusive: finalInclusive,
            unit_of_measure: finalUnit,
            unit_label: finalUnit,
            hsn_sac: finalHsn,
            hsn_code: finalHsn,
            sku: finalSku,
            category_name: finalCategory,
            description: finalDesc,
            image_url: finalImageUrl,
          } as any,
          ...prev,
        ];
      });

      // 2. Synchronize target line item (and any duplicate row referencing the same catalog product)
      setItems((prev) =>
        prev.map((item, idx) => {
          const sameCatalogProd =
            Boolean(resolvedProdId || prodId) &&
            Boolean(item.productId) &&
            (String(item.productId) === String(resolvedProdId) || String(item.productId) === String(prodId));
          if (idx !== editingTargetItemIndex && !sameCatalogProd) return item;
          const qty = item.quantity === '' || isNaN(Number(item.quantity)) ? 1 : Number(item.quantity);
          const sub = qty * finalPrice;
          const disc = sub * ((Number(item.discountPercent) || 0) / 100);
          return {
            ...item,
            productId: resolvedProdId || prodId || item.productId,
            productName: finalName,
            unitPrice: finalPrice,
            sellingPrice: finalPrice,
            taxPercent: finalTax,
            isTaxInclusive: finalInclusive,
            unit: finalUnit,
            hsnSac: finalHsn,
            description: finalDesc,
            total: Math.max(0, sub - disc),
          };
        })
      );

      setProductEditDrawerOpen(false);
      const confMsg = `Product "${finalName}" updated successfully in catalog and synced to line item.`;
      setSuccessToastMessage(confMsg);
      notifySuccess(confMsg);
      setTimeout(() => {
        setSuccessToastMessage((curr) => (curr === confMsg ? null : curr));
      }, 6000);
    } catch (err: any) {
      console.error('Error updating product:', err);
      const msg = err?.message || 'Failed to update product master.';
      setEditProductErrors({ form: msg });
      notifyError(msg);
    } finally {
      setUpdatingProduct(false);
    }
  };

  const activePaymentMethod = useMemo(() => {
    return (
      paymentMethods.find((m) => m.id === selectedPaymentMethodId) ||
      paymentMethods.find((m) => m.name.toLowerCase() === paymentMode.toLowerCase()) ||
      paymentMethods[0]
    );
  }, [paymentMethods, selectedPaymentMethodId, paymentMode]);

  const handleSelectPaymentMethod = (id: string) => {
    setSelectedPaymentMethodId(id);
    const found = paymentMethods.find((m) => m.id === id);
    if (found) {
      setPaymentMode(found.name);
    }
  };

  // Save the entire Invoice
  const handleSaveInvoice = async () => {
    const errs: Record<string, string> = {};
    if (isEditMode && !editableInvoiceNumber.trim()) {
      errs.invoiceNumber = 'Invoice number cannot be empty.';
    }
    if (!selectedCustomer) {
      errs.customer = 'Please select or create a customer before saving.';
    }
    if (items.length === 0) {
      errs.items = 'Please add at least one product item to the invoice.';
    } else if (items.some((it) => !(Number(it.quantity) > 0))) {
      errs.items = 'Every invoice item must have a quantity greater than 0.';
    }
    if (!invoiceDate) {
      errs.invoiceDate = 'Invoice date is required.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setErrorMessage(null);

      // Determine the first error in top-to-bottom document order
      let targetEl: HTMLElement | null = null;
      let firstMsg = '';

      if (errs.invoiceNumber) {
        firstMsg = errs.invoiceNumber;
      } else if (errs.customer) {
        firstMsg = errs.customer;
        targetEl = customerSearchInputRef.current || customerCardRef.current;
        setCustomerDropdownOpen(true);
      } else if (errs.invoiceDate) {
        firstMsg = errs.invoiceDate;
        targetEl = (invoiceDateContainerRef.current?.querySelector('button, input') as HTMLElement | null) || invoiceDateContainerRef.current;
      } else if (errs.items) {
        firstMsg = errs.items;
        targetEl = productSearchInputRef.current || itemsSectionRef.current;
        setProductDropdownOpen(true);
      }

      if (firstMsg) {
        notifyError(firstMsg);
      }

      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => {
          targetEl?.focus({ preventScroll: true });
        }, 150);
      }

      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setFieldErrors({});

    const activeBank = accounts.find((a) => a.id === selectedBankId);
    const activeSig = signatures.find((s) => s.id === selectedSignatureId);

    const payload: Record<string, any> = {
      customerName: selectedCustomer?.display_name || '',
      customerId: selectedCustomer?.id === 'SHOP_SALES' ? null : (selectedCustomer?.id || null),
      placeOfSupply,
      issueDate: invoiceDate,
      dueDate,
      salesPerson,
      ...(isEditMode
        ? (editableInvoiceNumber.trim() ? { invoiceNumber: editableInvoiceNumber.trim() } : {})
        : invoiceNumberEdited && invoiceNumberSequence.trim()
          ? { invoiceNumber: `${invoiceSequencePrefix}${invoiceNumberSequence.trim()}` }
          : {}),
      subtotal: taxableAmount,
      taxTotal,
      grandTotal: roundedTotal,
      amountPaid: markFullyPaid ? roundedTotal : Number(paymentAmount || 0),
      notes,
      items: items.map((it) => ({
        ...it,
        quantity: Number(it.quantity),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        discountPercent: Math.min(100, Math.max(0, Number(it.discountPercent) || 0)),
        isTaxInclusive: Boolean(it.isTaxInclusive),
      })),
      customHeaders: { ...customHeaders, ...(salesPerson ? { 'Sales Person': salesPerson } : {}) },
      bankAccountId: activePaymentMethod?.type === 'BANK' ? (selectedBankId || null) : null,
      bankName: activePaymentMethod?.type === 'BANK' && activeBank ? activeBank.account_name : (activePaymentMethod?.bank_name || activePaymentMethod?.name || ''),
      paymentMethodId: activePaymentMethod?.id || null,
      bankDetails: (activePaymentMethod?.type === 'BANK' || activePaymentMethod?.bank_name || activePaymentMethod?.upi_id || activePaymentMethod?.qr_code_url) ? {
        bankName: activePaymentMethod.bank_name || activeBank?.account_name || activePaymentMethod.name,
        accountNumber: activePaymentMethod.account_number || '',
        ifsc: activePaymentMethod.ifsc_code || '',
        branch: activePaymentMethod.branch || '',
        accountHolder: activePaymentMethod.account_holder || '',
        upiId: activePaymentMethod.upi_id || '',
        qrCodeUrl: activePaymentMethod.qr_code_url || '',
        qrCodeData: activePaymentMethod.qr_code_data || '',
      } : null,
      qrCodeUrl: activePaymentMethod?.qr_code_url || null,
      qrCodeData: activePaymentMethod?.qr_code_data || null,
      paymentMode: paymentMode || activePaymentMethod?.name || 'Bank',
      signatureId: selectedSignatureId || null,
      signatureName: activeSig ? activeSig.signer_name : '',
      signatureImageUrl: activeSig ? activeSig.signature_image_url : '',
      termsConditions: terms,
      ewayBill,
      einvoice,
      roundOff: roundOffAmount,
      extraDiscount: extraDiscountNum,
      tdsApplicable,
      tcsApplicable,
    };

    const url = isEditMode ? `/api/v1/invoices/${initialInvoice.id}` : '/api/v1/invoices';
    const method = isEditMode ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || (isEditMode ? 'Failed to update invoice' : 'Failed to save invoice'));
      }

      const num = data.data?.invoice_number || initialInvoice?.invoice_number || '';
      if (!isEditMode && companyId && !invoiceNumberEdited) {
        const curSeq = readCachedInvoiceSequence(companyId);
        if (curSeq) {
          writeCachedInvoiceSequence(companyId, {
            ...curSeq,
            nextNumber: curSeq.nextNumber + 1,
          });
        }
      }
      const successMsg = isEditMode
        ? (num ? `Invoice ${num} updated successfully!` : 'Invoice updated successfully!')
        : (num ? `Invoice ${num} saved successfully!` : 'Invoice saved successfully!');
      notifySuccess(successMsg);
      if (isEditMode && onUpdated) {
        onUpdated(data.data);
      } else if (onCreated) {
        onCreated(data.data);
      }
    } catch (err: any) {
      const msg = err.message || (isEditMode ? 'Error updating invoice' : 'Error saving invoice');
      setErrorMessage(msg);
      notifyError(msg);
    } finally {
      setSaving(false);
    }
  };

  // Dynamic server-side product search across full catalog when typing
  const stagedProductName = stagedProduct ? (stagedProduct.product_name || stagedProduct.name || '').trim() : '';
  useEffect(() => {
    const q = productSearchQuery.trim();
    if (!q || !token || (stagedProductName && q === stagedProductName)) {
      setSearchedProducts(null);
      setSearchingProducts(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setSearchingProducts(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/products?search=${encodeURIComponent(q)}&frequent=true&limit=100`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        if (!res.ok) return;
        const json = await res.json();
        if (active) {
          const raw = Array.isArray(json.data) ? json.data : [];
          setSearchedProducts(raw.map(normalizeInvoiceProduct));
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.warn('Dynamic product search failed:', err);
        }
      } finally {
        if (active) {
          setSearchingProducts(false);
        }
      }
    }, 180);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [productSearchQuery, stagedProductName, token]);

  // Filter and sort products for the search popover with frequent billing prioritized
  const filteredProducts = useMemo(() => {
    const q = productSearchQuery.trim().toLowerCase();
    const matchesItem = (p: any) => {
      const name = String(p.product_name || p.name || '').toLowerCase();
      const matchesSearch =
        !q ||
        name.includes(q) ||
        (p.sku && String(p.sku).toLowerCase().includes(q));
      const matchesCategory =
        categoryFilter === 'ALL' ||
        (p.category_name && p.category_name.toLowerCase() === categoryFilter.toLowerCase()) ||
        (p.category && p.category.toLowerCase() === categoryFilter.toLowerCase());
      return matchesSearch && matchesCategory;
    };

    const merged: any[] = [];
    const seenIds = new Set<string>();
    if (q) {
      for (const p of searchedProducts || []) {
        if (matchesItem(p) && (!p?.id || !seenIds.has(String(p.id)))) {
          if (p?.id) seenIds.add(String(p.id));
          merged.push(p);
        }
      }
    }
    for (const p of products) {
      if (matchesItem(p) && (!p?.id || !seenIds.has(String(p.id)))) {
        if (p?.id) seenIds.add(String(p.id));
        merged.push(p);
      }
    }
    return merged.sort((a, b) => Number(b.billing_frequency || 0) - Number(a.billing_frequency || 0));
  }, [products, searchedProducts, productSearchQuery, categoryFilter]);

  return (
    <div className="-m-4 md:-m-6 h-[calc(100dvh-3.5rem)] flex flex-col overflow-hidden bg-background text-foreground">
      {/* 1. Fixed Full-page Top Action Header */}
      <header className="shrink-0 z-30 bg-card border-b border-border px-4 md:px-6 py-2.5 flex items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToList || onBack}
            className="p-1.5 rounded-lg border border-border hover:bg-accent transition-colors text-foreground cursor-pointer"
            title="Back to Invoices"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold text-foreground">
                {isEditMode ? 'Edit Invoice' : 'Create Invoice'}
              </h1>
            </div>
            <p className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">{companyName}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap justify-end">
          <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-muted border border-border">
            <span className="text-xs text-muted-foreground font-medium">Invoice #:</span>
            {isEditMode ? (
              <input
                type="text"
                value={editableInvoiceNumber}
                onChange={(e) => {
                  setEditableInvoiceNumber(e.target.value);
                  setInvoiceNumberEdited(true);
                  clearFieldError('invoiceNumber');
                }}
                placeholder="INV-0001"
                aria-label="Invoice Number"
                title="Edit invoice number (does not alter auto-sequence for future invoices)"
                className="bg-transparent text-sm font-bold font-mono text-foreground text-left focus:outline-none focus:ring-1 focus:ring-primary rounded px-0.5"
                style={{ width: `${Math.max(8, String(editableInvoiceNumber || '').length + 1)}ch` }}
              />
            ) : !sequenceReady ? (
              <span
                aria-label="Loading invoice number"
                className="inline-block h-5 w-20 rounded bg-muted-foreground/20 animate-pulse"
              />
            ) : (
              <div className="flex items-center text-sm font-bold font-mono text-foreground">
                <span>{invoiceSequencePrefix}</span>
                <input
                  type="text"
                  value={invoiceNumberSequence}
                  onChange={(e) => {
                    setInvoiceNumberSequence(e.target.value);
                    setInvoiceNumberEdited(true);
                  }}
                  aria-label="Invoice Number Sequence"
                  title="Auto-allocated from Document Sequences on save (edit only to override manually)"
                  className="bg-transparent text-sm font-bold font-mono text-foreground text-left focus:outline-none focus:ring-1 focus:ring-primary rounded px-0.5"
                  style={{ width: `${Math.max(4, String(invoiceNumberSequence || '').length + 1)}ch` }}
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-muted border border-border">
            <span className="text-xs text-muted-foreground font-medium">Total payable:</span>
            <span className="text-sm font-bold font-mono text-blue-600 dark:text-primary">
              {currencySymbol}{roundedTotal.toFixed(2)}
            </span>
          </div>

          <Button variant="cancel" size="sm" onClick={onBack} className="text-xs">
            Cancel
          </Button>

          <Button
            variant="save"
            size="sm"
            onClick={handleSaveInvoice}
            loading={saving}
            disabled={saving || items.length === 0}
            className="text-xs px-4 shadow-xs"
          >
            {isEditMode ? 'Update Invoice \u2192' : 'Save Invoice \u2192'}
          </Button>
        </div>
      </header>

      {/* Scrollable Invoice Content (clips cleanly beneath fixed header) */}
      <div className="flex-1 min-h-0 overflow-y-auto pt-2 pb-8 [scrollbar-gutter:stable]">
      {/* Error alert */}
      {errorMessage && (
        <div className="max-w-6xl mx-auto mt-4 px-4">
          <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button onClick={() => setErrorMessage(null)} className="text-xs hover:underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Confirmation alert */}
      {successToastMessage && (
        <div className="max-w-6xl mx-auto mt-3 px-4 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold">{successToastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessToastMessage(null)}
              className="text-xs text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 font-bold ml-3"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main Form Body */}
      <div className="max-w-6xl mx-auto mt-2 px-3 sm:px-4 space-y-2.5">
        {/* Sub-bar: Type selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-card border border-border rounded-lg px-3 py-1.5 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground font-medium">Type:</span>
            <div className="relative inline-flex items-center">
              <select
                value={invoiceType}
                onChange={(e: any) => setInvoiceType(e.target.value)}
                className="h-7 pl-2.5 pr-7 appearance-none rounded-md border border-border bg-muted/50 font-semibold text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
              >
                <option value="Regular">Regular Tax Invoice</option>
                <option value="Bill of Supply">Bill of Supply</option>
                <option value="Export">Export Invoice</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            </div>
          </div>
        </div>

        {/* Section 1: Customer Selection & Dates */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* Left: Customer Selection */}
          <div ref={customerCardRef} className="lg:col-span-5 bg-card border border-border rounded-lg p-3 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">Select Customer</span>
              <button
                type="button"
                onClick={() => setCustomerDrawerOpen(true)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Create Customer
              </button>
            </div>

            {selectedCustomer ? (
              <div className="p-2 rounded-md border border-blue-200 bg-blue-50/50 dark:bg-blue-950/20 dark:border-blue-900/40 flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  {selectedCustomer.image_url ? (
                    <img
                      src={selectedCustomer.image_url}
                      alt=""
                      className="w-9 h-9 rounded-full object-cover border border-blue-200 shrink-0 bg-card shadow-2xs"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-blue-200 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 font-bold text-xs flex items-center justify-center shrink-0">
                      {selectedCustomer.display_name.charAt(0)}
                    </div>
                  )}
                  <div>
                    {(() => {
                      const rawCustId =
                        selectedCustomer.org_record_id ||
                        selectedCustomer.public_id ||
                        selectedCustomer.id;
                      const hasValidCustLink =
                        Boolean(rawCustId) &&
                        !['SHOP_SALES', 'EXISTING_CUST'].includes(String(rawCustId));
                      if (hasValidCustLink) {
                        return (
                          <a
                            href={`#/customers/${encodeURIComponent(String(rawCustId))}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open customer details in new tab"
                            className="inline-flex items-center gap-1 font-bold text-xs text-blue-950 dark:text-blue-200 hover:text-primary hover:underline transition-colors"
                          >
                            <span>{selectedCustomer.display_name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                          </a>
                        );
                      }
                      return (
                        <div className="font-bold text-xs text-blue-950 dark:text-blue-200">
                          {selectedCustomer.display_name}
                        </div>
                      );
                    })()}
                    <div className="text-[11px] text-blue-800 dark:text-blue-300">
                      {selectedCustomer.phone} {selectedCustomer.email ? `• ${selectedCustomer.email}` : ''}
                    </div>
                    {selectedCustomer.gstin && (
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">GSTIN: {selectedCustomer.gstin}</div>
                    )}
                    {selectedCustomer.billing_address && (
                      <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{selectedCustomer.billing_address}</div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => applySelectedCustomer(null)}
                  className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  ref={customerSearchInputRef}
                  type="text"
                  placeholder="Search customers by name, company, GSTIN, phone..."
                  value={customerSearchQuery}
                  onChange={(e) => {
                    setCustomerSearchQuery(e.target.value);
                    setCustomerDropdownOpen(true);
                    clearFieldError('customer');
                  }}
                  onFocus={() => setCustomerDropdownOpen(true)}
                  className={`w-full h-8 pl-8 pr-3 rounded-md border ${
                    fieldErrors.customer
                      ? 'border-destructive ring-1 ring-destructive/40 bg-destructive/5'
                      : 'border-border bg-muted/50'
                  } text-xs focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500`}
                />

                {customerDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setCustomerDropdownOpen(false)} />
                    <div className="absolute left-0 top-full mt-1 w-full bg-card border border-border rounded-xl shadow-xl z-40 max-h-56 overflow-y-auto p-1 text-xs">
                      {/* Shop Sales — always first */}
                      <div
                        onClick={() => {
                          const walkIn = customers.find(
                            (c) =>
                              c.customer_code === 'CUST-001' ||
                              c.customer_code === 'SHOP' ||
                              (c.display_name && c.display_name.toLowerCase().includes('walk-in')) ||
                              (c.display_name && c.display_name.toLowerCase().includes('shop'))
                          );
                          applySelectedCustomer({
                            id: walkIn ? walkIn.id : 'SHOP_SALES',
                            display_name: walkIn ? walkIn.display_name : 'Shop Sales',
                            customer_code: walkIn?.customer_code || 'SHOP',
                            phone: walkIn?.phone || '',
                            email: walkIn?.email || '',
                            gstin: walkIn?.gstin || '',
                            billing_address: walkIn?.billing_address || '',
                            default_discount_percent: walkIn?.default_discount_percent ?? 0,
                            customer_type: 'RETAIL',
                            image_url: null,
                          } as any);
                          setCustomerDropdownOpen(false);
                          clearFieldError('customer');
                        }}
                        className="p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-primary/10 cursor-pointer flex items-center gap-2.5 border-b border-border mb-1"
                      >
                        <div className="w-7 h-7 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 font-bold text-[10px] flex items-center justify-center shrink-0">S</div>
                        <div>
                          <div className="font-semibold text-foreground">Shop Sales</div>
                          <div className="text-[11px] text-muted-foreground">Walk-in / General counter sale</div>
                        </div>
                      </div>
                      {customerSearchQuery.trim() && searchingCustomers && (
                        <div className="px-2.5 py-1.5 text-[11px] text-muted-foreground border-b border-border/50">
                          Searching all contacts...
                        </div>
                      )}
                      {visibleCustomers.map((c) => (
                          <div
                            key={c.id}
                            onClick={() => {
                              applySelectedCustomer(c);
                              setCustomerDropdownOpen(false);
                              clearFieldError('customer');
                            }}
                            className="p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-primary/10 cursor-pointer flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {c.image_url ? (
                                <img
                                  src={c.image_url}
                                  alt=""
                                  className="w-7 h-7 rounded-full object-cover border border-border shrink-0 bg-card shadow-2xs"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                  {(c.display_name || '?').charAt(0)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-semibold text-foreground truncate">{c.display_name}</div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {[
                                    c.legal_name && c.legal_name.trim().toLowerCase() !== String(c.display_name || '').trim().toLowerCase()
                                      ? c.legal_name
                                      : null,
                                    c.phone || c.email,
                                  ]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </div>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-muted-foreground uppercase shrink-0 ml-2">{c.customer_type}</span>
                          </div>
                        ))}
                      {customerSearchQuery.trim() && !searchingCustomers && visibleCustomers.length === 0 && (
                        <div className="p-2.5 text-center text-muted-foreground text-[11px]">
                          No contacts matching "{customerSearchQuery.trim()}"
                        </div>
                      )}
                      <div
                        onClick={() => {
                          setCustomerDropdownOpen(false);
                          setCustomerDrawerOpen(true);
                        }}
                        className="p-2 text-center text-blue-600 font-semibold hover:bg-blue-50 dark:hover:bg-primary/10 cursor-pointer border-t border-border rounded-b-lg"
                      >
                        + Add New Customer
                      </div>
                    </div>
                  </>
                )}
                <InlineError message={fieldErrors.customer} />
              </div>
            )}
          </div>

          {/* Right: Dates & Sales Person */}
          <div className="lg:col-span-7 bg-card border border-border rounded-lg p-3 shadow-2xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div ref={invoiceDateContainerRef}>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Invoice Date
                </label>
                <DatePicker
                  value={invoiceDate}
                  onChange={(val) => {
                    setInvoiceDate(val);
                    invoiceDateEditedRef.current = true;
                    clearFieldError('invoiceDate');
                    if (!initialInvoice && !dueDateEdited && val) {
                      setDueDate(addDaysToIsoDate(val, 1));
                      clearFieldError('dueDate');
                    }
                  }}
                  presets={[
                    { label: "Today", daysOffset: 0 },
                    { label: "Yesterday", daysOffset: -1 },
                  ]}
                  aria-invalid={Boolean(fieldErrors.invoiceDate)}
                />
                <InlineError message={fieldErrors.invoiceDate} />
              </div>

              <div ref={dueDateContainerRef}>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Due Date
                </label>
                <DatePicker
                  value={dueDate}
                  onChange={(val) => {
                    setDueDate(val);
                    dueDateEditedRef.current = true;
                    setDueDateEdited(true);
                    clearFieldError('dueDate');
                  }}
                  presets={[
                    { label: "+1 Day", daysOffset: 1 },
                    { label: "+7 Days", daysOffset: 7 },
                    { label: "+15 Days", daysOffset: 15 },
                    { label: "+30 Days", daysOffset: 30 },
                    { label: "+45 Days", daysOffset: 45 },
                  ]}
                  aria-invalid={Boolean(fieldErrors.dueDate)}
                />
                <InlineError message={fieldErrors.dueDate} />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                  Sales Person (User)
                </label>
                <div className="relative flex items-center">
                  <select
                    value={salesPerson}
                    onChange={(e) => setSalesPerson(e.target.value)}
                    className="w-full h-8 pl-2.5 pr-8 appearance-none rounded-md border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="">Select Sales Person (User)...</option>
                    {salesPersonsList.map((sp) => {
                      const name = (sp.displayName || sp.name || sp.email || '').trim();
                      const email = (sp.email || '').trim();
                      const role = typeof sp.role_name === 'string'
                        ? sp.role_name.trim()
                        : (typeof sp.role?.name === 'string' ? sp.role.name.trim() : '');

                      let label = name || email || 'User';
                      if (role) {
                        const nameLower = label.toLowerCase();
                        const roleLower = role.toLowerCase();
                        if (!nameLower.includes(roleLower)) {
                          label = `${label} (${role})`;
                        }
                      }

                      return (
                        <option key={sp.id || sp.email || sp.name} value={sp.name}>
                          {label}
                        </option>
                      );
                    })}
                    {salesPerson && !salesPersonsList.some((s) => s.name === salesPerson) && (
                      <option value={salesPerson}>{salesPerson}</option>
                    )}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Products & Services Line Items Table */}
        <div ref={itemsSectionRef} className="bg-card border border-border rounded-xl p-3.5 shadow-2xs space-y-3">
          {/* Sticky Header & Product Search / Stage / Add Bar */}
          <div className="sticky top-0 z-20 bg-card -mx-3.5 -mt-3.5 px-3.5 pt-3 pb-2.5 border-b border-border/60 rounded-t-xl space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/40">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-blue-600" />
                <h2 className="text-sm font-bold text-foreground">Products &amp; Services</h2>
                <span className="text-[11px] text-muted-foreground hidden sm:inline">&bull; Select product, set quantity, and click Add to Bill</span>
              </div>
              {items.length > 0 && (
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {items.length} {items.length === 1 ? 'item' : 'items'} added
                </span>
              )}
            </div>

            {/* Product Fast Search, Stage Selection, Quantity & Add to Bill */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative inline-flex items-center">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-36 h-8 pl-2.5 pr-8 appearance-none rounded-md border border-border bg-muted/50 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="ALL">All Categories</option>
                  <option value="Sweets & Snacks">Sweets &amp; Snacks</option>
                  <option value="Raw Millets & Grains">Millets &amp; Grains</option>
                  <option value="Beverages">Beverages</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              </div>

              {/* Search box (+ Create Product sits at the top of the dropdown list) */}
              <div className="relative w-64 sm:w-80">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  ref={productSearchInputRef}
                  type="text"
                  placeholder="Search or scan barcode..."
                  value={productSearchQuery}
                  onChange={(e) => {
                    setProductSearchQuery(e.target.value);
                    if (stagedProduct) {
                      setStagedProduct(null);
                    }
                    setProductDropdownOpen(true);
                  }}
                  onFocus={() => setProductDropdownOpen(true)}
                  className={`w-full h-8 pl-8 ${stagedProduct ? 'pr-7 border-blue-500 ring-1 ring-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20 font-medium' : 'pr-3 border-border bg-muted/50'} rounded-md border text-xs focus:bg-card focus:outline-none focus:ring-1 focus:ring-blue-500`}
                />
                {stagedProduct && (
                  <button
                    type="button"
                    onClick={() => {
                      setStagedProduct(null);
                      setProductSearchQuery('');
                      setProductDropdownOpen(true);
                      productSearchInputRef.current?.focus();
                    }}
                    title="Clear selected product"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Inline Autocomplete popover with + Create Product at top */}
                {productDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setProductDropdownOpen(false)} />
                    <div className="absolute left-0 top-full mt-1 w-80 sm:w-96 bg-card border border-border rounded-xl shadow-xl z-40 max-h-72 overflow-y-auto p-1.5 text-xs">
                      {/* + Create Product pinned at top of dropdown */}
                      <button
                        type="button"
                        onClick={() => {
                          setProductDropdownOpen(false);
                          setProductDrawerOpen(true);
                        }}
                        className="w-full p-2 text-left text-primary font-bold hover:bg-blue-50 dark:hover:bg-primary/10 cursor-pointer border-b border-border/60 rounded-t-lg flex items-center gap-1.5 mb-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Create Product</span>
                      </button>

                      <div className="px-2 py-1 text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center justify-between border-b border-border/40 mb-1">
                        <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                          <Sparkles className="h-3 w-3" />
                          {productSearchQuery && !stagedProduct ? 'Matching Products' : 'Frequently Billed Products'}
                        </span>
                        <span className="font-normal text-muted-foreground">Click to select</span>
                      </div>

                      {filteredProducts.map((p) => {
                        const alreadyInBill = Boolean(findDuplicateInvoiceItem(items, p));
                        const isSelected = stagedProduct?.id === p.id;
                        return (
                          <div
                            key={p.id}
                            onClick={() => selectProductForEntry(p)}
                            className={`p-2 rounded-lg cursor-pointer flex items-center justify-between border-b border-border/40 last:border-0 ${
                              isSelected
                                ? 'bg-blue-50 dark:bg-primary/15 border-blue-200 dark:border-primary/40'
                                : 'hover:bg-blue-50 dark:hover:bg-primary/10'
                            }`}
                          >
                            <div>
                              <div className="font-semibold text-foreground flex items-center gap-1.5">
                                <span>{p.product_name || p.name}</span>
                                {Number(p.billing_frequency || 0) > 0 && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 font-medium">
                                    Frequent
                                  </span>
                                )}
                                {alreadyInBill && (
                                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold border border-amber-300/60 dark:border-amber-800">
                                    In Invoice
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                                <span className="text-emerald-600 font-medium">
                                  Avail qty: {p.stock || 82} {p.unit_of_measure || p.unit_label || 'BOX'}
                                </span>
                                {isRegisteredGst && (p.hsn_code || p.hsn_sac) && <span>HSN: {p.hsn_code || p.hsn_sac}</span>}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-foreground font-mono">
                                {currencySymbol}
                                {Number(p.selling_price || p.unit_rate || 0).toFixed(2)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {filteredProducts.length === 0 && (
                        <div className="p-3 text-center text-muted-foreground text-xs">
                          {searchingProducts ? 'Searching products...' : <>No product matching &ldquo;{productSearchQuery}&rdquo;</>}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <input
                ref={quickQtyInputRef}
                type="text"
                inputMode="decimal"
                value={quickQty}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  if (val === '' || /^\d*\.?\d*$/.test(val)) {
                    setQuickQty(val);
                  }
                }}
                onBlur={() => {
                  if (quickQty !== '' && Number.isFinite(Number(quickQty)) && Number(quickQty) > 0) {
                    setQuickQty(Number(quickQty));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (stagedProduct) {
                      addItemFromProduct(stagedProduct);
                    } else {
                      setProductDropdownOpen(true);
                      productSearchInputRef.current?.focus();
                    }
                  }
                }}
                onFocus={(e) => e.target.select()}
                className="w-16 h-8 px-1.5 text-center rounded-md border border-border bg-muted/50 text-xs font-semibold focus:bg-card focus:outline-none focus:ring-1 focus:ring-primary"
                title="Quantity to add"
                aria-label="Product Quantity"
              />

              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (stagedProduct) {
                    addItemFromProduct(stagedProduct);
                  } else {
                    setProductDropdownOpen(true);
                    productSearchInputRef.current?.focus();
                    notifyWarning('Select a product from the list first, then click Add to Bill.');
                  }
                }}
                className="btn-save h-8 px-3 text-xs font-semibold whitespace-nowrap shadow-xs cursor-pointer"
              >
                + Add to Bill
              </Button>

              {stagedProduct && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[11px] text-blue-800 dark:text-blue-200">
                  <span className="font-semibold truncate max-w-[180px]">
                    Selected: {stagedProduct.product_name || stagedProduct.name}
                  </span>
                  <span className="font-mono text-blue-600 dark:text-blue-300">
                    ({currencySymbol}{Number(stagedProduct.selling_price || stagedProduct.unit_rate || 0).toFixed(2)} / {stagedProduct.unit_of_measure || stagedProduct.unit_label || 'BOX'})
                  </span>
                </div>
              )}
            </div>
          </div>

          {fieldErrors.items && (
            <div className="pt-1">
              <InlineError message={fieldErrors.items} />
            </div>
          )}

          {/* Line Items Table */}
          <div className={`rounded-lg border ${
            fieldErrors.items ? 'border-destructive ring-1 ring-destructive/40' : 'border-border'
          } overflow-x-auto`}>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-muted/50/40 border-b border-border text-muted-foreground font-medium">
                  <th className="py-2 px-2.5">Product Name</th>
                  <th className="py-2 px-2.5 w-24">Quantity</th>
                  <th className="py-2 px-2.5 w-24">Unit Price</th>
                  <th className="py-2 px-2.5 w-24">Discount (%)</th>
                  {isRegisteredGst && <th className="py-2 px-2.5 w-20">GST (%)</th>}
                  <th className="py-2 px-2.5 w-28 text-right">Total</th>
                  <th className="py-2 px-1.5 w-8 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {items.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      highlightedItemId === item.id
                        ? 'bg-amber-50/90 dark:bg-amber-950/35 ring-1 ring-inset ring-amber-400/70'
                        : 'hover:bg-accent/50 dark:hover:bg-muted/20'
                    }`}
                  >
                    <td className="py-2 px-2.5">
                      {/* Product Name & Quick View Icon */}
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const matched = findMatchedProduct(item);
                          return matched?.image_url ? (
                            <img
                              src={matched.image_url}
                              alt=""
                              className="w-7 h-7 rounded-md object-contain border border-border shrink-0 bg-card p-0.5"
                            />
                          ) : null;
                        })()}
                        <button
                          type="button"
                          onClick={(e) => handleToggleInlineQuickView(idx, e)}
                          className="font-semibold text-xs text-foreground hover:text-primary transition-colors cursor-pointer text-left focus:outline-none"
                          title="Click to view product details"
                        >
                          {item.productName || 'Select Product'}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggleInlineQuickView(idx, e)}
                          className={`p-1 rounded-md transition-all cursor-pointer inline-flex items-center justify-center ${
                            quickViewItemIndex === idx
                              ? 'bg-primary text-primary-foreground shadow-2xs ring-1 ring-primary'
                              : 'text-muted-foreground hover:text-primary hover:bg-primary/10'
                          }`}
                          title="Quick View product glance"
                          aria-label="Quick View"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProductEditDrawer(item, idx);
                          }}
                          className="p-1 rounded-md text-muted-foreground hover:text-blue-600 hover:bg-blue-500/10 transition-colors cursor-pointer inline-flex items-center justify-center"
                          title="Edit catalog product details"
                          aria-label="Edit product details"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* Optional Description */}
                      <div className="mt-0.5">
                        <input
                          type="text"
                          value={item.description || ''}
                          onChange={(e) => updateItem(idx, { description: e.target.value })}
                          placeholder="Add description (optional)..."
                          className="w-full text-[11px] text-muted-foreground bg-transparent border-b border-transparent hover:border-border dark:hover:border-border/60 focus:border-blue-400 focus:bg-white/60 dark:focus:bg-muted/40 rounded px-1 py-0.5 focus:outline-none transition-colors placeholder:text-muted-foreground/60"
                        />
                      </div>

                      {/* Stock & HSN badge */}
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5 px-1">
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.2 rounded">
                          Stock: {item.stock || 82} {item.unit || 'BOX'}
                        </span>
                        {isRegisteredGst && item.hsnSac && <span>HSN: {item.hsnSac}</span>}
                        {isRegisteredGst && Number(item.taxPercent) > 0 && (
                          <button
                            type="button"
                            onClick={() => updateItem(idx, { isTaxInclusive: !item.isTaxInclusive })}
                            className={`px-1.5 py-0.2 rounded font-medium cursor-pointer transition-colors ${
                              item.isTaxInclusive
                                ? 'bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                                : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                            title="Click to toggle whether unit price already includes GST"
                          >
                            {item.isTaxInclusive ? `Incl. ${item.taxPercent}% GST` : `+${item.taxPercent}% GST`}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2.5">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.quantity}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            if (val === '' || /^\d*\.?\d*$/.test(val)) {
                              updateItem(idx, { quantity: val });
                            }
                          }}
                          onBlur={() => {
                            if (
                              item.quantity !== '' &&
                              Number.isFinite(Number(item.quantity)) &&
                              Number(item.quantity) > 0
                            ) {
                              updateItem(idx, { quantity: Number(item.quantity) });
                            }
                          }}
                          onFocus={(e) => e.target.select()}
                          className="w-14 h-7 px-1.5 text-center rounded border border-border bg-white dark:bg-muted font-semibold text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        />
                        <span className="text-[11px] text-muted-foreground">{item.unit}</span>
                      </div>
                    </td>
                    <td className="py-2 px-2.5">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.unitPrice}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') {
                            updateItem(idx, { unitPrice: '' });
                          } else {
                            const parsed = parseFloat(val);
                            updateItem(idx, { unitPrice: isNaN(parsed) ? '' : parsed });
                          }
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-20 h-7 px-1.5 text-right rounded border border-border bg-white dark:bg-muted font-mono text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                      />
                    </td>
                    <td className="py-2 px-2.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={item.discountPercent}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') {
                            updateItem(idx, { discountPercent: '' });
                          } else {
                            const parsed = parseFloat(val);
                            updateItem(idx, {
                              discountPercent: isNaN(parsed) ? '' : Math.min(100, Math.max(0, parsed)),
                            });
                          }
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-14 h-7 px-1.5 text-right rounded border border-border bg-white dark:bg-muted font-mono text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                      />
                    </td>
                    {isRegisteredGst && (
                      <td className="py-2 px-2.5">
                        <select
                          value={String(Number(item.taxPercent || 0))}
                          onChange={(e) => updateItem(idx, { taxPercent: parseFloat(e.target.value) || 0 })}
                          className="h-7 text-xs text-right rounded border border-border bg-white dark:bg-muted px-1 font-mono focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                        >
                          <option value="0">0%</option>
                          <option value="5">5%</option>
                          <option value="12">12%</option>
                          <option value="18">18%</option>
                          <option value="28">28%</option>
                        </select>
                      </td>
                    )}
                    <td className="py-2 px-2.5 text-right font-mono font-bold text-foreground">
                      {currencySymbol}
                      {item.total.toFixed(2)}
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                        title="Remove Item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={isRegisteredGst ? 7 : 6} className="py-6 text-center text-muted-foreground">
                      No items added yet. Use the search bar above to add products to this bill.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground pt-3 border-t border-border/40">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">Items in Bill:</span>
              <span className="px-2 py-0.5 rounded-full bg-muted font-bold text-foreground text-[11px]">
                {items.length}
              </span>
            </div>

            {/* "Apply discount(%) to all items" text box visible all the time */}
            <div className="flex items-center gap-2 bg-blue-50/70 dark:bg-blue-950/20 px-3 py-1.5 rounded-lg border border-blue-200/80 dark:border-blue-900/40">
              <label
                htmlFor="apply-bulk-discount-input"
                className="font-semibold text-foreground flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>Apply discount(%) to all items:</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="apply-bulk-discount-input"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  placeholder="0"
                  value={bulkDiscount}
                  onChange={(e) => handleBulkDiscountChange(e.target.value)}
                  className="w-20 h-7 pl-2.5 pr-6 text-right rounded border border-border bg-card font-semibold text-xs text-foreground focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
                <span className="absolute right-2 text-[11px] font-bold text-muted-foreground pointer-events-none">%</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyBulkDiscountToAll(bulkDiscount)}
                className="h-7 px-2.5 text-[11px] font-semibold bg-card text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200 dark:border-blue-900/50 shadow-2xs cursor-pointer"
              >
                Apply
              </Button>
            </div>
          </div>
        </div>

        {/* Section 3: Notes, Banking, Signatures, and Totals */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* Left: Notes, Terms, E-waybill, E-invoice */}
          <div className="lg:col-span-6 space-y-2.5">
            {/* Notes Accordion */}
            <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-1.5">
              <div
                onClick={() => setNotesOpen(!notesOpen)}
                className="flex items-center justify-between cursor-pointer"
              >
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-blue-600" /> Customer Notes
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${notesOpen ? 'rotate-180' : ''}`} />
              </div>
              {notesOpen && (
                <Textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter notes for customer (e.g. Thanks for your business)..."
                />
              )}
            </div>

            {/* Terms & Conditions */}
            <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-1.5">
              <div
                onClick={() => setTermsOpen(!termsOpen)}
                className="flex items-center justify-between cursor-pointer"
              >
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" /> Terms &amp; Conditions
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${termsOpen ? 'rotate-180' : ''}`} />
              </div>
              {termsOpen && (
                <Textarea
                  rows={2}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  placeholder="Specify payment terms, return policy, warranty..."
                />
              )}
            </div>

            {/* Compliance Toggles */}
            <div className="bg-card border border-border rounded-lg p-2.5 shadow-2xs flex items-center justify-between gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                <Checkbox
                  checked={ewayBill}
                  onCheckedChange={(checked) => setEwayBill(Boolean(checked))}
                />
                <span>Generate E-Waybill</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                <Checkbox
                  checked={einvoice}
                  onCheckedChange={(checked) => setEinvoice(Boolean(checked))}
                />
                <span>Generate E-Invoice</span>
              </label>
            </div>
          </div>

          {/* Right: Totals, Banking Account, Payment Record, Digital Signature */}
          <div className="lg:col-span-6 space-y-2.5">
            {/* Totals Summary Card */}
            <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-2 text-xs">
              {hasTaxInclusiveItems ? (
                <>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Total Amount</span>
                    <span className="font-mono font-semibold text-foreground">
                      {currencySymbol}
                      {itemsGrossTotalInclGst.toFixed(2)}
                    </span>
                  </div>

                  {itemsDiscountTotal > 0 && (
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Item Discount</span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        - {currencySymbol}{itemsDiscountTotal.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-muted-foreground gap-2">
                      <div className="flex items-center gap-1.5">
                        <span>{itemsDiscountTotal > 0 ? 'Overall Discount' : 'Overall Discount'}</span>
                        <div className="inline-flex rounded border border-border overflow-hidden text-[10px]">
                          <button
                            type="button"
                            onClick={() => {
                              setExtraDiscountMode('PERCENT');
                              setExtraDiscount((prev) => {
                                const n = Number(prev || 0);
                                return n > 100 ? 0 : n;
                              });
                            }}
                            className={`px-1.5 py-0.5 font-semibold cursor-pointer ${
                              extraDiscountMode === 'PERCENT'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            %
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtraDiscountMode('FLAT')}
                            className={`px-1.5 py-0.5 font-semibold cursor-pointer ${
                              extraDiscountMode === 'FLAT'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {currencySymbol}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>- {extraDiscountMode === 'FLAT' ? currencySymbol : ''}</span>
                        <input
                          type="number"
                          min="0"
                          max={extraDiscountMode === 'PERCENT' ? 100 : undefined}
                          step="any"
                          aria-label="Overall Discount"
                          value={extraDiscount}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') {
                              setExtraDiscount('');
                            } else {
                              const parsed = parseFloat(val);
                              const clamped = isNaN(parsed)
                                ? ''
                                : extraDiscountMode === 'PERCENT'
                                ? Math.min(100, Math.max(0, parsed))
                                : Math.max(0, parsed);
                              setExtraDiscount(clamped);
                            }
                          }}
                          onFocus={(e) => e.target.select()}
                          className="w-16 h-6 px-1.5 text-right rounded border border-border bg-muted/40 font-mono text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        />
                        {extraDiscountMode === 'PERCENT' && <span className="font-mono">%</span>}
                      </div>
                    </div>
                    {extraDiscountMode === 'PERCENT' && extraDiscountNum > 0 && (
                      <div className="text-right text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                        - {currencySymbol}{extraDiscountNum.toFixed(2)}
                      </div>
                    )}
                  </div>

                  <div className="rounded-md border border-border bg-muted/30 p-2 space-y-1">
                    <div className="text-[10px] font-semibold text-muted-foreground">
                      GST Breakup (Post-Discount)
                    </div>
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Taxable Total</span>
                      <span className="font-mono font-semibold text-foreground">
                        {currencySymbol}{taxableAmount.toFixed(2)}
                      </span>
                    </div>
                    {!isInterState ? (
                      <>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Central GST (CGST)</span>
                          <span className="font-mono font-semibold text-foreground">
                            {currencySymbol}{cgstDisplay.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>State GST (SGST)</span>
                          <span className="font-mono font-semibold text-foreground">
                            {currencySymbol}{sgstDisplay.toFixed(2)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Integrated GST (IGST 100%)</span>
                        <span className="font-mono font-semibold text-foreground">
                          {currencySymbol}{taxTotal.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>{isRegisteredGst ? 'Grand Total' : 'Subtotal'}</span>
                    <span className="font-mono font-semibold text-foreground">
                      {currencySymbol}
                      {itemsGrossTotal.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Discount</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {itemsDiscountTotal > 0 ? `- ${currencySymbol}${itemsDiscountTotal.toFixed(2)}` : `${currencySymbol}0.00`}
                    </span>
                  </div>

                  {isRegisteredGst && (
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>Taxable Total</span>
                      <span className="font-mono font-semibold text-foreground">
                        {currencySymbol}
                        {taxableAmount.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-muted-foreground gap-2">
                      <div className="flex items-center gap-1.5">
                        <span>Overall Discount</span>
                        <div className="inline-flex rounded border border-border overflow-hidden text-[10px]">
                          <button
                            type="button"
                            onClick={() => {
                              setExtraDiscountMode('PERCENT');
                              setExtraDiscount((prev) => {
                                const n = Number(prev || 0);
                                return n > 100 ? 0 : n;
                              });
                            }}
                            className={`px-1.5 py-0.5 font-semibold cursor-pointer ${
                              extraDiscountMode === 'PERCENT'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            %
                          </button>
                          <button
                            type="button"
                            onClick={() => setExtraDiscountMode('FLAT')}
                            className={`px-1.5 py-0.5 font-semibold cursor-pointer ${
                              extraDiscountMode === 'FLAT'
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-muted/40 text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {currencySymbol}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>- {extraDiscountMode === 'FLAT' ? currencySymbol : ''}</span>
                        <input
                          type="number"
                          min="0"
                          max={extraDiscountMode === 'PERCENT' ? 100 : undefined}
                          step="any"
                          aria-label="Overall Discount"
                          value={extraDiscount}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') {
                              setExtraDiscount('');
                            } else {
                              const parsed = parseFloat(val);
                              const clamped = isNaN(parsed)
                                ? ''
                                : extraDiscountMode === 'PERCENT'
                                ? Math.min(100, Math.max(0, parsed))
                                : Math.max(0, parsed);
                              setExtraDiscount(clamped);
                            }
                          }}
                          onFocus={(e) => e.target.select()}
                          className="w-16 h-6 px-1.5 text-right rounded border border-border bg-muted/40 font-mono text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                        />
                        {extraDiscountMode === 'PERCENT' && <span className="font-mono">%</span>}
                      </div>
                    </div>
                    {extraDiscountMode === 'PERCENT' && extraDiscountNum > 0 && (
                      <div className="text-right text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                        - {currencySymbol}{extraDiscountNum.toFixed(2)}
                      </div>
                    )}
                  </div>

                  {/* GST Tax Breakdown */}
                  {isRegisteredGst && (
                    !isInterState ? (
                      <>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>Central GST (CGST)</span>
                          <span className="font-mono font-semibold text-foreground">
                            {currencySymbol}{cgstDisplay.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <span>State GST (SGST)</span>
                          <span className="font-mono font-semibold text-foreground">
                            {currencySymbol}{sgstDisplay.toFixed(2)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>Integrated GST (IGST 100%)</span>
                        <span className="font-mono font-semibold text-foreground">
                          {currencySymbol}{taxTotal.toFixed(2)}
                        </span>
                      </div>
                    )
                  )}
                </>
              )}

              <div className="flex items-center justify-between text-muted-foreground pt-0.5">
                <div className="flex items-center gap-1.5">
                  <span>Round Off</span>
                  <Checkbox
                    checked={roundOff}
                    onCheckedChange={(checked) => setRoundOff(Boolean(checked))}
                  />
                </div>
                <span className="font-mono">{roundOffAmount >= 0 ? `+${roundOffAmount}` : roundOffAmount}</span>
              </div>

              <div className="pt-1.5 border-t border-border flex items-center justify-between">
                <span className="font-bold text-sm text-foreground">Total Amount</span>
                <span className="font-mono font-extrabold text-base text-blue-600 dark:text-primary">
                  {currencySymbol}
                  {roundedTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment Method Selection */}
            <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> Payment Method
                </span>
                {activePaymentMethod && (
                  <Badge tone="primary" size="sm" className="text-[10px] font-mono">
                    {activePaymentMethod.type}
                  </Badge>
                )}
              </div>
              <div className="relative flex items-center">
                <select
                  value={selectedPaymentMethodId}
                  onChange={(e) => handleSelectPaymentMethod(e.target.value)}
                  className="w-full h-8 pl-2.5 pr-8 appearance-none rounded-md border border-border bg-muted/50 text-xs font-medium text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  {paymentMethods
                    .filter((m) => m.enabled !== false)
                    .map((method) => (
                      <option key={method.id} value={method.id}>
                        {method.name} {method.is_default ? '★ (Default)' : ''}
                      </option>
                    ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              </div>

              {activePaymentMethod?.details && (
                <div className="text-[11px] text-muted-foreground bg-muted/30 p-2 rounded border border-border/50">
                  {activePaymentMethod.details}
                </div>
              )}

              {/* Configured Bank Details (Shared along with invoice) */}
              {(activePaymentMethod?.bank_name || activePaymentMethod?.ifsc_code || activePaymentMethod?.account_number || activePaymentMethod?.branch || activePaymentMethod?.account_holder) && (
                <div className="p-2.5 rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[11px] text-blue-900 dark:text-blue-200">
                    <Building2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Bank Details Shared on Invoice:</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                    {activePaymentMethod.bank_name && (
                      <div><span className="font-semibold text-slate-500">Bank:</span> {activePaymentMethod.bank_name}</div>
                    )}
                    {activePaymentMethod.account_number && (
                      <div><span className="font-semibold text-slate-500">A/C No:</span> {activePaymentMethod.account_number}</div>
                    )}
                    {activePaymentMethod.ifsc_code && (
                      <div><span className="font-semibold text-slate-500">IFSC:</span> <span className="font-mono font-bold text-foreground">{activePaymentMethod.ifsc_code}</span></div>
                    )}
                    {activePaymentMethod.branch && (
                      <div><span className="font-semibold text-slate-500">Branch:</span> {activePaymentMethod.branch}</div>
                    )}
                    {activePaymentMethod.account_holder && (
                      <div className="col-span-2"><span className="font-semibold text-slate-500">Person / Holder:</span> {activePaymentMethod.account_holder}</div>
                    )}
                    {activePaymentMethod.upi_id && (
                      <div className="col-span-2"><span className="font-semibold text-slate-500">UPI / GPay:</span> {activePaymentMethod.upi_id}</div>
                    )}
                  </div>
                </div>
              )}

              {activePaymentMethod?.qr_code_url && (
                <div className="flex items-center gap-2.5 p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
                  <div className="p-0.5 bg-white rounded border border-emerald-300 dark:border-emerald-700 shadow-2xs shrink-0">
                    <img
                      src={activePaymentMethod.qr_code_url}
                      alt="Payment QR"
                      className="h-9 w-9 object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        Payment QR Code Active
                      </span>
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      Scannable QR will be printed on invoice for instant UPI payments
                    </p>
                  </div>
                </div>
              )}

              {/* Show Deposit Bank Account selector when Payment Method type is BANK */}
              {activePaymentMethod?.type === 'BANK' && accounts.length > 0 && (
                <div className="pt-2 border-t border-border/50 space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block">
                    Deposit Bank Account
                  </label>
                  <div className="relative flex items-center">
                    <select
                      value={selectedBankId}
                      onChange={(e) => setSelectedBankId(e.target.value)}
                      className="w-full h-7 pl-2 pr-7 appearance-none rounded border border-border bg-muted/40 text-xs font-medium text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.account_name} &bull; {acc.account_code}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
              )}
            </div>

            {/* Add Payment Box */}
            <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" /> Add Payment
                </span>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 cursor-pointer">
                  <Checkbox
                    checked={markFullyPaid}
                    onCheckedChange={(checked) => setMarkFullyPaid(Boolean(checked))}
                  />
                  <span>Mark as fully paid</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <label className="text-[10px] text-muted-foreground">Amount Paid</label>
                    {Number(paymentAmount || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMarkFullyPaid(false);
                          setPaymentAmount(0);
                        }}
                        title="Clear / delete already paid amount"
                        className="inline-flex items-center gap-0.5 text-[10px] font-medium text-destructive hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                        <span>Clear</span>
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={paymentAmount}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '') {
                        setPaymentAmount('');
                      } else {
                        const parsed = parseFloat(val);
                        setPaymentAmount(isNaN(parsed) ? '' : Math.max(0, parsed));
                      }
                    }}
                    onFocus={(e) => e.target.select()}
                    className="w-full h-7 px-2 text-right rounded border border-border bg-muted/40 font-mono text-xs focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-muted-foreground block mb-0.5">Payment Date</label>
                  <DatePicker
                    value={paymentDate}
                    onChange={(val) => setPaymentDate(val)}
                    size="sm"
                    presets={[
                      { label: "Today", daysOffset: 0 },
                      { label: "Yesterday", daysOffset: -1 },
                    ]}
                  />
                </div>

                <div>
                  <label className="text-[10px] text-muted-foreground block mb-0.5">Payment Mode</label>
                  <div className="relative flex items-center">
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full h-7 pl-2 pr-7 appearance-none rounded border border-border bg-muted/40 text-xs font-medium text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      {paymentMethods
                        .filter((m) => m.enabled !== false)
                        .map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      {!paymentMethods.some((m) => m.name.toLowerCase() === paymentMode.toLowerCase()) && (
                        <option value={paymentMode}>{paymentMode}</option>
                      )}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
              </div>
            </div>

            {/* Select Signature Box */}
            <div className="bg-card border border-border rounded-lg p-3 shadow-2xs space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <PenTool className="h-3.5 w-3.5 text-purple-600" /> Authorized Signature
                </span>
              </div>
              <div className="relative flex items-center">
                <select
                  value={selectedSignatureId}
                  onChange={(e) => setSelectedSignatureId(e.target.value)}
                  className="w-full h-8 pl-2.5 pr-8 appearance-none rounded-md border border-border bg-muted/50 text-xs font-medium text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  {signatures.map((sig) => (
                    <option key={sig.id} value={sig.id}>
                      {sig.signer_name} &bull; {sig.signer_title || 'Authorized Signatory'}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              </div>

              {/* Visual signature preview card */}
              <div className="rounded-md border border-purple-200/60 bg-purple-50/40 dark:bg-purple-950/20 dark:border-purple-900/30 p-2 text-right">
                <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold uppercase tracking-wider block mb-0.5">
                  Signature on document
                </span>
                <div className="font-serif italic text-xl text-purple-900 dark:text-purple-200 pr-2">
                  {signatures.find((s) => s.id === selectedSignatureId)?.signer_name || 'Karunakaran S'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Form Actions (Static, not floating over content when scrolling) */}
        <div className="mt-4 p-3 bg-card border border-border rounded-lg flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">Total payable:</span>
            <span className="text-lg font-bold font-mono text-blue-600 dark:text-primary">
              {currencySymbol}
              {roundedTotal.toFixed(2)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="cancel" size="sm" onClick={onBack}>
              Cancel
            </Button>
            <Button
              variant="save"
              size="sm"
              onClick={handleSaveInvoice}
              loading={saving}
              disabled={saving || items.length === 0}
              className="text-xs px-5 shadow-xs"
            >
              {isEditMode ? 'Update Invoice \u2192' : 'Save Invoice \u2192'}
            </Button>
          </div>
        </div>
      </div>
      </div>

      {/* Floating Quick View Popover on top (uses QUICK_VIEW layout option, clean label-value rows) */}
      {quickViewItemIndex !== null && items[quickViewItemIndex] && (
        <>
          {/* Backdrop to dismiss on outside click */}
          <div
            className="fixed inset-0 z-40 bg-slate-900/10 backdrop-blur-3xs"
            onClick={() => setQuickViewItemIndex(null)}
          />

          <div
            style={{
              position: 'fixed',
              top: `${quickViewCoords.top}px`,
              left: `${quickViewCoords.left}px`,
            }}
            className="z-50 w-80 sm:w-96 bg-card border border-border rounded-xl shadow-2xl p-4 text-xs animate-in fade-in zoom-in-95 duration-150 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Popover Header */}
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <div className="flex items-center gap-2 min-w-0 pr-2">
                {(() => {
                  const matched = products.find(
                    (p) => p.id === items[quickViewItemIndex].productId || (p.product_name || p.name) === items[quickViewItemIndex].productName
                  );
                  return matched?.image_url ? (
                    <img
                      src={matched.image_url}
                      alt=""
                      className="w-7 h-7 rounded-md object-contain border border-border shrink-0 bg-card p-0.5"
                    />
                  ) : null;
                })()}
                <span className="font-bold text-foreground text-sm truncate">
                  {items[quickViewItemIndex].productName || 'Product Glance'}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold border border-blue-200/60 dark:border-blue-800/60 shrink-0">
                  Quick View
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleOpenProductEditDrawer(items[quickViewItemIndex], quickViewItemIndex)}
                  className="btn-save h-6.5 px-2.5 text-xs font-semibold flex items-center gap-1 rounded shadow-2xs cursor-pointer"
                >
                  <Edit2 className="h-3 w-3" />
                  <span>Edit</span>
                </Button>
                <button
                  type="button"
                  onClick={() => setQuickViewItemIndex(null)}
                  className="text-muted-foreground hover:text-muted-foreground dark:hover:text-foreground p-1 rounded-md hover:bg-accent transition-colors cursor-pointer"
                  title="Close quick view"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Quick View Fields: Label and Value one after another (Clean, non-editable text list) */}
            <div className="divide-y divide-slate-100 dark:divide-border/50 max-h-[60vh] overflow-y-auto">
              {getProductQuickViewFields(items[quickViewItemIndex]).map((field) => (
                <div
                  key={field.key}
                  className="py-1.5 px-1 flex items-start justify-between gap-3 text-xs hover:bg-accent/60 dark:hover:bg-muted/30 rounded transition-colors"
                >
                  <span className="text-muted-foreground font-medium shrink-0">
                    {field.label}:
                  </span>
                  <span className="font-semibold text-foreground text-right break-words font-mono">
                    {field.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Slide-over Drawer 1: Add Customer (Reference Image 4) */}
      {customerDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-150">
          <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-2xs" onClick={() => setCustomerDrawerOpen(false)} />
          <div className="relative w-full max-w-md bg-card h-full shadow-2xl z-10 flex flex-col overflow-hidden border-l border-border animate-in slide-in-from-right duration-200">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomerDrawerOpen(false)}
                  className="p-1 rounded-md text-muted-foreground hover:text-muted-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
                <h3 className="font-bold text-sm text-foreground">Add Customer</h3>
              </div>
              <Button size="sm" onClick={handleCreateCustomerSubmit} className="btn-save text-xs cursor-pointer">
                Save →
              </Button>
            </div>

            <form onSubmit={handleCreateCustomerSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  * Customer Name
                </label>
                <Input
                  ref={newCustomerNameInputRef}
                  required
                  placeholder="e.g. Ratan TATA"
                  value={newCustomerForm.name}
                  onChange={(e) => {
                    setNewCustomerForm({ ...newCustomerForm, name: e.target.value });
                    clearNewCustomerError('name');
                  }}
                  className={newCustomerErrors.name ? 'border-destructive ring-1 ring-destructive/40' : ''}
                />
                <InlineError message={newCustomerErrors.name} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Phone</label>
                  <Input
                    ref={newCustomerPhoneInputRef}
                    placeholder="+91 9876543210"
                    value={newCustomerForm.phone}
                    onChange={(e) => {
                      setNewCustomerForm({ ...newCustomerForm, phone: e.target.value });
                      clearNewCustomerError('phone');
                    }}
                    className={newCustomerErrors.phone ? 'border-destructive ring-1 ring-destructive/40' : ''}
                  />
                  <InlineError message={newCustomerErrors.phone} />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Email</label>
                  <Input
                    ref={newCustomerEmailInputRef}
                    type="email"
                    placeholder="name@example.com"
                    value={newCustomerForm.email}
                    onChange={(e) => {
                      setNewCustomerForm({ ...newCustomerForm, email: e.target.value });
                      clearNewCustomerError('email');
                    }}
                    className={newCustomerErrors.email ? 'border-destructive ring-1 ring-destructive/40' : ''}
                  />
                  <InlineError message={newCustomerErrors.email} />
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Customer Type</label>
                <div className="relative flex items-center">
                  <select
                    value={newCustomerForm.customerType}
                    onChange={(e) => setNewCustomerForm({ ...newCustomerForm, customerType: e.target.value })}
                    className="w-full h-9 pl-3 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="RETAIL">Retail Customer</option>
                    <option value="WHOLESALE">Wholesale / Trade Client</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Default Discount (%)</label>
                <div className="flex">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="0"
                    value={newCustomerForm.defaultDiscountPercent}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setNewCustomerForm({ ...newCustomerForm, defaultDiscountPercent: e.target.value })}
                    className="rounded-r-none font-mono text-xs"
                  />
                  <span className="inline-flex items-center px-3 rounded-r-lg border border-l-0 border-input bg-muted text-xs text-muted-foreground font-semibold">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  GSTIN (Optional)
                </label>
                <div className="flex gap-2">
                  <Input
                    ref={newCustomerGstinInputRef}
                    placeholder="29AABCT1332L000"
                    value={newCustomerForm.gstin}
                    onChange={(e) => {
                      setNewCustomerForm({ ...newCustomerForm, gstin: e.target.value.toUpperCase() });
                      clearNewCustomerError('gstin');
                    }}
                    className={`font-mono ${newCustomerErrors.gstin ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <Button type="button" variant="outline" size="sm" className="whitespace-nowrap text-xs">
                    Fetch Details
                  </Button>
                </div>
                <InlineError message={newCustomerErrors.gstin} />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Company / Legal Name
                </label>
                <Input
                  placeholder="e.g. NextSpeed Technologies Pvt Ltd"
                  value={newCustomerForm.companyName}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, companyName: e.target.value })}
                />
              </div>

              <div className="space-y-1 pt-1">
                <label className="font-semibold text-foreground block mb-1">
                  Customer Photo / Logo (Optional)
                </label>
                <ProductImageUpload
                  value={newCustomerForm.imageUrl}
                  onChange={(url) => setNewCustomerForm((prev) => ({ ...prev, imageUrl: url }))}
                  entityName="Customer"
                  title="Click to upload customer photo"
                />
              </div>

              <div className="space-y-3 pt-2">
                <AddressFieldsGroup
                  title="Billing Address"
                  subtitle="Address Lines 1-5, Pincode auto-lookup"
                  value={newCustomerBillingAddr}
                  onChange={(val) => {
                    setNewCustomerBillingAddr(val);
                    if (newCustomerSameAsBilling) {
                      setNewCustomerShippingAddr(val);
                    }
                  }}
                />

                <div className="flex items-center gap-2 pt-1 pb-1">
                  <Checkbox
                    id="drawerSameAddress"
                    checked={newCustomerSameAsBilling}
                    onCheckedChange={(checked) => {
                      const isCheck = Boolean(checked);
                      setNewCustomerSameAsBilling(isCheck);
                      if (isCheck) {
                        setNewCustomerShippingAddr({ ...newCustomerBillingAddr });
                      }
                    }}
                  />
                  <label htmlFor="drawerSameAddress" className="text-xs text-foreground cursor-pointer font-medium select-none">
                    Shipping address is the same as billing address
                  </label>
                </div>

                {!newCustomerSameAsBilling && (
                  <div className="animate-in fade-in pt-1">
                    <AddressFieldsGroup
                      title="Shipping Address"
                      subtitle="Alternate delivery site"
                      value={newCustomerShippingAddr}
                      onChange={setNewCustomerShippingAddr}
                    />
                  </div>
                )}
              </div>
            </form>

            <div className="p-4 border-t border-border flex items-center justify-end gap-2 bg-muted/50/40">
              <Button
                size="sm"
                onClick={handleCreateCustomerSubmit}
                disabled={!newCustomerForm.name.trim()}
                className="btn-save cursor-pointer"
              >
                Save →
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCustomerDrawerOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Drawer 2: Add Product / Item (Reference Image 5) */}
      {productDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end animate-in fade-in duration-150">
          <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-2xs" onClick={() => setProductDrawerOpen(false)} />
          <div className="relative w-full max-w-md bg-card h-full shadow-2xl z-10 flex flex-col overflow-hidden border-l border-border animate-in slide-in-from-right duration-200">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProductDrawerOpen(false)}
                  className="p-1 rounded-md text-muted-foreground hover:text-muted-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
                <h3 className="font-bold text-sm text-foreground">Add Item</h3>
              </div>
              <Button size="sm" onClick={handleCreateProductSubmit} className="btn-save text-xs cursor-pointer">
                Add Item
              </Button>
            </div>

            <form onSubmit={handleCreateProductSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {/* Product / Service toggle */}
              <div className="flex items-center gap-2 p-1 bg-muted rounded-lg w-fit">
                {['Product', 'Service'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setNewItemForm({ ...newItemForm, itemType: t })}
                    className={`px-3 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      newItemForm.itemType === t ? 'pill-active-theme shadow-2xs' : 'text-muted-foreground'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  * Item Name
                </label>
                <Input
                  ref={newItemNameInputRef}
                  required
                  placeholder="e.g. Samai Kai Murukku 150g"
                  value={newItemForm.name}
                  onChange={(e) => {
                    setNewItemForm({ ...newItemForm, name: e.target.value });
                    clearNewItemError('name');
                  }}
                  className={newItemErrors.name ? 'border-destructive ring-1 ring-destructive/40' : ''}
                />
                <InlineError message={newItemErrors.name} />
              </div>

              <div className={`grid ${isRegisteredGst ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-foreground">Selling Price</label>
                    {isRegisteredGst && (
                      <button
                        type="button"
                        onClick={() => setNewItemForm({ ...newItemForm, isTaxInclusive: !newItemForm.isTaxInclusive })}
                        className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                      >
                        {newItemForm.isTaxInclusive ? 'with Tax' : 'without Tax'}
                      </button>
                    )}
                  </div>
                  <Input
                    ref={newItemPriceInputRef}
                    type="number"
                    min="0"
                    placeholder="105.00"
                    value={newItemForm.sellingPrice}
                    onChange={(e) => {
                      setNewItemForm({ ...newItemForm, sellingPrice: e.target.value });
                      clearNewItemError('sellingPrice');
                    }}
                    className={newItemErrors.sellingPrice ? 'border-destructive ring-1 ring-destructive/40' : ''}
                  />
                  <InlineError message={newItemErrors.sellingPrice} />
                </div>
                {isRegisteredGst && (
                  <div>
                    <label className="font-semibold text-foreground block mb-1">Tax Rate (%)</label>
                    <div className="relative flex items-center">
                      <select
                        value={newItemForm.taxPercent}
                        onChange={(e) => setNewItemForm({ ...newItemForm, taxPercent: e.target.value })}
                        className="w-full h-9 pl-2.5 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                      >
                        <option value="0">0% (Zero Rated)</option>
                        <option value="5">5% GST</option>
                        <option value="12">12% GST</option>
                        <option value="18">18% GST</option>
                        <option value="28">28% GST</option>
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                  </div>
                )}
              </div>

              <div className={`grid ${isRegisteredGst ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                <div>
                  <label className="font-semibold text-foreground block mb-1">Primary Unit</label>
                  <div className="relative flex items-center">
                    <select
                      value={newItemForm.unit}
                      onChange={(e) => setNewItemForm({ ...newItemForm, unit: e.target.value })}
                      className="w-full h-9 pl-2.5 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      {buildSelectUnitOptions(newItemForm.unit).map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
                {isRegisteredGst && (
                  <div>
                    <label className="font-semibold text-foreground block mb-1">HSN / SAC</label>
                    <Input
                      placeholder="1904"
                      value={newItemForm.hsnSac}
                      onChange={(e) => setNewItemForm({ ...newItemForm, hsnSac: e.target.value })}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Category</label>
                <div className="relative flex items-center">
                  <select
                    value={newItemForm.category}
                    onChange={(e) => setNewItemForm({ ...newItemForm, category: e.target.value })}
                    className="w-full h-9 pl-2.5 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    <option value="Sweets & Snacks">Sweets &amp; Snacks</option>
                    <option value="Raw Millets & Grains">Raw Millets &amp; Grains</option>
                    <option value="Beverages">Beverages</option>
                    <option value="Bakery">Bakery</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">Purchase Price</label>
                <Input
                  type="number"
                  placeholder="85.00"
                  value={newItemForm.purchasePrice}
                  onChange={(e) => setNewItemForm({ ...newItemForm, purchasePrice: e.target.value })}
                />
              </div>
            </form>

            <div className="p-4 border-t border-border flex items-center justify-end gap-2 bg-muted/50/40">
              <Button
                size="sm"
                onClick={handleCreateProductSubmit}
                disabled={!newItemForm.name.trim() || !newItemForm.sellingPrice}
                className="btn-save cursor-pointer"
              >
                Add Item
              </Button>
              <Button variant="outline" size="sm" onClick={() => setProductDrawerOpen(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Right Panel Product Update Drawer */}
      {productEditDrawerOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex justify-end animate-in fade-in duration-150">
          <div className="bg-card w-full max-w-md h-full shadow-2xl flex flex-col border-l border-border animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="p-4 border-b border-border flex items-center justify-between bg-muted/40/60 dark:bg-muted/30">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-base text-foreground">
                    Update Product
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                    Catalog Master
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Update product details in catalog and synchronize with invoice line item
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProductEditDrawerOpen(false)}
                className="text-muted-foreground hover:text-muted-foreground dark:hover:text-foreground p-1 rounded-lg hover:bg-accent cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Form Body */}
            <form onSubmit={handleSaveProductMasterUpdate} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {editProductErrors.form && (
                <div className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                  {editProductErrors.form}
                </div>
              )}
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Product Name *
                </label>
                <Input
                  ref={editProductNameInputRef}
                  required
                  placeholder="e.g. Ragi Laddu"
                  value={editProductForm.name}
                  onChange={(e) => {
                    setEditProductForm({ ...editProductForm, name: e.target.value });
                    clearEditProductError('name');
                  }}
                  className={`font-medium ${editProductErrors.name ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                />
                <InlineError message={editProductErrors.name} />
              </div>

              <div className={`grid ${isRegisteredGst ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-foreground">Selling Price ({currencySymbol}) *</label>
                    {isRegisteredGst && (
                      <button
                        type="button"
                        onClick={() => setEditProductForm({ ...editProductForm, isTaxInclusive: !editProductForm.isTaxInclusive })}
                        className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                      >
                        {editProductForm.isTaxInclusive ? 'with Tax' : 'without Tax'}
                      </button>
                    )}
                  </div>
                  <Input
                    ref={editProductPriceInputRef}
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="165.00"
                    value={editProductForm.sellingPrice}
                    onChange={(e) => {
                      setEditProductForm({ ...editProductForm, sellingPrice: e.target.value });
                      clearEditProductError('sellingPrice');
                    }}
                    className={`font-mono ${editProductErrors.sellingPrice ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <InlineError message={editProductErrors.sellingPrice} />
                </div>
                {isRegisteredGst && (
                  <div>
                    <label className="font-semibold text-foreground block mb-1">
                      GST Rate (%)
                    </label>
                    <div className="relative flex items-center">
                      <select
                        value={String(editProductForm.taxPercent)}
                        onChange={(e) => setEditProductForm({ ...editProductForm, taxPercent: e.target.value })}
                        className="w-full h-9 pl-2.5 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                      >
                        <option value="0">0% (Zero Rated)</option>
                        <option value="5">5% GST</option>
                        <option value="12">12% GST</option>
                        <option value="18">18% GST</option>
                        <option value="28">28% GST</option>
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                  </div>
                )}
              </div>

              <div className={`grid ${isRegisteredGst ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Primary Unit
                  </label>
                  <div className="relative flex items-center">
                    <select
                      value={editProductForm.unit}
                      onChange={(e) => setEditProductForm({ ...editProductForm, unit: e.target.value })}
                      className="w-full h-9 pl-2.5 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      {buildSelectUnitOptions(editProductForm.unit).map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
                {isRegisteredGst && (
                  <div>
                    <label className="font-semibold text-foreground block mb-1">
                      HSN / SAC Code
                    </label>
                    <Input
                      placeholder="1904"
                      value={editProductForm.hsnSac}
                      onChange={(e) => setEditProductForm({ ...editProductForm, hsnSac: e.target.value })}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    SKU / Item Code
                  </label>
                  <Input
                    placeholder="e.g. RAGI-001"
                    value={editProductForm.sku}
                    onChange={(e) => setEditProductForm({ ...editProductForm, sku: e.target.value })}
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Category
                  </label>
                  <div className="relative flex items-center">
                    <select
                      value={editProductForm.category}
                      onChange={(e) => setEditProductForm({ ...editProductForm, category: e.target.value })}
                      className="w-full h-9 pl-2.5 pr-8 appearance-none rounded-lg border border-border bg-muted/50 text-xs text-foreground focus:bg-background focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value="Sweets & Snacks">Sweets &amp; Snacks</option>
                      <option value="Raw Millets & Grains">Raw Millets &amp; Grains</option>
                      <option value="Beverages">Beverages</option>
                      <option value="Bakery">Bakery</option>
                      {editProductForm.category &&
                        !['Sweets & Snacks', 'Raw Millets & Grains', 'Beverages', 'Bakery'].includes(
                          editProductForm.category
                        ) && <option value={editProductForm.category}>{editProductForm.category}</option>}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </div>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Item Description
                </label>
                <Textarea
                  rows={3}
                  placeholder="Detailed specifications, ingredients, or billing notes..."
                  value={editProductForm.description}
                  onChange={(e) => setEditProductForm({ ...editProductForm, description: e.target.value })}
                />
              </div>

              {/* Product Photo Upload */}
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Product Image / Photo
                </label>
                <ProductImageUpload
                  value={editProductForm.imageUrl}
                  onChange={(img) => setEditProductForm({ ...editProductForm, imageUrl: img })}
                />
              </div>

              {/* Barcode Display */}
              {editProductForm.sku && (
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Generated Barcode
                  </label>
                  <BarcodeDisplay
                    value={editProductForm.sku}
                    productName={editProductForm.name}
                    height={40}
                  />
                </div>
              )}
            </form>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-border flex items-center justify-end gap-2 bg-muted/50/40">
              <Button
                type="button"
                variant="save"
                size="sm"
                onClick={handleSaveProductMasterUpdate}
                disabled={updatingProduct || !isProductEditDirty}
                className="cursor-pointer"
              >
                {updatingProduct ? 'Saving...' : 'Save & Update Item'}
              </Button>
              <Button
                type="button"
                variant="cancel"
                size="sm"
                onClick={() => setProductEditDrawerOpen(false)}
                disabled={updatingProduct}
                className="cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Duplicate Product Error Alert Dialog */}
      <Dialog
        open={Boolean(duplicateProductAlert)}
        onOpenChange={(open) => {
          if (!open) setDuplicateProductAlert(null);
        }}
      >
        <DialogContent
          role="alertdialog"
          size="sm"
          title="Product Already in Invoice"
          description="This product is already added as a line item. Addition was cancelled — edit the existing row instead."
        >
          {duplicateProductAlert && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/30 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-rose-900 dark:text-rose-200">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                <span className="truncate">{duplicateProductAlert.productName}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-rose-900/85 dark:text-rose-200/85 pl-6">
                <div>
                  <span className="text-muted-foreground">Invoice Row:</span>{' '}
                  <span className="font-semibold text-foreground">#{duplicateProductAlert.rowNumber}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Current Qty:</span>{' '}
                  <span className="font-semibold text-foreground">
                    {duplicateProductAlert.existingQty} {duplicateProductAlert.unit}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Unit Price:</span>{' '}
                  <span className="font-semibold font-mono text-foreground">
                    {currencySymbol}{duplicateProductAlert.unitPrice.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Line Total:</span>{' '}
                  <span className="font-semibold font-mono text-foreground">
                    {currencySymbol}{duplicateProductAlert.lineTotal.toFixed(2)}
                  </span>
                </div>
                {duplicateProductAlert.discountPercent > 0 && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Discount Applied:</span>{' '}
                    <span className="font-semibold text-foreground">{duplicateProductAlert.discountPercent}%</span>
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDuplicateProductAlert(null)}
            >
              OK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Floating Confirmation Toast */}
      {successToastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="bg-popover text-popover-foreground px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-xs max-w-md border border-border">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            <span className="font-medium flex-1">{successToastMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessToastMessage(null)}
              className="text-muted-foreground hover:text-white dark:hover:text-black font-bold text-sm ml-2 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
