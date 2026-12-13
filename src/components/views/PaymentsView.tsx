import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  Building2,
  Printer,
  Eye,
  ArrowLeft,
  Check,
  User,
  AlertCircle,
  RotateCcw,
  Receipt,
  Layers,
  Sparkles,
  Settings,
  Download,
  Trash2,
  BellPlus,
  Mail,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { openEmailCompose } from '@/lib/emailCompose';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { exportToCSV, cn } from '@/lib/utils';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { DocumentSettingsModal } from '@/components/common/DocumentSettingsModal';
import { ModuleViewsDropdown } from '@/components/common/ModuleViewsDropdown';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { SavedView, evaluateRecordAgainstCriteria } from '@/lib/savedViews';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { useListViewColumns } from '@/lib/listViewLayout';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';
import { QuickEditField } from '@/components/common/QuickEditField';
import { quickEditRecord } from '@/lib/quickEditApi';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface PaymentAllocation {
  id: string;
  invoice_id: string;
  invoice_number: string;
  allocated_amount: string | number;
  grand_total?: string | number;
  current_invoice_balance?: string | number;
}

interface PaymentRefund {
  id: string;
  refund_number: string;
  amount: string | number;
  reason: string;
  refund_date: string;
  status: string;
}

interface Payment {
  id: string;
  payment_number: string;
  customer_name: string;
  customer_id?: string;
  invoice_number?: string;
  invoice_id?: string;
  amount: string | number;
  unallocated_amount?: string | number;
  payment_method: 'UPI' | 'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'CARD';
  reference_number?: string;
  payment_date: string;
  status: 'COMPLETED' | 'PENDING' | 'FAILED' | 'REFUNDED';
  source_type?: 'MANUAL' | 'GATEWAY';
  notes?: string;
  created_at: string;
  allocations?: PaymentAllocation[];
  refunds?: PaymentRefund[];
}

interface InvoiceOption {
  id: string;
  invoice_number: string;
  customer_name: string;
  grand_total: number;
  amount_paid: number;
  balance_due: number;
  status: string;
}

interface PaymentsViewProps {
  token: string;
  companyId: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
  initialPaymentId?: string;
}

