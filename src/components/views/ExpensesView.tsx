import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Plus,
  Search,
  RefreshCw,
  Building2,
  DollarSign,
  ArrowLeft,
  Check,
  Calendar,
  AlertCircle,
  Eye,
  Tag,
  Filter,
  CheckCircle2,
  TrendingDown,
  FileSpreadsheet,
  Settings,
  Download,
  Edit,
  Trash2,
  FileText,
  BellPlus,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { RecordRemindersPanel } from '@/components/common/RecordRemindersPanel';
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
import { QuickEditField } from '@/components/common/QuickEditField';
import { RecordFieldRow } from '@/components/common/RecordFieldRow';
import { quickEditRecord } from '@/lib/quickEditApi';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { PurchaseBillsPanel } from '@/components/common/PurchaseBillsPanel';

interface ExpenseCategory {
  id: string;
  name: string;
  description?: string;
  is_tax_deductible: boolean;
}

interface Expense {
  id: string;
  expense_number: string;
  category_id?: string;
  category_name: string;
  vendor_id?: string;
  vendor_name?: string;
  amount: string | number;
  tax_amount: string | number;
  total_amount: string | number;
  payment_method: string;
  payment_account_name?: string;
  reference_number?: string;
  expense_date: string;
  receipt_url?: string;
  notes?: string;
  status: 'DRAFT' | 'PAID' | 'CANCELLED';
  created_at: string;
}

interface ExpensesViewProps {
  token: string;
  companyId: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
  initialExpenseId?: string;
}

