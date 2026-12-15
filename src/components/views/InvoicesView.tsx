import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Receipt,
  Plus,
  Search,
  Filter,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileText,
  DollarSign,
  Download,
  Eye,
  Check,
  X,
  Calendar,
  Building2,
  Printer,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  User,
  CreditCard,
  AlertTriangle,
  Settings,
  Lock,
  Send,
  MoreHorizontal,
  Sliders,
  SlidersHorizontal,
  MessageCircle,
  Play,
  GripVertical,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Trash2,
  Edit,
  ExternalLink,
  Sparkles,
  Store,
  BellPlus,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { DatePicker } from '@/components/ui/date-picker';
import { ChunkLoadFallback } from '@/components/common/ChunkLoadFallback';

const CreateInvoiceView = React.lazy(() =>
  import('./CreateInvoiceView').then((m) => ({ default: m.CreateInvoiceView }))
);
const InvoiceDetailView = React.lazy(() =>
  import('./InvoiceDetailView').then((m) => ({ default: m.InvoiceDetailView }))
);
const POSBillingView = React.lazy(() =>
  import('./POSBillingView').then((m) => ({ default: m.POSBillingView }))
);
const InvoicePreviewModal = React.lazy(() =>
  import('@/components/common/InvoicePreviewModal').then((m) => ({ default: m.InvoicePreviewModal }))
);
const DocumentSettingsModal = React.lazy(() =>
  import('@/components/common/DocumentSettingsModal').then((m) => ({ default: m.DocumentSettingsModal }))
);
import { writeCachedInvoiceSequence } from '@/lib/invoiceSequenceCache';
import { ModuleViewsDropdown } from '@/components/common/ModuleViewsDropdown';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { SavedView, evaluateRecordAgainstCriteria } from '@/lib/savedViews';
import {
  evaluateFilenameFormula,
  getSavedFilenameFormula,
  getSavedDateFormat,
} from '@/lib/filenameFormula';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { downloadGeneratedDocumentPdf } from '@/lib/clientPdfDownload';
import {
  buildUnifiedInvoiceGeneratePayload,
  fetchFullInvoiceIfIncomplete,
} from '@/lib/invoiceDocumentPayload';
import { loadModuleDocumentSettings } from '@/lib/watermarkHelper';
import { matchesCustomerQuery } from '@/lib/customerSearch';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import {
  fetchSavedListViewLayout,
  INVOICE_FIELD_TO_VIEW_KEY,
  INVOICE_VIEW_KEY_TO_FIELD,
  LIST_VIEW_LAYOUT_UPDATED_EVENT,
  normalizeListLayoutToViewColumns,
  saveListViewLayout,
} from '@/lib/listViewLayout';

interface Invoice {
  id: string;
  invoice_number: string;
  customer_id?: string;
  customer_public_id?: string;
  customer_org_record_id?: string;
  customer_name: string;
  customer_legal_name?: string;
  customer_phone?: string;
  billing_address?: string;
  shipping_address?: string;
  place_of_supply?: string;
  issue_date: string;
  due_date: string | null;
  status: 'DRAFT' | 'ISSUED' | 'PAID' | 'PARTIALLY_PAID' | 'OVERDUE' | 'CANCELLED';
  payment_mode?: string;
  subtotal: string | number;
  tax_total: string | number;
  grand_total: string | number;
  amount_paid: string | number;
  balance_due: string | number;
  cancellation_reason?: string;
  cancelled_at?: string;
  notes?: string;
  items?: any[];
  created_at: string;
}

interface InvoicesViewProps {
  token: string;
  companyId: string;
  companyName?: string;
  baseCurrency?: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  initialPos?: boolean;
  posBillingEnabled?: boolean;
  createTrigger?: number;
  initialInvoiceId?: string;
  isGstRegistered?: boolean;
  onOpenTemplateBuilder?: () => void;
  onOpenCompanySettings?: () => void;
}

export interface InvoiceColumnConfig {
  key: string;
  label: string;
  sublabel?: string;
  sortable?: boolean;
  filterable?: boolean;
  defaultVisible: boolean;
  required?: boolean;
  align?: 'left' | 'center' | 'right';
}

export const ALL_INVOICE_COLUMNS: InvoiceColumnConfig[] = [
  { key: 'amount', label: 'Amount', sortable: true, filterable: true, defaultVisible: true, align: 'left' },
  { key: 'status', label: 'Status', sortable: true, filterable: true, defaultVisible: true, align: 'left' },
  { key: 'mode', label: 'Mode', sortable: true, filterable: true, defaultVisible: true, align: 'left' },
  { key: 'bill_no', label: 'Bill #', sortable: true, filterable: true, defaultVisible: true, align: 'left' },
  { key: 'customer', label: 'Customer', sortable: true, filterable: true, defaultVisible: true, align: 'left' },
  { key: 'date', label: 'Date', sublabel: 'Created time', sortable: true, filterable: true, defaultVisible: true, align: 'left' },
  { key: 'due_date', label: 'Due Date', sortable: true, filterable: false, defaultVisible: false, align: 'left' },
  { key: 'amount_paid', label: 'Paid (₹)', sortable: true, filterable: false, defaultVisible: false, align: 'right' },
  { key: 'subtotal', label: 'Taxable (₹)', sortable: true, filterable: false, defaultVisible: false, align: 'right' },
  { key: 'tax', label: 'GST (₹)', sortable: true, filterable: false, defaultVisible: false, align: 'right' },
  { key: 'balance', label: 'Balance Due (₹)', sortable: true, filterable: false, defaultVisible: false, align: 'right' },
  { key: 'place_of_supply', label: 'Place of Supply', sortable: false, filterable: false, defaultVisible: false, align: 'left' },
  { key: 'sales_person', label: 'Sales Person', sortable: false, filterable: false, defaultVisible: false, align: 'left' },
  { key: 'actions', label: 'Actions', sortable: false, filterable: false, defaultVisible: true, required: true, align: 'right' },
];

const INVOICE_COLUMNS: ColumnDefinition[] = ALL_INVOICE_COLUMNS.map((c) => ({
  key: c.key,
  label: c.label,
  defaultVisible: c.defaultVisible,
  required: c.required,
}));