const PAYMENT_COLUMNS: ColumnDefinition[] = [
  { key: 'payment_number', label: 'Payment #', required: true, defaultVisible: true },
  { key: 'customer_name', label: 'Customer', required: true, defaultVisible: true },
  { key: 'invoice_number', label: 'Invoice(s)', defaultVisible: true },
  { key: 'amount', label: 'Total Paid (₹)', required: true, defaultVisible: true },
  { key: 'unallocated_amount', label: 'Advance / Unallocated (₹)', defaultVisible: true },
  { key: 'payment_method', label: 'Method', defaultVisible: true },
  { key: 'reference_number', label: 'Ref / UTR #', defaultVisible: true },
  { key: 'payment_date', label: 'Date', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

export function PaymentsView({
  token,
  companyId,
  roles = [],
  permissions = [],
  initialCreate = false,
  createTrigger,
  initialPaymentId,
}: PaymentsViewProps) {
  useUserDateTimePreferences();
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Reconciliation summary
  const [reconciliation, setReconciliation] = useState<any>(null);

  // Full-page Create Mode (NO POPUPS)
  const isHashCreate = typeof window !== 'undefined' && (
    window.location.hash === '#/payments/new' ||
    window.location.hash === '#/payments/create' ||
    window.location.hash.startsWith('#/payments/new?')
  );
  const [isCreating, setIsCreating] = useState(initialCreate || isHashCreate);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setSelectedPayment(null);
    }
  }, [initialCreate, createTrigger]);

  const fetchPaymentDetails = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/payments/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setSelectedPayment(json.data);
      }
    } catch (err) {
      console.error('Failed to fetch payment details:', err);
    }
  };

  const openPaymentDetail = (id: string, replaceHistory = false) => {
    fetchPaymentDetails(id);
    if (typeof window !== 'undefined') {
      const targetHash = `#/payments/${id}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'payments', paymentId: id }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'payments', paymentId: id }, '', targetHash);
      }
    }
  };

  const closePaymentDetail = () => {
    setSelectedPayment(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'payments' }, '', '#/payments');
    }
  };

  const openCreatePayment = () => {
    setIsCreating(true);
    setSelectedPayment(null);
    if (typeof window !== 'undefined' && !window.location.hash.includes('/payments/create') && !window.location.hash.includes('/payments/new')) {
      window.history.pushState({ tab: 'payments', isCreate: true }, '', '#/payments/create');
    }
  };

  const closeCreatePayment = () => {
    setIsCreating(false);
    setSelectedPayment(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'payments' }, '', '#/payments');
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first !== 'payments' && first !== 'payment') return;

      if (parts[1] === 'create' || parts[1] === 'new') {
        setIsCreating(true);
        setSelectedPayment(null);
      } else if (parts[1]) {
        const id = parts[1];
        setIsCreating(false);
        fetchPaymentDetails(id);
      } else {
        setIsCreating(false);
        setSelectedPayment(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);

    if (initialPaymentId && token) {
      fetchPaymentDetails(initialPaymentId);
    } else {
      syncFromLocation();
    }

    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [token, initialPaymentId]);
  const [isDocumentSettingsOpen, setIsDocumentSettingsOpen] = useState(false);

  // Refund Modal State
  const [refundingPayment, setRefundingPayment] = useState<Payment | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundRef, setRefundRef] = useState('');
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [refundError, setRefundError] = useState('');

  // Unpaid Invoices for Allocation
  const [availableInvoices, setAvailableInvoices] = useState<InvoiceOption[]>([]);
  const [selectedAllocations, setSelectedAllocations] = useState<{ [invId: string]: number | '' }>({});

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_payments') as ViewMode) || 'table';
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
    viewKey: 'payments',
    columns: PAYMENT_COLUMNS,
    entityType: 'PAYMENTS',
    token,
  });

  // Form State
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newMethod, setNewMethod] = useState<'UPI' | 'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'CARD'>('UPI');
  const [newReference, setNewReference] = useState('');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isFormDirty =
    newCustomerName.trim() !== '' ||
    newAmount.trim() !== '' ||
    newReference.trim() !== '' ||
    newNotes.trim() !== '';

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_payments', mode);
    } catch {}
  };

  const handleColumnsChange = (cols: string[]) => {
    setVisibleColumns(cols);
    try {
      localStorage.setItem('view_cols_payments', JSON.stringify(cols));
    } catch {}
  };

  const loadPayments = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/payments?limit=1000&`;
      if (methodFilter !== 'ALL') url += `method=${methodFilter}&`;
      if (statusFilter !== 'ALL') url += `status=${statusFilter}&`;
      if (search.trim()) url += `search=${encodeURIComponent(search.trim())}&`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setPayments(json.data || []);
      }

      // Also load reconciliation summary
      const reconRes = await fetch('/api/v1/payments/reconciliation', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (reconRes.ok) {
        const reconJson = await reconRes.json();
        setReconciliation(reconJson.data);
      }
    } catch (err) {
      console.error('Failed to load payments:', err);
    } finally {
      setLoading(false);
    }
  };

  const displayedPayments = React.useMemo(() => {
    return payments.filter((p) => evaluateRecordAgainstCriteria(p, activeSavedView?.criteria, 'PAYMENTS'));
  }, [payments, activeSavedView]);

  const {
    page: payPage,
    setPage: setPayPage,
    pageSize: payPageSize,
    setPageSize: setPayPageSize,
    pageCount: payPageCount,
    total: payTotal,
    paginatedItems: paginatedPayments,
  } = usePagination(displayedPayments, 'payments');

  // Multi-select & Bulk operations
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setSelectedPaymentIds(new Set());
  }, [activeSavedView]);

  const toggleSelectPayment = (id: string) => {
    setSelectedPaymentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedPayments.map((p) => p.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedPaymentIds.has(id));
    setSelectedPaymentIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeletePayments = async () => {
    if (selectedPaymentIds.size === 0) return;
    const ids = Array.from(selectedPaymentIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/payments/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} payment(s) to Recycle Bin.`);
      setSelectedPaymentIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadPayments();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedPaymentIds.size === 0) return;
    const selected = displayedPayments.filter((p) => selectedPaymentIds.has(p.id));
    const rows = selected.map((p) => ({
      'Payment #': p.payment_number,
      Customer: p.customer_name,
      'Invoice Ref': p.invoice_number || '',
      Amount: p.amount,
      Advance: p.unallocated_amount || '0',
      Method: p.payment_method,
      'Ref / UTR #': p.reference_number || '',
      Date: p.payment_date,
      Status: p.status,
    }));
    exportToCSV(`payments_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} payments to CSV.`);
  };

  const paymentsKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const completedTasks: KanbanTask[] = [];
    const pendingTasks: KanbanTask[] = [];
    const refundedTasks: KanbanTask[] = [];

    displayedPayments.forEach((p) => {
      const task: KanbanTask = {
        id: p.id,
        title: `${p.payment_number} • ₹${parseFloat(p.amount as any).toFixed(2)}`,
        note: `${p.customer_name} • ${p.payment_method}`,
        priority: p.status === 'COMPLETED' ? 'normal' : p.status === 'PENDING' ? 'high' : 'low',
        category: p.payment_method,
        icon: 'docs',
        due: formatAppDate(p.payment_date),
        metadata: {
          payment: p,
        },
      };

      if (p.status === 'COMPLETED') completedTasks.push(task);
      else if (p.status === 'REFUNDED') refundedTasks.push(task);
      else pendingTasks.push(task);
    });

    return [
      {
        id: 'COMPLETED',
        name: 'Completed Settlements',
        accent: 'emerald',
        tasks: completedTasks,
      },
      {
        id: 'PENDING',
        name: 'Pending Verification',
        accent: 'amber',
        tasks: pendingTasks,
      },
      {
        id: 'REFUNDED',
        name: 'Refunded / Reversed',
        accent: 'slate',
        tasks: refundedTasks,
      },
    ];
  }, [payments]);

  // Load unpaid invoices when starting creation
  const loadUnpaidInvoices = async () => {
    try {
      const res = await fetch('/api/v1/invoices?status=ALL&limit=100', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const unpaid = (json.data || [])
          .filter((i: any) => i.status !== 'CANCELLED' && parseFloat(i.balance_due) > 0)
          .map((i: any) => ({
            id: i.id,
            invoice_number: i.invoice_number,
            customer_name: i.customer_name,
            grand_total: parseFloat(i.grand_total),
            amount_paid: parseFloat(i.amount_paid || 0),
            balance_due: parseFloat(i.balance_due),
            status: i.status,
          }));
        setAvailableInvoices(unpaid);
      }
    } catch (err) {
      console.error('Failed to load unpaid invoices:', err);
    }
  };

  useEffect(() => {
    loadPayments();
  }, [methodFilter, statusFilter, companyId]);

  useEffect(() => {
    if (isCreating) {
      loadUnpaidInvoices();
    }
  }, [isCreating]);

  // Allocation math helper
  const totalAllocatedAmount = Object.values(selectedAllocations).reduce<number>((acc, v) => acc + (Number(v) || 0), 0);
  const paymentAmountNum = parseFloat(newAmount || '0');
  const unallocatedAdvanceAmount = Math.max(0, paymentAmountNum - totalAllocatedAmount);

  const toggleInvoiceAllocation = (inv: InvoiceOption) => {
    setSelectedAllocations((prev) => {
      const next = { ...prev };
      if (next[inv.id] !== undefined) {
        delete next[inv.id];
      } else {
        // Auto assign remaining unallocated amount or invoice balance due
        const remainingToAllocate = Math.max(0, paymentAmountNum - totalAllocatedAmount);
        next[inv.id] = remainingToAllocate > 0 ? Math.min(remainingToAllocate, inv.balance_due) : inv.balance_due;
      }
      return next;
    });
    if (!newCustomerName) {
      setNewCustomerName(inv.customer_name);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim() || !newAmount || paymentAmountNum <= 0) {
      setCreateError('Please enter a valid customer name and payment amount.');
      return;
    }

    if (totalAllocatedAmount > paymentAmountNum + 0.001) {
      setCreateError(`Allocated amount (₹${totalAllocatedAmount.toFixed(2)}) cannot exceed total payment amount (₹${paymentAmountNum.toFixed(2)}).`);
      return;
    }

    setSubmitting(true);
    setCreateError('');

    try {
      const allocationsPayload = Object.entries(selectedAllocations)
        .filter(([_, amt]) => Number(amt) > 0)
        .map(([invId, amt]) => {
          const matchedInv = availableInvoices.find((i) => i.id === invId);
          return {
            invoiceId: invId,
            invoiceNumber: matchedInv?.invoice_number,
            amount: Number(amt),
          };
        });

      const res = await fetch('/api/v1/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customerName: newCustomerName.trim(),
          amount: paymentAmountNum,
          paymentMethod: newMethod,
          referenceNumber: newReference.trim() || null,
          paymentDate: newDate || null,
          notes: newNotes.trim(),
          allocations: allocationsPayload,
        }),
      });

      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        setIsCreating(false);
        if (json?.data?.id) {
          setSelectedPayment(json.data);
          openPaymentDetail(json.data.id, true);
        } else {
          closeCreatePayment();
        }
        setNewCustomerName('');
        setNewAmount('');
        setNewReference('');
        setNewDate(new Date().toISOString().split('T')[0]);
        setNewNotes('');
        setSelectedAllocations({});
        const payNum = json.data?.payment_number || '';
        const msg = payNum
          ? `Payment ${payNum} of ₹${paymentAmountNum.toFixed(2)} recorded successfully!`
          : `Payment of ₹${paymentAmountNum.toFixed(2)} recorded successfully!`;
        notifySuccess(msg);
        loadPayments();
      } else {
        const errJson = await res.json();
        const msg = errJson.error?.message || 'Failed to record payment.';
        setCreateError(msg);
        notifyError(msg);
      }
    } catch (err: any) {
      const msg = err.message || 'Network error while recording payment.';
      setCreateError(msg);
      notifyError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundingPayment || !refundAmount || parseFloat(refundAmount) <= 0 || !refundReason.trim()) {
      const msg = 'Please provide a valid refund amount and reason.';
      setRefundError(msg);
      notifyError(msg);
      return;
    }

    setRefundSubmitting(true);
    setRefundError('');

    try {
      const res = await fetch(`/api/v1/payments/${refundingPayment.id}/refund`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount: parseFloat(refundAmount),
          reason: refundReason.trim(),
          referenceNumber: refundRef.trim() || null,
        }),
      });

      if (res.ok) {
        setRefundingPayment(null);
        setRefundAmount('');
        setRefundReason('');
        setRefundRef('');
        const msg = `Refund of ₹${parseFloat(refundAmount).toFixed(2)} processed successfully!`;
        notifySuccess(msg);
        loadPayments();
        if (selectedPayment?.id === refundingPayment.id) {
          fetchPaymentDetails(refundingPayment.id);
        }
      } else {
        const errJson = await res.json();
        const msg = errJson.error?.message || 'Failed to process refund.';
        setRefundError(msg);
        notifyError(msg);
      }
    } catch (err: any) {
      const msg = err.message || 'Network error processing refund.';
      setRefundError(msg);
      notifyError(msg);
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleDeletePayment = async (paymentId: string) => {
    try {
      const res = await fetch(`/api/v1/payments/${paymentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete payment');
      notifySuccess('Payment deleted / voided successfully.');
      if (selectedPayment?.id === paymentId) {
        setSelectedPayment(null);
      }
      loadPayments();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete payment');
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <Badge className="bg-emerald-600 text-white font-mono text-[11px]">COMPLETED</Badge>;
      case 'PENDING':
        return <Badge className="bg-amber-600 text-white font-mono text-[11px]">PENDING</Badge>;
      case 'FAILED':
        return <Badge className="bg-rose-600 text-white font-mono text-[11px]">FAILED</Badge>;
      case 'REFUNDED':
        return <Badge className="bg-purple-600 text-white font-mono text-[11px]">REFUNDED</Badge>;
      default:
        return <Badge tone="outline">{status}</Badge>;
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE PAYMENT DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedPayment && !isCreating) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closePaymentDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Payments</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <Receipt className="h-4 w-4 text-emerald-600 shrink-0" />
                <h1 className="text-base font-bold text-foreground truncate">{selectedPayment.payment_number}</h1>
                {getStatusBadge(selectedPayment.status)}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (await appConfirm({ title: 'Void Payment', message: `Are you sure you want to void payment #${selectedPayment.payment_number}? This will restore invoice balances.`, confirmLabel: 'Void Payment' })) {
                    handleDeletePayment(selectedPayment.id);
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Void Payment</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  openEmailCompose({
                    entrySource: 'record',
                    moduleApiName: 'payments',
                    sourceType: 'PAYMENT',
                    sourceId: selectedPayment.id,
                    customerId: selectedPayment.customer_id || null,
                    recordLabel: `${selectedPayment.payment_number} · ${selectedPayment.customer_name}`,
                    defaultRecipientName: selectedPayment.customer_name || '',
                  })
                }
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Compose Email</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  openQuickReminder({
                    sourceType: 'PAYMENT',
                    sourceId: selectedPayment.id,
                    recordLabel: `${selectedPayment.payment_number} · ${selectedPayment.customer_name}`,
                  })
                }
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <BellPlus className="h-3.5 w-3.5" />
                <span>Add Reminder</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Receipt</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
              <div>
                <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Customer / Payee</div>
                <h2 className="text-xl font-bold text-foreground mt-0.5">{selectedPayment.customer_name}</h2>
                <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                  <span className="font-mono text-primary font-semibold">Payment #: {selectedPayment.payment_number}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <span>Method:</span>
                    <QuickEditField
                      label="Payment Method"
                      type="select"
                      value={selectedPayment.payment_method}
                      options={[
                        { value: 'UPI', label: 'UPI' },
                        { value: 'BANK_TRANSFER', label: 'BANK_TRANSFER' },
                        { value: 'CASH', label: 'CASH' },
                        { value: 'CHEQUE', label: 'CHEQUE' },
                        { value: 'CARD', label: 'CARD' },
                      ]}
                      displayClassName="font-semibold text-foreground"
                      onSave={async (val) => {
                        const updated = await quickEditRecord<Payment>(`/api/v1/payments/${selectedPayment.id}`, token, companyId, { paymentMethod: val });
                        setSelectedPayment((prev) => (prev ? { ...prev, ...updated } : prev));
                        setPayments((prev) => prev.map((p) => (p.id === selectedPayment.id ? { ...p, ...updated } : p)));
                        notifySuccess('Payment updated.');
                      }}
                    />
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <span>Date:</span>
                    <QuickEditField
                      label="Payment Date"
                      type="date"
                      clearable={false}
                      value={selectedPayment.payment_date}
                      displayValue={formatAppDate(selectedPayment.payment_date)}
                      displayClassName="font-medium text-foreground"
                      onSave={async (val) => {
                        if (!val) return;
                        const updated = await quickEditRecord<Payment>(`/api/v1/payments/${selectedPayment.id}`, token, companyId, { paymentDate: val });
                        setSelectedPayment((prev) => (prev ? { ...prev, ...updated } : prev));
                        setPayments((prev) => prev.map((p) => (p.id === selectedPayment.id ? { ...p, ...updated } : p)));
                        notifySuccess('Payment updated.');
                      }}
                    />
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <span>Ref/UTR:</span>
                    <QuickEditField
                      label="Reference / UTR"
                      value={selectedPayment.reference_number || ''}
                      displayClassName="font-mono text-foreground"
                      onSave={async (val) => {
                        const updated = await quickEditRecord<Payment>(`/api/v1/payments/${selectedPayment.id}`, token, companyId, { referenceNumber: val });
                        setSelectedPayment((prev) => (prev ? { ...prev, ...updated } : prev));
                        setPayments((prev) => prev.map((p) => (p.id === selectedPayment.id ? { ...p, ...updated } : p)));
                        notifySuccess('Payment updated.');
                      }}
                    />
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <span>Status:</span>
                    <QuickEditField
                      label="Payment Status"
                      type="select"
                      value={selectedPayment.status}
                      options={[
                        { value: 'PENDING', label: 'PENDING' },
                        { value: 'COMPLETED', label: 'COMPLETED' },
                        { value: 'FAILED', label: 'FAILED' },
                        { value: 'REFUNDED', label: 'REFUNDED' },
                      ]}
                      displayClassName="font-semibold text-foreground"
                      onSave={async (val) => {
                        const updated = await quickEditRecord<Payment>(`/api/v1/payments/${selectedPayment.id}`, token, companyId, { status: val });
                        setSelectedPayment((prev) => (prev ? { ...prev, ...updated } : prev));
                        setPayments((prev) => prev.map((p) => (p.id === selectedPayment.id ? { ...p, ...updated } : p)));
                        notifySuccess('Payment updated.');
                      }}
                    />
                  </span>
                </div>
                <div className="mt-3 pt-2.5 border-t border-border/60 text-xs">
                  <span className="text-muted-foreground font-medium block mb-1">Payment Notes</span>
                  <QuickEditField
                    label="Payment Notes"
                    type="textarea"
                    value={selectedPayment.notes || ''}
                    emptyText="Click to add payment notes or remarks"
                    displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Payment>(`/api/v1/payments/${selectedPayment.id}`, token, companyId, { notes: val });
                      setSelectedPayment((prev) => (prev ? { ...prev, ...updated } : prev));
                      setPayments((prev) => prev.map((p) => (p.id === selectedPayment.id ? { ...p, ...updated } : p)));
                      notifySuccess('Payment updated.');
                    }}
                    className="w-full"
                  />
                </div>
              </div>

            <div className="p-4 rounded-xl border border-border bg-muted/20 text-right min-w-[170px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Total Amount Paid</div>
              <div className="font-mono text-2xl font-bold text-emerald-600 mt-0.5">
                ₹{parseFloat(selectedPayment.amount as any).toFixed(2)}
              </div>
              {parseFloat(selectedPayment.unallocated_amount as any || 0) > 0 && (
                <div className="text-[11px] text-blue-600 font-mono font-medium mt-1">
                  ₹{parseFloat(selectedPayment.unallocated_amount as any).toFixed(2)} Advance Balance
                </div>
              )}
            </div>
          </div>

          {/* Allocations Breakdown */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Invoice Allocations
            </h3>
            {selectedPayment.allocations && selectedPayment.allocations.length > 0 ? (
              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-3 text-left">Invoice #</th>
                      <th className="p-3 text-right">Allocated Amount (₹)</th>
                      <th className="p-3 text-right">Remaining Balance (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedPayment.allocations.map((a) => (
                      <tr key={a.id} className="hover:bg-muted/20 transition-colors">
                        <td className="p-3 font-mono font-bold text-primary">{a.invoice_number}</td>
                        <td className="p-3 text-right font-mono font-semibold text-emerald-600">
                          ₹{parseFloat(a.allocated_amount as any).toFixed(2)}
                        </td>
                        <td className="p-3 text-right font-mono text-muted-foreground">
                          ₹{parseFloat(a.current_invoice_balance as any || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 bg-muted/20 border border-border rounded-xl text-xs text-muted-foreground">
                No specific invoice linked. Fully held as customer advance on account.
              </div>
            )}
          </div>

          {/* Refund History */}
          {selectedPayment.refunds && selectedPayment.refunds.length > 0 && (
            <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600">
                Refund / Reversal Events
              </h3>
              <div className="space-y-2.5">
                {selectedPayment.refunds.map((r) => (
                  <div key={r.id} className="p-3.5 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900 rounded-xl text-xs space-y-1">
                    <div className="flex justify-between font-mono">
                      <span className="font-semibold text-rose-700 dark:text-rose-400">{r.refund_number}</span>
                      <span className="font-bold text-rose-700 dark:text-rose-400">₹{parseFloat(r.amount as any).toFixed(2)}</span>
                    </div>
                    <div className="text-muted-foreground">Reason: {r.reason}</div>
                    <div className="text-[10px] text-muted-foreground">{formatAppDate(r.refund_date)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <RecordEmailsPanel
            token={token}
            companyId={companyId}
            sourceType="PAYMENT"
            sourceId={selectedPayment.id}
            recordLabel={selectedPayment.payment_number}
            customerId={(selectedPayment as any).customer_id}
            defaultRecipientEmail={(selectedPayment as any).customer_email || ''}
            defaultRecipientName={selectedPayment.customer_name || ''}
            defaultSubject={`Payment Receipt ${selectedPayment.payment_number}`}
            defaultBody={`Dear ${selectedPayment.customer_name},\n\nWe confirm receipt of payment ${selectedPayment.payment_number} for ₹${parseFloat(selectedPayment.amount as any).toFixed(2)} via ${selectedPayment.payment_method}.\n\nThank you!`}
          />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // FULL PAGE PAYMENT ENTRY (NO POPUPS)
  // -------------------------------------------------------------
  if (isCreating) {
    return (
      <div className="space-y-6 pb-20 animate-in fade-in duration-200">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={closeCreatePayment}
              className="h-9 w-9 p-0 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <div className="p-2 bg-violet-500/10 text-violet-600 dark:text-violet-400 rounded-lg">
                  <CreditCard className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  Record Customer Collection
                </h1>
                <Badge tone="outline" className="bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 border-violet-200/60 dark:border-violet-800/40 font-mono text-xs">
                  Phase 8 Ledger
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Record receipts, allocate across single or multiple unpaid invoices, and track advance balances.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleRecordPayment}
              disabled={submitting || !isFormDirty || !newCustomerName.trim() || !newAmount.trim() || Number(newAmount) <= 0}
              className="btn-save font-semibold text-xs gap-1.5 shadow-xs cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Recording...' : 'Record Payment'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={closeCreatePayment}
              className="text-xs cursor-pointer"
            >
              Cancel
            </Button>
          </div>
        </div>

        {createError && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{createError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Details */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <User className="h-4 w-4 text-emerald-600" /> Payment & Customer Information
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Customer Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Madurai Organics Co"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    className="text-xs h-9"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Total Amount Received (₹) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="text-xs h-9 font-semibold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Payment Method
                  </label>
                  <select
                    value={newMethod}
                    onChange={(e) => setNewMethod(e.target.value as any)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="UPI">UPI (Google Pay / PhonePe / QR)</option>
                    <option value="BANK_TRANSFER">Bank Transfer (IMPS / NEFT / RTGS)</option>
                    <option value="CASH">Cash Collection</option>
                    <option value="CARD">Debit / Credit Card</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    UTR / Transaction Ref #
                  </label>
                  <Input
                    placeholder="e.g. UTR-99882211 or CHQ-4001"
                    value={newReference}
                    onChange={(e) => setNewReference(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Payment Receipt Date
                  </label>
                  <DatePicker
                    value={newDate}
                    onChange={(val) => setNewDate(val)}
                    size="md"
                    placeholder="Select payment date"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Notes / Description
                  </label>
                  <Input
                    placeholder="e.g. Diwali advance settlement"
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
              </div>
            </div>

            {/* Multi-Invoice Allocation Table */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Layers className="h-4 w-4 text-emerald-600" /> Invoice Allocations
                  </h2>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Select invoices to link this payment against. Any remaining funds will be preserved as advance on-account.
                  </p>
                </div>
                <Badge tone="outline" className="text-[11px] font-mono">
                  {availableInvoices.length} Unpaid Invoices Available
                </Badge>
              </div>

              {availableInvoices.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-border rounded-lg text-muted-foreground text-xs">
                  No open unpaid invoices found. This payment will be credited fully as an <strong>Advance / On-Account</strong> payment.
                </div>
              ) : (
                <div className="border border-border rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 text-muted-foreground font-semibold">
                      <tr>
                        <th className="p-2.5 text-left w-10">Select</th>
                        <th className="p-2.5 text-left">Invoice #</th>
                        <th className="p-2.5 text-left">Customer</th>
                        <th className="p-2.5 text-right">Total (₹)</th>
                        <th className="p-2.5 text-right">Balance Due (₹)</th>
                        <th className="p-2.5 text-right w-36">Allocate (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {availableInvoices.map((inv) => {
                        const isSelected = selectedAllocations[inv.id] !== undefined;
                        const allocatedVal = selectedAllocations[inv.id] ?? '';

                        return (
                          <tr key={inv.id} className={isSelected ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : 'hover:bg-muted/30'}>
                            <td className="p-2.5 text-center">
                              <div className="flex items-center justify-center">
                                <Checkbox
                                  checked={isSelected}
                                  onCheckedChange={() => toggleInvoiceAllocation(inv)}
                                />
                              </div>
                            </td>
                            <td className="p-2.5 font-mono font-medium">{inv.invoice_number}</td>
                            <td className="p-2.5 text-muted-foreground">{inv.customer_name}</td>
                            <td className="p-2.5 text-right font-mono">₹{inv.grand_total.toFixed(2)}</td>
                            <td className="p-2.5 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                              ₹{inv.balance_due.toFixed(2)}
                            </td>
                            <td className="p-2.5 text-right">
                              {isSelected ? (
                                <Input
                                  type="number"
                                  step="0.01"
                                  max={inv.balance_due}
                                  value={allocatedVal}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    if (raw === '') {
                                      setSelectedAllocations((prev) => ({ ...prev, [inv.id]: '' }));
                                    } else {
                                      const parsed = parseFloat(raw);
                                      const val = isNaN(parsed) ? '' : Math.min(inv.balance_due, parsed);
                                      setSelectedAllocations((prev) => ({ ...prev, [inv.id]: val }));
                                    }
                                  }}
                                  className="text-xs h-7 text-right font-mono font-semibold"
                                />
                              ) : (
                                <span className="text-muted-foreground text-[11px]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Settlement Summary Card */}
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Receipt className="h-4 w-4 text-emerald-600" /> Settlement Calculation
              </h2>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Total Received:</span>
                  <span className="font-mono font-bold text-foreground">₹{paymentAmountNum.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Invoices Allocated:</span>
                  <span className="font-mono text-emerald-600 font-semibold">- ₹{totalAllocatedAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1.5 bg-emerald-50/60 dark:bg-emerald-950/30 px-2 rounded-lg">
                  <span className="font-semibold text-emerald-800 dark:text-emerald-300">Advance / Unallocated:</span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                    ₹{unallocatedAdvanceAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              {unallocatedAdvanceAmount > 0 && (
                <div className="p-2.5 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-lg text-[11px] text-blue-700 dark:text-blue-300">
                  ₹{unallocatedAdvanceAmount.toFixed(2)} will be retained as customer advance credit for future invoices.
                </div>
              )}

              <Button
                size="sm"
                onClick={handleRecordPayment}
                disabled={submitting || paymentAmountNum <= 0}
                className="btn-save w-full font-semibold text-xs shadow-xs cursor-pointer"
              >
                {submitting ? 'Recording...' : 'Confirm & Generate Receipt'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // LIST VIEW WITH RECONCILIATION SUMMARY
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 bg-violet-500/10 text-violet-600 dark:text-violet-400 rounded-lg">
              <CreditCard className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Payments &amp; Collections</h1>
            <Badge tone="outline" className="font-mono text-xs bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-400 border-violet-200/60 dark:border-violet-800/40">
              Phase 8 Ledger
            </Badge>

            <ModuleViewsDropdown
              entityType="PAYMENTS"
              token={token}
              roles={roles}
              permissions={permissions}
              records={payments}
              activeViewId={activeSavedView?.id || null}
              onViewChange={setActiveSavedView}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Record multi-method collections, allocate across invoices, track advance balances, and issue refunds.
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
            onClick={openCreatePayment}
            className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Record Payment
          </Button>
        </div>
      </div>

      {/* Notifications (Green for Success) */}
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

      {/* Reconciliation Metrics */}
      {reconciliation && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
            <div className="text-xs text-muted-foreground font-medium">Total Collections</div>
            <div className="text-xl font-bold text-foreground mt-1 font-mono">
              ₹{parseFloat(reconciliation.payments.total_payments || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Complete audit ledger
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
            <div className="text-xs text-muted-foreground font-medium">Advance / Unallocated</div>
            <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1 font-mono">
              ₹{parseFloat(reconciliation.payments.total_unallocated || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Across {reconciliation.payments.unallocated_payments_count || 0} customer payments
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
            <div className="text-xs text-muted-foreground font-medium">Total Invoice Receivables</div>
            <div className="text-xl font-bold text-foreground mt-1 font-mono">
              ₹{parseFloat(reconciliation.invoices.total_invoiced || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Total invoiced to date
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
            <div className="text-xs text-muted-foreground font-medium">Outstanding Balance Due</div>
            <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono">
              ₹{parseFloat(reconciliation.invoices.total_balance_due || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
              <Clock className="h-3 w-3" /> {reconciliation.invoices.unpaid_invoices_count || 0} open invoices
            </div>
          </div>
        </div>
      )}

      {/* Filter & ViewMode Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search by payment #, customer, UTR..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadPayments()}
              className="pl-8 text-xs h-8"
            />
          </div>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
          >
            <option value="ALL">All Methods</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="CHEQUE">Cheque</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING">Pending</option>
            <option value="REFUNDED">Refunded</option>
            <option value="FAILED">Failed</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            onClick={loadPayments}
            className="h-8 w-8 p-0"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        <ViewModeBar
          viewKey="payments"
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          columns={PAYMENT_COLUMNS}
          visibleColumns={visibleColumns}
          columnOrder={columnOrder}
          onVisibleColumnsChange={handleColumnsChange}
          onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
          entityType="PAYMENTS"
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
                  <th className="p-3 w-10">
                    <Checkbox
                      checked={
                        paginatedPayments.length > 0 && paginatedPayments.every((p) => selectedPaymentIds.has(p.id))
                          ? true
                          : paginatedPayments.some((p) => selectedPaymentIds.has(p.id))
                          ? 'indeterminate'
                          : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all payments"
                    />
                  </th>
                  {orderedVisibleColumns.map((colKey) => {
                    const headerMap: Record<string, { label: string; className?: string }> = {
                      payment_number: { label: 'Payment #', className: 'p-3 text-left' },
                      customer_name: { label: 'Customer', className: 'p-3 text-left' },
                      invoice_number: { label: 'Invoice Ref', className: 'p-3 text-left' },
                      amount: { label: 'Amount (₹)', className: 'p-3 text-right' },
                      unallocated_amount: { label: 'Advance (₹)', className: 'p-3 text-right' },
                      payment_method: { label: 'Method', className: 'p-3 text-left' },
                      reference_number: { label: 'Ref / UTR #', className: 'p-3 text-left' },
                      payment_date: { label: 'Date', className: 'p-3 text-left' },
                      status: { label: 'Status', className: 'p-3 text-left' },
                      actions: { label: 'Actions', className: 'p-3 text-right' },
                    };
                    const cfg = headerMap[colKey];
                    if (!cfg) return null;
                    return <th key={colKey} className={cfg.className}>{cfg.label}</th>;
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={orderedVisibleColumns.length + 1} className="p-8 text-center text-muted-foreground">
                      No payments found. Click "Record Payment" to record a collection.
                    </td>
                  </tr>
                ) : (
                  paginatedPayments.map((p) => {
                    const isSelected = selectedPaymentIds.has(p.id);
                    return (
                    <tr
                      key={p.id}
                      onClick={() => openPaymentDetail(p.id)}
                      className={cn(
                        "hover:bg-muted/30 transition-colors cursor-pointer",
                        isSelected && "bg-primary/5 dark:bg-primary/10"
                      )}
                    >
                      <td className="p-3 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectPayment(p.id)}
                          aria-label={`Select payment ${p.payment_number}`}
                        />
                      </td>
                      {orderedVisibleColumns.map((colKey) => {
                        switch (colKey) {
                          case 'payment_number':
                            return (
                              <td key={colKey} className="p-3 font-mono font-medium text-violet-700 dark:text-violet-400">
                                {p.payment_number}
                              </td>
                            );
                          case 'customer_name':
                            return (
                              <td key={colKey} className="p-3 font-medium text-foreground">{p.customer_name}</td>
                            );
                          case 'invoice_number':
                            return (
                              <td key={colKey} className="p-3 font-mono text-muted-foreground">
                                {p.invoice_number || (p.allocations && p.allocations.length > 0 ? `${p.allocations.length} Invoices` : 'Advance')}
                              </td>
                            );
                          case 'amount':
                            return (
                              <td key={colKey} className="p-3 text-right font-mono font-semibold text-foreground">
                                ₹{parseFloat(p.amount as any).toFixed(2)}
                              </td>
                            );
                          case 'unallocated_amount':
                            return (
                              <td key={colKey} className="p-3 text-right font-mono text-blue-600 dark:text-blue-400 font-medium">
                                {parseFloat(p.unallocated_amount as any || 0) > 0 ? `₹${parseFloat(p.unallocated_amount as any).toFixed(2)}` : '—'}
                              </td>
                            );
                          case 'payment_method':
                            return (
                              <td key={colKey} className="p-3">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground">
                                  {p.payment_method}
                                </span>
                              </td>
                            );
                          case 'reference_number':
                            return (
                              <td key={colKey} className="p-3 font-mono text-muted-foreground">{p.reference_number || '—'}</td>
                            );
                          case 'payment_date':
                            return (
                              <td key={colKey} className="p-3 text-muted-foreground">{formatAppDate(p.payment_date)}</td>
                            );
                          case 'status':
                            return (
                              <td key={colKey} className="p-3">{getStatusBadge(p.status)}</td>
                            );
                          case 'actions':
                            return (
                              <td key={colKey} className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end">
                                  <RowActionMenu
                                    onView={() => openPaymentDetail(p.id)}
                                    viewLabel="View Payment Details"
                                    onDelete={() => handleDeletePayment(p.id)}
                                    deleteLabel="Delete / Void Payment"
                                    deleteConfirmMessage={`Are you sure you want to void payment #${p.payment_number}? This will restore invoice balances.`}
                                    extraItems={
                                      p.status === 'COMPLETED'
                                        ? [
                                            {
                                              id: 'refund',
                                              label: 'Process Refund',
                                              icon: <RotateCcw className="h-3.5 w-3.5 text-rose-500" />,
                                              onClick: () => {
                                                setRefundingPayment(p);
                                                setRefundAmount(String(p.amount));
                                                setRefundReason('');
                                                setRefundError('');
                                              },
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
                  })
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
              Payments lifecycle status board • Click card to view allocation & receipts
            </span>
            <span className="font-mono text-[11px] font-semibold">{payments.length} Payments</span>
          </div>
          <KanbanBoard
            columns={paymentsKanbanColumns}
            addTaskLabel="Record Payment"
            label="Payments Board"
            onAddTask={openCreatePayment}
            onTaskClick={(task) => {
              openPaymentDetail(task.id);
            }}
          />
        </div>
      )}

      {/* 3. ICON GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {paginatedPayments.map((p) => (
            <div
              key={p.id}
              onClick={() => openPaymentDetail(p.id)}
              className="bg-card border border-border rounded-xl p-4 shadow-2xs hover:border-violet-500/50 cursor-pointer transition-all space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-9 w-9 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                  <CreditCard className="h-5 w-5" />
                </div>
                {getStatusBadge(p.status)}
              </div>
              <div>
                <div className="font-mono text-xs font-semibold text-violet-700 dark:text-violet-400">
                  {p.payment_number}
                </div>
                <div className="text-sm font-bold text-foreground truncate mt-0.5">{p.customer_name}</div>
              </div>
              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{p.payment_method}</span>
                <span className="font-mono text-sm font-bold text-foreground">
                  ₹{parseFloat(p.amount as any).toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewMode !== 'kanban' && (
        <ListPaginationBar
          page={payPage}
          pageCount={payPageCount}
          total={payTotal}
          pageSize={payPageSize}
          onPageChange={setPayPage}
          onPageSizeChange={setPayPageSize}
          entityLabel="payments"
        />
      )}

      {/* Refund Modal */}
      {refundingPayment && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card w-full max-w-md rounded-xl border border-border shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2 text-rose-600">
                <RotateCcw className="h-4 w-4" />
                <h3 className="text-sm font-bold text-foreground">Refund Payment</h3>
              </div>
              <button
                onClick={() => setRefundingPayment(null)}
                className="text-muted-foreground hover:text-foreground text-xs"
              >
                ✕
              </button>
            </div>

            {refundError && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-md text-xs text-rose-700 dark:text-rose-300">
                {refundError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-muted-foreground">Original Payment:</span>
                <div className="font-semibold text-foreground font-mono mt-0.5">
                  {refundingPayment.payment_number} — ₹{parseFloat(refundingPayment.amount as any).toFixed(2)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Refund Amount (₹) <span className="text-rose-500">*</span>
                </label>
                <Input
                  type="number"
                  step="0.01"
                  max={refundingPayment.amount}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="text-xs h-9 font-semibold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Refund Reason <span className="text-rose-500">*</span>
                </label>
                <Input
                  placeholder="e.g. Returned batch of millets"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="text-xs h-9"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1">
                  Bank Reference / UTR
                </label>
                <Input
                  placeholder="e.g. REF-UTR-8822"
                  value={refundRef}
                  onChange={(e) => setRefundRef(e.target.value)}
                  className="text-xs h-9"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button
                size="sm"
                onClick={handleProcessRefund}
                disabled={refundSubmitting || !refundReason.trim()}
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-xs"
              >
                {refundSubmitting ? 'Processing...' : 'Confirm Refund'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRefundingPayment(null)}
                className="text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedPaymentIds.size}
        entityLabel="payments"
        onClearSelection={() => setSelectedPaymentIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = displayedPayments.filter((p) => selectedPaymentIds.has(p.id));
            openQuickReminder({
              targets: selected.map((p) => ({
                sourceType: 'PAYMENT',
                sourceId: p.id,
                recordLabel: `${p.payment_number} · ${p.customer_name}`,
              })),
            });
          }}
          disabled={bulkProcessing}
        >
          Add Reminder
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
        title="Delete Selected Payments?"
        description={`Move ${selectedPaymentIds.size} selected payment(s) to the Recycle Bin? Linked invoice balances will be reverted. You can restore payments later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeletePayments}
      />

      {/* Document Settings Slide-over Drawer */}
      <DocumentSettingsModal
        isOpen={isDocumentSettingsOpen}
        onClose={() => setIsDocumentSettingsOpen(false)}
        token={token}
        companyId={companyId}
        moduleKey="PAYMENTS"
      />
    </div>
  );
}