const EXPENSE_COLUMNS: ColumnDefinition[] = [
  { key: 'expense_number', label: 'Expense #', required: true, defaultVisible: true },
  { key: 'category_name', label: 'Category', required: true, defaultVisible: true },
  { key: 'vendor_name', label: 'Vendor / Payee', defaultVisible: true },
  { key: 'amount', label: 'Pre-Tax (₹)', defaultVisible: true },
  { key: 'tax_amount', label: 'Tax (₹)', defaultVisible: true },
  { key: 'total_amount', label: 'Total Amount (₹)', required: true, defaultVisible: true },
  { key: 'payment_method', label: 'Method', defaultVisible: true },
  { key: 'expense_date', label: 'Date', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

export function ExpensesView({
  token,
  companyId,
  roles = [],
  permissions = [],
  initialCreate = false,
  createTrigger,
  initialExpenseId,
}: ExpensesViewProps) {
  useUserDateTimePreferences();
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [activeSection, setActiveSection] = useState<'expenses' | 'bills'>('expenses');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Full-Page Creator State (NO POPUPS)
  const isHashCreate = typeof window !== 'undefined' && (
    window.location.hash === '#/expenses/new' ||
    window.location.hash === '#/expenses/create' ||
    window.location.hash.startsWith('#/expenses/new?')
  );
  const [isCreating, setIsCreating] = useState(initialCreate || isHashCreate);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setEditingExpenseId(null);
      setSelectedExpense(null);
    }
  }, [initialCreate, createTrigger]);

  const openCreateExpense = () => {
    setIsCreating(true);
    setEditingExpenseId(null);
    setSelectedExpense(null);
    if (typeof window !== 'undefined' && !window.location.hash.includes('/expenses/create') && !window.location.hash.includes('/expenses/new')) {
      window.history.pushState({ tab: 'expenses', isCreate: true }, '', '#/expenses/create');
    }
  };

  const closeCreateExpense = () => {
    setIsCreating(false);
    setEditingExpenseId(null);
    setSelectedExpense(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'expenses' }, '', '#/expenses');
    }
  };

  const handleEditExpense = (exp: Expense) => {
    setEditingExpenseId(exp.id);
    setVendorName(exp.vendor_name || '');
    setAmount(String(exp.amount || ''));
    setTaxAmount(String(exp.tax_amount || '0.00'));
    setPaymentMethod(exp.payment_method || 'CASH');
    setReferenceNumber(exp.reference_number || '');
    if (exp.expense_date) setExpenseDate(exp.expense_date);
    setNotes(exp.notes || '');
    if (exp.category_id) setCatId(exp.category_id);
    setSelectedExpense(null);
    setIsCreating(true);
    if (typeof window !== 'undefined') {
      const targetId = (exp as any).org_record_id || (exp as any).public_id || exp.id;
      const targetHash = `#/expenses/${targetId}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'expenses', expenseId: targetId, isEdit: true }, '', targetHash);
      }
    }
  };

  const openExpenseDetail = (exp: Expense, replaceHistory = false) => {
    setSelectedExpense(exp);
    setIsCreating(false);
    setEditingExpenseId(null);
    if (typeof window !== 'undefined') {
      const targetId = (exp as any).org_record_id || (exp as any).public_id || exp.id;
      const targetHash = `#/expenses/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'expenses', expenseId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'expenses', expenseId: targetId }, '', targetHash);
      }
    }
  };

  const closeExpenseDetail = () => {
    setSelectedExpense(null);
    setEditingExpenseId(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'expenses' }, '', '#/expenses');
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
      if (first !== 'expenses' && first !== 'expense') return;

      if (parts[1] === 'create' || parts[1] === 'new') {
        setIsCreating(true);
        setSelectedExpense(null);
        setEditingExpenseId(null);
      } else if (parts[1]) {
        const id = parts[1];
        const isEdit = parts[2] === 'edit' || window.location.hash.endsWith('/edit');
        setExpenses((currentExpenses) => {
          const found = currentExpenses.find(
            (e) =>
              String(e.id) === String(id) ||
              String((e as any).org_record_id) === String(id) ||
              String((e as any).public_id) === String(id)
          );
          if (found) {
            if (isEdit) {
              handleEditExpense(found);
            } else {
              setIsCreating(false);
              setEditingExpenseId(null);
              setSelectedExpense(found);
            }
          } else if (token) {
            fetch(`/api/v1/expenses/${id}`, {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => r.json())
              .then((d) => {
                if (d.data) {
                  if (isEdit) {
                    handleEditExpense(d.data);
                  } else {
                    setIsCreating(false);
                    setEditingExpenseId(null);
                    setSelectedExpense(d.data);
                  }
                }
              })
              .catch(() => {});
          }
          return currentExpenses;
        });
      } else {
        setIsCreating(false);
        setSelectedExpense(null);
        setEditingExpenseId(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);

    if (initialExpenseId && token) {
      const isEdit = typeof window !== 'undefined' && window.location.hash.includes('/edit');
      fetch(`/api/v1/expenses/${initialExpenseId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) {
            if (isEdit) {
              handleEditExpense(d.data);
            } else {
              setSelectedExpense(d.data);
            }
          }
        })
        .catch(() => {});
    } else {
      syncFromLocation();
    }

    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [token, initialExpenseId]);

  // New Category inline toggle
  const [showNewCatInput, setShowNewCatInput] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  // Form State
  const [catId, setCatId] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [amount, setAmount] = useState('');
  const [taxAmount, setTaxAmount] = useState('0.00');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isDocumentSettingsOpen, setIsDocumentSettingsOpen] = useState(false);

  const isFormDirty =
    vendorName.trim() !== '' ||
    amount.trim() !== '' ||
    referenceNumber.trim() !== '' ||
    notes.trim() !== '';

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_expenses') as ViewMode) || 'table';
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
    viewKey: 'expenses',
    columns: EXPENSE_COLUMNS,
    entityType: 'EXPENSES',
    token,
  });

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_expenses', mode);
    } catch {}
  };

  const handleColumnsChange = (cols: string[]) => {
    setVisibleColumns(cols);
    try {
      localStorage.setItem('view_cols_expenses', JSON.stringify(cols));
    } catch {}
  };

  const loadCategories = async () => {
    try {
      const res = await fetch('/api/v1/expenses/categories', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setCategories(json.data || []);
        if (json.data?.length > 0 && !catId) {
          setCatId(json.data[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load expense categories:', err);
    }
  };

  const displayedExpenses = React.useMemo(() => {
    return expenses.filter((e) => evaluateRecordAgainstCriteria(e, activeSavedView?.criteria, 'EXPENSES'));
  }, [expenses, activeSavedView]);

  const {
    page: expPage,
    setPage: setExpPage,
    pageSize: expPageSize,
    setPageSize: setExpPageSize,
    pageCount: expPageCount,
    total: expTotal,
    paginatedItems: paginatedExpenses,
  } = usePagination(displayedExpenses, 'expenses');

  // Multi-select & Bulk operations
  const [selectedExpenseIds, setSelectedExpenseIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setSelectedExpenseIds(new Set());
  }, [activeSavedView]);

  const toggleSelectExpense = (id: string) => {
    setSelectedExpenseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedExpenses.map((e) => e.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedExpenseIds.has(id));
    setSelectedExpenseIds((prev) => {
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

  const handleBulkDeleteExpenses = async () => {
    if (selectedExpenseIds.size === 0) return;
    const ids = Array.from(selectedExpenseIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/expenses/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} expense(s) to Recycle Bin.`);
      setSelectedExpenseIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadExpenses();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedExpenseIds.size === 0) return;
    const selected = displayedExpenses.filter((e) => selectedExpenseIds.has(e.id));
    const rows = selected.map((e) => ({
      'Expense #': e.expense_number,
      Category: e.category_name,
      Vendor: e.vendor_name || 'Direct',
      Amount: e.amount,
      GST: e.tax_amount,
      Total: e.total_amount,
      Method: e.payment_method,
      'Ref #': e.reference_number || '',
      Date: e.expense_date,
      Status: e.status,
    }));
    exportToCSV(`expenses_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} expenses to CSV.`);
  };

  const expensesKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const paidTasks: KanbanTask[] = [];
    const draftTasks: KanbanTask[] = [];
    const cancelledTasks: KanbanTask[] = [];

    displayedExpenses.forEach((e) => {
      const task: KanbanTask = {
        id: e.id,
        title: `${e.expense_number} • ₹${parseFloat(e.total_amount as any).toFixed(2)}`,
        note: `${e.category_name} • ${e.vendor_name || 'Direct'}`,
        priority: e.status === 'PAID' ? 'normal' : e.status === 'DRAFT' ? 'high' : 'low',
        category: e.category_name,
        icon: 'docs',
        due: formatAppDate(e.expense_date),
        metadata: {
          expense: e,
        },
      };

      if (e.status === 'PAID') paidTasks.push(task);
      else if (e.status === 'CANCELLED') cancelledTasks.push(task);
      else draftTasks.push(task);
    });

    return [
      {
        id: 'PAID',
        name: 'Paid & Settled',
        accent: 'emerald',
        tasks: paidTasks,
      },
      {
        id: 'DRAFT',
        name: 'Draft Expenses',
        accent: 'amber',
        tasks: draftTasks,
      },
      {
        id: 'CANCELLED',
        name: 'Cancelled',
        accent: 'slate',
        tasks: cancelledTasks,
      },
    ];
  }, [expenses]);

  const loadExpenses = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/expenses?limit=1000&`;
      if (categoryFilter !== 'ALL') url += `categoryId=${categoryFilter}&`;
      if (statusFilter !== 'ALL') url += `status=${statusFilter}&`;
      if (search.trim()) url += `search=${encodeURIComponent(search.trim())}&`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setExpenses(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load expenses:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, [companyId]);

  useEffect(() => {
    loadExpenses();
  }, [categoryFilter, statusFilter, companyId]);

  const handleCreateCategory = async () => {
    if (!newCatName.trim()) return;
    try {
      const res = await fetch('/api/v1/expenses/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: newCatName.trim() }),
      });
      if (res.ok) {
        const json = await res.json();
        setCategories((prev) => [...prev, json.data]);
        setCatId(json.data.id);
        setNewCatName('');
        setShowNewCatInput(false);
      }
    } catch (err) {
      console.error('Failed to create category:', err);
    }
  };

  const calculatedTotal = (parseFloat(amount || '0') + parseFloat(taxAmount || '0')).toFixed(2);

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseFloat(amount);
    if (!amount || !Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setCreateError('Please enter a positive expense amount.');
      notifyError('Please enter a positive expense amount.');
      return;
    }
    const parsedTax = taxAmount.trim() === '' ? 0 : parseFloat(taxAmount);
    if (!Number.isFinite(parsedTax) || parsedTax < 0) {
      setCreateError('Tax amount cannot be negative.');
      notifyError('Tax amount cannot be negative.');
      return;
    }

    setSubmitting(true);
    setCreateError('');

    try {
      const matchedCat = categories.find((c) => c.id === catId);
      const isUpdating = !!editingExpenseId;
      const endpoint = isUpdating ? `/api/v1/expenses/${editingExpenseId}` : '/api/v1/expenses';
      const method = isUpdating ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          categoryId: catId || null,
          categoryName: matchedCat?.name || 'Operational Expense',
          vendorName: vendorName.trim(),
          amount: parseFloat(amount),
          taxAmount: parseFloat(taxAmount || '0'),
          paymentMethod,
          referenceNumber: referenceNumber.trim() || null,
          expenseDate: expenseDate || null,
          notes: notes.trim(),
          status: 'PAID',
        }),
      });

      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json?.data) {
          openExpenseDetail(json.data, true);
        } else {
          closeCreateExpense();
        }
        setAmount('');
        setTaxAmount('0.00');
        setVendorName('');
        setReferenceNumber('');
        setNotes('');
        setEditingExpenseId(null);
        const expNum = json.data?.expense_number || '';
        const msg = isUpdating
          ? (expNum ? `Expense ${expNum} updated successfully!` : 'Expense updated successfully!')
          : (expNum ? `Expense ${expNum} recorded successfully!` : 'Expense recorded successfully!');
        notifySuccess(msg);
        loadExpenses();
      } else {
        const errJson = await res.json();
        const msg = errJson.error?.message || (isUpdating ? 'Failed to update expense.' : 'Failed to record expense.');
        setCreateError(msg);
        notifyError(msg);
      }
    } catch (err: any) {
      const msg = err.message || 'Network error saving expense.';
      setCreateError(msg);
      notifyError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (exp: Expense) => {
    try {
      const res = await fetch(`/api/v1/expenses/${exp.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete expense');
      notifySuccess(`Expense ${exp.expense_number} deleted successfully.`);
      if (selectedExpense?.id === exp.id) {
        setSelectedExpense(null);
      }
      loadExpenses();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete expense');
    }
  };

  // Metrics
  const totalExpensesAmount = expenses.reduce((acc, e) => acc + parseFloat(e.total_amount as any || 0), 0);
  const totalTaxAmount = expenses.reduce((acc, e) => acc + parseFloat(e.tax_amount as any || 0), 0);

  // -------------------------------------------------------------
  // FULL PAGE EXPENSE DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedExpense && !isCreating) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeExpenseDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Expenses</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <Receipt className="h-4 w-4 text-indigo-600 shrink-0" />
                <h1 className="text-base font-bold text-foreground truncate">{selectedExpense.expense_number}</h1>
                <Badge tone="outline" className="text-[10px] font-mono">
                  {selectedExpense.status}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Expense', message: `Are you sure you want to delete expense #${selectedExpense.expense_number}?`, confirmLabel: 'Delete' })) {
                    handleDeleteExpense(selectedExpense);
                    closeExpenseDetail();
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  openQuickReminder({
                    sourceType: 'EXPENSE',
                    sourceId: selectedExpense.id,
                    recordLabel: `${selectedExpense.expense_number} · ${selectedExpense.category_name}`,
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
                  const toEdit = selectedExpense;
                  closeExpenseDetail();
                  handleEditExpense(toEdit);
                }}
                className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Expense</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div>
              <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Expense Category</div>
              <h2 className="text-xl font-bold text-foreground mt-0.5">{selectedExpense.category_name}</h2>
              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                <span className="font-mono text-primary font-semibold">Expense #: {selectedExpense.expense_number}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <span>Vendor:</span>
                  <QuickEditField
                    label="Vendor / Payee"
                    value={selectedExpense.vendor_name || ''}
                    emptyText="Direct Payee"
                    displayClassName="font-medium text-foreground"
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { vendorName: val });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <span>Date:</span>
                  <QuickEditField
                    label="Expense Date"
                    type="date"
                    clearable={false}
                    value={selectedExpense.expense_date}
                    displayValue={formatAppDate(selectedExpense.expense_date)}
                    displayClassName="font-medium text-foreground"
                    onSave={async (val) => {
                      if (!val) return;
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { expenseDate: val });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <span>Status:</span>
                  <QuickEditField
                    label="Expense Status"
                    type="select"
                    value={selectedExpense.status}
                    options={[
                      { value: 'DRAFT', label: 'DRAFT' },
                      { value: 'PAID', label: 'PAID' },
                      { value: 'CANCELLED', label: 'CANCELLED' },
                    ]}
                    displayClassName="font-semibold text-foreground"
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { status: val });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/20 text-right min-w-[170px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Total Amount</div>
              <div className="font-mono text-2xl font-bold text-indigo-600 mt-0.5">
                ₹{parseFloat(selectedExpense.total_amount as any).toFixed(2)}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Tax: ₹{parseFloat(selectedExpense.tax_amount as any).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-emerald-600" /> Commercial Breakdown
              </h3>
              <div className="space-y-2.5 text-xs">
                <RecordFieldRow label="Base Amount">
                  <QuickEditField
                    label="Base Amount"
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={parseFloat(selectedExpense.amount as any)}
                    displayValue={`₹${parseFloat(selectedExpense.amount as any).toFixed(2)}`}
                    displayClassName="font-mono font-bold text-foreground"
                    validate={(val) => {
                      const num = Number(val);
                      return Number.isNaN(num) || num <= 0 ? 'Must be greater than 0' : null;
                    }}
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { amount: Number(val) });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Tax Amount">
                  <QuickEditField
                    label="Tax Amount"
                    type="number"
                    min={0}
                    step="0.01"
                    value={parseFloat(selectedExpense.tax_amount as any)}
                    displayValue={`₹${parseFloat(selectedExpense.tax_amount as any).toFixed(2)}`}
                    displayClassName="font-mono font-semibold text-foreground"
                    validate={(val) => {
                      const num = Number(val);
                      return Number.isNaN(num) || num < 0 ? 'Cannot be negative' : null;
                    }}
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { taxAmount: val === '' ? 0 : Number(val) });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Total Paid">
                  <span className="font-mono font-bold text-indigo-600 text-sm">₹{parseFloat(selectedExpense.total_amount as any).toFixed(2)}</span>
                </RecordFieldRow>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" /> Payment &amp; Reference Audit
              </h3>
              <div className="space-y-2.5 text-xs">
                <RecordFieldRow label="Payment Mode">
                  <QuickEditField
                    label="Payment Mode"
                    type="select"
                    value={selectedExpense.payment_method}
                    options={[
                      { value: 'CASH', label: 'CASH' },
                      { value: 'UPI', label: 'UPI' },
                      { value: 'BANK_TRANSFER', label: 'BANK_TRANSFER' },
                      { value: 'CARD', label: 'CARD' },
                      { value: 'CHEQUE', label: 'CHEQUE' },
                      { value: 'OTHER', label: 'OTHER' },
                    ]}
                    displayClassName="font-semibold text-foreground"
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { paymentMethod: val });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Reference / UTR">
                  <QuickEditField
                    label="Reference / UTR"
                    value={selectedExpense.reference_number || ''}
                    displayClassName="font-mono font-medium text-foreground"
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { referenceNumber: val });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                  />
                </RecordFieldRow>
                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground block text-[11px] mb-1">Notes:</span>
                  <QuickEditField
                    label="Expense Notes"
                    type="textarea"
                    value={selectedExpense.notes || ''}
                    emptyText="Click to add expense notes"
                    displayClassName="text-foreground leading-relaxed whitespace-pre-wrap"
                    onSave={async (val) => {
                      const updated = await quickEditRecord<Expense>(`/api/v1/expenses/${selectedExpense.id}`, token, companyId, { notes: val });
                      setSelectedExpense((prev) => (prev ? { ...prev, ...updated } : prev));
                      setExpenses((prev) => prev.map((ex) => (ex.id === selectedExpense.id ? { ...ex, ...updated } : ex)));
                      notifySuccess('Expense updated.');
                    }}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          <RecordRemindersPanel
            token={token}
            companyId={companyId}
            sourceType="EXPENSE"
            sourceId={selectedExpense.id}
            recordLabel={`${selectedExpense.expense_number} · ${selectedExpense.category_name}`}
          />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // FULL PAGE EXPENSE CREATOR (NO POPUPS)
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
              onClick={closeCreateExpense}
              className="h-9 w-9 p-0 rounded-lg cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <div className="p-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-lg">
                  <Receipt className="h-5 w-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  Record Business Expense
                </h1>
                <Badge tone="outline" className="bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200/60 dark:border-rose-800/40 font-mono text-xs">
                  Phase 8 Operations
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Record factory operations, raw material purchases, logistics, and utilities with full GST input tax credit tracking.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleRecordExpense}
              disabled={submitting || !isFormDirty || !amount.trim()}
              className="btn-save font-semibold text-xs gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Saving...' : 'Save Expense'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={closeCreateExpense}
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
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Tag className="h-4 w-4 text-indigo-600" /> Expense Classification
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-foreground">
                      Category <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCatInput(!showNewCatInput)}
                      className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      {showNewCatInput ? 'Select Existing' : '+ New Category'}
                    </button>
                  </div>

                  {showNewCatInput ? (
                    <div className="flex items-center gap-1.5">
                      <Input
                        placeholder="Category name..."
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="text-xs h-9"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleCreateCategory}
                        className="btn-save h-9 px-3 text-xs"
                      >
                        Add
                      </Button>
                    </div>
                  ) : (
                    <select
                      value={catId}
                      onChange={(e) => setCatId(e.target.value)}
                      className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Vendor / Payee
                  </label>
                  <Input
                    placeholder="e.g. Madurai Industrial Estates"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Pre-Tax Base Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="text-xs h-9 font-semibold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    GST / Tax Amount (₹)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="CARD">Corporate Card</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Reference / Invoice / UTR #
                  </label>
                  <Input
                    placeholder="e.g. BILL-9922 or UTR-3321"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Expense Date
                  </label>
                  <DatePicker
                    value={expenseDate}
                    onChange={(val) => setExpenseDate(val)}
                    size="md"
                    placeholder="Select expense date"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Notes / Description
                  </label>
                  <Input
                    placeholder="e.g. Monthly factory lease payment"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-indigo-600" /> Expense Summary
              </h2>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Pre-Tax Amount:</span>
                  <span className="font-mono font-bold text-foreground">₹{parseFloat(amount || '0').toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">GST / Tax:</span>
                  <span className="font-mono font-semibold text-muted-foreground">+ ₹{parseFloat(taxAmount || '0').toFixed(2)}</span>
                </div>
                <div className="flex justify-between py-2 bg-indigo-50/60 dark:bg-indigo-950/30 px-2 rounded-lg">
                  <span className="font-semibold text-indigo-900 dark:text-indigo-300">Total Payable:</span>
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 text-base">
                    ₹{calculatedTotal}
                  </span>
                </div>
              </div>

              <Button
                size="sm"
                onClick={handleRecordExpense}
                disabled={submitting || !isFormDirty || parseFloat(amount || '0') <= 0}
                className="btn-save w-full font-semibold text-xs shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? 'Saving...' : 'Confirm & Save Expense'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // LIST VIEW
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-lg">
              <Receipt className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Business Expenses</h1>
            <Badge tone="outline" className="font-mono text-xs bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200/60 dark:border-rose-800/40">
              Phase 8 Operations
            </Badge>

            <ModuleViewsDropdown
              entityType="EXPENSES"
              token={token}
              roles={roles}
              permissions={permissions}
              records={expenses}
              activeViewId={activeSavedView?.id || null}
              onViewChange={setActiveSavedView}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Record operating expenditures, facility rentals, raw materials procurement, and tax deductions.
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
            onClick={openCreateExpense}
            className="btn-save h-8 text-xs font-semibold shadow-xs gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Record Expense
          </Button>
        </div>
      </div>

      {/* Section Switcher: Direct Expenses vs Multi-Line Purchase Bills */}
      <div className="flex items-center gap-1.5 border-b border-border pb-2.5">
        <button
          type="button"
          onClick={() => setActiveSection('expenses')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'expenses'
              ? 'bg-primary text-primary-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
          }`}
        >
          Direct Expenses
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('bills')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeSection === 'bills'
              ? 'bg-primary text-primary-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
          }`}
        >
          Purchase Bills &amp; Payables
        </button>
      </div>

      {activeSection === 'bills' ? (
        <PurchaseBillsPanel token={token} companyId={companyId} />
      ) : (
        <>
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

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Total Operating Expenses</div>
          <div className="text-xl font-bold text-foreground mt-1 font-mono">
            ₹{totalExpensesAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
            <TrendingDown className="h-3 w-3 text-rose-500" /> Total expenditures recorded
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Input Tax Credit / Deductible</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
            ₹{totalTaxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            GST input credit available
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Active Categories</div>
          <div className="text-xl font-bold text-foreground mt-1 font-mono">
            {categories.length}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Configured cost centers
          </div>
        </div>
      </div>

      {/* Filter & ViewMode Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search expenses..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadExpenses()}
              className="pl-8 text-xs h-8"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="DRAFT">Draft</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <Button
            size="sm"
            variant="ghost"
            onClick={loadExpenses}
            className="h-8 w-8 p-0"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        <ViewModeBar
          viewKey="expenses"
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          columns={EXPENSE_COLUMNS}
          visibleColumns={visibleColumns}
          columnOrder={columnOrder}
          onVisibleColumnsChange={handleColumnsChange}
          onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
          entityType="EXPENSES"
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
                        paginatedExpenses.length > 0 && paginatedExpenses.every((e) => selectedExpenseIds.has(e.id))
                          ? true
                          : paginatedExpenses.some((e) => selectedExpenseIds.has(e.id))
                          ? 'indeterminate'
                          : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all expenses"
                    />
                  </th>
                  {orderedVisibleColumns.map((colKey) => {
                    const headerMap: Record<string, { label: string; className?: string }> = {
                      expense_number: { label: 'Expense #', className: 'p-3 text-left' },
                      category_name: { label: 'Category', className: 'p-3 text-left' },
                      vendor_name: { label: 'Vendor', className: 'p-3 text-left' },
                      amount: { label: 'Pre-Tax (₹)', className: 'p-3 text-right' },
                      tax_amount: { label: 'Tax (₹)', className: 'p-3 text-right' },
                      total_amount: { label: 'Total (₹)', className: 'p-3 text-right' },
                      payment_method: { label: 'Method', className: 'p-3 text-left' },
                      expense_date: { label: 'Date', className: 'p-3 text-left' },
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
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={orderedVisibleColumns.length + 1} className="p-8 text-center text-muted-foreground">
                      No expenses found. Click "Record Expense" to add operating expenditures.
                    </td>
                  </tr>
                ) : (
                  paginatedExpenses.map((e) => {
                    const isSelected = selectedExpenseIds.has(e.id);
                    return (
                    <tr
                      key={e.id}
                      onClick={() => openExpenseDetail(e)}
                      className={cn(
                        "hover:bg-muted/30 transition-colors cursor-pointer",
                        isSelected && "bg-primary/5 dark:bg-primary/10"
                      )}
                    >
                      <td className="p-3 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectExpense(e.id)}
                          aria-label={`Select expense ${e.expense_number}`}
                        />
                      </td>
                      {orderedVisibleColumns.map((colKey) => {
                        switch (colKey) {
                          case 'expense_number':
                            return (
                              <td key={colKey} className="p-3 font-mono font-medium text-rose-700 dark:text-rose-400">
                                {e.expense_number}
                              </td>
                            );
                          case 'category_name':
                            return (
                              <td key={colKey} className="p-3 font-medium text-foreground">{e.category_name}</td>
                            );
                          case 'vendor_name':
                            return (
                              <td key={colKey} className="p-3 text-muted-foreground">{e.vendor_name || '—'}</td>
                            );
                          case 'amount':
                            return (
                              <td key={colKey} className="p-3 text-right font-mono">₹{parseFloat(e.amount as any).toFixed(2)}</td>
                            );
                          case 'tax_amount':
                            return (
                              <td key={colKey} className="p-3 text-right font-mono text-muted-foreground">₹{parseFloat(e.tax_amount as any).toFixed(2)}</td>
                            );
                          case 'total_amount':
                            return (
                              <td key={colKey} className="p-3 text-right font-mono font-bold text-foreground">
                                ₹{parseFloat(e.total_amount as any).toFixed(2)}
                              </td>
                            );
                          case 'payment_method':
                            return (
                              <td key={colKey} className="p-3 text-muted-foreground">{e.payment_method}</td>
                            );
                          case 'expense_date':
                            return (
                              <td key={colKey} className="p-3 text-muted-foreground">{formatAppDate(e.expense_date)}</td>
                            );
                          case 'status':
                            return (
                              <td key={colKey} className="p-3">
                                <Badge className="bg-emerald-600 text-white font-mono text-[11px]">{e.status}</Badge>
                              </td>
                            );
                          case 'actions':
                            return (
                              <td key={colKey} className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end">
                                  <RowActionMenu
                                    onView={() => openExpenseDetail(e)}
                                    viewLabel="View Expense"
                                    onEdit={() => handleEditExpense(e)}
                                    editLabel="Edit Expense"
                                    onDelete={() => handleDeleteExpense(e)}
                                    deleteLabel="Delete Expense"
                                    deleteConfirmMessage={`Are you sure you want to delete expense ${e.expense_number || e.vendor_name}?`}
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
              Expenses settlement lifecycle • Click card to view details
            </span>
            <span className="font-mono text-[11px] font-semibold">{expenses.length} Expenses</span>
          </div>
          <KanbanBoard
            columns={expensesKanbanColumns}
            addTaskLabel="Record Expense"
            label="Expenses Board"
            onAddTask={openCreateExpense}
            onTaskClick={(task) => {
              const exp = expenses.find((e) => e.id === task.id);
              if (exp) openExpenseDetail(exp);
            }}
          />
        </div>
      )}

      {/* 3. ICON GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {paginatedExpenses.map((e) => (
            <div
              key={e.id}
              onClick={() => openExpenseDetail(e)}
              className="bg-card border border-border rounded-xl p-4 shadow-2xs hover:border-rose-500/50 cursor-pointer transition-all space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-9 w-9 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Receipt className="h-5 w-5" />
                </div>
                <Badge className="bg-emerald-600 text-white font-mono text-[11px]">{e.status}</Badge>
              </div>
              <div>
                <div className="font-mono text-xs font-semibold text-rose-700 dark:text-rose-400">
                  {e.expense_number}
                </div>
                <div className="text-sm font-bold text-foreground truncate mt-0.5">{e.category_name}</div>
                <div className="text-xs text-muted-foreground truncate">{e.vendor_name || 'Direct Payee'}</div>
              </div>
              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{e.payment_method}</span>
                <span className="font-mono text-sm font-bold text-foreground">
                  ₹{parseFloat(e.total_amount as any).toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewMode !== 'kanban' && (
        <ListPaginationBar
          page={expPage}
          pageCount={expPageCount}
          total={expTotal}
          pageSize={expPageSize}
          onPageChange={setExpPage}
          onPageSizeChange={setExpPageSize}
          entityLabel="expenses"
        />
      )}

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedExpenseIds.size}
        entityLabel="expenses"
        onClearSelection={() => setSelectedExpenseIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = displayedExpenses.filter((e) => selectedExpenseIds.has(e.id));
            openQuickReminder({
              targets: selected.map((e) => ({
                sourceType: 'EXPENSE',
                sourceId: e.id,
                recordLabel: `${e.expense_number} · ${e.category_name}`,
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
        title="Delete Selected Expenses?"
        description={`Move ${selectedExpenseIds.size} selected expense(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteExpenses}
      />

      {/* Document Settings Slide-over Drawer */}
      <DocumentSettingsModal
        isOpen={isDocumentSettingsOpen}
        onClose={() => setIsDocumentSettingsOpen(false)}
        token={token}
        companyId={companyId}
        moduleKey="EXPENSES"
      />
        </>
      )}
    </div>
  );
}