export function InvoicesView({
  token,
  companyId,
  companyName = 'AK Enterprises',
  baseCurrency = '₹',
  roles = [],
  permissions = [],
  initialCreate = false,
  initialPos = false,
  posBillingEnabled = true,
  createTrigger,
  initialInvoiceId,
  isGstRegistered,
  onOpenTemplateBuilder,
  onOpenCompanySettings,
}: InvoicesViewProps) {
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ISSUED' | 'PAID' | 'PARTIALLY_PAID' | 'OVERDUE' | 'CANCELLED'>('ALL');
  
  // Full-page Create Mode, POS Mode & Detail (registered in browser history)
  const isHashCreate = typeof window !== 'undefined' && (
    window.location.hash === '#/invoices/new' ||
    window.location.hash === '#/invoices/create' ||
    window.location.hash.startsWith('#/invoices/new?')
  );
  const isHashPos = typeof window !== 'undefined' && (
    window.location.hash === '#/invoices/pos' ||
    window.location.hash === '#/pos'
  );
  const [isCreating, setIsCreating] = useState(initialCreate || isHashCreate);
  const [isPosMode, setIsPosMode] = useState(initialPos || isHashPos);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  useUserDateTimePreferences();

  // Sync when initialCreate, initialPos, or createTrigger changes
  useEffect(() => {
    if (initialPos) {
      setIsPosMode(true);
      setIsCreating(false);
      setSelectedInvoice(null);
      setEditingInvoice(null);
    } else if (initialCreate || createTrigger) {
      setIsCreating(true);
      setIsPosMode(false);
      setSelectedInvoice(null);
      setEditingInvoice(null);
    }
  }, [initialCreate, initialPos, createTrigger]);

  const openPosBilling = () => {
    setIsPosMode(true);
    setIsCreating(false);
    setSelectedInvoice(null);
    setEditingInvoice(null);
    if (typeof window !== 'undefined' && window.location.hash !== '#/invoices/pos') {
      window.history.pushState({ tab: 'invoices', isPos: true }, '', '#/invoices/pos');
    }
  };

  const closePosBilling = () => {
    setIsPosMode(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'invoices' }, '', '#/invoices');
    }
  };

  const openCreateInvoice = () => {
    setIsCreating(true);
    setIsPosMode(false);
    setSelectedInvoice(null);
    setEditingInvoice(null);
    if (typeof window !== 'undefined' && !window.location.hash.includes('/invoices/create') && !window.location.hash.includes('/invoices/new')) {
      window.history.pushState({ tab: 'invoices', isCreate: true }, '', '#/invoices/create');
    }
  };

  const closeCreateInvoice = () => {
    setIsCreating(false);
    setEditingInvoice(null);
    setSelectedInvoice(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'invoices' }, '', '#/invoices');
    }
  };

  const openInvoiceDetail = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setIsCreating(false);
    setPreviewInvoice(null);
    setEditingInvoice(null);
    if (typeof window !== 'undefined') {
      const targetId = (inv as any).org_record_id || inv.id;
      const targetHash = `#/invoices/${targetId}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'invoices', invoiceId: targetId }, '', targetHash);
      }
    }
  };

  const openInvoiceEdit = (inv: Invoice) => {
    setSelectedInvoice(inv);
    setEditingInvoice(inv);
    setIsCreating(false);
    setPreviewInvoice(null);
    if (typeof window !== 'undefined') {
      const targetId = (inv as any).org_record_id || inv.id;
      const targetHash = `#/invoices/${targetId}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'invoices', editId: targetId }, '', targetHash);
      }
    }
  };

  const closeInvoiceEdit = () => {
    setEditingInvoice(null);
    if (typeof window !== 'undefined') {
      if (selectedInvoice) {
        const targetId = (selectedInvoice as any).org_record_id || selectedInvoice.id;
        window.history.replaceState({ tab: 'invoices', invoiceId: targetId }, '', `#/invoices/${targetId}`);
      } else {
        window.history.replaceState({ tab: 'invoices' }, '', '#/invoices');
      }
    }
  };

  const closeInvoiceDetail = () => {
    setSelectedInvoice(null);
    setEditingInvoice(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'invoices' }, '', '#/invoices');
    }
  };

  // Browser History back/forward and initial deep-link sync
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first === 'pos') {
        setIsPosMode(true);
        setIsCreating(false);
        setSelectedInvoice(null);
        setEditingInvoice(null);
        setPreviewInvoice(null);
        return;
      }
      if (first !== 'invoices' && first !== 'invoice') return;

      if (parts[1] === 'pos') {
        setIsPosMode(true);
        setIsCreating(false);
        setSelectedInvoice(null);
        setEditingInvoice(null);
        setPreviewInvoice(null);
      } else if (parts[1] === 'create' || parts[1] === 'new') {
        setIsPosMode(false);
        setIsCreating(true);
        setSelectedInvoice(null);
        setEditingInvoice(null);
        setPreviewInvoice(null);
      } else if (parts[1]) {
        setIsPosMode(false);
        const id = parts[1];
        const isPreview = parts[2] === 'preview' || window.location.hash.includes('/preview');
        const isEdit = parts[2] === 'edit' || window.location.hash.endsWith('/edit');
        setIsCreating(false);
        setInvoices((currentInvoices) => {
          const found = currentInvoices.find(
            (i) =>
              String(i.id) === String(id) ||
              String((i as any).org_record_id) === String(id) ||
              String((i as any).public_id) === String(id)
          );
          if (found) {
            if (isPreview) {
              setPreviewInvoice(found);
              setSelectedInvoice(null);
              setEditingInvoice(null);
            } else if (isEdit) {
              setSelectedInvoice(found);
              setEditingInvoice(found);
              setPreviewInvoice(null);
            } else {
              setSelectedInvoice(found);
              setEditingInvoice(null);
              setPreviewInvoice(null);
            }
          } else if (token) {
            fetch(`/api/v1/invoices/${id}`, {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => r.json())
              .then((d) => {
                if (d.data) {
                  if (isPreview) {
                    setPreviewInvoice(d.data);
                    setSelectedInvoice(null);
                    setEditingInvoice(null);
                  } else if (isEdit) {
                    setSelectedInvoice(d.data);
                    setEditingInvoice(d.data);
                    setPreviewInvoice(null);
                  } else {
                    setSelectedInvoice(d.data);
                    setEditingInvoice(null);
                    setPreviewInvoice(null);
                  }
                }
              })
              .catch(() => {});
          }
          return currentInvoices;
        });
      } else {
        setIsPosMode(false);
        setIsCreating(false);
        setSelectedInvoice(null);
        setEditingInvoice(null);
        setPreviewInvoice(null);
      }
    };

    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);

    if (initialInvoiceId && token) {
      fetch(`/api/v1/invoices/${initialInvoiceId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) setSelectedInvoice(d.data);
        })
        .catch(() => {});
    } else {
      syncFromLocation();
    }

    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [token, initialInvoiceId]);

  // Cancellation state
  const [invoiceToCancel, setInvoiceToCancel] = useState<Invoice | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Credit / Debit Note state
  const [invoiceForCreditNote, setInvoiceForCreditNote] = useState<Invoice | null>(null);
  const [creditNoteForm, setCreditNoteForm] = useState({
    noteType: 'CREDIT' as 'CREDIT' | 'DEBIT',
    reason: 'SALES_RETURN',
    reasonDetails: '',
    amount: 0,
    notes: '',
  });
  const [issuingNote, setIssuingNote] = useState(false);
  const [noteSuccess, setNoteSuccess] = useState<string | null>(null);
  const [creditNoteError, setCreditNoteError] = useState<string | null>(null);

  // Screenshot 2 UI state
  const [salesTab, setSalesTab] = useState<'ALL' | 'PENDING' | 'PAID' | 'CANCELLED' | 'DRAFT'>('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState<'THIS_YEAR' | 'THIS_MONTH' | 'LAST_30_DAYS' | 'TODAY' | 'ALL'>('THIS_YEAR');
  const [openBulkActions, setOpenBulkActions] = useState(false);
  const [hoveredCustomerInvoiceId, setHoveredCustomerInvoiceId] = useState<string | null>(null);

  // Screenshot 1 Invoice Preview Modal
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  // Document Settings Modal (Filename Formula Editor)
  const [isDocumentSettingsOpen, setIsDocumentSettingsOpen] = useState(false);

  // Column Ordering & Visibility State (Drag & Drop)
  const [columnOrder, setColumnOrder] = useState<string[]>(() => {
    const allKeys = ALL_INVOICE_COLUMNS.map((c) => c.key);
    try {
      const saved =
        localStorage.getItem('view_col_order_invoices') ||
        localStorage.getItem('invoices_column_order');
      if (saved) {
        const parsed: string[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((k) => allKeys.includes(k));
          const missing = allKeys.filter((k) => !valid.includes(k));
          return [...valid, ...missing];
        }
      }
    } catch {}
    return allKeys;
  });

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    try {
      const saved =
        localStorage.getItem('view_cols_invoices') ||
        localStorage.getItem('invoices_column_visibility');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return ALL_INVOICE_COLUMNS.filter((c) => c.defaultVisible !== false).map((c) => c.key);
  });

  // Sync saved LIST_VIEW columns & order from backend API and cross-component updates
  useEffect(() => {
    const allKeys = ALL_INVOICE_COLUMNS.map((c) => c.key);
    const defaultVisible = ALL_INVOICE_COLUMNS.filter((c) => c.defaultVisible !== false).map((c) => c.key);

    let cancelled = false;
    fetchSavedListViewLayout('INVOICES', token).then((saved) => {
      if (cancelled || !saved?.fields) return;
      const normalized = normalizeListLayoutToViewColumns(
        saved.fields,
        allKeys,
        defaultVisible,
        INVOICE_FIELD_TO_VIEW_KEY
      );
      setColumnOrder(normalized.columnOrder);
      setVisibleColumns(normalized.visibleColumns);
    });

    const onLayoutUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail || (detail.entityType !== 'INVOICES' && detail.viewKey !== 'invoices')) return;
      if (Array.isArray(detail.fields)) {
        const normalized = normalizeListLayoutToViewColumns(
          detail.fields,
          allKeys,
          defaultVisible,
          INVOICE_FIELD_TO_VIEW_KEY
        );
        setColumnOrder(normalized.columnOrder);
        setVisibleColumns(normalized.visibleColumns);
      } else {
        if (Array.isArray(detail.columnOrder)) setColumnOrder(detail.columnOrder);
        if (Array.isArray(detail.visibleColumns)) setVisibleColumns(detail.visibleColumns);
      }
    };

    window.addEventListener(LIST_VIEW_LAYOUT_UPDATED_EVENT, onLayoutUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(LIST_VIEW_LAYOUT_UPDATED_EVENT, onLayoutUpdated);
    };
  }, [token]);

  // Sorting State
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);

  // Column Filters State
  const [columnFilters, setColumnFilters] = useState<{
    status: string[];
    mode: string[];
    amountMin: string;
    amountMax: string;
    customer: string;
    billNo: string;
    dateFrom: string;
    dateTo: string;
  }>({
    status: [],
    mode: [],
    amountMin: '',
    amountMax: '',
    customer: '',
    billNo: '',
    dateFrom: '',
    dateTo: '',
  });

  const [activeFilterPopover, setActiveFilterPopover] = useState<string | null>(null);

  // Selection & Bulk Actions State
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string>>(new Set());
  const masterCheckboxRef = useRef<HTMLInputElement>(null);

  // Bulk Modals
  const [isColumnConfigOpen, setIsColumnConfigOpen] = useState(false);
  const [showBulkUpdateModal, setShowBulkUpdateModal] = useState(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [bulkUpdateForm, setBulkUpdateForm] = useState({
    status: '',
    paymentMode: '',
    dueDate: '',
    notes: '',
  });

  // Drag & drop state for header and modal
  const [draggedHeaderKey, setDraggedHeaderKey] = useState<string | null>(null);
  const [dragOverHeaderKey, setDragOverHeaderKey] = useState<string | null>(null);
  const [draggedConfigKey, setDraggedConfigKey] = useState<string | null>(null);
  const [dragOverConfigKey, setDragOverConfigKey] = useState<string | null>(null);

  const orderedVisibleColumns = useMemo(() => {
    return columnOrder
      .filter((k) => visibleColumns.includes(k) && k !== 'actions')
      .map((k) => ALL_INVOICE_COLUMNS.find((c) => c.key === k))
      .filter(Boolean) as InvoiceColumnConfig[];
  }, [columnOrder, visibleColumns]);

  // Direct download PDF unified with Preview & Download flow
  const handleDownloadInvoiceDirectly = async (inv: Invoice) => {
    try {
      const resolvedInvoice = await fetchFullInvoiceIfIncomplete(inv, token);
      const formula = getSavedFilenameFormula();
      const dateFormat = getSavedDateFormat();
      const computedFilename = evaluateFilenameFormula(
        formula,
        {
          invoiceNumber: resolvedInvoice.invoice_number,
          customerName: resolvedInvoice.customer_name,
          companyName: companyName,
          issueDate: resolvedInvoice.issue_date,
          dueDate: resolvedInvoice.due_date || resolvedInvoice.issue_date,
          grandTotal: resolvedInvoice.grand_total,
        },
        dateFormat
      );

      const finalName = `${computedFilename}.pdf`;

      const defaultTemplateId = previewTemplateId || availableTemplates.find((t) => t.is_default)?.id;
      const docSettings = loadModuleDocumentSettings('INVOICES');
      const dlResult = await downloadGeneratedDocumentPdf({
        token,
        filename: computedFilename,
        generatePayload: buildUnifiedInvoiceGeneratePayload(resolvedInvoice, {
          moduleApiName: 'invoices',
          templateId: defaultTemplateId,
          isGstRegistered,
          copyTitle: 'ORIGINAL FOR RECIPIENT',
        }),
        orientation: docSettings?.pdfOrientation === 'landscape' ? 'LANDSCAPE' : 'PORTRAIT',
      });
      if (dlResult.ok) {
        notifySuccess(`Downloaded: ${finalName}`);
        return;
      }
      throw new Error('Failed to generate invoice PDF');
    } catch (err: any) {
      notifyError(`Download error: ${err.message}`);
    }
  };

  // Available templates for pre-preview selection
  const [availableTemplates, setAvailableTemplates] = useState<Array<{ id: string; name: string; is_default?: boolean }>>([]);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | undefined>(undefined);

  useEffect(() => {
    fetch('/api/v1/templates?module=invoices', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) {
          setAvailableTemplates(json.data);
        }
      })
      .catch(() => {});

    if (token && companyId) {
      fetch(`/api/v1/companies/${companyId}/sequences`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          const invSeq = (json?.data || []).find(
            (s: any) => s.document_type === 'INVOICE' && s.active !== false
          );
          if (invSeq) writeCachedInvoiceSequence(companyId, invSeq);
        })
        .catch(() => {});
    }
  }, [token, companyId]);

  // Open invoice preview modal and fetch complete line items if needed
  const handleOpenPreview = async (inv: Invoice, targetTemplateId?: string) => {
    setPreviewTemplateId(targetTemplateId);
    setPreviewInvoice(inv);
    if (typeof window !== 'undefined') {
      const targetId = (inv as any).org_record_id || inv.id;
      const targetHash = `#/invoices/${targetId}/preview`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'invoices', previewId: targetId }, '', targetHash);
      }
    }
    try {
      const res = await fetch(`/api/v1/invoices/${inv.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setPreviewInvoice(json.data);
        }
      }
    } catch (err) {
      console.warn('Could not fetch complete invoice details for preview:', err);
    }
  };

  const closePreviewModal = () => {
    setPreviewInvoice(null);
    setPreviewTemplateId(undefined);
    if (typeof window !== 'undefined' && window.location.hash.includes('/preview')) {
      if (selectedInvoice) {
        const targetId = (selectedInvoice as any).org_record_id || selectedInvoice.id;
        window.history.replaceState({ tab: 'invoices', invoiceId: targetId }, '', `#/invoices/${targetId}`);
      } else {
        window.history.replaceState({ tab: 'invoices' }, '', '#/invoices');
      }
    }
  };

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_invoices') as ViewMode) || 'table';
    } catch {
      return 'table';
    }
  });


  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_invoices', mode);
    } catch {}
  };

  const loadInvoices = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/invoices?`;
      if (statusFilter !== 'ALL') url += `status=${statusFilter}&`;
      if (search.trim()) url += `search=${encodeURIComponent(search.trim())}&`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setInvoices(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load invoices:', err);
    } finally {
      setLoading(false);
    }
  };

  const hasMountedSearchRef = useRef(false);

  useEffect(() => {
    loadInvoices();
  }, [statusFilter, companyId]);

  useEffect(() => {
    if (!hasMountedSearchRef.current) {
      hasMountedSearchRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      loadInvoices();
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadInvoices();
  };

  const handleMarkAsPaid = async (inv: Invoice) => {
    try {
      const res = await fetch(`/api/v1/invoices/${inv.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: 'PAID' }),
      });
      if (res.ok) {
        notifySuccess(`Invoice ${inv.invoice_number} marked as PAID.`);
        loadInvoices();
      } else {
        const json = await res.json().catch(() => ({}));
        notifyError(json.error?.message || `Failed to mark invoice ${inv.invoice_number} as PAID.`);
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to update status.');
    }
  };

  const handleCancelInvoice = async () => {
    if (!invoiceToCancel) return;
    if (!cancellationReason.trim() || cancellationReason.trim().length < 5) {
      const msg = 'Please enter a cancellation reason of at least 5 characters.';
      setCancelError(msg);
      notifyError(msg);
      return;
    }

    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/v1/invoices/${invoiceToCancel.id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: cancellationReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to cancel invoice');
      }

      setInvoiceToCancel(null);
      setCancellationReason('');
      if (selectedInvoice?.id === invoiceToCancel.id) {
        setSelectedInvoice(data.data);
      }
      notifySuccess(`Invoice ${invoiceToCancel.invoice_number} cancelled.`);
      loadInvoices();
    } catch (err: any) {
      const msg = err.message || 'Error cancelling invoice.';
      setCancelError(msg);
      notifyError(msg);
    } finally {
      setCancelling(false);
    }
  };

  const handleCreateCreditNote = async () => {
    if (!invoiceForCreditNote) return;
    setIssuingNote(true);
    setCreditNoteError(null);
    try {
      const res = await fetch('/api/v1/credit-notes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          invoiceId: invoiceForCreditNote.id,
          noteType: creditNoteForm.noteType,
          reason: creditNoteForm.reason,
          reasonDetails: creditNoteForm.reasonDetails,
          grandTotal: creditNoteForm.amount > 0 ? creditNoteForm.amount : Number(invoiceForCreditNote.grand_total),
          notes: creditNoteForm.notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to create note');
      }

      const successMsg = `Successfully issued ${creditNoteForm.noteType} Note ${data.data.note_number} linked to ${invoiceForCreditNote.invoice_number}!`;
      notifySuccess(successMsg);
      setInvoiceForCreditNote(null);
    } catch (err: any) {
      const msg = err.message || 'Failed to create credit note.';
      setCreditNoteError(msg);
      notifyError(msg);
    } finally {
      setIssuingNote(false);
    }
  };

  // --- Sort, Filter, Reorder & Selection Logic ---
  const hasActiveColumnFilter = (colKey: string) => {
    switch (colKey) {
      case 'status':
        return columnFilters.status.length > 0;
      case 'mode':
        return columnFilters.mode.length > 0;
      case 'amount':
        return Boolean(columnFilters.amountMin || columnFilters.amountMax);
      case 'customer':
        return Boolean(columnFilters.customer.trim());
      case 'bill_no':
        return Boolean(columnFilters.billNo.trim());
      case 'date':
        return Boolean(columnFilters.dateFrom || columnFilters.dateTo);
      default:
        return false;
    }
  };

  const totalActiveColumnFiltersCount = [
    columnFilters.status.length > 0,
    columnFilters.mode.length > 0,
    Boolean(columnFilters.amountMin || columnFilters.amountMax),
    Boolean(columnFilters.customer.trim()),
    Boolean(columnFilters.billNo.trim()),
    Boolean(columnFilters.dateFrom || columnFilters.dateTo),
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setColumnFilters({
      status: [],
      mode: [],
      amountMin: '',
      amountMax: '',
      customer: '',
      billNo: '',
      dateFrom: '',
      dateTo: '',
    });
    setSearch('');
    setDateRangeFilter('THIS_YEAR');
    setSalesTab('ALL');
  };

  const filterByDateRange = (invDate: string, range: string) => {
    if (range === 'ALL') return true;
    const d = new Date(invDate);
    if (isNaN(d.getTime())) return true;
    const now = new Date();

    if (range === 'TODAY') {
      return d.toDateString() === now.toDateString();
    }
    if (range === 'THIS_MONTH') {
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }
    if (range === 'LAST_30_DAYS') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      return d >= thirtyDaysAgo && d <= now;
    }
    if (range === 'THIS_YEAR') {
      return d.getFullYear() === now.getFullYear();
    }
    return true;
  };

  const persistInvoiceColumns = (nextOrder: string[], nextVisible: string[], syncBackend = true) => {
    void saveListViewLayout({
      entityType: 'INVOICES',
      viewKey: 'invoices',
      columns: INVOICE_COLUMNS,
      columnOrder: nextOrder,
      visibleColumns: nextVisible,
      token: syncBackend ? token : null,
      aliasToCanonical: INVOICE_VIEW_KEY_TO_FIELD,
      extraLocalKeys: {
        orderKey: 'invoices_column_order',
        visibilityKey: 'invoices_column_visibility',
      },
    });
  };

  const reorderColumns = (sourceKey: string, targetKey: string) => {
    const newOrder = [...columnOrder];
    const srcIdx = newOrder.indexOf(sourceKey);
    const tgtIdx = newOrder.indexOf(targetKey);
    if (srcIdx === -1 || tgtIdx === -1) return;
    newOrder.splice(srcIdx, 1);
    newOrder.splice(tgtIdx, 0, sourceKey);
    setColumnOrder(newOrder);
    persistInvoiceColumns(newOrder, visibleColumns);
  };

  const moveColumn = (colKey: string, direction: 'up' | 'down') => {
    const idx = columnOrder.indexOf(colKey);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= columnOrder.length) return;
    const newOrder = [...columnOrder];
    const [item] = newOrder.splice(idx, 1);
    newOrder.splice(targetIdx, 0, item);
    setColumnOrder(newOrder);
    persistInvoiceColumns(newOrder, visibleColumns);
  };

  const toggleColumnVisibility = (colKey: string) => {
    const exists = visibleColumns.includes(colKey);
    const next = exists ? visibleColumns.filter((k) => k !== colKey) : [...visibleColumns, colKey];
    setVisibleColumns(next);
    persistInvoiceColumns(columnOrder, next);
  };

  const resetColumnsToDefault = () => {
    const defaultOrder = ALL_INVOICE_COLUMNS.map((c) => c.key);
    const defaultVisible = ALL_INVOICE_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key);
    setColumnOrder(defaultOrder);
    setVisibleColumns(defaultVisible);
    try {
      localStorage.removeItem('invoices_column_order');
      localStorage.removeItem('invoices_column_visibility');
      localStorage.removeItem('view_col_order_invoices');
      localStorage.removeItem('view_cols_invoices');
    } catch {}
    persistInvoiceColumns(defaultOrder, defaultVisible);
    notifySuccess('Columns reset to defaults.');
  };

  const toggleSort = (colKey: string) => {
    if (sortColumn === colKey) {
      if (sortDirection === 'asc') setSortDirection('desc');
      else if (sortDirection === 'desc') {
        setSortColumn(null);
        setSortDirection(null);
      }
    } else {
      setSortColumn(colKey);
      setSortDirection('asc');
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedInvoiceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkMarkAsPaid = async () => {
    if (selectedInvoiceIds.size === 0) return;
    const ids = Array.from(selectedInvoiceIds);
    try {
      const res = await fetch('/api/v1/invoices/bulk-status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ invoiceIds: ids, status: 'PAID' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to update invoices');
      notifySuccess(`${data.data?.updatedCount || ids.length} invoices marked as PAID.`);
      setSelectedInvoiceIds(new Set());
      loadInvoices();
    } catch (err: any) {
      notifyError(err.message || 'Bulk mark as paid failed');
    }
  };

  const handleBulkUpdateSubmit = async () => {
    if (selectedInvoiceIds.size === 0) return;
    const ids = Array.from(selectedInvoiceIds);
    const updates: any = {};
    if (bulkUpdateForm.status) updates.status = bulkUpdateForm.status;
    if (bulkUpdateForm.paymentMode) updates.paymentMode = bulkUpdateForm.paymentMode;
    if (bulkUpdateForm.dueDate) updates.dueDate = bulkUpdateForm.dueDate;
    if (bulkUpdateForm.notes) updates.notes = bulkUpdateForm.notes;

    if (Object.keys(updates).length === 0) {
      notifyError('Please select at least one field to update.');
      return;
    }

    setBulkUpdating(true);
    try {
      const res = await fetch('/api/v1/invoices/bulk-update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ invoiceIds: ids, updates }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to update invoices');
      notifySuccess(`${data.data?.updatedCount || ids.length} invoices updated successfully.`);
      setSelectedInvoiceIds(new Set());
      setShowBulkUpdateModal(false);
      setBulkUpdateForm({ status: '', paymentMode: '', dueDate: '', notes: '' });
      loadInvoices();
    } catch (err: any) {
      notifyError(err.message || 'Bulk update failed');
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedInvoiceIds.size === 0) return;
    const ids = Array.from(selectedInvoiceIds);
    try {
      const res = await fetch('/api/v1/invoices/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ invoiceIds: ids }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete invoices');
      notifySuccess(`${data.data?.deletedCount || ids.length} invoices deleted.`);
      setSelectedInvoiceIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadInvoices();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    }
  };

  const handleBulkExportCSV = () => {
    const targetInvoices =
      selectedInvoiceIds.size > 0
        ? filteredAndSortedInvoices.filter((i) => selectedInvoiceIds.has(i.id))
        : filteredAndSortedInvoices;

    if (targetInvoices.length === 0) {
      notifyError('No invoices to export.');
      return;
    }

    const headers = [
      'Invoice #',
      'Customer Name',
      'Phone',
      'Date',
      'Status',
      'Payment Mode',
      'Taxable',
      'GST',
      'Grand Total',
      'Balance Due',
    ];
    const rows = targetInvoices.map((inv) => [
      inv.invoice_number,
      `"${(inv.customer_name || '').replace(/"/g, '""')}"`,
      inv.customer_phone || '',
      inv.issue_date,
      inv.status,
      inv.payment_mode || 'UPI',
      Number(inv.subtotal || 0).toFixed(2),
      Number(inv.tax_total || 0).toFixed(2),
      Number(inv.grand_total || 0).toFixed(2),
      Number(inv.balance_due || 0).toFixed(2),
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Invoices_Export_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notifySuccess(`Exported ${targetInvoices.length} invoices to CSV.`);
  };

  const handleDeleteInvoice = async (inv: Invoice) => {
    if (!(await appConfirm({ title: 'Delete Invoice', message: `Are you sure you want to delete invoice ${inv.invoice_number}? This cannot be undone.`, confirmLabel: 'Delete Invoice' }))) return;
    try {
      const res = await fetch(`/api/v1/invoices/${inv.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete invoice');
      notifySuccess(`Invoice ${inv.invoice_number} deleted.`);
      setSelectedInvoiceIds((prev) => {
        const next = new Set(prev);
        next.delete(inv.id);
        return next;
      });
      loadInvoices();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete invoice');
    }
  };

  const handleHeaderDragStart = (e: React.DragEvent, colKey: string) => {
    e.dataTransfer.setData('text/plain', colKey);
    setDraggedHeaderKey(colKey);
  };

  const handleHeaderDragOver = (e: React.DragEvent, colKey: string) => {
    e.preventDefault();
    if (draggedHeaderKey && draggedHeaderKey !== colKey) {
      setDragOverHeaderKey(colKey);
    }
  };

  const handleHeaderDrop = (e: React.DragEvent, targetColKey: string) => {
    e.preventDefault();
    const sourceKey = e.dataTransfer.getData('text/plain') || draggedHeaderKey;
    if (sourceKey && sourceKey !== targetColKey) {
      reorderColumns(sourceKey, targetColKey);
    }
    setDraggedHeaderKey(null);
    setDragOverHeaderKey(null);
  };

  // Filtered and Sorted Invoices
  const filteredAndSortedInvoices = useMemo(() => {
    let result = invoices.filter((inv) => {
      // 0. Saved View Criteria filter
      if (activeSavedView && !evaluateRecordAgainstCriteria(inv, activeSavedView.criteria, 'INVOICES')) {
        return false;
      }

      // 1. Status Tab filter
      if (salesTab === 'PENDING') {
        if (!['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(inv.status)) return false;
      } else if (salesTab === 'PAID') {
        if (inv.status !== 'PAID') return false;
      } else if (salesTab === 'CANCELLED') {
        if (inv.status !== 'CANCELLED') return false;
      } else if (salesTab === 'DRAFT') {
        if (inv.status !== 'DRAFT') return false;
      }

      // 2. Global Search
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchNum = inv.invoice_number?.toLowerCase().includes(q);
        const matchCust = matchesCustomerQuery(inv, search);
        const matchTotal = String(inv.grand_total).includes(q);
        if (!matchNum && !matchCust && !matchTotal) return false;
      }

      // 3. Date Range Selector
      if (!filterByDateRange(inv.issue_date, dateRangeFilter)) return false;

      // 4. Column Filters
      if (columnFilters.status.length > 0 && !columnFilters.status.includes(inv.status)) {
        return false;
      }

      if (columnFilters.mode.length > 0) {
        const mode = (inv.payment_mode || 'UPI').toUpperCase();
        if (!columnFilters.mode.some((m) => mode.includes(m.toUpperCase()))) {
          return false;
        }
      }

      if (columnFilters.amountMin && Number(inv.grand_total) < parseFloat(columnFilters.amountMin)) {
        return false;
      }

      if (columnFilters.amountMax && Number(inv.grand_total) > parseFloat(columnFilters.amountMax)) {
        return false;
      }

      if (
        columnFilters.customer.trim() &&
        !matchesCustomerQuery(inv, columnFilters.customer)
      ) {
        return false;
      }

      if (
        columnFilters.billNo.trim() &&
        !inv.invoice_number?.toLowerCase().includes(columnFilters.billNo.trim().toLowerCase())
      ) {
        return false;
      }

      if (columnFilters.dateFrom && inv.issue_date < columnFilters.dateFrom) {
        return false;
      }

      if (columnFilters.dateTo && inv.issue_date > columnFilters.dateTo) {
        return false;
      }

      return true;
    });

    // Sorting
    if (sortColumn && sortDirection) {
      result = [...result].sort((a, b) => {
        let cmp = 0;
        switch (sortColumn) {
          case 'amount':
            cmp = Number(a.grand_total) - Number(b.grand_total);
            break;
          case 'bill_no':
            cmp = (a.invoice_number || '').localeCompare(b.invoice_number || '', undefined, {
              numeric: true,
            });
            break;
          case 'customer':
            cmp = (a.customer_name || '').localeCompare(b.customer_name || '');
            break;
          case 'date':
            cmp = new Date(a.issue_date || 0).getTime() - new Date(b.issue_date || 0).getTime();
            break;
          case 'status':
            cmp = (a.status || '').localeCompare(b.status || '');
            break;
          case 'mode':
            cmp = (a.payment_mode || '').localeCompare(b.payment_mode || '');
            break;
          case 'tax':
            cmp = Number(a.tax_total || 0) - Number(b.tax_total || 0);
            break;
          case 'subtotal':
            cmp = Number(a.subtotal || 0) - Number(b.subtotal || 0);
            break;
          case 'balance':
            cmp = Number(a.balance_due || 0) - Number(b.balance_due || 0);
            break;
          default:
            cmp = 0;
        }
        return sortDirection === 'desc' ? -cmp : cmp;
      });
    }

    return result;
  }, [invoices, salesTab, search, dateRangeFilter, columnFilters, sortColumn, sortDirection, activeSavedView]);

  const {
    page: invPage,
    setPage: setInvPage,
    pageSize: invPageSize,
    setPageSize: setInvPageSize,
    pageCount: invPageCount,
    total: invTotal,
    paginatedItems: paginatedInvoices,
  } = usePagination(filteredAndSortedInvoices, 'invoices');

  const toggleSelectAll = () => {
    const pageIds = paginatedInvoices.map((i) => i.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedInvoiceIds.has(id));
    setSelectedInvoiceIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Layro Pro Kanban Columns mapping
  const kanbanColumns: KanbanColumn[] = useMemo(() => {
    const draftTasks: KanbanTask[] = [];
    const issuedTasks: KanbanTask[] = [];
    const partiallyPaidTasks: KanbanTask[] = [];
    const paidTasks: KanbanTask[] = [];

    filteredAndSortedInvoices.forEach((inv) => {
      const task: KanbanTask = {
        id: inv.id,
        title: inv.invoice_number,
        note: `${inv.customer_name} • ₹${Number(inv.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        priority:
          inv.status === 'PAID'
            ? 'low'
            : inv.status === 'PARTIALLY_PAID'
            ? 'high'
            : inv.status === 'OVERDUE'
            ? 'urgent'
            : 'normal',
        category: inv.status.replace('_', ' '),
        icon: 'docs',
        due: Number(inv.balance_due) > 0 ? `Due ₹${Number(inv.balance_due).toLocaleString('en-IN')}` : 'Settled',
        dueSoon: inv.status === 'PARTIALLY_PAID' || inv.status === 'OVERDUE',
        metadata: {
          invoice: inv,
          amount: `₹${Number(inv.grand_total).toLocaleString('en-IN')}`,
          balance: `₹${Number(inv.balance_due).toLocaleString('en-IN')}`,
        },
      };

      if (inv.status === 'DRAFT') {
        draftTasks.push(task);
      } else if (inv.status === 'ISSUED' || inv.status === 'OVERDUE') {
        issuedTasks.push(task);
      } else if (inv.status === 'PARTIALLY_PAID') {
        partiallyPaidTasks.push(task);
      } else if (inv.status === 'PAID') {
        paidTasks.push(task);
      } else {
        draftTasks.push(task);
      }
    });

    return [
      {
        id: 'DRAFT',
        name: 'Draft',
        accent: 'slate',
        tasks: draftTasks,
      },
      {
        id: 'ISSUED',
        name: 'Issued / Pending',
        accent: 'blue',
        tasks: issuedTasks,
      },
      {
        id: 'PARTIALLY_PAID',
        name: 'Partially Paid',
        accent: 'amber',
        tasks: partiallyPaidTasks,
      },
      {
        id: 'PAID',
        name: 'Fully Settled',
        accent: 'emerald',
        tasks: paidTasks,
      },
    ];
  }, [filteredAndSortedInvoices]);

  const handleKanbanChange = async (newCols: KanbanColumn[]) => {
    for (const col of newCols) {
      const targetStatus = col.id as Invoice['status'];
      for (const t of col.tasks) {
        const inv = invoices.find((i) => i.id === t.id);
        if (!inv) continue;

        const currentColumnId =
          inv.status === 'DRAFT'
            ? 'DRAFT'
            : inv.status === 'PARTIALLY_PAID'
            ? 'PARTIALLY_PAID'
            : inv.status === 'PAID'
            ? 'PAID'
            : 'ISSUED';

        if (currentColumnId !== col.id) {
          setInvoices((prev) =>
            prev.map((i) => (i.id === t.id ? { ...i, status: targetStatus } : i))
          );

          try {
            const res = await fetch('/api/v1/invoices/bulk-status', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                invoiceIds: [t.id],
                status: targetStatus,
              }),
            });
            if (res.ok) {
              notifySuccess(`Updated ${inv.invoice_number} status to ${col.name}`);
              loadInvoices();
            } else {
              notifyError('Failed to update status on server');
              loadInvoices();
            }
          } catch (e) {
            notifyError('Network error moving invoice');
            loadInvoices();
          }
          return;
        }
      }
    }
  };

  // Indeterminate checkbox state sync
  useEffect(() => {
    if (masterCheckboxRef.current) {
      const isAll =
        paginatedInvoices.length > 0 &&
        paginatedInvoices.every((i) => selectedInvoiceIds.has(i.id));
      const isSome =
        !isAll && paginatedInvoices.some((i) => selectedInvoiceIds.has(i.id));
      masterCheckboxRef.current.indeterminate = isSome;
    }
  }, [selectedInvoiceIds, paginatedInvoices]);

  // Full-page POS Terminal Mode (controlled by Company Settings POS toggle)
  if (isPosMode) {
    if (!posBillingEnabled) {
      return (
        <div className="max-w-lg mx-auto my-12 bg-card border border-border rounded-2xl p-6 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-full bg-muted text-muted-foreground flex items-center justify-center mx-auto">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">POS Billing is Turned Off</h2>
            <p className="text-xs text-muted-foreground">
              Enable POS Billing Terminal in Company Settings to use counter checkout.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={closePosBilling} className="text-xs cursor-pointer">
              Back to Invoices
            </Button>
            {onOpenCompanySettings && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setIsPosMode(false);
                  onOpenCompanySettings();
                }}
                className="text-xs cursor-pointer"
              >
                Open Company Settings
              </Button>
            )}
          </div>
        </div>
      );
    }

    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading Counter Billing..." />}>
        <POSBillingView
          token={token}
          companyId={companyId}
          companyName={companyName}
          baseCurrency={baseCurrency}
          isGstRegistered={isGstRegistered}
          onBack={closePosBilling}
          onSaleCompleted={() => {
            loadInvoices();
          }}
        />
      </React.Suspense>
    );
  }

  // If in Create Mode, render the FULL PAGE CreateInvoiceView directly (no modal!)
  if (isCreating) {
    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading Invoice Editor..." />}>
        <CreateInvoiceView
          token={token}
          companyId={companyId}
          companyName={companyName}
          baseCurrency={baseCurrency}
          isGstRegistered={isGstRegistered}
          onBack={closeCreateInvoice}
          onCreated={(inv) => {
            setIsCreating(false);
            setEditingInvoice(null);
            if (inv && inv.id) {
              setSelectedInvoice(inv);
              if (typeof window !== 'undefined') {
                const targetId = (inv as any).org_record_id || inv.id;
                window.history.replaceState({ tab: 'invoices', invoiceId: targetId }, '', `#/invoices/${targetId}`);
              }
            } else if (typeof window !== 'undefined') {
              window.history.replaceState({ tab: 'invoices' }, '', '#/invoices');
            }
            loadInvoices();
          }}
        />
      </React.Suspense>
    );
  }

  // Full-page Edit Invoice Mode
  if (editingInvoice) {
    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading Invoice Editor..." />}>
        <CreateInvoiceView
          key={editingInvoice.id}
          token={token}
          companyId={companyId}
          companyName={companyName}
          baseCurrency={baseCurrency}
          isGstRegistered={isGstRegistered}
          initialInvoice={editingInvoice}
          onBack={closeInvoiceEdit}
          onBackToList={closeInvoiceDetail}
          onUpdated={(updatedInv) => {
            const finalInv = updatedInv ? { ...editingInvoice, ...updatedInv } : editingInvoice;
            setEditingInvoice(null);
            setSelectedInvoice(finalInv);
            loadInvoices();
            if (typeof window !== 'undefined') {
              const targetId = (finalInv as any).org_record_id || finalInv.id;
              window.history.replaceState({ tab: 'invoices', invoiceId: targetId }, '', `#/invoices/${targetId}`);
            }
          }}
        />
      </React.Suspense>
    );
  }

  // If an invoice is selected, render the dedicated FULL PAGE InvoiceDetailView (no modal!)
  if (selectedInvoice) {
    return (
      <React.Suspense fallback={<ChunkLoadFallback label="Loading Invoice Details..." />}>
        <InvoiceDetailView
          token={token}
          companyId={companyId}
          invoice={selectedInvoice as any}
          activeCompany={{ displayName: companyName, baseCurrency }}
          isGstRegistered={isGstRegistered}
          onBack={closeInvoiceDetail}
          onRefreshInvoice={loadInvoices}
          onEdit={(inv) => openInvoiceEdit(inv as any)}
          onRecordPayment={(inv) => {
            handleMarkAsPaid(inv as any);
          }}
          onIssueCreditNote={(inv) => {
            setInvoiceForCreditNote(inv as any);
            setCreditNoteForm({
              noteType: 'CREDIT',
              reason: 'SALES_RETURN',
              reasonDetails: '',
              amount: Number(inv.grand_total),
              notes: '',
            });
            closeInvoiceDetail();
          }}
          onCancelInvoice={(inv) => {
            setInvoiceToCancel(inv as any);
            setCancellationReason('');
            setCancelError(null);
            closeInvoiceDetail();
          }}
        />
      </React.Suspense>
    );
  }

  // Metrics
  const totalBilled = invoices.reduce((sum, i) => sum + Number(i.grand_total || 0), 0);
  const totalReceived = invoices.reduce((sum, i) => sum + Number(i.amount_paid || 0), 0);
  const totalOutstanding = invoices.reduce((sum, i) => sum + Number(i.balance_due || 0), 0);

  const renderColumnFilterPopover = (col: InvoiceColumnConfig) => {
    if (activeFilterPopover !== col.key) return null;

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute left-0 top-full mt-1.5 w-64 bg-card border border-border rounded-xl shadow-xl z-50 p-3 text-xs space-y-3 animate-in fade-in zoom-in-95 font-normal text-foreground text-left"
      >
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <span className="font-bold text-xs flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-blue-600" />
            <span>Filter {col.label}</span>
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveFilterPopover(null);
            }}
            className="p-1 hover:bg-accent rounded text-muted-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Status Filter */}
        {col.key === 'status' && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-muted-foreground mb-1">Select Statuses</div>
            {(['PAID', 'ISSUED', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED', 'DRAFT'] as const).map((st) => {
              const isChecked = columnFilters.status.includes(st);
              return (
                <label key={st} className="flex items-center gap-2 cursor-pointer hover:bg-accent/50 p-1 rounded">
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={(checked) => {
                      const updated = checked
                        ? [...columnFilters.status, st]
                        : columnFilters.status.filter((s) => s !== st);
                      setColumnFilters({ ...columnFilters, status: updated });
                    }}
                  />
                  <span className="text-xs capitalize font-medium">{st.toLowerCase().replace('_', ' ')}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* Mode Filter */}
        {col.key === 'mode' && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-muted-foreground mb-1">Select Payment Modes</div>
            {['UPI', 'CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE'].map((m) => {
              const isChecked = columnFilters.mode.includes(m);
              return (
                <label key={m} className="flex items-center gap-2 cursor-pointer hover:bg-accent/50 p-1 rounded">
                  <Checkbox
                    checked={isChecked}
                    onCheckedChange={(checked) => {
                      const updated = checked
                        ? [...columnFilters.mode, m]
                        : columnFilters.mode.filter((x) => x !== m);
                      setColumnFilters({ ...columnFilters, mode: updated });
                    }}
                  />
                  <span className="text-xs font-mono font-medium">{m}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* Amount Filter */}
        {col.key === 'amount' && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-muted-foreground">Amount Range (₹)</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground">Min</label>
                <input
                  type="number"
                  placeholder="0"
                  value={columnFilters.amountMin}
                  onChange={(e) => {
                    setColumnFilters({ ...columnFilters, amountMin: e.target.value });
                  }}
                  className="w-full h-7 px-2 border border-input rounded text-xs bg-background"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Max</label>
                <input
                  type="number"
                  placeholder="Any"
                  value={columnFilters.amountMax}
                  onChange={(e) => {
                    setColumnFilters({ ...columnFilters, amountMax: e.target.value });
                  }}
                  className="w-full h-7 px-2 border border-input rounded text-xs bg-background"
                />
              </div>
            </div>
          </div>
        )}

        {/* Bill # Filter */}
        {col.key === 'bill_no' && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-muted-foreground">Search Bill Number</div>
            <input
              type="text"
              placeholder="e.g. INV-2026..."
              value={columnFilters.billNo}
              onChange={(e) =>
                setColumnFilters({
                  ...columnFilters,
                  billNo: e.target.value,
                })
              }
              className="w-full h-8 px-2 border border-input rounded text-xs bg-background font-mono"
            />
          </div>
        )}

        {/* Customer Filter */}
        {col.key === 'customer' && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-muted-foreground">Customer Name / Phone</div>
            <input
              type="text"
              placeholder="e.g. Customer name..."
              value={columnFilters.customer}
              onChange={(e) =>
                setColumnFilters({
                  ...columnFilters,
                  customer: e.target.value,
                })
              }
              className="w-full h-8 px-2 border border-input rounded text-xs bg-background"
            />
          </div>
        )}

        {/* Date Filter */}
        {col.key === 'date' && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-muted-foreground">Date Range</div>
            <div className="space-y-1.5">
              <div>
                <label className="text-[10px] text-muted-foreground">From</label>
                <DatePicker
                  value={columnFilters.dateFrom}
                  onChange={(val) =>
                    setColumnFilters({
                      ...columnFilters,
                      dateFrom: val,
                    })
                  }
                  size="sm"
                  placeholder="From date"
                />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">To</label>
                <DatePicker
                  value={columnFilters.dateTo}
                  onChange={(val) =>
                    setColumnFilters({
                      ...columnFilters,
                      dateTo: val,
                    })
                  }
                  size="sm"
                  placeholder="To date"
                />
              </div>
            </div>
          </div>
        )}

        {/* Actions footer */}
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (col.key === 'status') setColumnFilters({ ...columnFilters, status: [] });
              else if (col.key === 'mode') setColumnFilters({ ...columnFilters, mode: [] });
              else if (col.key === 'amount') setColumnFilters({ ...columnFilters, amountMin: '', amountMax: '' });
              else if (col.key === 'customer') setColumnFilters({ ...columnFilters, customer: '' });
              else if (col.key === 'bill_no') setColumnFilters({ ...columnFilters, billNo: '' });
              else if (col.key === 'date') setColumnFilters({ ...columnFilters, dateFrom: '', dateTo: '' });
            }}
            className="text-[11px] text-rose-600 hover:underline cursor-pointer"
          >
            Clear Filter
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveFilterPopover(null);
            }}
            className="btn-save px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    );
  };

  const renderTableCell = (inv: Invoice, colKey: string) => {
    switch (colKey) {
      case 'amount':
        return (
          <td key={colKey} className="py-3 px-4 font-mono font-bold text-foreground text-xs whitespace-nowrap">
            ₹ {Number(inv.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        );

      case 'status':
        return (
          <td key={colKey} className="py-3 px-4 whitespace-nowrap">
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                inv.status === 'PAID'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : inv.status === 'CANCELLED'
                  ? 'bg-muted text-muted-foreground dark:bg-muted dark:text-muted-foreground'
                  : inv.status === 'PARTIALLY_PAID'
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
              }`}
            >
              {inv.status.toLowerCase()}
            </span>
          </td>
        );

      case 'mode':
        return (
          <td key={colKey} className="py-3 px-4 whitespace-nowrap">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 font-mono">
              {inv.payment_mode || 'UPI'}
            </span>
          </td>
        );

      case 'bill_no':
        return (
          <td key={colKey} className="py-3 px-4 font-mono font-semibold text-xs text-foreground whitespace-nowrap">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openInvoiceDetail(inv);
              }}
              className="hover:text-blue-600 hover:underline font-bold text-left cursor-pointer"
            >
              {inv.invoice_number}
            </button>
          </td>
        );

      case 'customer': {
        const isHovered = hoveredCustomerInvoiceId === inv.id;
        const customerInitials = (inv.customer_name || 'SO')
          .split(' ')
          .map((w) => w[0])
          .slice(0, 2)
          .join('')
          .toUpperCase();
        const customerTargetId =
          inv.customer_org_record_id || inv.customer_public_id || inv.customer_id;
        const customerHref = customerTargetId
          ? `#/customers/${encodeURIComponent(String(customerTargetId))}`
          : null;

        return (
          <td
            key={colKey}
            className="py-3 px-4 relative min-w-[160px]"
            onMouseEnter={() => setHoveredCustomerInvoiceId(inv.id)}
            onMouseLeave={() => setHoveredCustomerInvoiceId(null)}
          >
            <div>
              {customerHref ? (
                <a
                  href={customerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title="Open customer details in new tab"
                  className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary hover:underline transition-colors group/custlink"
                >
                  <span>{inv.customer_name}</span>
                  <ExternalLink className="h-3 w-3 opacity-0 group-hover/custlink:opacity-80 transition-opacity shrink-0" />
                </a>
              ) : (
                <div
                  className="font-semibold text-foreground cursor-pointer hover:underline"
                  onClick={(e) => {
                    e.stopPropagation();
                    openInvoiceDetail(inv);
                  }}
                >
                  {inv.customer_name}
                </div>
              )}
              <div className="text-[10px] text-muted-foreground font-mono">
                {inv.customer_phone || '+918973645044'}
              </div>
            </div>

            {isHovered && (
              <div className="absolute left-4 top-full mt-1 bg-card border border-border rounded-xl shadow-xl z-40 p-3 w-56 flex items-center gap-3 animate-in fade-in zoom-in-95">
                <div className="h-10 w-10 rounded-full bg-pink-100 text-pink-700 dark:bg-pink-950/70 dark:text-pink-300 flex items-center justify-center font-bold text-xs shrink-0">
                  {customerInitials}
                </div>
                <div className="min-w-0 flex-1">
                  {customerHref ? (
                    <a
                      href={customerHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="Open customer details in new tab"
                      className="inline-flex items-center gap-1 font-bold text-xs text-foreground hover:text-primary hover:underline truncate max-w-full"
                    >
                      <span className="truncate">{inv.customer_name}</span>
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                    </a>
                  ) : (
                    <div className="font-bold text-xs text-foreground truncate">
                      {inv.customer_name}
                    </div>
                  )}
                  <div className="text-[11px] text-muted-foreground font-mono flex items-center gap-1.5 mt-0.5">
                    <span>{inv.customer_phone || '8973645044'}</span>
                    <a
                      href={`https://wa.me/${String(inv.customer_phone || '8973645044').replace(/[^0-9]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-600 hover:text-emerald-700"
                      title="Open WhatsApp"
                    >
                      <MessageCircle className="h-3.5 w-3.5 fill-emerald-600 text-white" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </td>
        );
      }

      case 'date': {
        const dateObj = new Date(inv.issue_date || Date.now());
        const dateFormatted = formatAppDate(inv.issue_date || Date.now());
        const dayFormatted = dateObj.toLocaleDateString('en-IN', { weekday: 'short' });
        return (
          <td key={colKey} className="py-3 px-4 whitespace-nowrap">
            <div className="text-xs text-foreground font-medium">
              {dateFormatted}
            </div>
            <div className="text-[10px] text-muted-foreground">
              {dayFormatted}
            </div>
          </td>
        );
      }

      case 'subtotal':
        return (
          <td key={colKey} className="py-3 px-4 text-xs font-mono text-right text-foreground whitespace-nowrap">
            ₹ {Number(inv.subtotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        );

      case 'due_date':
        return (
          <td key={colKey} className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
            {inv.due_date ? formatAppDate(inv.due_date) : '—'}
          </td>
        );

      case 'amount_paid':
        return (
          <td key={colKey} className="py-3 px-4 text-xs font-mono text-right text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
            ₹ {Number(inv.amount_paid || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        );

      case 'sales_person':
        return (
          <td key={colKey} className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
            {(inv as any).sales_person_name || (inv as any).sales_person || '—'}
          </td>
        );

      case 'tax':
        return (
          <td key={colKey} className="py-3 px-4 text-xs font-mono text-right text-foreground whitespace-nowrap">
            ₹ {Number(inv.tax_total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        );

      case 'balance':
        return (
          <td key={colKey} className="py-3 px-4 font-mono font-bold text-xs text-right text-amber-600 dark:text-amber-400 whitespace-nowrap">
            ₹ {Number(inv.balance_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        );

      case 'place_of_supply':
        return (
          <td key={colKey} className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
            {inv.place_of_supply || '—'}
          </td>
        );

      default:
        return (
          <td key={colKey} className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
            {String((inv as any)[colKey] ?? '—')}
          </td>
        );
    }
  };

  return (
    <div className="space-y-6">

      {/* Header & Main Actions (Screenshot 2: Sales ▶ | Document Settings | POS Billing | + Create Invoice) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="p-2 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-lg">
            <Receipt className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Sales &amp; Invoices
          </h1>

          {/* Module Views Dropdown */}
          <ModuleViewsDropdown
            entityType="INVOICES"
            token={token}
            roles={roles}
            permissions={permissions}
            records={invoices}
            activeViewId={activeSavedView?.id || null}
            onViewChange={setActiveSavedView}
          />
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsDocumentSettingsOpen(true)}
            className="gap-1.5 text-xs font-semibold bg-card border-border text-foreground hover:bg-accent shadow-2xs"
          >
            <Settings className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Document Settings</span>
          </Button>

          {posBillingEnabled && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-xs font-semibold bg-purple-700 hover:bg-purple-800 text-white border-transparent shadow-xs cursor-pointer"
              onClick={openPosBilling}
            >
              <Store className="h-3.5 w-3.5" />
              <span>POS Billing</span>
            </Button>
          )}

          <Button
            size="sm"
            onClick={openCreateInvoice}
            className="btn-save gap-1.5 text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Create Invoice</span>
          </Button>
        </div>
      </div>

      {/* Status Filter Tabs (All | Pending | Paid | Cancelled | Drafts) */}
      <div className="border-b border-border/80 pb-1">
        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'ALL', label: 'All', count: invoices.length },
            {
              id: 'PENDING',
              label: 'Pending',
              count: invoices.filter((i) => ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(i.status)).length,
            },
            {
              id: 'PAID',
              label: 'Paid',
              count: invoices.filter((i) => i.status === 'PAID').length,
            },
            {
              id: 'CANCELLED',
              label: 'Cancelled',
              count: invoices.filter((i) => i.status === 'CANCELLED').length,
            },
            {
              id: 'DRAFT',
              label: 'Drafts',
              count: invoices.filter((i) => i.status === 'DRAFT').length,
            },
          ].map((tab) => {
            const isActive = salesTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setSalesTab(tab.id as any)}
                className={`pb-2.5 px-3 text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isActive
                        ? 'pill-active-subtle'
                        : 'bg-muted text-muted-foreground dark:bg-muted dark:text-muted-foreground'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search Bar & Controls (Screenshot 2: Search | This Year | Actions | Sliders) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by transaction, customers, invoice etc.."
            className="pl-8 h-9 text-xs w-full bg-muted/50"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Date range selector */}
          <select
            value={dateRangeFilter}
            onChange={(e) => setDateRangeFilter(e.target.value as any)}
            className="h-9 px-3 rounded-lg border border-border bg-card text-xs font-semibold text-foreground cursor-pointer shadow-2xs"
          >
            <option value="THIS_YEAR">This Year</option>
            <option value="THIS_MONTH">This Month</option>
            <option value="LAST_30_DAYS">Last 30 Days</option>
            <option value="ALL">All Time</option>
          </select>

          {/* Actions dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenBulkActions((prev) => !prev)}
              className="h-9 px-3 rounded-lg border border-border bg-card text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer hover:bg-accent shadow-2xs"
            >
              <span>Actions</span>
              {selectedInvoiceIds.size > 0 && (
                <span className="bg-primary text-primary-foreground rounded-full text-[10px] px-1.5 py-0.2 font-mono">
                  {selectedInvoiceIds.size}
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            {openBulkActions && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setOpenBulkActions(false)} />
                <div className="absolute right-0 mt-1 w-56 bg-card border border-border rounded-xl shadow-xl z-30 p-1 text-xs space-y-0.5 animate-in fade-in">
                  {selectedInvoiceIds.size > 0 ? (
                    <>
                      <div className="px-2.5 py-1.5 font-bold text-[11px] text-muted-foreground border-b border-border/60">
                        {selectedInvoiceIds.size} Invoices Selected
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleBulkMarkAsPaid();
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer text-emerald-600 font-medium"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Mark as Paid</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowBulkUpdateModal(true);
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer text-blue-600 font-medium"
                      >
                        <Edit className="h-3.5 w-3.5" />
                        <span>Bulk Update Fields</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowBulkDeleteConfirm(true);
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer text-rose-600 font-medium"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Bulk Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleBulkExportCSV();
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Export Selected (CSV)</span>
                      </button>
                      <div className="border-t border-border/60 my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInvoiceIds(new Set());
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer text-muted-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Deselect All</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          toggleSelectAll();
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5 text-blue-600" />
                        <span>Select Page ({paginatedInvoices.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleBulkExportCSV();
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Export All to CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsColumnConfigOpen(true);
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Configure Fields Order</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsDocumentSettingsOpen(true);
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Download File Name Formula</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          loadInvoices();
                          setOpenBulkActions(false);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-accent rounded-md flex items-center gap-2 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Refresh Invoices</span>
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Field Order & Visibility Configuration Button (Screenshot 2: sliders button) */}
          <button
            type="button"
            onClick={() => setIsColumnConfigOpen(true)}
            className="h-9 w-9 rounded-lg border border-border bg-card flex items-center justify-center text-muted-foreground hover:text-blue-600 dark:text-muted-foreground dark:hover:text-foreground cursor-pointer shadow-2xs hover:bg-accent transition-colors"
            title="Configure Field Order & Columns"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* View Mode Bar: Table (customizable columns) | Kanban | Icon */}
      <ViewModeBar
        viewKey="invoices"
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        columns={INVOICE_COLUMNS}
        visibleColumns={visibleColumns}
        columnOrder={columnOrder}
        onVisibleColumnsChange={setVisibleColumns}
        onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
        entityType="INVOICES"
        token={token}
        aliasToCanonical={INVOICE_VIEW_KEY_TO_FIELD}
        extraLocalKeys={{
          orderKey: 'invoices_column_order',
          visibilityKey: 'invoices_column_visibility',
        }}
        totalCount={invoices.length}
      />

      {/* Active Column Filters Chip Bar */}
      {totalActiveColumnFiltersCount > 0 && (
        <div className="flex items-center gap-2 flex-wrap py-2 px-3 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl text-xs">
          <span className="font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            <span>Active Filters:</span>
          </span>
          {columnFilters.status.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-medium shadow-2xs">
              <strong>Status:</strong> {columnFilters.status.map((s) => s.toLowerCase()).join(', ')}
              <button
                type="button"
                onClick={() => setColumnFilters({ ...columnFilters, status: [] })}
                className="hover:text-rose-600 cursor-pointer ml-0.5"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {columnFilters.mode.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-medium shadow-2xs">
              <strong>Mode:</strong> {columnFilters.mode.join(', ')}
              <button
                type="button"
                onClick={() => setColumnFilters({ ...columnFilters, mode: [] })}
                className="hover:text-rose-600 cursor-pointer ml-0.5"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {Boolean(columnFilters.amountMin || columnFilters.amountMax) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-medium shadow-2xs">
              <strong>Amount:</strong> {columnFilters.amountMin ? `≥ ₹${columnFilters.amountMin}` : ''} {columnFilters.amountMax ? `≤ ₹${columnFilters.amountMax}` : ''}
              <button
                type="button"
                onClick={() => setColumnFilters({ ...columnFilters, amountMin: '', amountMax: '' })}
                className="hover:text-rose-600 cursor-pointer ml-0.5"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {Boolean(columnFilters.billNo.trim()) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-medium shadow-2xs">
              <strong>Bill #:</strong> {columnFilters.billNo}
              <button
                type="button"
                onClick={() => setColumnFilters({ ...columnFilters, billNo: '' })}
                className="hover:text-rose-600 cursor-pointer ml-0.5"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {Boolean(columnFilters.customer.trim()) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-medium shadow-2xs">
              <strong>Customer:</strong> {columnFilters.customer}
              <button
                type="button"
                onClick={() => setColumnFilters({ ...columnFilters, customer: '' })}
                className="hover:text-rose-600 cursor-pointer ml-0.5"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {Boolean(columnFilters.dateFrom || columnFilters.dateTo) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-card border border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 text-[11px] font-medium shadow-2xs">
              <strong>Date:</strong> {columnFilters.dateFrom ? `From ${columnFilters.dateFrom}` : ''} {columnFilters.dateTo ? `To ${columnFilters.dateTo}` : ''}
              <button
                type="button"
                onClick={() => setColumnFilters({ ...columnFilters, dateFrom: '', dateTo: '' })}
                className="hover:text-rose-600 cursor-pointer ml-0.5"
                title="Remove filter"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer ml-auto"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* 1. TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  {/* Select All Checkbox */}
                  <th className="py-3 px-3 w-10 text-center">
                    <div className="flex items-center justify-center">
                      <Checkbox
                        checked={
                          paginatedInvoices.length > 0 &&
                          paginatedInvoices.every((i) => selectedInvoiceIds.has(i.id))
                            ? true
                            : paginatedInvoices.some((i) => selectedInvoiceIds.has(i.id))
                            ? 'indeterminate'
                            : false
                        }
                        onCheckedChange={toggleSelectAll}
                        title={
                          paginatedInvoices.length > 0 &&
                          paginatedInvoices.every((i) => selectedInvoiceIds.has(i.id))
                            ? 'Deselect page'
                            : 'Select page'
                        }
                        aria-label="Select all invoices on page"
                      />
                    </div>
                  </th>

                  {/* Dynamic Draggable & Sortable Headers */}
                  {orderedVisibleColumns.map((col) => {
                    const isSorted = sortColumn === col.key;
                    const hasFilter = hasActiveColumnFilter(col.key);

                    return (
                      <th
                        key={col.key}
                        draggable
                        onDragStart={(e) => handleHeaderDragStart(e, col.key)}
                        onDragOver={(e) => handleHeaderDragOver(e, col.key)}
                        onDrop={(e) => handleHeaderDrop(e, col.key)}
                        className={`py-3 px-4 select-none relative group transition-colors ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        <div
                          className={`inline-flex items-center gap-1.5 cursor-grab active:cursor-grabbing ${
                            col.align === 'right' ? 'justify-end' : 'justify-start'
                          }`}
                          title="Drag and drop to reorder column"
                        >
                          <GripVertical className="h-3.5 w-3.5 text-muted-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          <div className="flex flex-col">
                            <span className="font-semibold text-foreground text-xs whitespace-nowrap">
                              {col.label}
                            </span>
                            {col.key === 'date' && (
                              <span className="text-[9px] text-muted-foreground font-normal leading-tight">
                                Created time
                              </span>
                            )}
                          </div>

                          {/* Sort indicator & trigger */}
                          {col.sortable && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSort(col.key);
                              }}
                              className={`p-0.5 rounded hover:bg-accent cursor-pointer transition-colors ${
                                isSorted ? 'text-blue-600' : 'text-muted-foreground hover:text-muted-foreground'
                              }`}
                              title={`Sort by ${col.label}`}
                            >
                              {isSorted ? (
                                sortDirection === 'asc' ? (
                                  <ArrowUp className="h-3.5 w-3.5 text-blue-600 stroke-[2.5]" />
                                ) : (
                                  <ArrowDown className="h-3.5 w-3.5 text-blue-600 stroke-[2.5]" />
                                )
                              ) : (
                                <ArrowUpDown className="h-3 w-3" />
                              )}
                            </button>
                          )}

                          {/* Filter Popover trigger */}
                          {col.filterable && (
                            <div className="relative">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveFilterPopover(activeFilterPopover === col.key ? null : col.key);
                                }}
                                className={`p-0.5 rounded hover:bg-accent cursor-pointer transition-colors ${
                                  hasFilter
                                    ? 'text-blue-600 bg-blue-100 dark:bg-blue-950/60'
                                    : 'text-muted-foreground hover:text-muted-foreground'
                                }`}
                                title={`Filter ${col.label}`}
                              >
                                <Filter
                                  className={`h-3 w-3 ${hasFilter ? 'fill-blue-600 text-blue-600' : ''}`}
                                />
                              </button>
                              {renderColumnFilterPopover(col)}
                            </div>
                          )}
                        </div>
                      </th>
                    );
                  })}

                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedInvoices.map((inv) => {
                  const isSelected = selectedInvoiceIds.has(inv.id);

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => openInvoiceDetail(inv)}
                      className={`transition-colors group cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50/60 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-950/30'
                          : 'hover:bg-muted/30'
                      }`}
                    >
                      {/* Row Checkbox */}
                      <td className="py-3 px-3 text-center w-10" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center">
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectRow(inv.id)}
                            aria-label={`Select invoice ${inv.invoice_number}`}
                          />
                        </div>
                      </td>

                      {/* Dynamic Columns in User-Configured Order */}
                      {orderedVisibleColumns.map((col) => renderTableCell(inv, col.key))}

                      {/* Row Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View Button & Template Selection Dropdown */}
                          <div className="inline-flex items-center">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenPreview(inv);
                              }}
                              className={`h-7 px-2.5 text-[11px] font-semibold gap-1 text-foreground cursor-pointer ${
                                availableTemplates.length > 0 ? 'rounded-r-none border-r-0' : ''
                              }`}
                              title="PDF Preview with default template"
                            >
                              <Eye className="h-3 w-3 text-muted-foreground" />
                              <span>View</span>
                            </Button>
                            {availableTemplates.length > 0 && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 w-5 p-0 text-muted-foreground hover:text-foreground cursor-pointer rounded-l-none"
                                    title="Choose template to preview & download"
                                  >
                                    <ChevronDown className="h-3 w-3" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                  <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground uppercase">
                                    Choose Template
                                  </DropdownMenuLabel>
                                  {availableTemplates.map((tmpl) => (
                                    <DropdownMenuItem
                                      key={tmpl.id}
                                      onClick={() => handleOpenPreview(inv, tmpl.id)}
                                      className="text-xs cursor-pointer flex items-center justify-between"
                                    >
                                      <div className="flex items-center gap-1.5 truncate">
                                        <Sparkles className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                        <span className="truncate">{tmpl.name}</span>
                                      </div>
                                      {tmpl.is_default && (
                                        <span className="text-[10px] text-muted-foreground font-semibold ml-2">Default</span>
                                      )}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>

                          {/* Send Button */}
                          <button
                            type="button"
                            onClick={() => {
                              const cleanPhone = String(inv.customer_phone || '8973645044').replace(/[^0-9]/g, '');
                              window.open(`https://wa.me/${cleanPhone}`, '_blank');
                            }}
                            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-muted hover:bg-accent dark:bg-muted dark:hover:bg-muted/80 text-foreground inline-flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                          >
                            <Send className="h-3 w-3 text-muted-foreground" />
                            <span>Send</span>
                          </button>

                          {/* More Options (...) */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground cursor-pointer focus:outline-none focus:ring-1 focus:ring-ring"
                                title="More options"
                                aria-label="More options"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 z-50">
                              <DropdownMenuItem
                                onClick={() => handleOpenPreview(inv)}
                                className="text-xs cursor-pointer flex items-center gap-2"
                              >
                                <Eye className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                <span>PDF Preview</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => handleDownloadInvoiceDirectly(inv)}
                                className="text-xs cursor-pointer flex items-center gap-2"
                              >
                                <Download className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span>Download PDF</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => openInvoiceDetail(inv)}
                                className="text-xs cursor-pointer flex items-center gap-2 font-medium"
                              >
                                <FileText className="h-3.5 w-3.5 text-foreground shrink-0" />
                                <span>Record Full View</span>
                              </DropdownMenuItem>

                              <DropdownMenuItem
                                onClick={() => openInvoiceEdit(inv)}
                                className="text-xs cursor-pointer flex items-center gap-2 font-medium"
                              >
                                <Edit className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                <span>Edit Invoice</span>
                              </DropdownMenuItem>

                              {inv.status !== 'PAID' && (
                                <DropdownMenuItem
                                  onClick={() => handleMarkAsPaid(inv)}
                                  className="text-xs cursor-pointer flex items-center gap-2 text-emerald-600 focus:text-emerald-600"
                                >
                                  <Check className="h-3.5 w-3.5 shrink-0" />
                                  <span>Mark as Paid</span>
                                </DropdownMenuItem>
                              )}

                              <DropdownMenuSeparator />

                              {inv.status !== 'CANCELLED' && (
                                <DropdownMenuItem
                                  onClick={() => setInvoiceToCancel(inv)}
                                  className="text-xs cursor-pointer flex items-center gap-2 text-rose-600 focus:text-rose-600"
                                >
                                  <X className="h-3.5 w-3.5 shrink-0" />
                                  <span>Cancel Invoice</span>
                                </DropdownMenuItem>
                              )}

                              <DropdownMenuItem
                                onClick={() => handleDeleteInvoice(inv)}
                                className="text-xs cursor-pointer flex items-center gap-2 text-rose-600 focus:text-rose-600"
                                danger
                              >
                                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                <span>Delete Invoice</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredAndSortedInvoices.length === 0 && !loading && (
                  <tr>
                    <td colSpan={orderedVisibleColumns.length + 2} className="py-12 text-center text-muted-foreground">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Receipt className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                        <p className="text-xs font-semibold text-foreground">No invoices found</p>
                        <p className="text-[11px] text-muted-foreground">
                          No records match your active search or filter criteria.
                        </p>
                        <div className="flex items-center justify-center gap-2 pt-1">
                          {Object.keys(columnFilters).length > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={clearAllFilters}
                              className="h-7 text-xs"
                            >
                              Clear Filters
                            </Button>
                          )}
                          <Button
                            size="sm"
                            onClick={openCreateInvoice}
                            className="btn-save h-7 text-xs font-semibold"
                          >
                            <Plus className="h-3.5 w-3.5 mr-1" /> New Invoice
                          </Button>
                        </div>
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
              Drag cards between columns to update status • Click card to inspect
            </span>
            <span className="font-mono text-[11px] font-semibold">{filteredAndSortedInvoices.length} Invoices</span>
          </div>
          <KanbanBoard
            columns={kanbanColumns}
            onChange={handleKanbanChange}
            addTaskLabel="New Invoice"
            label="Invoices Pipeline"
            onAddTask={openCreateInvoice}
            onTaskClick={(task) => {
              const inv = invoices.find((i) => i.id === task.id);
              if (inv) openInvoiceDetail(inv);
            }}
          />
        </div>
      )}

      {/* 3. ICON / CARD GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedInvoices.map((inv) => (
            <div
              key={inv.id}
              onClick={() => openInvoiceDetail(inv)}
              className="p-4 bg-card rounded-xl border border-border shadow-2xs hover:shadow-md transition-all space-y-3 cursor-pointer"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
                    <Receipt className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="font-mono text-xs font-bold text-blue-600">
                      {inv.invoice_number}
                    </span>
                    {(inv.customer_org_record_id || inv.customer_public_id || inv.customer_id) ? (
                      <a
                        href={`#/customers/${encodeURIComponent(String(inv.customer_org_record_id || inv.customer_public_id || inv.customer_id))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Open customer details in new tab"
                        className="flex items-center gap-1 font-bold text-sm text-foreground hover:text-primary hover:underline truncate max-w-[180px]"
                      >
                        <span className="truncate">{inv.customer_name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                      </a>
                    ) : (
                      <h4 className="font-bold text-sm text-foreground truncate max-w-[180px]">
                        {inv.customer_name}
                      </h4>
                    )}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    inv.status === 'PAID'
                      ? 'bg-emerald-500/10 text-emerald-600'
                      : inv.status === 'PARTIALLY_PAID'
                      ? 'bg-amber-500/10 text-amber-600'
                      : 'bg-blue-500/10 text-blue-600'
                  }`}
                >
                  {inv.status}
                </span>
              </div>

              <div className="bg-muted/40 p-2.5 rounded-lg space-y-1 text-xs font-mono">
                <div className="flex justify-between text-muted-foreground">
                  <span>Grand Total:</span>
                  <span className="font-bold text-foreground">₹{Number(inv.grand_total).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Balance Due:</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">₹{Number(inv.balance_due).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                <span>Issued: {formatAppDate(inv.issue_date)}</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenPreview(inv);
                    }}
                    className="h-7 px-2 text-xs gap-1 cursor-pointer"
                    title="PDF Preview"
                  >
                    <Eye className="h-3 w-3 text-muted-foreground" />
                    <span>View</span>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation();
                      openInvoiceDetail(inv);
                    }}
                    className="h-7 text-xs cursor-pointer"
                    title="Record Detail View"
                  >
                    Details <ChevronRight className="h-3 w-3 ml-1" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {filteredAndSortedInvoices.length === 0 && !loading && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              No invoices found.
            </div>
          )}
        </div>
      )}

      {viewMode !== 'kanban' && (
        <ListPaginationBar
          page={invPage}
          pageCount={invPageCount}
          total={invTotal}
          pageSize={invPageSize}
          onPageChange={setInvPage}
          onPageSizeChange={setInvPageSize}
          entityLabel="invoices"
        />
      )}



      {/* Controlled Cancellation Modal */}
      {invoiceToCancel && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-rose-600">
                <AlertCircle className="h-5 w-5" />
                <h3 className="font-bold text-base text-foreground">Cancel Sales Invoice</h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceToCancel(null)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              Cancelling invoice <strong className="font-mono text-foreground">{invoiceToCancel.invoice_number}</strong> for{' '}
              <strong className="text-foreground">{invoiceToCancel.customer_name}</strong>.
              In accordance with Phase 7 financial controls, an authoritative audit record will be logged.
            </p>

            {cancelError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded text-rose-700 text-xs">
                {cancelError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Mandatory Cancellation Reason (min 5 characters) *
              </label>
              <textarea
                value={cancellationReason}
                onChange={(e) => setCancellationReason(e.target.value)}
                placeholder="e.g. Customer cancelled order prior to dispatch / duplicate bill entry"
                rows={3}
                className="w-full text-xs rounded-md border border-input bg-background p-2.5 focus:ring-1 focus:ring-ring"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <Button
                size="sm"
                onClick={handleCancelInvoice}
                disabled={cancelling || cancellationReason.trim().length < 5}
                className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setInvoiceToCancel(null)}
                className="h-8 text-xs"
              >
                Keep Invoice
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Credit / Debit Note Issuance Modal */}
      {invoiceForCreditNote && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-purple-600">
                <Receipt className="h-5 w-5" />
                <h3 className="font-bold text-base text-foreground">Issue Note Linked to Invoice</h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceForCreditNote(null)}
                className="p-1 hover:bg-muted rounded text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              Issuing adjustment for <strong className="font-mono text-foreground">{invoiceForCreditNote.invoice_number}</strong> ({invoiceForCreditNote.customer_name}).
            </p>

            {creditNoteError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{creditNoteError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-foreground">Note Type</label>
                  <select
                    value={creditNoteForm.noteType}
                    onChange={(e) => setCreditNoteForm({ ...creditNoteForm, noteType: e.target.value as any })}
                    className="w-full h-8 rounded border border-input bg-background px-2"
                  >
                    <option value="CREDIT">Credit Note (CN)</option>
                    <option value="DEBIT">Debit Note (DN)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-foreground">Adjustment Amount (₹)</label>
                  <Input
                    type="number"
                    step="0.5"
                    value={creditNoteForm.amount ?? ''}
                    onChange={(e) => setCreditNoteForm({ ...creditNoteForm, amount: e.target.value === '' ? ('' as any) : isNaN(parseFloat(e.target.value)) ? '' : parseFloat(e.target.value) })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground">Regulatory Reason Code *</label>
                <select
                  value={creditNoteForm.reason}
                  onChange={(e) => setCreditNoteForm({ ...creditNoteForm, reason: e.target.value })}
                  className="w-full h-8 rounded border border-input bg-background px-2"
                >
                  <option value="SALES_RETURN">Sales Return / Damage</option>
                  <option value="POST_SALE_DISCOUNT">Post-Sale Discount / Rebate</option>
                  <option value="DEFICIENCY_IN_SERVICES">Deficiency in Services</option>
                  <option value="CORRECTION">Correction / Over-billing</option>
                  <option value="OTHER">Other Adjustment</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground">Reason Details & Notes</label>
                <textarea
                  value={creditNoteForm.reasonDetails}
                  onChange={(e) => setCreditNoteForm({ ...creditNoteForm, reasonDetails: e.target.value })}
                  placeholder="Specific details regarding the return or rate correction..."
                  rows={2}
                  className="w-full rounded border border-input bg-background p-2"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t">
              <Button
                size="sm"
                onClick={handleCreateCreditNote}
                disabled={issuingNote || !creditNoteForm.reason.trim() || Number(creditNoteForm.amount) <= 0}
                className="h-8 text-xs bg-purple-600 hover:bg-purple-700 text-white font-semibold"
              >
                {issuingNote ? 'Issuing...' : `Issue ${creditNoteForm.noteType} Note`}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setInvoiceForCreditNote(null)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* 4. Invoice Preview Modal (Screenshot 1) */}
      {previewInvoice && (
        <React.Suspense fallback={null}>
          <InvoicePreviewModal
            isOpen={Boolean(previewInvoice)}
            onClose={closePreviewModal}
            invoice={previewInvoice}
            templateId={previewTemplateId}
            companyName={companyName}
            token={token}
            companyId={companyId}
            isGstRegistered={isGstRegistered}
            onEdit={(inv) => {
              closePreviewModal();
              openInvoiceDetail(inv);
            }}
            onOpenSettings={() => setIsDocumentSettingsOpen(true)}
          />
        </React.Suspense>
      )}

      {/* 5. Document & Download Formula Settings Modal */}
      {isDocumentSettingsOpen && (
        <React.Suspense fallback={null}>
          <DocumentSettingsModal
            isOpen={isDocumentSettingsOpen}
            onClose={() => setIsDocumentSettingsOpen(false)}
            token={token}
            companyId={companyId}
            companyName={companyName}
            sampleInvoice={
              invoices[0]
                ? {
                    invoiceNumber: invoices[0].invoice_number,
                    customerName: invoices[0].customer_name,
                    issueDate: invoices[0].issue_date,
                    grandTotal: invoices[0].grand_total,
                  }
                : undefined
            }
          />
        </React.Suspense>
      )}

      {/* 6. Floating Bulk Action Bar (Prompt: Check box by selecting he is able to do Bulk update, Bulk delete and bulk mark as paid, etc) */}
      {selectedInvoiceIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-popover text-popover-foreground border border-border rounded-2xl shadow-2xl px-5 py-3 flex items-center gap-4 animate-in slide-in-from-bottom-5 duration-200">
          <div className="flex items-center gap-2 pr-3 border-r border-border">
            <span className="h-6 w-6 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold font-mono">
              {selectedInvoiceIds.size}
            </span>
            <span className="text-xs font-semibold whitespace-nowrap">
              {selectedInvoiceIds.size === 1 ? '1 invoice selected' : `${selectedInvoiceIds.size} invoices selected`}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleBulkMarkAsPaid}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Mark as Paid</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBulkUpdateModal(true)}
              className="btn-save px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Bulk Update</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBulkDeleteConfirm(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bulk Delete</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const selected = filteredAndSortedInvoices.filter((i) => selectedInvoiceIds.has(i.id));
                openQuickReminder({
                  targets: selected.map((i) => ({
                    sourceType: 'INVOICE',
                    sourceId: i.id,
                    recordLabel: `${i.invoice_number} · ${i.customer_name}`,
                  })),
                });
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <BellPlus className="h-3.5 w-3.5" />
              <span>Add Reminder</span>
            </button>
            <button
              type="button"
              onClick={handleBulkExportCSV}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-muted hover:bg-muted/80 text-foreground flex items-center gap-1.5 cursor-pointer border border-border transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedInvoiceIds(new Set())}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-white dark:hover:text-foreground hover:bg-accent cursor-pointer transition-colors"
              title="Deselect all"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 7. Configure Fields & Order Modal */}
      {isColumnConfigOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-blue-600">
                <SlidersHorizontal className="h-5 w-5" />
                <div>
                  <h3 className="font-bold text-base text-foreground">Configure Columns &amp; Field Order</h3>
                  <p className="text-[11px] text-muted-foreground font-normal">
                    Drag and drop or use arrows to reorder fields. Toggle checkboxes to show/hide.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsColumnConfigOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
              {columnOrder.map((colKey, index) => {
                const col = ALL_INVOICE_COLUMNS.find((c) => c.key === colKey);
                if (!col) return null;
                const isVisible = visibleColumns.includes(colKey);

                return (
                  <div
                    key={colKey}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', colKey);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const draggedKey = e.dataTransfer.getData('text/plain');
                      if (draggedKey && draggedKey !== colKey) {
                        reorderColumns(draggedKey, colKey);
                      }
                    }}
                    className={`flex items-center justify-between p-2.5 rounded-lg border transition-all select-none ${
                      isVisible
                        ? 'bg-card border-border shadow-2xs'
                        : 'bg-muted/50/30 border-dashed border-border opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-muted-foreground p-0.5">
                        <GripVertical className="h-4 w-4" />
                      </div>
                      <Checkbox
                        checked={isVisible}
                        onCheckedChange={() => toggleColumnVisibility(colKey)}
                        aria-label={`Toggle ${col.label} column`}
                      />
                      <span className="text-xs font-semibold text-foreground">{col.label}</span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveColumn(colKey, 'up')}
                        className="p-1 hover:bg-accent rounded text-muted-foreground disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === columnOrder.length - 1}
                        onClick={() => moveColumn(colKey, 'down')}
                        className="p-1 hover:bg-accent rounded text-muted-foreground disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t">
              <button
                type="button"
                onClick={resetColumnsToDefault}
                className="text-xs text-rose-600 hover:underline cursor-pointer font-medium"
              >
                Reset to Default
              </button>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    persistInvoiceColumns(columnOrder, visibleColumns, true);
                    setIsColumnConfigOpen(false);
                    notifySuccess('Column layout saved.');
                  }}
                  className="btn-save h-8 text-xs font-semibold"
                >
                  Save &amp; Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. Bulk Update Modal */}
      {showBulkUpdateModal && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-blue-600">
                <Edit className="h-5 w-5" />
                <h3 className="font-bold text-base text-foreground">Bulk Update Invoices</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkUpdateModal(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-muted-foreground">
              Updating <strong className="text-foreground">{selectedInvoiceIds.size}</strong> selected invoices simultaneously.
              Leave fields set to &ldquo;No change&rdquo; to preserve existing values.
            </p>

            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-foreground">Status</label>
                <select
                  value={bulkUpdateForm.status}
                  onChange={(e) => setBulkUpdateForm({ ...bulkUpdateForm, status: e.target.value as any })}
                  className="w-full h-8 rounded border border-input bg-background px-2 text-xs"
                >
                  <option value="">(No change)</option>
                  <option value="DRAFT">Draft</option>
                  <option value="ISSUED">Issued / Pending</option>
                  <option value="PARTIALLY_PAID">Partially Paid</option>
                  <option value="PAID">Paid (Settle invoice in full)</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground">Payment Mode</label>
                <select
                  value={bulkUpdateForm.paymentMode}
                  onChange={(e) => setBulkUpdateForm({ ...bulkUpdateForm, paymentMode: e.target.value })}
                  className="w-full h-8 rounded border border-input bg-background px-2 text-xs"
                >
                  <option value="">(No change)</option>
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                  <option value="CARD">Card</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground">Due Date</label>
                <DatePicker
                  value={bulkUpdateForm.dueDate}
                  onChange={(val) => setBulkUpdateForm({ ...bulkUpdateForm, dueDate: val })}
                  size="sm"
                  placeholder="Select due date"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground">Notes</label>
                <textarea
                  value={bulkUpdateForm.notes}
                  onChange={(e) => setBulkUpdateForm({ ...bulkUpdateForm, notes: e.target.value })}
                  placeholder="Optional bulk note update..."
                  rows={2}
                  className="w-full rounded border border-input bg-background p-2 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <Button
                size="sm"
                onClick={handleBulkUpdateSubmit}
                disabled={
                  !bulkUpdateForm.status &&
                  !bulkUpdateForm.paymentMode &&
                  !bulkUpdateForm.dueDate &&
                  !bulkUpdateForm.notes
                }
                className="btn-save h-8 text-xs font-semibold"
              >
                Apply Updates
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowBulkUpdateModal(false)}
                className="h-8 text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Bulk Delete Confirmation Dialog (Layro Pro ConfirmDialog) */}
      <ConfirmDialog
        open={showBulkDeleteConfirm}
        onOpenChange={setShowBulkDeleteConfirm}
        title="Delete Selected Invoices?"
        description={`Move ${selectedInvoiceIds.size} selected invoice(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDelete}
      />
    </div>
  );
}
