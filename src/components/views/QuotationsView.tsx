import React, { useState, useEffect, useRef } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Filter,
  RefreshCw,
  CheckCircle2,
  Clock,
  ArrowRight,
  ChevronRight,
  Eye,
  Printer,
  ArrowLeft,
  Trash2,
  Building2,
  User,
  Check,
  X,
  AlertCircle,
  Calendar,
  DollarSign,
  Layers,
  Send,
  Receipt,
  FileCheck,
  Tag,
  AlertTriangle,
  Settings,
  Download,
  CheckCircle,
  Edit,
  BellPlus,
  Mail,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { openEmailCompose } from '@/lib/emailCompose';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { exportToCSV, cn } from '@/lib/utils';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { QuickEditField } from '@/components/common/QuickEditField';
import { quickEditRecord } from '@/lib/quickEditApi';
import { appConfirm } from '@/lib/appDialog';
import { DocumentSettingsModal } from '@/components/common/DocumentSettingsModal';
import { ModuleViewsDropdown } from '@/components/common/ModuleViewsDropdown';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { SavedView, evaluateRecordAgainstCriteria } from '@/lib/savedViews';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { useListViewColumns } from '@/lib/listViewLayout';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

export interface QuotationItem {
  id: string;
  productId?: string;
  productName: string;
  description?: string;
  hsnSac?: string;
  quantity: number | string;
  unit: string;
  unitPrice: number | '';
  taxPercent: number;
  isTaxInclusive?: boolean;
  discountPercent: number | '';
  total: number;
}

export interface Quotation {
  id: string;
  quotation_number: string;
  customer_id?: string;
  customer_name: string;
  place_of_supply: string;
  issue_date: string;
  expiry_date: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CONVERTED';
  subtotal: number | string;
  tax_total: number | string;
  discount_total: number | string;
  grand_total: number | string;
  round_off: number | string;
  items: QuotationItem[] | string;
  notes?: string;
  terms_conditions?: string;
  converted_invoice_id?: string;
  converted_invoice_number?: string;
  created_at: string;
}

interface QuotationsViewProps {
  token: string;
  companyId: string;
  companyName?: string;
  baseCurrency?: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
  initialQuotationId?: string;
  isGstRegistered?: boolean;
  onNavigateToInvoice?: (invoiceId?: string) => void;
}

