import React, { useState, useEffect } from 'react';
import {
  ShoppingBag,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Clock,
  CheckCircle2,
  Truck,
  Package,
  DollarSign,
  X,
  Calendar,
  AlertCircle,
  Eye,
  Check,
  ArrowLeft,
  ChevronRight,
  User,
  Settings,
  Download,
  CheckCircle,
  Trash2,
  Edit,
  ShoppingCart,
  BellPlus,
  Mail,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { openEmailCompose } from '@/lib/emailCompose';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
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
import { QuickEditField } from '@/components/common/QuickEditField';
import { quickEditRecord } from '@/lib/quickEditApi';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { useListViewColumns } from '@/lib/listViewLayout';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  order_date: string;
  due_date: string | null;
  status: 'DRAFT' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  payment_status: 'UNPAID' | 'PARTIAL' | 'PAID';
  subtotal: string | number;
  tax_total: string | number;
  total_amount: string | number;
  items_count: number;
  notes?: string;
  created_at: string;
}

interface OrdersViewProps {
  token: string;
  companyId: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
  initialOrderId?: string;
}

const ORDER_COLUMNS: ColumnDefinition[] = [
  { key: 'order_number', label: 'Order #', required: true, defaultVisible: true },
  { key: 'customer_name', label: 'Customer', required: true, defaultVisible: true },
  { key: 'order_date', label: 'Order Date', defaultVisible: true },
  { key: 'due_date', label: 'Delivery Date', defaultVisible: true },
  { key: 'items_count', label: 'Items', defaultVisible: true },
  { key: 'total_amount', label: 'Total (₹)', defaultVisible: true },
  { key: 'payment_status', label: 'Payment', defaultVisible: true },
  { key: 'status', label: 'Fulfillment Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

export function OrdersView({ token, companyId, roles = [], permissions = [], initialCreate = false, createTrigger, initialOrderId }: OrdersViewProps) {
  useUserDateTimePreferences();
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  
  // Full-page Create Mode & Detail (registered in browser history)
  const isHashCreate = typeof window !== 'undefined' && (
    window.location.hash === '#/orders/new' ||
    window.location.hash === '#/orders/create' ||
    window.location.hash.startsWith('#/orders/new?')
  );
  const [isCreating, setIsCreating] = useState(initialCreate || isHashCreate);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setSelectedOrder(null);
    }
  }, [initialCreate, createTrigger]);

  const openCreateOrder = () => {
    setIsCreating(true);
    setSelectedOrder(null);
    if (typeof window !== 'undefined' && !window.location.hash.includes('/orders/create') && !window.location.hash.includes('/orders/new')) {
      window.history.pushState({ tab: 'orders', isCreate: true }, '', '#/orders/create');
    }
  };

  const closeCreateOrder = () => {
    setIsCreating(false);
    setSelectedOrder(null);
    setEditingOrder(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'orders' }, '', '#/orders');
    }
  };

  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editStatus, setEditStatus] = useState<string>('');
  const [editPaymentStatus, setEditPaymentStatus] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  const openOrderDetail = (ord: Order, replaceHistory = false) => {
    setSelectedOrder(ord);
    setIsCreating(false);
    setEditingOrder(null);
    if (typeof window !== 'undefined') {
      const targetId = (ord as any).org_record_id || (ord as any).public_id || ord.id;
      const targetHash = `#/orders/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'orders', orderId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'orders', orderId: targetId }, '', targetHash);
      }
    }
  };

  const openOrderEdit = (ord: Order) => {
    setSelectedOrder(ord);
    setIsCreating(false);
    setEditingOrder(ord);
    setEditStatus(ord.status);
    setEditPaymentStatus(ord.payment_status);
    setEditNotes(ord.notes || '');
    if (typeof window !== 'undefined') {
      const targetId = (ord as any).org_record_id || (ord as any).public_id || ord.id;
      const targetHash = `#/orders/${targetId}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'orders', orderId: targetId, isEdit: true }, '', targetHash);
      }
    }
  };

  const closeOrderEdit = () => {
    setEditingOrder(null);
    if (typeof window !== 'undefined' && selectedOrder) {
      const targetId = (selectedOrder as any).org_record_id || (selectedOrder as any).public_id || selectedOrder.id;
      window.history.replaceState({ tab: 'orders', orderId: targetId }, '', `#/orders/${targetId}`);
    }
  };

  const closeOrderDetail = () => {
    setSelectedOrder(null);
    setEditingOrder(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'orders' }, '', '#/orders');
    }
  };

  const handleQuickEditOrder = async (orderId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<Order>(
      `/api/v1/orders/${orderId}`,
      token,
      companyId,
      patch
    );
    setSelectedOrder((prev) => (prev && prev.id === orderId ? { ...prev, ...updated } : prev));
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
    notifySuccess('Order updated.');
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSavingEdit(true);
    try {
      const targetId = (editingOrder as any).org_record_id || (editingOrder as any).public_id || editingOrder.id;
      const res = await fetch(`/api/v1/orders/${targetId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: editStatus,
          paymentStatus: editPaymentStatus,
          notes: editNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to update order');
      const updated = data.data;
      setSelectedOrder((prev) => (prev ? { ...prev, ...updated } : updated));
      setOrders((prev) => prev.map((o) => (o.id === editingOrder.id ? { ...o, ...updated } : o)));
      notifySuccess('Order updated successfully.');
      closeOrderEdit();
    } catch (err: any) {
      notifyError(err.message || 'Failed to update order');
    } finally {
      setSavingEdit(false);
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
      if (first !== 'orders' && first !== 'order') return;

      if (parts[1] === 'create' || parts[1] === 'new') {
        setIsCreating(true);
        setSelectedOrder(null);
        setEditingOrder(null);
      } else if (parts[1]) {
        const id = parts[1];
        const isEdit = parts[2] === 'edit' || window.location.hash.endsWith('/edit');
        setIsCreating(false);
        setOrders((currentOrders) => {
          const found = currentOrders.find(
            (o) =>
              String(o.id) === String(id) ||
              String((o as any).org_record_id) === String(id) ||
              String((o as any).public_id) === String(id)
          );
          if (found) {
            setSelectedOrder(found);
            if (isEdit) {
              setEditingOrder(found);
              setEditStatus(found.status);
              setEditPaymentStatus(found.payment_status);
              setEditNotes(found.notes || '');
            } else {
              setEditingOrder(null);
            }
          } else if (token) {
            fetch(`/api/v1/orders/${id}`, {
              headers: { Authorization: `Bearer ${token}` },
            })
              .then((r) => r.json())
              .then((d) => {
                if (d.data) {
                  setSelectedOrder(d.data);
                  if (isEdit) {
                    setEditingOrder(d.data);
                    setEditStatus(d.data.status);
                    setEditPaymentStatus(d.data.payment_status);
                    setEditNotes(d.data.notes || '');
                  } else {
                    setEditingOrder(null);
                  }
                }
              })
              .catch(() => {});
          }
          return currentOrders;
        });
      } else {
        setIsCreating(false);
        setSelectedOrder(null);
        setEditingOrder(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    syncFromLocation();
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);
  const [isDocumentSettingsOpen, setIsDocumentSettingsOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_orders') as ViewMode) || 'table';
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
    viewKey: 'orders',
    columns: ORDER_COLUMNS,
    entityType: 'ORDERS',
    token,
  });

  // Form State
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newSubtotal, setNewSubtotal] = useState('');
  const [newTaxRate, setNewTaxRate] = useState('5');
  const [newItemsCount, setNewItemsCount] = useState('2');
  const [newNotes, setNewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isFormDirty =
    newCustomerName.trim() !== '' ||
    newSubtotal.trim() !== '' ||
    newNotes.trim() !== '';

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_orders', mode);
    } catch {}
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/orders?`;
      if (statusFilter !== 'ALL') url += `status=${statusFilter}&`;
      if (search.trim()) url += `search=${encodeURIComponent(search.trim())}&`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const ords = json.data || [];
        setOrders(ords);
        const rawTarget = initialOrderId || (typeof window !== 'undefined' && window.location.hash.startsWith('#/orders/') && !window.location.hash.includes('/new') && !window.location.hash.includes('/create') ? window.location.hash.replace(/^#\/orders\//, '').split('?')[0].trim() : null);
        if (rawTarget) {
          const id = rawTarget.split('/')[0];
          const isEdit = rawTarget.includes('/edit');
          const found = ords.find((o: any) => String(o.id) === String(id) || String(o.org_record_id) === String(id) || String(o.public_id) === String(id));
          if (found) {
            setSelectedOrder(found);
            if (isEdit) {
              setEditingOrder(found);
              setEditStatus(found.status);
              setEditPaymentStatus(found.payment_status);
              setEditNotes(found.notes || '');
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const displayedOrders = React.useMemo(() => {
    return orders.filter((ord) => evaluateRecordAgainstCriteria(ord, activeSavedView?.criteria, 'ORDERS'));
  }, [orders, activeSavedView]);

  const {
    page: ordPage,
    setPage: setOrdPage,
    pageSize: ordPageSize,
    setPageSize: setOrdPageSize,
    pageCount: ordPageCount,
    total: ordTotal,
    paginatedItems: paginatedOrders,
  } = usePagination(displayedOrders, 'orders');

  // Multi-select & Bulk operations
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);

  useEffect(() => {
    setSelectedOrderIds(new Set());
  }, [activeSavedView]);

  const toggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedOrders.map((o) => o.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedOrderIds.has(id));
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkStatusChange = async (newStatus: 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED') => {
    if (selectedOrderIds.size === 0) return;
    const ids = Array.from(selectedOrderIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/orders/${id}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ status: newStatus }),
          })
        )
      );
      notifySuccess(`Updated ${ids.length} orders to ${newStatus}.`);
      setSelectedOrderIds(new Set());
      loadOrders();
    } catch (err: any) {
      notifyError(err.message || 'Bulk status update failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeleteOrders = async () => {
    if (selectedOrderIds.size === 0) return;
    const ids = Array.from(selectedOrderIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/orders/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} order(s) to Recycle Bin.`);
      setSelectedOrderIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadOrders();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedOrderIds.size === 0) return;
    const selected = displayedOrders.filter((o) => selectedOrderIds.has(o.id));
    const rows = selected.map((o) => ({
      'Order #': o.order_number,
      Customer: o.customer_name,
      'Order Date': o.order_date,
      'Due Date': o.due_date || '',
      Status: o.status,
      'Payment Status': o.payment_status,
      Items: o.items_count,
      Total: o.total_amount,
    }));
    exportToCSV(`orders_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} orders to CSV.`);
  };

  const ordersKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const confirmed: KanbanTask[] = [];
    const processing: KanbanTask[] = [];
    const shipped: KanbanTask[] = [];
    const delivered: KanbanTask[] = [];

    displayedOrders.forEach((ord) => {
      const task: KanbanTask = {
        id: ord.id,
        title: ord.order_number,
        note: `${ord.customer_name} • ₹${Number(ord.total_amount).toLocaleString('en-IN')}`,
        priority: ord.status === 'DELIVERED' ? 'normal' : ord.status === 'SHIPPED' ? 'high' : 'urgent',
        category: ord.status,
        icon: 'docs',
        due: ord.due_date ? formatAppDate(ord.due_date) : 'No due',
        metadata: {
          order: ord,
        },
      };

      if (ord.status === 'PROCESSING') processing.push(task);
      else if (ord.status === 'SHIPPED') shipped.push(task);
      else if (ord.status === 'DELIVERED') delivered.push(task);
      else confirmed.push(task);
    });

    return [
      {
        id: 'CONFIRMED',
        name: 'Confirmed Orders',
        accent: 'blue',
        tasks: confirmed,
      },
      {
        id: 'PROCESSING',
        name: 'Processing / Packing',
        accent: 'violet',
        tasks: processing,
      },
      {
        id: 'SHIPPED',
        name: 'Shipped / In Transit',
        accent: 'amber',
        tasks: shipped,
      },
      {
        id: 'DELIVERED',
        name: 'Delivered',
        accent: 'emerald',
        tasks: delivered,
      },
    ];
  }, [orders]);

  useEffect(() => {
    loadOrders();
  }, [statusFilter, companyId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadOrders();
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) {
      setErrorMessage('Customer name is required.');
      notifyError('Customer name is required.');
      return;
    }
    if (!newSubtotal || parseFloat(newSubtotal) <= 0) {
      setErrorMessage('Order subtotal must be greater than zero.');
      notifyError('Order subtotal must be greater than zero.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const subtotalNum = parseFloat(newSubtotal) || 0;
      const rateNum = parseFloat(newTaxRate) || 0;
      const taxNum = Math.round(subtotalNum * (rateNum / 100) * 100) / 100;
      const totalNum = Math.round((subtotalNum + taxNum) * 100) / 100;

      const res = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customerName: newCustomerName.trim(),
          dueDate: newDueDate || null,
          status: 'CONFIRMED',
          paymentStatus: 'UNPAID',
          subtotal: subtotalNum,
          taxTotal: taxNum,
          totalAmount: totalNum,
          itemsCount: parseInt(newItemsCount) || 1,
          notes: newNotes.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to create sales order');
      }

      if (json?.data) {
        openOrderDetail(json.data, true);
      } else {
        closeCreateOrder();
      }
      setNewCustomerName('');
      setNewDueDate('');
      setNewSubtotal('');
      setNewItemsCount('2');
      setNewNotes('');
      const orderNum = json.data?.order_number || '';
      const successText = orderNum ? `Sales order ${orderNum} created successfully!` : 'Sales order created successfully!';
      notifySuccess(successText);
      loadOrders();
    } catch (err: any) {
      const errText = err.message || 'Failed to create sales order.';
      setErrorMessage(errText);
      notifyError(errText);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (orderId: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        notifySuccess(`Order status updated to ${newStatus}.`);
        loadOrders();
      } else {
        const json = await res.json().catch(() => ({}));
        notifyError(json.error?.message || 'Failed to update order status.');
      }
    } catch (err: any) {
      notifyError(err.message || 'Failed to update order status.');
    }
  };

  const handleDeleteOrder = async (ord: Order) => {
    try {
      const res = await fetch(`/api/v1/orders/${ord.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete order');
      notifySuccess(`Order #${ord.order_number} deleted successfully.`);
      if (selectedOrder?.id === ord.id) {
        setSelectedOrder(null);
      }
      loadOrders();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete order');
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE ORDER DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedOrder && !isCreating) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeOrderDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Orders</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingCart className="h-4 w-4 text-pink-600 shrink-0" />
                <h1 className="text-base font-bold text-foreground truncate">{selectedOrder.order_number}</h1>
                <Badge tone="outline" className="font-mono text-[10px]">
                  {selectedOrder.status}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  openEmailCompose({
                    entrySource: 'record',
                    moduleApiName: 'orders',
                    sourceType: 'ORDER',
                    sourceId: selectedOrder.id,
                    recordLabel: `${selectedOrder.order_number} · ${selectedOrder.customer_name}`,
                    defaultRecipientName: selectedOrder.customer_name || '',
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
                    sourceType: 'ORDER',
                    sourceId: selectedOrder.id,
                    recordLabel: `${selectedOrder.order_number} · ${selectedOrder.customer_name}`,
                  })
                }
                className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <BellPlus className="h-3.5 w-3.5" />
                <span>Add Reminder</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openOrderEdit(selectedOrder)}
                className="btn-save h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Order</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Order', message: `Are you sure you want to delete order #${selectedOrder.order_number}?`, confirmLabel: 'Delete Order' })) {
                    handleDeleteOrder(selectedOrder);
                    closeOrderDetail();
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete Order</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div>
              <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">Customer / Buyer</div>
              <h2 className="text-xl font-bold text-foreground mt-0.5">{selectedOrder.customer_name}</h2>
              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                <span className="font-mono text-primary font-semibold">Order #: {selectedOrder.order_number}</span>
                <span>•</span>
                <span>Order Date: {formatAppDate(selectedOrder.order_date)}</span>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/20 text-right min-w-[170px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Total Order Amount</div>
              <div className="font-mono text-2xl font-bold text-blue-600 mt-0.5">
                ₹{Number(selectedOrder.total_amount).toFixed(2)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" /> Order Fulfillment &amp; Schedule
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium shrink-0">Fulfillment Status</span>
                  <QuickEditField
                    label="Fulfillment Status"
                    type="select"
                    value={selectedOrder.status}
                    options={[
                      { value: 'DRAFT', label: 'DRAFT' },
                      { value: 'CONFIRMED', label: 'CONFIRMED' },
                      { value: 'PROCESSING', label: 'PROCESSING' },
                      { value: 'SHIPPED', label: 'SHIPPED' },
                      { value: 'DELIVERED', label: 'DELIVERED' },
                      { value: 'CANCELLED', label: 'CANCELLED' },
                    ]}
                    displayClassName="font-bold text-foreground"
                    onSave={(val) => handleQuickEditOrder(selectedOrder.id, { status: val })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium shrink-0">Payment Status</span>
                  <QuickEditField
                    label="Payment Status"
                    type="select"
                    value={selectedOrder.payment_status}
                    options={[
                      { value: 'UNPAID', label: 'UNPAID' },
                      { value: 'PARTIAL', label: 'PARTIAL' },
                      { value: 'PAID', label: 'PAID' },
                    ]}
                    displayClassName="font-bold text-foreground"
                    onSave={(val) => handleQuickEditOrder(selectedOrder.id, { paymentStatus: val })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium shrink-0">Due Date</span>
                  <QuickEditField
                    label="Due Date"
                    type="date"
                    value={(selectedOrder as any).due_date || ''}
                    displayValue={(selectedOrder as any).due_date ? formatAppDate((selectedOrder as any).due_date) : 'No due date'}
                    displayClassName="font-medium text-foreground"
                    onSave={(val) => handleQuickEditOrder(selectedOrder.id, { dueDate: val || null })}
                  />
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-emerald-600" /> Commercial Financials &amp; Notes
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium">Order Total</span>
                  <span className="font-mono font-bold text-blue-600 text-sm">₹{Number(selectedOrder.total_amount).toFixed(2)}</span>
                </div>
                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <span className="text-muted-foreground font-medium block mb-1">Order Notes</span>
                  <QuickEditField
                    label="Order Notes"
                    type="textarea"
                    value={selectedOrder.notes || ''}
                    emptyText="Click to add delivery or order notes"
                    displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                    onSave={(val) => handleQuickEditOrder(selectedOrder.id, { notes: val })}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>

          <RecordEmailsPanel
            token={token}
            companyId={companyId}
            sourceType="ORDER"
            sourceId={selectedOrder.id}
            recordLabel={selectedOrder.order_number}
            customerId={(selectedOrder as any).customer_id}
            defaultRecipientEmail={(selectedOrder as any).customer_email || ''}
            defaultRecipientName={selectedOrder.customer_name || ''}
            defaultSubject={`Sales Order ${selectedOrder.order_number} (${selectedOrder.status})`}
            defaultBody={`Dear ${selectedOrder.customer_name},\n\nHere is an update on your order ${selectedOrder.order_number} totalling ₹${Number(selectedOrder.total_amount).toFixed(2)}.\n\nThank you!`}
          />
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // FULL PAGE ORDER CREATOR (NO POPUPS)
  // -------------------------------------------------------------
  if (isCreating) {
    const subtotalVal = parseFloat(newSubtotal) || 0;
    const taxRateVal = parseFloat(newTaxRate) || 0;
    const taxVal = Math.round(subtotalVal * (taxRateVal / 100) * 100) / 100;
    const totalVal = Math.round((subtotalVal + taxVal) * 100) / 100;

    return (
      <div className="min-h-screen bg-background pb-20">
        {/* Top Sticky Bar */}
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={closeCreateOrder}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Orders</span>
              </button>
              <div className="h-4 w-px bg-border" />
              <div>
                <h1 className="text-base font-bold text-foreground flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-pink-600" />
                  Create Sales Order
                </h1>
                <p className="text-[11px] text-muted-foreground">
                  Book customer order, reserve inventory, and set delivery schedule
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleCreateOrder}
                disabled={submitting || !isFormDirty || !newCustomerName.trim()}
                className="btn-save h-8 px-4 font-semibold text-xs shadow-xs gap-1.5 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    Save Order <Check className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={closeCreateOrder}
                disabled={submitting}
                className="h-8 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>

        {/* Full Page Body */}
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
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

          <form onSubmit={handleCreateOrder} className="space-y-6">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-blue-600" />
                  <h3 className="font-bold text-sm text-foreground">Order Information</h3>
                </div>
                <span className="text-[11px] text-rose-500 font-medium">* Required</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Customer Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    required
                    placeholder="Enter customer name or company"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Expected Delivery Date</label>
                  <DatePicker
                    value={newDueDate}
                    onChange={(val) => setNewDueDate(val)}
                    size="md"
                    placeholder="Select delivery date"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Approx. Item Count</label>
                  <Input
                    type="number"
                    min="1"
                    placeholder="2"
                    value={newItemsCount}
                    onChange={(e) => setNewItemsCount(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">GST Tax Rate</label>
                  <select
                    value={newTaxRate}
                    onChange={(e) => setNewTaxRate(e.target.value)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <option value="0">0% (Nil / Exempt)</option>
                    <option value="5">5% (Millet &amp; Essentials)</option>
                    <option value="12">12% Standard</option>
                    <option value="18">18% Standard</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Pricing Summary Card */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4 text-emerald-600" />
                  <h3 className="font-bold text-sm text-foreground">Order Valuation</h3>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Taxable Subtotal (₹) <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="1500.00"
                    value={newSubtotal}
                    onChange={(e) => setNewSubtotal(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="bg-muted/40 p-4 rounded-xl flex items-center justify-between text-xs font-mono">
                  <div>
                    <div className="text-muted-foreground text-[11px]">GST ({newTaxRate}%): ₹{taxVal.toFixed(2)}</div>
                    <div className="text-xs font-bold text-foreground mt-0.5">Total Order Value:</div>
                  </div>
                  <div className="text-xl font-extrabold text-blue-600">₹{totalVal.toFixed(2)}</div>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-semibold text-foreground">Delivery Instructions / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Dispatch address, transport carrier preference, packing requirements..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Bottom Save Bar */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={submitting || !isFormDirty || !newCustomerName.trim()}
                className="btn-save text-xs font-semibold px-5 cursor-pointer"
              >
                {submitting ? 'Creating...' : 'Save Order →'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={closeCreateOrder}
                disabled={submitting}
                className="text-xs font-semibold cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // ORDERS LIST VIEW
  // -------------------------------------------------------------
  const totalOrderValue = orders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const deliveredCount = orders.filter((o) => o.status === 'DELIVERED').length;
  const pendingCount = orders.filter((o) => ['DRAFT', 'CONFIRMED', 'PROCESSING'].includes(o.status)).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 bg-pink-500/10 text-pink-600 rounded-lg">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Sales Orders</h1>

            <ModuleViewsDropdown
              entityType="ORDERS"
              token={token}
              roles={roles}
              permissions={permissions}
              records={orders}
              activeViewId={activeSavedView?.id || null}
              onViewChange={setActiveSavedView}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Order processing queue, fulfillment tracking, shipping status, and order-to-invoice pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
            onClick={openCreateOrder}
            className="btn-save gap-1.5 text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>New Order</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Total Orders</span>
            <ShoppingBag className="h-4 w-4 text-pink-500" />
          </div>
          <div className="text-xl font-bold text-foreground font-mono">{orders.length}</div>
          <div className="text-[11px] text-muted-foreground">All logged orders</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Order Value</span>
            <DollarSign className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-xl font-bold text-blue-600 font-mono">
            ₹{totalOrderValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground">Cumulative value</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Pending Delivery</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-600 font-mono">{pendingCount}</div>
          <div className="text-[11px] text-amber-600/80 font-medium">Needs fulfillment</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Delivered</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-emerald-600 font-mono">{deliveredCount}</div>
          <div className="text-[11px] text-emerald-600/80 font-medium">Successfully completed</div>
        </div>
      </div>

      {/* Notifications (Green for Success, Red for Error) */}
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

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['ALL', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === tab
                  ? 'pill-active-theme shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab === 'ALL' ? 'All Orders' : tab}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order # or customer..."
              className="pl-8 h-8 text-xs w-48 sm:w-64"
            />
          </div>
          <Button type="submit" size="sm" variant="outline" className="h-8 text-xs">
            Filter
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setStatusFilter('ALL');
              loadOrders();
            }}
            className="h-8 w-8 p-0"
            title="Refresh list"
          >
            <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        </form>
      </div>

      {/* View Mode Bar: Table (customizable columns) | Kanban | Icon */}
      <ViewModeBar
        viewKey="orders"
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        columns={ORDER_COLUMNS}
        visibleColumns={visibleColumns}
        columnOrder={columnOrder}
        onVisibleColumnsChange={setVisibleColumns}
        onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
        entityType="ORDERS"
        token={token}
        totalCount={orders.length}
      />

      {/* 1. TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3 px-4 w-10">
                    <Checkbox
                      checked={
                        paginatedOrders.length > 0 && paginatedOrders.every((o) => selectedOrderIds.has(o.id))
                          ? true
                          : paginatedOrders.some((o) => selectedOrderIds.has(o.id))
                          ? 'indeterminate'
                          : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all orders"
                    />
                  </th>
                  {orderedVisibleColumns.map((colKey) => {
                    const headerMap: Record<string, { label: string; className?: string }> = {
                      order_number: { label: 'Order #', className: 'py-3 px-4' },
                      customer_name: { label: 'Customer', className: 'py-3 px-4' },
                      order_date: { label: 'Order Date', className: 'py-3 px-4' },
                      due_date: { label: 'Due Date', className: 'py-3 px-4' },
                      items_count: { label: 'Items', className: 'py-3 px-4 text-center' },
                      total_amount: { label: 'Total (₹)', className: 'py-3 px-4 text-right' },
                      payment_status: { label: 'Payment', className: 'py-3 px-4 text-center' },
                      status: { label: 'Fulfillment', className: 'py-3 px-4 text-center' },
                      actions: { label: 'Actions', className: 'py-3 px-4 text-right' },
                    };
                    const cfg = headerMap[colKey];
                    if (!cfg) return null;
                    return <th key={colKey} className={cfg.className}>{cfg.label}</th>;
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedOrders.map((ord) => {
                  const isSelected = selectedOrderIds.has(ord.id);
                  return (
                  <tr
                    key={ord.id}
                    onClick={() => openOrderDetail(ord)}
                    className={cn(
                      'hover:bg-muted/20 transition-colors cursor-pointer',
                      isSelected && 'bg-primary/5 dark:bg-primary/10'
                    )}
                  >
                    <td className="py-3 px-4 w-10" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectOrder(ord.id)}
                        aria-label={`Select order ${ord.order_number}`}
                      />
                    </td>
                    {orderedVisibleColumns.map((colKey) => {
                      switch (colKey) {
                        case 'order_number':
                          return (
                            <td key={colKey} className="py-3 px-4 font-mono font-bold text-pink-600">
                              {ord.order_number}
                            </td>
                          );
                        case 'customer_name':
                          return (
                            <td key={colKey} className="py-3 px-4 font-semibold text-foreground">
                              {ord.customer_name}
                            </td>
                          );
                        case 'order_date':
                          return (
                            <td key={colKey} className="py-3 px-4 text-muted-foreground">
                              {formatAppDate(ord.order_date)}
                            </td>
                          );
                        case 'due_date':
                          return (
                            <td key={colKey} className="py-3 px-4 text-muted-foreground">
                              {ord.due_date ? formatAppDate(ord.due_date) : '—'}
                            </td>
                          );
                        case 'items_count':
                          return (
                            <td key={colKey} className="py-3 px-4 text-center font-mono">
                              {ord.items_count}
                            </td>
                          );
                        case 'total_amount':
                          return (
                            <td key={colKey} className="py-3 px-4 text-right font-mono font-bold text-foreground">
                              ₹{Number(ord.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                          );
                        case 'payment_status':
                          return (
                            <td key={colKey} className="py-3 px-4 text-center">
                              <Badge
                                tone="outline"
                                className={`text-[10px] font-bold ${
                                  ord.payment_status === 'PAID'
                                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                                    : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                                }`}
                              >
                                {ord.payment_status}
                              </Badge>
                            </td>
                          );
                        case 'status':
                          return (
                            <td key={colKey} className="py-3 px-4 text-center">
                              <Badge
                                tone="outline"
                                className={`text-[10px] font-bold ${
                                  ord.status === 'DELIVERED'
                                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                                    : ord.status === 'SHIPPED'
                                    ? 'bg-blue-500/10 text-blue-600 border-blue-500/20'
                                    : 'bg-purple-500/10 text-purple-600 border-purple-500/20'
                                }`}
                              >
                                {ord.status}
                              </Badge>
                            </td>
                          );
                        case 'actions':
                          return (
                            <td key={colKey} className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center justify-end">
                                <RowActionMenu
                                  onView={() => openOrderDetail(ord)}
                                  viewLabel="View Order"
                                  onEdit={() => openOrderEdit(ord)}
                                  editLabel="Edit / Update Status"
                                  onDelete={() => handleDeleteOrder(ord)}
                                  deleteLabel="Delete Order"
                                  deleteConfirmMessage={`Are you sure you want to delete order #${ord.order_number}?`}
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
                {orders.length === 0 && !loading && (
                  <tr>
                    <td colSpan={orderedVisibleColumns.length + 1} className="py-12 text-center text-muted-foreground">
                      <div className="max-w-xs mx-auto space-y-2">
                        <ShoppingBag className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                        <p className="text-xs font-semibold text-foreground">No orders found</p>
                        <p className="text-[11px] text-muted-foreground">
                           Book a new customer order to get started.
                        </p>
                        <Button
                          size="sm"
                          onClick={openCreateOrder}
                          className="btn-save h-7 text-xs mt-2"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> New Order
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
              Sales Order fulfilment flow board • Click card to view details
            </span>
            <span className="font-mono text-[11px] font-semibold">{orders.length} Orders</span>
          </div>
          <KanbanBoard
            columns={ordersKanbanColumns}
            addTaskLabel="New Order"
            label="Orders Pipeline"
            onAddTask={openCreateOrder}
            onTaskClick={(task) => {
              const ord = orders.find((o) => o.id === task.id);
              if (ord) openOrderDetail(ord);
            }}
          />
        </div>
      )}

      {/* 3. ICON / CARD GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedOrders.map((ord) => (
            <div
              key={ord.id}
              className="p-4 bg-card rounded-xl border border-border shadow-2xs hover:shadow-md transition-all space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-xl bg-pink-500/10 text-pink-600 flex items-center justify-center font-bold">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="font-mono text-xs font-bold text-pink-600">{ord.order_number}</span>
                    <h4 className="font-bold text-sm text-foreground truncate max-w-[170px]">{ord.customer_name}</h4>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/10 text-purple-600">
                  {ord.status}
                </span>
              </div>

              <div className="bg-muted/40 p-2.5 rounded-lg flex items-center justify-between text-xs font-mono">
                <span className="text-muted-foreground">{ord.items_count} items</span>
                <span className="font-bold text-foreground">₹{Number(ord.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/80">
                <span>{formatAppDate(ord.order_date)}</span>
                <Button size="sm" variant="outline" onClick={() => openOrderDetail(ord)} className="h-7 text-xs">
                  Details <ChevronRight className="h-3 w-3 ml-1" />
                </Button>
              </div>
            </div>
          ))}
          {displayedOrders.length === 0 && !loading && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              No orders found.
            </div>
          )}
        </div>
      )}

      {viewMode !== 'kanban' && (
        <ListPaginationBar
          page={ordPage}
          pageCount={ordPageCount}
          total={ordTotal}
          pageSize={ordPageSize}
          onPageChange={setOrdPage}
          onPageSizeChange={setOrdPageSize}
          entityLabel="orders"
        />
      )}

      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedOrderIds.size}
        entityLabel="orders"
        onClearSelection={() => setSelectedOrderIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = displayedOrders.filter((o) => selectedOrderIds.has(o.id));
            openQuickReminder({
              targets: selected.map((o) => ({
                sourceType: 'ORDER',
                sourceId: o.id,
                recordLabel: `${o.order_number} · ${o.customer_name}`,
              })),
            });
          }}
          disabled={bulkProcessing}
        >
          Add Reminder
        </BulkActionButton>
        <BulkActionButton
          variant="primary"
          icon={<CheckCircle className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('CONFIRMED')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Confirm'}
        </BulkActionButton>
        <BulkActionButton
          variant="outline"
          icon={<Truck className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('SHIPPED')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Shipped'}
        </BulkActionButton>
        <BulkActionButton
          variant="success"
          icon={<CheckCircle className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('DELIVERED')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Delivered'}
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
        title="Delete Selected Orders?"
        description={`Move ${selectedOrderIds.size} selected order(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteOrders}
      />

      {/* Edit Order Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Edit className="h-4 w-4 text-primary" />
                <h3 className="font-bold text-foreground">Edit Order #{editingOrder.order_number}</h3>
              </div>
              <button
                type="button"
                onClick={closeOrderEdit}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOrderEdit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Fulfillment Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full text-xs font-medium rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="CONFIRMED">CONFIRMED</option>
                  <option value="PROCESSING">PROCESSING</option>
                  <option value="SHIPPED">SHIPPED</option>
                  <option value="DELIVERED">DELIVERED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Payment Status</label>
                <select
                  value={editPaymentStatus}
                  onChange={(e) => setEditPaymentStatus(e.target.value)}
                  className="w-full text-xs font-medium rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                >
                  <option value="UNPAID">UNPAID</option>
                  <option value="PARTIAL">PARTIAL</option>
                  <option value="PAID">PAID</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Notes</label>
                <textarea
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  rows={3}
                  className="w-full text-xs font-medium rounded-lg border border-border bg-background p-3 text-foreground"
                  placeholder="Order notes, shipment tracking, or special instructions..."
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button type="button" variant="outline" size="sm" onClick={closeOrderEdit}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={savingEdit} className="btn-save">
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Settings Slide-over Drawer */}
      <DocumentSettingsModal
        isOpen={isDocumentSettingsOpen}
        onClose={() => setIsDocumentSettingsOpen(false)}
        token={token}
        companyId={companyId}
        moduleKey="ORDERS"
      />
    </div>
  );
}