const QUOTATION_COLUMNS: ColumnDefinition[] = [
  { key: 'quotation_number', label: 'Quotation #', required: true, defaultVisible: true },
  { key: 'customer_name', label: 'Prospective Customer', required: true, defaultVisible: true },
  { key: 'place_of_supply', label: 'Place of Supply', defaultVisible: true },
  { key: 'issue_date', label: 'Date', defaultVisible: true },
  { key: 'expiry_date', label: 'Valid Until', defaultVisible: true },
  { key: 'subtotal', label: 'Taxable (₹)', defaultVisible: true },
  { key: 'tax_total', label: 'GST (₹)', defaultVisible: true },
  { key: 'grand_total', label: 'Grand Total (₹)', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

const GST_PLACES_OF_SUPPLY = [
  '33-Tamil Nadu',
  '29-Karnataka',
  '27-Maharashtra',
  '32-Kerala',
  '36-Telangana',
  '37-Andhra Pradesh',
  '07-Delhi',
  '24-Gujarat',
  '08-Rajasthan',
  '09-Uttar Pradesh',
  '19-West Bengal',
];

export function QuotationsView({
  token,
  companyId,
  companyName = 'AK Enterprises',
  baseCurrency = '₹',
  roles = [],
  permissions = [],
  initialCreate = false,
  createTrigger,
  initialQuotationId,
  isGstRegistered = true,
  onNavigateToInvoice,
}: QuotationsViewProps) {
  useUserDateTimePreferences();
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Full-page Create Mode (NO POPUPS)
  const isHashCreate = typeof window !== 'undefined' && (
    window.location.hash === '#/quotations/new' ||
    window.location.hash === '#/quotations/create' ||
    window.location.hash.startsWith('#/quotations/new?')
  );
  const [isCreating, setIsCreating] = useState(initialCreate || isHashCreate);
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setSelectedQuotation(null);
    }
  }, [initialCreate, createTrigger]);

  const openCreateQuotation = () => {
    setIsCreating(true);
    setSelectedQuotation(null);
    if (typeof window !== 'undefined' && !window.location.hash.includes('/quotations/create') && !window.location.hash.includes('/quotations/new')) {
      window.history.pushState({ tab: 'quotations', isCreate: true }, '', '#/quotations/create');
    }
  };

  const closeCreateQuotation = () => {
    setIsCreating(false);
    setSelectedQuotation(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'quotations' }, '', '#/quotations');
    }
  };

  const openQuotationDetail = (quo: Quotation, replaceHistory = false) => {
    setSelectedQuotation(quo);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      const targetId = (quo as any).org_record_id || (quo as any).public_id || quo.id;
      const targetHash = `#/quotations/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'quotations', quotationId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'quotations', quotationId: targetId }, '', targetHash);
      }
    }
  };

  const openQuotationEdit = (quo: Quotation) => {
    handleEditQuotation(quo);
    if (typeof window !== 'undefined') {
      const targetId = (quo as any).org_record_id || (quo as any).public_id || quo.id;
      const targetHash = `#/quotations/${targetId}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'quotations', quotationId: targetId, isEdit: true }, '', targetHash);
      }
    }
  };

  const closeQuotationDetail = () => {
    setSelectedQuotation(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'quotations' }, '', '#/quotations');
    }
  };

  const handleQuickEditQuotation = async (quotationId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<Quotation>(
      `/api/v1/quotations/${quotationId}`,
      token,
      companyId,
      patch
    );
    setSelectedQuotation((prev) => (prev && prev.id === quotationId ? { ...prev, ...updated } : prev));
    setQuotations((prev) => prev.map((q) => (q.id === quotationId ? { ...q, ...updated } : q)));
    notifySuccess('Quotation updated.');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first !== 'quotations' && first !== 'quotation' && first !== 'quotes') return;

      if (parts[1] === 'create' || parts[1] === 'new') {
        setIsCreating(true);
        setSelectedQuotation(null);
      } else if (parts[1]) {
        const id = parts[1];
        const isEdit = parts[2] === 'edit' || window.location.hash.endsWith('/edit');
        setQuotations((currentQuotations) => {
          const found = currentQuotations.find(
            (q) =>
              String(q.id) === String(id) ||
              String((q as any).org_record_id) === String(id) ||
              String((q as any).public_id) === String(id)
          );
          if (found) {
            if (isEdit) {
              handleEditQuotation(found);
            } else {
              setIsCreating(false);
              setSelectedQuotation(found);
            }
          } else if (token) {
            fetch(`/api/v1/quotations/${id}`, {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => r.json())
              .then((d) => {
                if (d.data) {
                  if (isEdit) {
                    handleEditQuotation(d.data);
                  } else {
                    setIsCreating(false);
                    setSelectedQuotation(d.data);
                  }
                }
              })
              .catch(() => { });
          }
          return currentQuotations;
        });
      } else {
        setIsCreating(false);
        setSelectedQuotation(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);

    if (initialQuotationId && token) {
      const isEdit = typeof window !== 'undefined' && window.location.hash.includes('/edit');
      fetch(`/api/v1/quotations/${initialQuotationId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) {
            if (isEdit) {
              handleEditQuotation(d.data);
            } else {
              setSelectedQuotation(d.data);
            }
          }
        })
        .catch(() => { });
    } else {
      syncFromLocation();
    }

    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [token, initialQuotationId]);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [conversionSuccess, setConversionSuccess] = useState<{ quotationNumber: string; invoiceNumber: string } | null>(null);

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_quotations') as ViewMode) || 'table';
    } catch {
      return 'table';
    }
  });

  const {
    columnOrder,
    setColumnOrder,
    visibleColumns,
    setVisibleColumns,
    orderedVisibleColumns,
  } = useListViewColumns({
    viewKey: 'quotations',
    columns: QUOTATION_COLUMNS,
    entityType: 'QUOTATIONS',
    token,
  });

  const [isDocumentSettingsOpen, setIsDocumentSettingsOpen] = useState(false);

  // Master lists for creation flow
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(false);

  // New quotation form state
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('33-Tamil Nadu');
  const [expiryDays, setExpiryDays] = useState(15);
  const [notes, setNotes] = useState('This quotation is valid for 15 days from issue date. Prices are inclusive of packaging.');
  const [terms, setTerms] = useState('1. 50% advance upon order confirmation.\n2. Delivery within 7 business days.');
  const [extraDiscount, setExtraDiscount] = useState<number | ''>(0);
  const [bulkDiscount, setBulkDiscount] = useState<number | ''>('');
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [savingQuotation, setSavingQuotation] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Focus & scroll refs for validation errors
  const customerSelectRef = useRef<HTMLSelectElement>(null);
  const productSearchInputRef = useRef<HTMLInputElement>(null);

  const fetchQuotations = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/quotations?status=${statusFilter}`;
      if (search.trim()) {
        url += `&search=${encodeURIComponent(search.trim())}`;
      }
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setQuotations(data.data || []);
      }
    } catch (err) {
      console.error('Error fetching quotations:', err);
    } finally {
      setLoading(false);
    }
  };

  const displayedQuotations = React.useMemo(() => {
    return quotations.filter((quo) => evaluateRecordAgainstCriteria(quo, activeSavedView?.criteria, 'QUOTATIONS'));
  }, [quotations, activeSavedView]);

  const {
    page: quoPage,
    setPage: setQuoPage,
    pageSize: quoPageSize,
    setPageSize: setQuoPageSize,
    pageCount: quoPageCount,
    total: quoTotal,
    paginatedItems: paginatedQuotations,
  } = usePagination(displayedQuotations, 'quotations');

  // Multi-select & Bulk operations
  const [selectedQuotationIds, setSelectedQuotationIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);

  useEffect(() => {
    setSelectedQuotationIds(new Set());
  }, [activeSavedView]);

  const toggleSelectQuotation = (id: string) => {
    setSelectedQuotationIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedQuotations.map((q) => q.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedQuotationIds.has(id));
    setSelectedQuotationIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkStatusChange = async (newStatus: 'SENT' | 'ACCEPTED' | 'REJECTED') => {
    if (selectedQuotationIds.size === 0) return;
    const ids = Array.from(selectedQuotationIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/quotations/${id}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ status: newStatus }),
          })
        )
      );
      notifySuccess(`Updated ${ids.length} quotations to ${newStatus}.`);
      setSelectedQuotationIds(new Set());
      fetchQuotations();
    } catch (err: any) {
      notifyError(err.message || 'Bulk status update failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeleteQuotations = async () => {
    if (selectedQuotationIds.size === 0) return;
    const ids = Array.from(selectedQuotationIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/quotations/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} quotation(s) to Recycle Bin.`);
      setSelectedQuotationIds(new Set());
      setShowBulkDeleteConfirm(false);
      fetchQuotations();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedQuotationIds.size === 0) return;
    const selected = displayedQuotations.filter((q) => selectedQuotationIds.has(q.id));
    const rows = selected.map((q) => ({
      'Quotation #': q.quotation_number,
      Customer: q.customer_name,
      'Issue Date': q.issue_date,
      'Valid Until': q.expiry_date || '',
      Taxable: q.subtotal,
      GST: q.tax_total,
      Total: q.grand_total,
      Status: q.status,
    }));
    exportToCSV(`quotations_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} quotations to CSV.`);
  };

  const quotationsKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const draftTasks: KanbanTask[] = [];
    const sentTasks: KanbanTask[] = [];
    const acceptedTasks: KanbanTask[] = [];
    const convertedTasks: KanbanTask[] = [];

    displayedQuotations.forEach((quo) => {
      const task: KanbanTask = {
        id: quo.id,
        title: quo.quotation_number,
        note: `${quo.customer_name} • ₹${Number(quo.grand_total).toLocaleString('en-IN')}`,
        priority:
          quo.status === 'CONVERTED'
            ? 'low'
            : quo.status === 'ACCEPTED'
              ? 'normal'
              : quo.status === 'SENT'
                ? 'high'
                : 'normal',
        category: quo.status,
        icon: 'docs',
        due: formatAppDate(quo.issue_date),
        metadata: {
          quotation: quo,
        },
      };

      if (quo.status === 'SENT') sentTasks.push(task);
      else if (quo.status === 'ACCEPTED') acceptedTasks.push(task);
      else if (quo.status === 'CONVERTED') convertedTasks.push(task);
      else draftTasks.push(task);
    });

    return [
      {
        id: 'DRAFT',
        name: 'Draft Proposals',
        accent: 'slate',
        tasks: draftTasks,
      },
      {
        id: 'SENT',
        name: 'Sent to Customer',
        accent: 'blue',
        tasks: sentTasks,
      },
      {
        id: 'ACCEPTED',
        name: 'Accepted Quotes',
        accent: 'emerald',
        tasks: acceptedTasks,
      },
      {
        id: 'CONVERTED',
        name: 'Converted to Invoice',
        accent: 'violet',
        tasks: convertedTasks,
      },
    ];
  }, [quotations]);

  useEffect(() => {
    fetchQuotations();
  }, [token, statusFilter]);

  // Load masters when entering creation mode
  useEffect(() => {
    if (!isCreating) return;
    async function loadMasters() {
      setLoadingMasters(true);
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [custRes, prodRes] = await Promise.all([
          fetch('/api/v1/customers', { headers }),
          fetch('/api/v1/products', { headers }),
        ]);

        if (custRes.ok) {
          const custData = await custRes.json();
          setCustomers(custData.data || []);
          if (custData.data && custData.data.length > 0) {
            setSelectedCustomer(custData.data[0]);
          }
        }
        if (prodRes.ok) {
          const prodData = await prodRes.json();
          setProducts(prodData.data || []);
          if (prodData.data && prodData.data.length > 0) {
            const first = prodData.data[0];
            setItems([
              {
                id: 'q-item-1',
                productId: first.id,
                productName: first.product_name || first.name,
                description: first.description || '',
                hsnSac: first.hsn_code || '1904',
                quantity: 10,
                unit: first.unit_of_measure || 'BOX',
                unitPrice: Number(first.selling_price || 95),
                taxPercent: isGstRegistered ? Number(first.tax_rate || 5) : 0,
                isTaxInclusive: isGstRegistered ? Boolean(first.is_tax_inclusive) : false,
                discountPercent: 0,
                total: 10 * Number(first.selling_price || 95),
              },
            ]);
          }
        }
      } catch (err) {
        console.error('Failed to load masters for quotation:', err);
      } finally {
        setLoadingMasters(false);
      }
    }
    loadMasters();
  }, [isCreating, token]);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_quotations', mode);
    } catch { }
  };

  const handleColumnsChange = (cols: string[]) => {
    setVisibleColumns(cols);
    try {
      localStorage.setItem('view_cols_quotations', JSON.stringify(cols));
    } catch { }
  };

  // Recalculate line total
  const updateItem = (index: number, updates: Partial<QuotationItem>) => {
    setItems((prev) => {
      const copy = [...prev];
      const item = { ...copy[index], ...updates };
      const q = item.quantity === '' || isNaN(Number(item.quantity)) ? 0 : Number(item.quantity);
      const p = item.unitPrice === '' || isNaN(Number(item.unitPrice)) ? 0 : Number(item.unitPrice);
      const d = item.discountPercent === '' || isNaN(Number(item.discountPercent)) ? 0 : Number(item.discountPercent);
      const sub = q * p;
      const disc = sub * (d / 100);
      item.total = Math.max(0, sub - disc);
      copy[index] = item;
      return copy;
    });
  };

  const handleBulkDiscountChange = (valStr: string) => {
    if (valStr === '') {
      setBulkDiscount('');
      return;
    }
    const val = Math.min(100, Math.max(0, parseFloat(valStr) || 0));
    setBulkDiscount(val);
    setItems((prev) =>
      prev.map((it) => {
        const q = it.quantity === '' || isNaN(Number(it.quantity)) ? 0 : Number(it.quantity);
        const p = it.unitPrice === '' || isNaN(Number(it.unitPrice)) ? 0 : Number(it.unitPrice);
        const sub = q * p;
        const disc = sub * (val / 100);
        return {
          ...it,
          discountPercent: val,
          total: Math.max(0, sub - disc),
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
        const disc = sub * (val / 100);
        return {
          ...it,
          discountPercent: val,
          total: Math.max(0, sub - disc),
        };
      })
    );
  };

  const addItemFromProduct = (prod: any) => {
    const unitPrice = Number(prod.selling_price || 0);
    const initialDiscount = bulkDiscount !== '' && Number(bulkDiscount) > 0 ? Number(bulkDiscount) : 0;
    const sub = 5 * unitPrice;
    const disc = sub * (initialDiscount / 100);
    const newItem: QuotationItem = {
      id: `q-item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: prod.id,
      productName: prod.product_name || prod.name,
      description: prod.description || '',
      hsnSac: prod.hsn_code || '1904',
      quantity: 5,
      unit: prod.unit_of_measure || 'BOX',
      unitPrice,
      taxPercent: isGstRegistered ? Number(prod.tax_rate || 5) : 0,
      isTaxInclusive: isGstRegistered ? Boolean(prod.is_tax_inclusive) : false,
      discountPercent: initialDiscount,
      total: Math.max(0, sub - disc),
    };
    setItems((prev) => [...prev, newItem]);
    setProductSearch('');
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Live tax totals (inclusive "with Tax" prices extract included GST without adding extra GST on top)
  const isInterState = !placeOfSupply.startsWith('33');
  const quotationTaxBreakdowns = items.map((it) => {
    const lineNet = Number(it.total || 0);
    const rate = isGstRegistered ? Math.max(0, Number(it.taxPercent || 0)) : 0;
    if (rate <= 0) {
      return { taxableValue: lineNet, taxAmount: 0 };
    }
    if (it.isTaxInclusive) {
      const taxableValue = Math.round((lineNet / (1 + rate / 100)) * 100) / 100;
      const taxAmount = Math.round((lineNet - taxableValue) * 100) / 100;
      return { taxableValue, taxAmount };
    }
    const taxAmount = Math.round((lineNet * (rate / 100)) * 100) / 100;
    return { taxableValue: lineNet, taxAmount };
  });
  const taxableAmount = Math.round(quotationTaxBreakdowns.reduce((sum, b) => sum + b.taxableValue, 0) * 100) / 100;
  const taxTotal = isGstRegistered
    ? Math.round(quotationTaxBreakdowns.reduce((sum, b) => sum + b.taxAmount, 0) * 100) / 100
    : 0;
  const cgstDisplay = !isInterState && isGstRegistered ? Math.round((taxTotal / 2) * 100) / 100 : 0;
  const sgstDisplay = !isInterState && isGstRegistered ? Math.round((taxTotal - cgstDisplay) * 100) / 100 : 0;
  const rawTotal = Math.max(0, taxableAmount + taxTotal - Number(extraDiscount || 0));
  const roundedGrandTotal = Math.round(rawTotal);
  const roundOffAmount = Number((roundedGrandTotal - rawTotal).toFixed(2));

  // Save quotation
  const handleSaveQuotation = async (status: 'DRAFT' | 'SENT') => {
    if (!selectedCustomer) {
      const msg = 'Please select a customer for this quotation.';
      setErrorMessage(msg);
      notifyError(msg);
      customerSelectRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        customerSelectRef.current?.focus();
      }, 150);
      return;
    }
    if (items.length === 0) {
      const msg = 'Please add at least one line item to the quotation.';
      setErrorMessage(msg);
      notifyError(msg);
      productSearchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        productSearchInputRef.current?.focus();
      }, 150);
      return;
    }
    if (items.some((it) => !(Number(it.quantity) > 0))) {
      const msg = 'Every quotation item must have a quantity greater than 0.';
      setErrorMessage(msg);
      notifyError(msg);
      return;
    }

    setSavingQuotation(true);
    setErrorMessage(null);

    const payload = {
      customerName: selectedCustomer.display_name || selectedCustomer.name,
      customerId: selectedCustomer.id,
      placeOfSupply,
      expiryDays,
      status,
      items: items.map((it) => ({
        ...it,
        quantity: Number(it.quantity),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        discountPercent: Math.min(100, Math.max(0, Number(it.discountPercent) || 0)),
        isTaxInclusive: Boolean(it.isTaxInclusive),
      })),
      notes,
      termsConditions: terms,
      extraDiscount: Number(extraDiscount || 0),
      roundOff: true,
    };

    try {
      const res = await fetch('/api/v1/quotations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to save quotation');
      }

      if (data?.data) {
        openQuotationDetail(data.data, true);
      } else {
        closeCreateQuotation();
      }
      const quoteNum = data.data?.quotation_number || '';
      const msg = quoteNum ? `Quotation ${quoteNum} saved successfully!` : 'Quotation saved successfully!';
      notifySuccess(msg);
      fetchQuotations();
    } catch (err: any) {
      const msg = err.message || 'An error occurred while creating quotation.';
      setErrorMessage(msg);
      notifyError(msg);
    } finally {
      setSavingQuotation(false);
    }
  };

  // 1-Click Convert to Invoice
  const handleConvertToInvoice = async (quotationId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setConvertingId(quotationId);
    try {
      const res = await fetch(`/api/v1/quotations/${quotationId}/convert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error?.message || 'Failed to convert quotation';
        setErrorMessage(msg);
        notifyError(msg);
        return;
      }

      const { quotation, invoice } = data.data;
      setConversionSuccess({
        quotationNumber: quotation.quotation_number,
        invoiceNumber: invoice.invoice_number,
      });
      notifySuccess(`Quotation ${quotation.quotation_number} converted to Tax Invoice ${invoice.invoice_number}!`);

      // Refresh list
      fetchQuotations();
    } catch (err: any) {
      const msg = err.message || 'Network error while converting quotation to invoice.';
      setErrorMessage(msg);
      notifyError(msg);
    } finally {
      setConvertingId(null);
    }
  };

  const handleDeleteQuotation = async (quo: Quotation) => {
    try {
      const res = await fetch(`/api/v1/quotations/${quo.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete quotation');
      notifySuccess(`Quotation #${quo.quotation_number} deleted successfully.`);
      if (selectedQuotation?.id === quo.id) {
        setSelectedQuotation(null);
      }
      fetchQuotations();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete quotation');
    }
  };

  const handleUpdateQuotationStatus = async (quoId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/v1/quotations/${quoId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to update status');
      notifySuccess(`Quotation status updated to ${newStatus}`);
      if (selectedQuotation && selectedQuotation.id === quoId) {
        setSelectedQuotation({ ...selectedQuotation, status: newStatus as any });
      }
      fetchQuotations();
    } catch (err: any) {
      notifyError(err.message);
    }
  };

  const handleEditQuotation = async (quo: Quotation) => {
    try {
      // Fetch full quotation details including items
      const res = await fetch(`/api/v1/quotations/${quo.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json();
      const fullQuo = d.data || quo;

      if (fullQuo.customer_id) {
        setSelectedCustomer({
          id: fullQuo.customer_id,
          display_name: fullQuo.customer_name || 'Customer',
          phone: fullQuo.customer_phone || '',
          email: fullQuo.customer_email || '',
          billing_address: fullQuo.billing_address || '',
          shipping_address: fullQuo.shipping_address || '',
          customer_type: 'RETAIL',
        } as any);
      }
      if (Array.isArray(fullQuo.items) && fullQuo.items.length > 0) {
        setItems(fullQuo.items.map((it: any, idx: number) => {
          const q = Number(it.quantity ?? it.qty ?? 1) || 1;
          const p = Number(it.unitPrice ?? it.unit_price ?? it.rate ?? 0) || 0;
          const d = Number(it.discountPercent ?? it.discount_percent ?? 0) || 0;
          const sub = q * p;
          const disc = sub * (d / 100);
          return {
            id: it.id || `q-item-${Date.now()}-${idx}`,
            productId: it.productId || it.product_id,
            productName: it.productName || it.product_name || it.item_name || it.name || '',
            description: it.description || '',
            hsnSac: it.hsnSac || it.hsn_sac || it.hsn_code || '',
            quantity: q,
            unit: it.unit || it.unit_label || it.uom || 'PCS',
            unitPrice: p,
            discountPercent: d,
            taxPercent: isGstRegistered ? Number(it.taxPercent ?? it.tax_percent ?? it.taxRate ?? it.tax_rate ?? 0) : 0,
            isTaxInclusive: isGstRegistered ? Boolean(it.isTaxInclusive ?? it.is_tax_inclusive ?? false) : false,
            total: Math.max(0, sub - disc),
          };
        }));
      }
      if (fullQuo.expiry_days) setExpiryDays(Number(fullQuo.expiry_days) || 15);
      if (fullQuo.place_of_supply) setPlaceOfSupply(fullQuo.place_of_supply);
      if (fullQuo.notes) setNotes(fullQuo.notes);
      if (fullQuo.terms) setTerms(fullQuo.terms);

      setSelectedQuotation(null);
      setIsCreating(true);
    } catch {
      setSelectedQuotation(null);
      setIsCreating(true);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return <Badge tone="outline" className="text-muted-foreground bg-muted font-mono text-[11px]">DRAFT</Badge>;
      case 'SENT':
        return <Badge className="bg-blue-600 text-white font-mono text-[11px]">SENT</Badge>;
      case 'ACCEPTED':
        return <Badge className="bg-emerald-600 text-white font-mono text-[11px]">ACCEPTED</Badge>;
      case 'REJECTED':
        return <Badge className="bg-rose-600 text-white font-mono text-[11px]">REJECTED</Badge>;
      case 'EXPIRED':
        return <Badge className="bg-amber-600 text-white font-mono text-[11px]">EXPIRED</Badge>;
      case 'CONVERTED':
        return <Badge className="bg-purple-600 text-white font-mono text-[11px]">CONVERTED TO INVOICE</Badge>;
      default:
        return <Badge tone="outline">{status}</Badge>;
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE QUOTATION DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedQuotation && !isCreating) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeQuotationDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Quotations</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="h-4 w-4 text-indigo-600 shrink-0" />
                <h1 className="text-base font-bold text-foreground truncate">{selectedQuotation.quotation_number}</h1>
                <div>{getStatusBadge(selectedQuotation.status)}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Quotation', message: `Are you sure you want to delete quotation #${selectedQuotation.quotation_number}?`, confirmLabel: 'Delete' })) {
                    const toDelete = selectedQuotation;
                    closeQuotationDetail();
                    handleDeleteQuotation(toDelete);
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
              {selectedQuotation.status !== 'CONVERTED' && (
                <Button
                  size="sm"
                  onClick={(e) => {
                    handleConvertToInvoice(selectedQuotation.id, e);
                    closeQuotationDetail();
                  }}
                  className="h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white font-semibold gap-1.5 cursor-pointer"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Convert to Invoice</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  openEmailCompose({
                    entrySource: 'record',
                    moduleApiName: 'quotations',
                    sourceType: 'QUOTATION',
                    sourceId: selectedQuotation.id,
                    customerId: selectedQuotation.customer_id || null,
                    recordLabel: `${selectedQuotation.quotation_number} · ${selectedQuotation.customer_name}`,
                    defaultRecipientName: selectedQuotation.customer_name || '',
                  })
                }
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Compose Email</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  openQuickReminder({
                    sourceType: 'QUOTATION',
                    sourceId: selectedQuotation.id,
                    recordLabel: `${selectedQuotation.quotation_number} · ${selectedQuotation.customer_name}`,
                  })
                }
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <BellPlus className="h-3.5 w-3.5" />
                <span>Add Reminder</span>
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const toEdit = selectedQuotation;
                  closeQuotationDetail();
                  openQuotationEdit(toEdit);
                }}
                className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Quotation</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div>
              <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Client / Prospective Customer</div>
              <h2 className="text-xl font-bold text-foreground mt-0.5">{selectedQuotation.customer_name}</h2>
              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                <span className="font-mono text-primary font-semibold">Estimate #: {selectedQuotation.quotation_number}</span>
                <span>•</span>
                <span>Issued: {formatAppDate(selectedQuotation.issue_date)}</span>
                <span>•</span>
                <span>Valid Until: {selectedQuotation.expiry_date ? formatAppDate(selectedQuotation.expiry_date) : 'Open'}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <span>Place of Supply:</span>
                  <QuickEditField
                    label="Place of Supply"
                    value={selectedQuotation.place_of_supply || ''}
                    emptyText="33-Tamil Nadu"
                    displayClassName="text-foreground font-medium"
                    onSave={(val) => handleQuickEditQuotation(selectedQuotation.id, { placeOfSupply: val })}
                  />
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/20 text-right min-w-[170px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Quotation Total</div>
              <div className="font-mono text-2xl font-bold text-indigo-600 mt-0.5">
                ₹{Number(selectedQuotation.grand_total).toFixed(2)}
              </div>
              {isGstRegistered && (
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  Tax: ₹{Number(selectedQuotation.tax_total).toFixed(2)}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-emerald-600" /> Financial Summary
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium">{isGstRegistered ? 'Taxable Value' : 'Subtotal'}</span>
                  <span className="font-mono font-bold text-foreground">₹{Number(selectedQuotation.subtotal).toFixed(2)}</span>
                </div>
                {isGstRegistered && (
                  <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium">GST Output Tax</span>
                    <span className="font-mono font-semibold text-foreground">₹{Number(selectedQuotation.tax_total).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium">Grand Total</span>
                  <span className="font-mono font-bold text-indigo-600 text-sm">₹{Number(selectedQuotation.grand_total).toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-primary" /> Lifecycle &amp; Conversion Status
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium shrink-0">Current Status</span>
                  <QuickEditField
                    label="Quotation Status"
                    type="select"
                    value={selectedQuotation.status}
                    options={[
                      { value: 'DRAFT', label: 'DRAFT' },
                      { value: 'SENT', label: 'SENT' },
                      { value: 'ACCEPTED', label: 'ACCEPTED' },
                      { value: 'REJECTED', label: 'REJECTED' },
                      { value: 'EXPIRED', label: 'EXPIRED' },
                      { value: 'CONVERTED', label: 'CONVERTED' },
                    ]}
                    displayValue={getStatusBadge(selectedQuotation.status)}
                    onSave={(val) => handleQuickEditQuotation(selectedQuotation.id, { status: val })}
                  />
                </div>
                {selectedQuotation.converted_invoice_id && (
                  <div className="flex items-center justify-between p-3 rounded-xl border border-purple-200 dark:border-purple-900 bg-purple-50/50 dark:bg-purple-950/20">
                    <span className="text-purple-700 dark:text-purple-300 font-medium">Linked Invoice</span>
                    <span className="font-mono font-bold text-purple-700 dark:text-purple-300">
                      {selectedQuotation.converted_invoice_number || 'Converted'}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium shrink-0">Expiry Period</span>
                  <QuickEditField
                    label="Expiry Date"
                    type="date"
                    value={selectedQuotation.expiry_date || ''}
                    displayValue={selectedQuotation.expiry_date ? formatAppDate(selectedQuotation.expiry_date) : 'Open'}
                    displayClassName="font-medium text-foreground"
                    onSave={(val) => handleQuickEditQuotation(selectedQuotation.id, { expiryDate: val || null })}
                  />
                </div>
                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium block mb-1">Notes</span>
                  <QuickEditField
                    label="Quotation Notes"
                    type="textarea"
                    value={(selectedQuotation as any).notes || ''}
                    emptyText="Click to add quotation notes"
                    displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                    onSave={(val) => handleQuickEditQuotation(selectedQuotation.id, { notes: val })}
                    className="w-full"
                  />
                </div>
                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium block mb-1">Terms &amp; Conditions</span>
                  <QuickEditField
                    label="Terms & Conditions"
                    type="textarea"
                    value={(selectedQuotation as any).terms_conditions || ''}
                    emptyText="Click to add commercial terms"
                    displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                    onSave={(val) => handleQuickEditQuotation(selectedQuotation.id, { termsConditions: val })}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          <RecordEmailsPanel
            token={token}
            companyId={companyId}
            sourceType="QUOTATION"
            sourceId={selectedQuotation.id}
            recordLabel={selectedQuotation.quotation_number}
            customerId={(selectedQuotation as any).customer_id}
            defaultRecipientEmail={(selectedQuotation as any).customer_email || ''}
            defaultRecipientName={selectedQuotation.customer_name || ''}
            defaultSubject={`Quotation ${selectedQuotation.quotation_number}`}
            defaultBody={`Dear ${selectedQuotation.customer_name},\n\nPlease find our quotation ${selectedQuotation.quotation_number} for ₹${Number(selectedQuotation.grand_total).toFixed(2)}.\n\nRegards,\nBilling Team`}
          />
        </div>
      </div>
    );
  }

  // ==========================================
  // FULL-PAGE CREATOR (NO POPUPS)
  // ==========================================
  if (isCreating) {
    return (
      <div className="space-y-6 pb-20 animate-in fade-in duration-200">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={closeCreateQuotation}
              className="h-9 w-9 p-0 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  New Sales Quotation
                </h1>
                <Badge tone="outline" className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 font-mono text-xs">
                  Estimate / Proposal
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Generate a formal customer quotation with place of supply, GST breakdown, and 1-click invoice conversion.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => handleSaveQuotation('DRAFT')}
              disabled={savingQuotation || items.length === 0 || !selectedCustomer}
              className="h-9 text-xs gap-1.5"
            >
              <Clock className="h-3.5 w-3.5" /> Save as Draft
            </Button>
            <Button
              onClick={() => handleSaveQuotation('SENT')}
              disabled={savingQuotation || items.length === 0 || !selectedCustomer}
              className="btn-save h-9 text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" /> Send Quotation
            </Button>
            <Button
              variant="outline"
              onClick={closeCreateQuotation}
              className="h-9 text-xs cursor-pointer"
            >
              Cancel
            </Button>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg flex items-center gap-2 text-rose-700 dark:text-rose-400 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* 1. Header Details Card */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-indigo-600" /> Prospective Client & Tax Facts
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Customer selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Customer / Organization *</label>
              <select
                ref={customerSelectRef}
                className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 py-1 font-medium focus:outline-hidden focus:ring-1 focus:ring-ring"
                value={selectedCustomer?.id || ''}
                onChange={(e) => {
                  const c = customers.find((cust) => cust.id === e.target.value);
                  setSelectedCustomer(c);
                  if (c?.state_region) {
                    const match = GST_PLACES_OF_SUPPLY.find((p) => p.toLowerCase().includes(c.state_region.toLowerCase()));
                    if (match) setPlaceOfSupply(match);
                  }
                }}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.display_name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Place of Supply */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Place of Supply (GST Determination) *</label>
              <select
                className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 py-1 font-medium focus:outline-hidden focus:ring-1 focus:ring-ring"
                value={placeOfSupply}
                onChange={(e) => setPlaceOfSupply(e.target.value)}
              >
                {GST_PLACES_OF_SUPPLY.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos} {pos.startsWith('33') ? '(Intra-State: CGST+SGST)' : '(Inter-State: IGST)'}
                  </option>
                ))}
              </select>
            </div>

            {/* Quotation Validity */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Quotation Validity</label>
              <select
                className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 py-1 font-medium focus:outline-hidden focus:ring-1 focus:ring-ring"
                value={expiryDays}
                onChange={(e) => setExpiryDays(parseInt(e.target.value, 10))}
              >
                <option value={7}>7 Days Validity</option>
                <option value={15}>15 Days Validity (Standard)</option>
                <option value={30}>30 Days Validity (Bulk / Festival)</option>
                <option value={60}>60 Days Validity</option>
              </select>
            </div>
          </div>
        </div>

        {/* 2. Line Items Table */}
        <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">Quotation Line Items</h3>
              <p className="text-xs text-muted-foreground">Select products, set pricing, line discounts, and GST tax codes.</p>
            </div>

            {/* Quick add product */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  ref={productSearchInputRef}
                  placeholder="Quick add product..."
                  className="pl-8 text-xs h-8"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (products.length > 0) addItemFromProduct(products[0]);
                }}
                className="h-8 text-xs gap-1"
              >
                <Plus className="h-3 w-3" /> Add Item
              </Button>
            </div>
          </div>

          {/* Product quick-add matches dropdown */}
          {productSearch.trim().length > 0 && (
            <div className="border border-border rounded-lg bg-card shadow-lg p-2 max-h-48 overflow-y-auto space-y-1">
              {products
                .filter((p) => (p.product_name || p.name || '').toLowerCase().includes(productSearch.toLowerCase()))
                .map((prod) => (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => addItemFromProduct(prod)}
                    className="w-full text-left p-2 rounded hover:bg-muted flex items-center justify-between text-xs transition-colors"
                  >
                    <div>
                      <span className="font-semibold text-foreground">{prod.product_name || prod.name}</span>
                      <span className="text-muted-foreground ml-2">HSN: {prod.hsn_code || '1904'}</span>
                    </div>
                    <span className="font-mono font-bold text-indigo-600">₹{Number(prod.selling_price || 0).toFixed(2)}</span>
                  </button>
                ))}
            </div>
          )}

          {/* Items Table */}
          <div className="border border-border rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2.5 px-3 text-left">Item Name & Details</th>
                  <th className="py-2.5 px-3 text-left w-24">HSN/SAC</th>
                  <th className="py-2.5 px-3 text-right w-20">Qty</th>
                  <th className="py-2.5 px-3 text-right w-24">Unit Rate (₹)</th>
                  <th className="py-2.5 px-3 text-right w-20">Disc %</th>
                  {isGstRegistered && <th className="py-2.5 px-3 text-right w-20">GST %</th>}
                  <th className="py-2.5 px-3 text-right w-28">Line Total (₹)</th>
                  <th className="py-2.5 px-2 text-center w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-muted/20">
                    <td className="py-2 px-3">
                      <Input
                        value={item.productName}
                        onChange={(e) => updateItem(idx, { productName: e.target.value })}
                        className="h-7 text-xs font-medium"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <Input
                        value={item.hsnSac ?? ''}
                        onChange={(e) => updateItem(idx, { hsnSac: e.target.value })}
                        className="h-7 text-xs font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <Input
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
                        className="h-7 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <Input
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
                        className="h-7 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <Input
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
                        className="h-7 text-xs text-right font-mono"
                      />
                    </td>
                    {isGstRegistered && (
                      <td className="py-2 px-3">
                        <div className="flex flex-col items-end gap-0.5">
                          <select
                            value={item.taxPercent}
                            onChange={(e) => updateItem(idx, { taxPercent: parseFloat(e.target.value) || 0 })}
                            className="h-7 text-xs text-right rounded border border-input bg-background px-1 font-mono"
                          >
                            <option value={0}>0%</option>
                            <option value={5}>5%</option>
                            <option value={12}>12%</option>
                            <option value={18}>18%</option>
                            <option value={28}>28%</option>
                          </select>
                          {Number(item.taxPercent) > 0 && (
                            <button
                              type="button"
                              onClick={() => updateItem(idx, { isTaxInclusive: !item.isTaxInclusive })}
                              className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                            >
                              {item.isTaxInclusive ? 'with Tax' : 'excl. Tax'}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                    <td className="py-2 px-3 text-right font-mono font-bold text-foreground">
                      ₹{item.total.toFixed(2)}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="p-1 hover:text-rose-600 text-muted-foreground"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Apply discount(%) to all items - text box visible all time */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground pt-3 border-t border-border">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">Items in Quote:</span>
              <span className="px-2 py-0.5 rounded-full bg-muted font-bold text-foreground text-[11px]">
                {items.length}
              </span>
            </div>

            <div className="flex items-center gap-2 bg-muted/40 px-3 py-1.5 rounded-lg border border-border">
              <label
                htmlFor="quotation-bulk-discount-input"
                className="font-semibold text-foreground flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Tag className="h-3.5 w-3.5 text-indigo-500" />
                <span>Apply discount(%) to all items:</span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="quotation-bulk-discount-input"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  placeholder="0"
                  value={bulkDiscount}
                  onChange={(e) => handleBulkDiscountChange(e.target.value)}
                  className="w-20 h-7 pl-2.5 pr-6 text-right rounded border border-input bg-background font-semibold text-xs text-foreground focus:ring-1 focus:ring-ring focus:outline-none"
                />
                <span className="absolute right-2 text-[11px] font-bold text-muted-foreground pointer-events-none">%</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => applyBulkDiscountToAll(bulkDiscount)}
                className="h-7 px-2.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900/50 shadow-2xs cursor-pointer"
              >
                Apply
              </Button>
            </div>
          </div>
        </div>

        {/* 3. Bottom Summary & Terms */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Notes & Terms */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Customer Notes</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full text-xs rounded-md border border-input bg-background p-2 focus:ring-1 focus:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Terms & Conditions</label>
              <textarea
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                rows={3}
                className="w-full text-xs rounded-md border border-input bg-background p-2 focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>

          {/* Financial Breakdown */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Calculation Breakdown
            </h4>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>{isGstRegistered ? 'Taxable Subtotal:' : 'Subtotal:'}</span>
                <span className="font-mono text-foreground">₹{taxableAmount.toFixed(2)}</span>
              </div>

              <div className="flex justify-between items-center text-muted-foreground">
                <span>{isGstRegistered ? 'Extra Pre-Tax Discount:' : 'Extra Discount:'}</span>
                <div className="flex items-center gap-1">
                  <span>-₹</span>
                  <Input
                    type="number"
                    min="0"
                    value={extraDiscount}
                    onChange={(e) => setExtraDiscount(e.target.value === '' ? '' : isNaN(parseFloat(e.target.value)) ? '' : Math.max(0, parseFloat(e.target.value)))}
                    className="h-6 w-20 text-xs text-right font-mono"
                  />
                </div>
              </div>

              {/* Tax components */}
              {isGstRegistered && (!isInterState ? (
                <>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Central GST (CGST):</span>
                    <span className="font-mono text-foreground">₹{cgstDisplay.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>State GST (SGST):</span>
                    <span className="font-mono text-foreground">₹{sgstDisplay.toFixed(2)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-muted-foreground">
                  <span>Integrated GST (IGST 100%):</span>
                  <span className="font-mono text-foreground">₹{taxTotal.toFixed(2)}</span>
                </div>
              ))}

              <div className="flex justify-between text-muted-foreground">
                <span>Round Off:</span>
                <span className="font-mono text-foreground">{roundOffAmount >= 0 ? `+₹${roundOffAmount}` : `-₹${Math.abs(roundOffAmount)}`}</span>
              </div>

              <div className="border-t border-border pt-2 flex justify-between text-base font-bold text-foreground">
                <span>Quotation Value:</span>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  ₹{roundedGrandTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // LIST VIEW: Table | Kanban | Icon Grid
  // ==========================================
  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner for successful creation (Green) */}
      {successMessage && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-700 dark:text-emerald-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}
      {errorMessage && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="text-rose-700 dark:text-rose-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Top Banner / Toast for successful 1-click conversion */}
      {conversionSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center justify-between animate-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                Quotation {conversionSuccess.quotationNumber} successfully converted to Invoice {conversionSuccess.invoiceNumber}!
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                All pricing, tax components, and customer line items were safely cloned into the sales invoice.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onNavigateToInvoice && (
              <Button
                size="sm"
                onClick={() => onNavigateToInvoice()}
                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Go to Invoices <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            )}
            <button
              onClick={() => setConversionSuccess(null)}
              className="p-1 text-emerald-600 hover:bg-emerald-100 rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-lg">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Quotations &amp; Estimates</h1>
            <Badge tone="outline" className="font-mono text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-800/40">
              Phase 7
            </Badge>

            <ModuleViewsDropdown
              entityType="QUOTATIONS"
              token={token}
              roles={roles}
              permissions={permissions}
              records={quotations}
              activeViewId={activeSavedView?.id || null}
              onViewChange={setActiveSavedView}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Create sales quotations, track customer acceptance, and convert accepted quotes to invoices in 1 click.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsDocumentSettingsOpen(true)}
            className="h-8 gap-1.5 text-xs font-semibold bg-card border-border text-foreground hover:bg-accent shadow-2xs"
          >
            <Settings className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Document Settings</span>
          </Button>

          <Button
            size="sm"
            onClick={openCreateQuotation}
            className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> New Quotation
          </Button>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search by quote # or customer name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchQuotations()}
              className="pl-8 text-xs h-8"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SENT">Sent</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="CONVERTED">Converted</option>
            <option value="REJECTED">Rejected</option>
            <option value="EXPIRED">Expired</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            onClick={fetchQuotations}
            className="h-8 w-8 p-0"
            title="Refresh list"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {/* View Mode Bar */}
        <ViewModeBar
          viewKey="quotations"
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          columns={QUOTATION_COLUMNS}
          visibleColumns={visibleColumns}
          columnOrder={columnOrder}
          onVisibleColumnsChange={handleColumnsChange}
          onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
          entityType="QUOTATIONS"
          token={token}
        />
      </div>

      {/* 1. TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <Checkbox
                      checked={
                        paginatedQuotations.length > 0 && paginatedQuotations.every((q) => selectedQuotationIds.has(q.id))
                          ? true
                          : paginatedQuotations.some((q) => selectedQuotationIds.has(q.id))
                            ? 'indeterminate'
                            : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all quotations"
                    />
                  </th>
                  {orderedVisibleColumns.map((colKey) => {
                    if (colKey === 'tax_total' && !isGstRegistered) return null;
                    const headerMap: Record<string, { label: string; className?: string }> = {
                      quotation_number: { label: 'Quotation #', className: 'py-3 px-4 text-left' },
                      customer_name: { label: 'Customer', className: 'py-3 px-4 text-left' },
                      place_of_supply: { label: 'Place of Supply', className: 'py-3 px-4 text-left' },
                      issue_date: { label: 'Issue Date', className: 'py-3 px-4 text-left' },
                      expiry_date: { label: 'Valid Until', className: 'py-3 px-4 text-left' },
                      subtotal: { label: isGstRegistered ? 'Taxable' : 'Subtotal', className: 'py-3 px-4 text-right' },
                      tax_total: { label: 'GST', className: 'py-3 px-4 text-right' },
                      grand_total: { label: 'Total (₹)', className: 'py-3 px-4 text-right' },
                      status: { label: 'Status', className: 'py-3 px-4 text-center' },
                      actions: { label: 'Actions', className: 'py-3 px-4 text-right' },
                    };
                    const cfg = headerMap[colKey];
                    if (!cfg) return null;
                    return <th key={colKey} className={cfg.className}>{cfg.label}</th>;
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {paginatedQuotations.map((quo) => {
                  const isSelected = selectedQuotationIds.has(quo.id);
                  return (
                    <tr
                      key={quo.id}
                      onClick={() => openQuotationDetail(quo)}
                      className={cn(
                        'hover:bg-muted/30 transition-colors cursor-pointer',
                        isSelected && 'bg-primary/5 dark:bg-primary/10'
                      )}
                    >
                      <td className="py-3 px-4 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectQuotation(quo.id)}
                          aria-label={`Select quotation ${quo.quotation_number}`}
                        />
                      </td>
                      {orderedVisibleColumns.map((colKey) => {
                        if (colKey === 'tax_total' && !isGstRegistered) return null;
                        switch (colKey) {
                          case 'quotation_number':
                            return (
                              <td key={colKey} className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                {quo.quotation_number}
                              </td>
                            );
                          case 'customer_name':
                            return (
                              <td key={colKey} className="py-3 px-4 font-semibold text-foreground">
                                {quo.customer_name}
                              </td>
                            );
                          case 'place_of_supply':
                            return (
                              <td key={colKey} className="py-3 px-4 text-muted-foreground font-mono text-[11px]">
                                {quo.place_of_supply || '33-Tamil Nadu'}
                              </td>
                            );
                          case 'issue_date':
                            return (
                              <td key={colKey} className="py-3 px-4 text-muted-foreground">
                                {formatAppDate(quo.issue_date)}
                              </td>
                            );
                          case 'expiry_date':
                            return (
                              <td key={colKey} className="py-3 px-4 text-muted-foreground">
                                {quo.expiry_date ? formatAppDate(quo.expiry_date) : '—'}
                              </td>
                            );
                          case 'subtotal':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right font-mono text-muted-foreground">
                                ₹{Number(quo.subtotal).toFixed(2)}
                              </td>
                            );
                          case 'tax_total':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right font-mono text-muted-foreground">
                                ₹{Number(quo.tax_total).toFixed(2)}
                              </td>
                            );
                          case 'grand_total':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right font-mono font-bold text-foreground">
                                ₹{Number(quo.grand_total).toFixed(2)}
                              </td>
                            );
                          case 'status':
                            return (
                              <td key={colKey} className="py-3 px-4 text-center">
                                {getStatusBadge(quo.status)}
                              </td>
                            );
                          case 'actions':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end">
                                  <RowActionMenu
                                    onView={() => openQuotationDetail(quo)}
                                    viewLabel="View Quotation"
                                    onEdit={() => openQuotationEdit(quo)}
                                    editLabel="Edit Quotation"
                                    onDelete={() => handleDeleteQuotation(quo)}
                                    deleteLabel="Delete Quotation"
                                    deleteConfirmMessage={`Are you sure you want to delete quotation #${quo.quotation_number}?`}
                                    extraItems={
                                      quo.status !== 'CONVERTED'
                                        ? [
                                          {
                                            id: 'convert',
                                            label: 'Convert to Invoice',
                                            icon: <Receipt className="h-3.5 w-3.5 text-purple-600" />,
                                            onClick: () => handleConvertToInvoice(quo.id),
                                          },
                                        ]
                                        : []
                                    }
                                  />
                                </div>
                              </td>
                            );
                          default:
                            return null;
                        }
                      })}
                    </tr>
                  );
                })}
                {quotations.length === 0 && !loading && (
                  <tr>
                    <td colSpan={orderedVisibleColumns.length + 1} className="py-12 text-center text-muted-foreground">
                      <div className="max-w-xs mx-auto space-y-2">
                        <FileSpreadsheet className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                        <p className="text-xs font-semibold text-foreground">No quotations found</p>
                        <p className="text-[11px] text-muted-foreground">
                          Create your first proposal or quotation to start winning business.
                        </p>
                        <Button
                          size="sm"
                          onClick={openCreateQuotation}
                          className="btn-save h-7 text-xs mt-2 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> New Quotation
                        </Button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. KANBAN VIEW (Layro Pro KanbanBoard) */}
      {viewMode === 'kanban' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span className="font-medium text-foreground">
              Proposals & Quotations lifecycle pipeline • Click card to inspect
            </span>
            <span className="font-mono text-[11px] font-semibold">{quotations.length} Quotations</span>
          </div>
          <KanbanBoard
            columns={quotationsKanbanColumns}
            addTaskLabel="New Quotation"
            label="Quotations Pipeline"
            onAddTask={openCreateQuotation}
            onTaskClick={(task) => {
              const quo = quotations.find((q) => q.id === task.id);
              if (quo) openQuotationDetail(quo);
            }}
          />
        </div>
      )}

      {/* 3. ICON GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {paginatedQuotations.map((quo) => (
            <div
              key={quo.id}
              onClick={() => openQuotationDetail(quo)}
              className="bg-card border border-border rounded-xl p-4 shadow-2xs hover:shadow-sm cursor-pointer transition-all space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 rounded-lg text-indigo-600 dark:text-indigo-400">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                {getStatusBadge(quo.status)}
              </div>

              <div>
                <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {quo.quotation_number}
                </span>
                <h4 className="font-bold text-sm text-foreground truncate mt-0.5">
                  {quo.customer_name}
                </h4>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Valid until: {quo.expiry_date ? formatAppDate(quo.expiry_date) : 'Open'}
                </p>
              </div>

              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-foreground">
                  ₹{Number(quo.grand_total).toFixed(2)}
                </span>
                {quo.status !== 'CONVERTED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => handleConvertToInvoice(quo.id, e)}
                    className="h-6 text-[10px] px-2 text-purple-600 border-purple-200"
                  >
                    Convert
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {viewMode !== 'kanban' && (
        <ListPaginationBar
          page={quoPage}
          pageCount={quoPageCount}
          total={quoTotal}
          pageSize={quoPageSize}
          onPageChange={setQuoPage}
          onPageSizeChange={setQuoPageSize}
          entityLabel="quotations"
        />
      )}

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedQuotationIds.size}
        entityLabel="quotations"
        onClearSelection={() => setSelectedQuotationIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = displayedQuotations.filter((q) => selectedQuotationIds.has(q.id));
            openQuickReminder({
              targets: selected.map((q) => ({
                sourceType: 'QUOTATION',
                sourceId: q.id,
                recordLabel: `${q.quotation_number} · ${q.customer_name}`,
              })),
            });
          }}
          disabled={bulkProcessing}
        >
          Add Reminder
        </BulkActionButton>
        <BulkActionButton
          variant="success"
          icon={<CheckCircle className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('ACCEPTED')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Accepted'}
        </BulkActionButton>
        <BulkActionButton
          variant="outline"
          icon={<Send className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('SENT')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Sent'}
        </BulkActionButton>
        <BulkActionButton
          variant="destructive"
          icon={<Trash2 className="h-3.5 w-3.5" />}
          onClick={() => setShowBulkDeleteConfirm(true)}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Deleting...' : 'Delete Selected'}
        </BulkActionButton>
        <BulkActionButton
          variant="default"
          icon={<Download className="h-3.5 w-3.5" />}
          onClick={handleBulkExportCSV}
          disabled={bulkProcessing}
        >
          Export CSV
        </BulkActionButton>
      </BulkActionBar>

      <ConfirmDialog
        open={showBulkDeleteConfirm}
        onOpenChange={setShowBulkDeleteConfirm}
        title="Delete Selected Quotations?"
        description={`Move ${selectedQuotationIds.size} selected quotation(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteQuotations}
      />

      {/* Document Settings Slide-over Drawer */}
      <DocumentSettingsModal
        isOpen={isDocumentSettingsOpen}
        onClose={() => setIsDocumentSettingsOpen(false)}
        token={token}
        companyId={companyId}
        companyName={companyName}
        moduleKey="QUOTATIONS"
      />
    </div>
  );
}
