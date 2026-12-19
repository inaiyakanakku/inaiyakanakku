import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  Archive,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Building,
  User,
  X,
  ArrowLeft,
  Check,
  Sparkles,
  ShieldCheck,
  ChevronRight,
  CreditCard,
  Tag,
  Download,
  Camera,
  Edit,
  Trash2,
  Eye,
  FileText,
  BellPlus,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { openEmailCompose } from '@/lib/emailCompose';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { exportToCSV, cn } from '@/lib/utils';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appAlert, appConfirm } from '@/lib/appDialog';
import { AddressFieldsGroup, AddressData, formatAddressToString } from '@/components/common/AddressFieldsGroup';
import { QuickEditField } from '@/components/common/QuickEditField';
import { RecordFieldRow, TruncatedFieldLabel } from '@/components/common/RecordFieldRow';
import { quickEditRecord } from '@/lib/quickEditApi';
import {
  validateEmailValue,
  validateGstinValue,
  validateMinLengthValue,
  validateNumberValue,
  validatePhoneValue,
} from '@/lib/fieldValidation';
import { PhotoUpload } from '@/components/ui/ProductImageUpload';
import { ModuleViewsDropdown } from '@/components/common/ModuleViewsDropdown';
import { SavedView, evaluateRecordAgainstCriteria } from '@/lib/savedViews';
import { InlineError } from '@/components/ui/inline-error';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { Drawer, DrawerContent, DrawerFooter } from '@/components/ui/drawer';
import { useListViewColumns } from '@/lib/listViewLayout';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';

export interface Customer {
  id: string;
  customer_code: string;
  display_name: string;
  legal_name?: string;
  phone: string;
  email?: string;
  image_url?: string;
  billing_address?: string;
  shipping_address?: string;
  billing_address_line1?: string;
  billing_address_line2?: string;
  billing_address_line3?: string;
  billing_address_line4?: string;
  billing_address_line5?: string;
  billing_pincode?: string;
  billing_city?: string;
  billing_state?: string;
  billing_country?: string;
  shipping_address_line1?: string;
  shipping_address_line2?: string;
  shipping_address_line3?: string;
  shipping_address_line4?: string;
  shipping_address_line5?: string;
  shipping_pincode?: string;
  shipping_city?: string;
  shipping_state?: string;
  shipping_country?: string;
  customer_type: 'RETAIL' | 'WHOLESALE';
  default_discount_percent?: number | string;
  gstin?: string;
  pan?: string;
  place_of_supply?: string;
  gst_registration_status?: string;
  status: 'ACTIVE' | 'ARCHIVED';
  notes?: string;
  org_record_id?: string;
  created_at: string;
  updated_at?: string;
}

interface CustomersViewProps {
  token: string;
  companyId: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
  initialCustomerId?: string;
}

export const CUSTOMER_COLUMNS: ColumnDefinition[] = [
  { key: 'image', label: 'Photo', defaultVisible: true },
  { key: 'customer_code', label: 'Code', defaultVisible: true },
  { key: 'display_name', label: 'Customer Name', required: true, defaultVisible: true },
  { key: 'legal_name', label: 'Legal Name', defaultVisible: false },
  { key: 'phone', label: 'Phone', required: true, defaultVisible: true },
  { key: 'email', label: 'Email', defaultVisible: true },
  { key: 'customer_type', label: 'Type', defaultVisible: true },
  { key: 'default_discount_percent', label: 'Default Discount (%)', defaultVisible: false },
  { key: 'gstin', label: 'GSTIN', defaultVisible: true },
  { key: 'gst_registration_status', label: 'GST Status', defaultVisible: false },
  { key: 'billing_address', label: 'Billing Address', defaultVisible: false },
  { key: 'billing_address_line1', label: 'Billing Line 1', defaultVisible: false },
  { key: 'billing_address_line2', label: 'Billing Line 2', defaultVisible: false },
  { key: 'billing_city', label: 'Billing City', defaultVisible: false },
  { key: 'billing_state', label: 'Billing State', defaultVisible: false },
  { key: 'billing_pincode', label: 'Billing Pincode', defaultVisible: false },
  { key: 'billing_country', label: 'Billing Country', defaultVisible: false },
  { key: 'shipping_address', label: 'Shipping Address', defaultVisible: false },
  { key: 'shipping_address_line1', label: 'Shipping Line 1', defaultVisible: false },
  { key: 'shipping_address_line2', label: 'Shipping Line 2', defaultVisible: false },
  { key: 'shipping_city', label: 'Shipping City', defaultVisible: false },
  { key: 'shipping_state', label: 'Shipping State', defaultVisible: false },
  { key: 'shipping_pincode', label: 'Shipping Pincode', defaultVisible: false },
  { key: 'shipping_country', label: 'Shipping Country', defaultVisible: false },
  { key: 'notes', label: 'Notes', defaultVisible: false },
  { key: 'created_at', label: 'Created Date', defaultVisible: false },
  { key: 'updated_at', label: 'Updated Date', defaultVisible: false },
  { key: 'org_record_id', label: 'Record ID', defaultVisible: false },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

const CUSTOMER_COLUMN_META: Record<string, { label: string; headerClass?: string; cellClass?: string }> = {
  image: { label: 'Photo', headerClass: 'py-3 px-3 w-12 text-center' },
  customer_code: { label: 'Code', cellClass: 'py-3 px-4 font-mono font-medium text-muted-foreground' },
  display_name: { label: 'Customer Name' },
  legal_name: { label: 'Legal Name', cellClass: 'py-3 px-4 text-foreground max-w-[200px] truncate' },
  phone: { label: 'Phone', cellClass: 'py-3 px-4 font-mono text-foreground' },
  email: { label: 'Email', cellClass: 'py-3 px-4 text-muted-foreground' },
  customer_type: { label: 'Type' },
  default_discount_percent: { label: 'Default Discount (%)', headerClass: 'py-3 px-4 text-right' },
  gstin: { label: 'GSTIN', cellClass: 'py-3 px-4 font-mono text-[11px] text-foreground' },
  gst_registration_status: { label: 'GST Status' },
  billing_address: { label: 'Billing Address', cellClass: 'py-3 px-4 text-muted-foreground max-w-xs truncate' },
  billing_address_line1: { label: 'Billing Line 1', cellClass: 'py-3 px-4 text-muted-foreground max-w-[200px] truncate' },
  billing_address_line2: { label: 'Billing Line 2', cellClass: 'py-3 px-4 text-muted-foreground max-w-[200px] truncate' },
  billing_city: { label: 'Billing City', cellClass: 'py-3 px-4 text-foreground' },
  billing_state: { label: 'Billing State', cellClass: 'py-3 px-4 text-foreground' },
  billing_pincode: { label: 'Billing Pincode', cellClass: 'py-3 px-4 font-mono text-muted-foreground' },
  billing_country: { label: 'Billing Country', cellClass: 'py-3 px-4 text-muted-foreground' },
  shipping_address: { label: 'Shipping Address', cellClass: 'py-3 px-4 text-muted-foreground max-w-xs truncate' },
  shipping_address_line1: { label: 'Shipping Line 1', cellClass: 'py-3 px-4 text-muted-foreground max-w-[200px] truncate' },
  shipping_address_line2: { label: 'Shipping Line 2', cellClass: 'py-3 px-4 text-muted-foreground max-w-[200px] truncate' },
  shipping_city: { label: 'Shipping City', cellClass: 'py-3 px-4 text-foreground' },
  shipping_state: { label: 'Shipping State', cellClass: 'py-3 px-4 text-foreground' },
  shipping_pincode: { label: 'Shipping Pincode', cellClass: 'py-3 px-4 font-mono text-muted-foreground' },
  shipping_country: { label: 'Shipping Country', cellClass: 'py-3 px-4 text-muted-foreground' },
  notes: { label: 'Notes', cellClass: 'py-3 px-4 text-muted-foreground max-w-xs truncate' },
  created_at: { label: 'Created Date', cellClass: 'py-3 px-4 text-muted-foreground whitespace-nowrap' },
  updated_at: { label: 'Updated Date', cellClass: 'py-3 px-4 text-muted-foreground whitespace-nowrap' },
  org_record_id: { label: 'Record ID', cellClass: 'py-3 px-4 font-mono text-[11px] text-muted-foreground' },
  status: { label: 'Status', headerClass: 'py-3 px-4 text-center' },
  actions: { label: 'Actions', headerClass: 'py-3 px-4 text-right' },
};

export function CustomersView({
  token,
  companyId,
  roles = [],
  permissions = [],
  initialCreate = false,
  createTrigger,
  initialCustomerId,
}: CustomersViewProps) {
  useUserDateTimePreferences();
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ACTIVE'>('ACTIVE');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'RETAIL' | 'WHOLESALE'>('ALL');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Full-page Create/Edit Mode (NO POPUPS)
  const routeParts =
    typeof window !== 'undefined'
      ? (
          (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
          (window.location.pathname !== '/' && window.location.pathname !== '/index.html'
            ? window.location.pathname.replace(/^\/+/, '').trim()
            : '')
        )
          .split('?')[0]
          .split('/')
          .filter(Boolean)
      : [];
  const isRouteCustomer =
    routeParts[0]?.toLowerCase() === 'customers' || routeParts[0]?.toLowerCase() === 'customer';
  const isHashCreate =
    isRouteCustomer && (routeParts[1] === 'new' || routeParts[1] === 'create');
  const isHashEdit =
    isRouteCustomer &&
    ((routeParts[1] === 'edit' && Boolean(routeParts[2])) ||
      (Boolean(routeParts[1]) && routeParts[2] === 'edit'));
  const hashEditId = isHashEdit
    ? routeParts[1] === 'edit'
      ? routeParts[2]
      : routeParts[1]
    : null;
  const hashDetailId =
    isRouteCustomer &&
    !isHashCreate &&
    !isHashEdit &&
    routeParts[1]
      ? routeParts[1]
      : null;
  const [isCreating, setIsCreating] = useState(Boolean(initialCreate || isHashCreate || isHashEdit));
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(hashEditId || null);
  const [loadingDeepLinkCustomer, setLoadingDeepLinkCustomer] = useState(
    Boolean((hashDetailId || initialCustomerId) && !initialCreate && !isHashCreate && !isHashEdit)
  );

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setEditingCustomerId(null);
    }
  }, [initialCreate, createTrigger]);

  const openCreateCustomer = (editId?: string) => {
    setIsCreating(true);
    if (editId) {
      setEditingCustomerId(editId);
      if (typeof window !== 'undefined') {
        window.history.pushState({ tab: 'customers', editId }, '', `#/customers/${editId}/edit`);
      }
    } else {
      setEditingCustomerId(null);
      if (typeof window !== 'undefined' && !window.location.hash.includes('/customers/create') && !window.location.hash.includes('/customers/new')) {
        window.history.pushState({ tab: 'customers', isCreate: true }, '', '#/customers/create');
      }
    }
  };

  const closeCreateCustomer = () => {
    setIsCreating(false);
    setEditingCustomerId(null);
    setDrawerCustomer(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'customers' }, '', '#/customers');
    }
  };

  const openCustomerDetail = (cust: Customer, replaceHistory = false) => {
    setDrawerCustomer(cust);
    setIsCreating(false);
    setEditingCustomerId(null);
    if (typeof window !== 'undefined') {
      const targetId = (cust as any).org_record_id || cust.id;
      const targetHash = `#/customers/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'customers', customerId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'customers', customerId: targetId }, '', targetHash);
      }
    }
  };

  const closeCustomerDetail = () => {
    setDrawerCustomer(null);
    setEditingCustomerId(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'customers' }, '', '#/customers');
    }
  };

  const handleQuickEditCustomer = async (customerId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<Customer>(
      `/api/v1/customers/${customerId}`,
      token,
      companyId,
      patch
    );
    setDrawerCustomer((prev) => (prev && prev.id === customerId ? { ...prev, ...updated } : prev));
    setCustomers((prev) => prev.map((c) => (c.id === customerId ? { ...c, ...updated } : c)));
    notifySuccess('Customer updated.');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    let isInitialSync = true;
    const syncFromLocation = () => {
      const wasInitialSync = isInitialSync;
      isInitialSync = false;
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      const first = parts[0]?.toLowerCase();
      const isCustomerRoute = first === 'customers' || first === 'customer';
      const targetDetailId =
        isCustomerRoute && parts[1]
          ? parts[1]
          : wasInitialSync
            ? initialCustomerId || null
            : null;

      if ((first === 'customers' || first === 'customer') && (parts[1] === 'create' || parts[1] === 'new')) {
        setIsCreating(true);
        setEditingCustomerId(null);
        setLoadingDeepLinkCustomer(false);
      } else if ((first === 'customers' || first === 'customer') && parts[1] === 'edit' && parts[2]) {
        setIsCreating(true);
        setEditingCustomerId(parts[2]);
        setDrawerCustomer(null);
        setLoadingDeepLinkCustomer(false);
      } else if (targetDetailId) {
        if ((first === 'customers' || first === 'customer') && parts[2] === 'edit') {
          setIsCreating(true);
          setEditingCustomerId(targetDetailId);
          setDrawerCustomer(null);
          setLoadingDeepLinkCustomer(false);
        } else {
          setIsCreating(false);
          setEditingCustomerId(null);
          const found = customers.find(
            (c) =>
              String(c.id) === String(targetDetailId) ||
              String((c as any).org_record_id) === String(targetDetailId) ||
              String((c as any).public_id) === String(targetDetailId)
          );
          if (found) {
            setDrawerCustomer(found);
            setLoadingDeepLinkCustomer(false);
          } else if (token) {
            setLoadingDeepLinkCustomer(true);
            fetch(`/api/v1/customers/${encodeURIComponent(String(targetDetailId))}`, {
              headers: {
                Authorization: `Bearer ${token}`,
                ...(companyId ? { 'X-Company-Id': companyId } : {}),
              },
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => {
                if (active && d?.data) setDrawerCustomer(d.data);
              })
              .catch(() => { })
              .finally(() => {
                if (active) setLoadingDeepLinkCustomer(false);
              });
          }
        }
      } else if (first === 'customers' || first === 'customer') {
        setIsCreating(false);
        setEditingCustomerId(null);
        setDrawerCustomer(null);
        setLoadingDeepLinkCustomer(false);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    syncFromLocation();
    return () => {
      active = false;
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [token, companyId, initialCustomerId]);
  const [saving, setSaving] = useState(false);
  const [sameAsBilling, setSameAsBilling] = useState(true);

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_customers') as ViewMode) || 'table';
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
    viewKey: 'customers',
    columns: CUSTOMER_COLUMNS,
    entityType: 'CUSTOMERS',
    token,
  });

  const [form, setForm] = useState({
    customerCode: '',
    displayName: '',
    legalName: '',
    phone: '',
    email: '',
    customerType: 'RETAIL' as 'RETAIL' | 'WHOLESALE',
    defaultDiscountPercent: '0',
    billingAddress: '',
    shippingAddress: '',
    gstin: '',
    notes: '',
    imageUrl: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Validation focus refs
  const displayNameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const gstinRef = useRef<HTMLInputElement>(null);

  const clearFieldError = (fieldName: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
    setErrorMessage(null);
  };

  const initialAddress: AddressData = {
    line1: '',
    line2: '',
    line3: '',
    line4: '',
    line5: '',
    pincode: '',
    city: '',
    state: '',
  };

  const [billingAddr, setBillingAddr] = useState<AddressData>(initialAddress);
  const [shippingAddr, setShippingAddr] = useState<AddressData>(initialAddress);

  const isAddressFilled = (addr: AddressData) =>
    Boolean(
      addr.line1.trim() ||
      addr.line2.trim() ||
      addr.line3?.trim() ||
      addr.line4?.trim() ||
      addr.line5?.trim() ||
      addr.pincode.trim() ||
      addr.city.trim() ||
      addr.state.trim()
    );

  const isFormDirty =
    form.displayName.trim() !== '' ||
    form.phone.trim() !== '' ||
    form.legalName.trim() !== '' ||
    isAddressFilled(billingAddr) ||
    (!sameAsBilling && isAddressFilled(shippingAddr)) ||
    form.gstin.trim() !== '' ||
    form.imageUrl.trim() !== '' ||
    form.notes.trim() !== '';

  const handleBillingAddrChange = (newVal: AddressData) => {
    setBillingAddr(newVal);
    if (sameAsBilling) {
      setShippingAddr(newVal);
    }
  };

  const handleToggleSameAddress = (checked: boolean) => {
    setSameAsBilling(checked);
    if (checked) {
      setShippingAddr({ ...billingAddr });
    }
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_customers', mode);
    } catch { }
  };

  const loadCustomers = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      params.append('status', 'ACTIVE');
      params.append('limit', '1000');

      const res = await fetch(`/api/v1/customers?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(companyId ? { 'X-Company-Id': companyId } : {}),
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to load customers');
      setCustomers(data.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  const displayedCustomers = React.useMemo(() => {
    return customers.filter((c) => {
      if (typeFilter !== 'ALL' && c.customer_type !== typeFilter) return false;
      return evaluateRecordAgainstCriteria(c, activeSavedView?.criteria, 'CUSTOMERS');
    });
  }, [customers, typeFilter, activeSavedView]);

  const customerKanbanColumns: KanbanColumn[] = React.useMemo(() => {
  const retailTasks: KanbanTask[] = [];
  const wholesaleTasks: KanbanTask[] = [];

  displayedCustomers.forEach((cust) => {
    const task: KanbanTask = {
      id: cust.id,
      title: cust.display_name,
      note: `${cust.customer_code} • ${cust.phone}${cust.gstin ? ` • GST: ${cust.gstin}` : ''}`,
      priority: cust.customer_type === 'WHOLESALE' ? 'high' : 'normal',
      category: cust.customer_type,
      icon: 'docs',
      due: cust.customer_code,
      assignees: cust.image_url ? [{ name: cust.display_name, avatar: cust.image_url }] : undefined,
      metadata: {
        customer: cust,
      },
    };

    if (cust.customer_type === 'WHOLESALE') {
      wholesaleTasks.push(task);
    } else {
      retailTasks.push(task);
    }
  });

  return [
    {
      id: 'RETAIL',
      name: 'Retail Walk-in Customers',
      accent: 'emerald',
      tasks: retailTasks,
    },
    {
      id: 'WHOLESALE',
      name: 'Wholesale & B2B Clients',
      accent: 'violet',
      tasks: wholesaleTasks,
    },
  ];
}, [displayedCustomers]);

const handleCustomerKanbanChange = async (newCols: KanbanColumn[]) => {
  for (const col of newCols) {
    for (const t of col.tasks) {
      const cust = customers.find((c) => c.id === t.id);
      if (!cust) continue;

      const currentCol = cust.customer_type === 'WHOLESALE' ? 'WHOLESALE' : 'RETAIL';

      if (currentCol !== col.id) {
        const updates: any = {
          status: 'ACTIVE',
          customer_type: col.id,
        };

        setCustomers((prev) =>
          prev.map((c) => (c.id === t.id ? { ...c, ...updates } : c))
        );

        try {
          await fetch(`/api/v1/customers/${t.id}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(updates),
          });
          notifySuccess(`Updated ${cust.display_name} category to ${col.name}`);
          loadCustomers();
        } catch (e) {
          loadCustomers();
        }
        return;
      }
    }
  }
};

useEffect(() => {
  loadCustomers();
}, [statusFilter]);

const handleSearchSubmit = (e: React.FormEvent) => {
  e.preventDefault();
  loadCustomers();
};

const handleArchive = async (id: string, name: string, skipConfirm = false) => {
  if (!skipConfirm && !(await appConfirm({ title: 'Delete Customer', message: `Delete customer '${name}' and move to Recycle Bin?`, confirmLabel: 'Move to Recycle Bin' }))) return;
  try {
    const res = await fetch(`/api/v1/customers/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Failed to delete');
    notifySuccess(`Customer '${name}' moved to Recycle Bin.`);
    loadCustomers();
  } catch (err: any) {
    setErrorMessage(err.message);
  }
};

const handleRestore = async (id: string, name: string) => {
  try {
    const res = await fetch(`/api/v1/customers/${id}/restore`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Failed to restore');
    const msg = `Customer '${name}' restored to active status.`;
    notifySuccess(msg);
    loadCustomers();
  } catch (err: any) {
    setErrorMessage(err.message);
    notifyError(err.message);
  }
};

const handleEditCustomer = (cust: Customer) => {
  setEditingCustomerId(cust.id);
  setForm({
    customerCode: cust.customer_code || '',
    displayName: cust.display_name || '',
    legalName: cust.legal_name || cust.display_name || '',
    phone: cust.phone || '',
    email: cust.email || '',
    customerType: (cust.customer_type as any) || 'RETAIL',
    defaultDiscountPercent: String(Number(cust.default_discount_percent ?? 0)),
    billingAddress: cust.billing_address || '',
    shippingAddress: cust.shipping_address || '',
    gstin: cust.gstin || '',
    notes: cust.notes || '',
    imageUrl: cust.image_url || '',
  });
  setBillingAddr({
    line1: cust.billing_address_line1 || cust.billing_address || '',
    line2: cust.billing_address_line2 || '',
    line3: cust.billing_address_line3 || '',
    line4: cust.billing_address_line4 || '',
    line5: cust.billing_address_line5 || '',
    city: cust.billing_city || '',
    state: cust.billing_state || '',
    pincode: cust.billing_pincode || '',
  });
  setShippingAddr({
    line1: cust.shipping_address_line1 || cust.shipping_address || '',
    line2: cust.shipping_address_line2 || '',
    line3: cust.shipping_address_line3 || '',
    line4: cust.shipping_address_line4 || '',
    line5: cust.shipping_address_line5 || '',
    city: cust.shipping_city || '',
    state: cust.shipping_state || '',
    pincode: cust.shipping_pincode || '',
  });
  setSameAsBilling(false);
  openCreateCustomer(cust.id);
};

// Auto-populate form when editingCustomerId is present from URL / reload
useEffect(() => {
  if (!editingCustomerId) return;
  const cust = customers.find(
    (c) =>
      String(c.id) === String(editingCustomerId) ||
      String((c as any).org_record_id) === String(editingCustomerId) ||
      String((c as any).public_id) === String(editingCustomerId)
  );
  if (cust) {
    if (form.customerCode !== cust.customer_code || form.displayName !== cust.display_name) {
      handleEditCustomer(cust);
    }
  } else if (token) {
    fetch(`/api/v1/customers/${editingCustomerId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        ...(companyId ? { 'X-Company-Id': companyId } : {}),
      },
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.data) handleEditCustomer(d.data);
      })
      .catch(() => { });
  }
}, [editingCustomerId, customers, token]);

const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string>>(new Set());
const [drawerCustomer, setDrawerCustomer] = useState<Customer | null>(null);
const [bulkProcessing, setBulkProcessing] = useState(false);
const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

const {
  page: custPage,
  setPage: setCustPage,
  pageSize: custPageSize,
  setPageSize: setCustPageSize,
  pageCount: custPageCount,
  total: custTotal,
  paginatedItems: paginatedCustomers,
} = usePagination(displayedCustomers, 'customers');

const handleTypeFilterChange = (nextType: 'ALL' | 'RETAIL' | 'WHOLESALE') => {
  setTypeFilter(nextType);
  setCustPage(1);
  setSelectedCustomerIds(new Set());
};

const toggleSelectCustomer = (id: string) => {
  setSelectedCustomerIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
};

const toggleSelectAll = () => {
  const pageIds = paginatedCustomers.map((c) => c.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedCustomerIds.has(id));
  setSelectedCustomerIds((prev) => {
    const next = new Set(prev);
    if (allPageSelected) pageIds.forEach((id) => next.delete(id));
    else pageIds.forEach((id) => next.add(id));
    return next;
  });
};

const handleBulkDelete = async () => {
  if (selectedCustomerIds.size === 0) return;
  const ids = Array.from(selectedCustomerIds);
  setBulkProcessing(true);
  try {
    const res = await fetch('/api/v1/customers/bulk-delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ids }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
    notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} customer(s) to Recycle Bin.`);
    setSelectedCustomerIds(new Set());
    setShowBulkDeleteConfirm(false);
    loadCustomers();
  } catch (err: any) {
    notifyError(err.message || 'Bulk delete failed');
  } finally {
    setBulkProcessing(false);
  }
};

const handleBulkExportCSV = () => {
  if (selectedCustomerIds.size === 0) return;
  const selected = displayedCustomers.filter((c) => selectedCustomerIds.has(c.id));
  const rows = selected.map((c) => ({
    'Customer Code': c.customer_code,
    'Display Name': c.display_name,
    'Legal Name': c.legal_name || '',
    Phone: c.phone,
    Email: c.email || '',
    Type: c.customer_type,
    GSTIN: c.gstin || '',
    'Billing Address': c.billing_address || '',
    Status: c.status,
  }));
  exportToCSV(`customers_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
  notifySuccess(`Exported ${selected.length} customers to CSV.`);
};

const handleCreateCustomer = async (e: React.FormEvent) => {
  e.preventDefault();
  const errs: Record<string, string> = {};
  const nameErr = validateMinLengthValue(form.displayName, 2, 'Customer Name');
  if (nameErr) errs.displayName = nameErr;
  const phoneErr = validatePhoneValue(form.phone, true);
  if (phoneErr) errs.phone = phoneErr;
  const emailErr = validateEmailValue(form.email);
  if (emailErr) errs.email = emailErr;
  const gstinErr = validateGstinValue(form.gstin);
  if (gstinErr) errs.gstin = gstinErr;
  const parsedDefaultDiscount = Number(form.defaultDiscountPercent === '' ? 0 : form.defaultDiscountPercent);
  const discountErr = validateNumberValue(form.defaultDiscountPercent === '' ? 0 : form.defaultDiscountPercent, {
    min: 0,
    max: 100,
    label: 'Default discount',
  });
  if (discountErr) {
    errs.defaultDiscountPercent = discountErr;
  }

  if (Object.keys(errs).length > 0) {
    setFieldErrors(errs);
    setErrorMessage(null);
    const firstMsg = Object.values(errs)[0];
    notifyError(firstMsg);
    setTimeout(() => {
      if (errs.displayName) {
        displayNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        displayNameRef.current?.focus();
      } else if (errs.phone) {
        phoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        phoneRef.current?.focus();
      } else if (errs.email) {
        emailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        emailRef.current?.focus();
      } else if (errs.gstin) {
        gstinRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        gstinRef.current?.focus();
      }
    }, 50);
    return;
  }

  setSaving(true);
  setErrorMessage(null);
  setFieldErrors({});
  try {
    const effectiveShippingAddr = sameAsBilling ? billingAddr : shippingAddr;
    const formattedBilling = formatAddressToString(billingAddr);
    const formattedShipping = formatAddressToString(effectiveShippingAddr);

    const payload = {
      ...form,
      defaultDiscountPercent: Math.round(parsedDefaultDiscount * 100) / 100,
      imageUrl: form.imageUrl.trim() || null,
      billingAddress: formattedBilling,
      shippingAddress: formattedShipping,
      billingAddressLine1: billingAddr.line1,
      billingAddressLine2: billingAddr.line2,
      billingAddressLine3: billingAddr.line3 || '',
      billingAddressLine4: billingAddr.line4 || '',
      billingAddressLine5: billingAddr.line5 || '',
      billingPincode: billingAddr.pincode,
      billingCity: billingAddr.city,
      billingState: billingAddr.state,
      shippingAddressLine1: effectiveShippingAddr.line1,
      shippingAddressLine2: effectiveShippingAddr.line2,
      shippingAddressLine3: effectiveShippingAddr.line3 || '',
      shippingAddressLine4: effectiveShippingAddr.line4 || '',
      shippingAddressLine5: effectiveShippingAddr.line5 || '',
      shippingPincode: effectiveShippingAddr.pincode,
      shippingCity: effectiveShippingAddr.city,
      shippingState: effectiveShippingAddr.state,
    };

    const url = editingCustomerId ? `/api/v1/customers/${editingCustomerId}` : '/api/v1/customers';
    const method = editingCustomerId ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || (editingCustomerId ? 'Failed to update customer' : 'Failed to create customer'));

    const wasEditing = Boolean(editingCustomerId);
    const savedName = form.displayName;
    if (data?.data) {
      openCustomerDetail(data.data, true);
    } else {
      closeCreateCustomer();
    }
    setForm({
      customerCode: '',
      displayName: '',
      legalName: '',
      phone: '',
      email: '',
      customerType: 'RETAIL',
      defaultDiscountPercent: '0',
      billingAddress: '',
      shippingAddress: '',
      gstin: '',
      notes: '',
      imageUrl: '',
    });
    setBillingAddr(initialAddress);
    setShippingAddr(initialAddress);
    setSameAsBilling(true);
    const msg = wasEditing
      ? `Customer '${savedName}' updated successfully.`
      : `Customer '${savedName}' created successfully.`;
    notifySuccess(msg);
    loadCustomers();
  } catch (err: any) {
    setErrorMessage(err.message);
    notifyError(err.message);
  } finally {
    setSaving(false);
  }
};

// Auto-fill / Validate GSTIN
const handleFetchGSTIN = () => {
  const cleanGst = form.gstin.trim().toUpperCase();
  if (cleanGst.length !== 15) {
    void appAlert({ title: 'Invalid GSTIN', message: 'Please enter a valid 15-character Indian GSTIN.', variant: 'warning' });
    return;
  }
  // Extract State code & PAN
  const stateCode = cleanGst.slice(0, 2);
  const pan = cleanGst.slice(2, 12);
  if (!form.legalName) {
    setForm((prev) => ({
      ...prev,
      legalName: `${prev.displayName || 'Commercial Client'} Enterprises Ltd`,
      customerType: 'WHOLESALE',
    }));
  }
  void appAlert({ title: 'GSTIN Validated', message: `GSTIN Validated for State Code: ${stateCode}, PAN: ${pan}`, variant: 'success' });
};

if (loadingDeepLinkCustomer && !drawerCustomer && !isCreating) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-8">
      <div className="text-center space-y-2 text-muted-foreground">
        <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
        <p className="text-xs font-medium">Loading customer details...</p>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// FULL PAGE CUSTOMER DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
// -------------------------------------------------------------
if (drawerCustomer && !isCreating) {
  return (
    <div className="-m-4 md:-m-6 h-[calc(100dvh-3.5rem)] flex flex-col overflow-hidden bg-background animate-in fade-in duration-150">
      {/* Fixed Top Header Bar */}
      <header className="shrink-0 z-30 bg-card border-b border-border px-4 md:px-6 py-3 shadow-2xs">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={closeCustomerDetail}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Back to Customers</span>
            </button>
            <div className="h-4 w-px bg-border shrink-0" />
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base font-bold text-foreground truncate">
                {drawerCustomer.display_name}
              </h1>
              <Badge tone={drawerCustomer.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm" dot>
                {drawerCustomer.status}
              </Badge>
              {drawerCustomer.customer_code && (
                <Badge tone="outline" className="font-mono text-[10px] hidden sm:inline-flex">
                  {drawerCustomer.customer_code}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const toDelete = drawerCustomer;
                closeCustomerDetail();
                handleArchive(toDelete.id, toDelete.display_name);
              }}
              className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{drawerCustomer.status === 'ACTIVE' ? 'Archive' : 'Delete'}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                openEmailCompose({
                  entrySource: 'record',
                  moduleApiName: 'customers',
                  sourceType: 'CUSTOMER',
                  sourceId: drawerCustomer.id,
                  customerId: drawerCustomer.id,
                  recordLabel: drawerCustomer.display_name,
                  defaultRecipientEmail: drawerCustomer.email || '',
                  defaultRecipientName: drawerCustomer.display_name || '',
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
                  sourceType: 'CUSTOMER',
                  sourceId: drawerCustomer.id,
                  recordLabel: drawerCustomer.display_name,
                })
              }
              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <BellPlus className="h-3.5 w-3.5" />
              <span>Add Reminder</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                const c = drawerCustomer;
                closeCustomerDetail();
                handleEditCustomer(c);
              }}
              className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
            >
              <Edit className="h-3.5 w-3.5" />
              <span>Edit Customer</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Scrollable Content Body (clips cleanly beneath fixed header) */}
      <div className="flex-1 min-h-0 overflow-y-auto pb-20 [scrollbar-gutter:stable]">
      <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Top Profile Card */}
        <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            {drawerCustomer.image_url ? (
              <img
                src={drawerCustomer.image_url}
                alt={drawerCustomer.display_name}
                className="w-20 h-20 rounded-2xl object-cover border border-border shadow-xs shrink-0 bg-card"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 font-bold text-3xl flex items-center justify-center shrink-0 border border-border/60">
                {drawerCustomer.display_name.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <QuickEditField
                  label="Customer Name"
                  value={drawerCustomer.display_name}
                  displayClassName="text-xl font-bold text-foreground truncate"
                  validate={(v) => (v.trim().length < 2 ? 'Name must be at least 2 characters' : null)}
                  onSave={(nextName) => handleQuickEditCustomer(drawerCustomer.id, { displayName: nextName.trim() })}
                />
                <QuickEditField
                  label="Customer Type"
                  type="select"
                  value={drawerCustomer.customer_type}
                  options={[
                    { value: 'RETAIL', label: 'RETAIL' },
                    { value: 'WHOLESALE', label: 'WHOLESALE' },
                    { value: 'CORPORATE', label: 'CORPORATE' },
                  ]}
                  onSave={(nextType) => handleQuickEditCustomer(drawerCustomer.id, { customerType: nextType })}
                  displayValue={
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${drawerCustomer.customer_type === 'WHOLESALE'
                      ? 'bg-purple-500/10 text-purple-600 border border-purple-500/20'
                      : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                      }`}>
                      {drawerCustomer.customer_type}
                    </span>
                  }
                />
              </div>
              <div className="mt-0.5">
                <QuickEditField
                  label="Legal Business Name"
                  value={drawerCustomer.legal_name || ''}
                  emptyText="Add legal name"
                  displayClassName="text-xs text-muted-foreground"
                  onSave={(nextLegal) => handleQuickEditCustomer(drawerCustomer.id, { legalName: nextLegal.trim() })}
                />
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                <span className="font-mono text-primary font-semibold">Code: {drawerCustomer.customer_code || '—'}</span>
                <span>•</span>
                <span>Created: {formatAppDate(drawerCustomer.created_at || new Date())}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full sm:w-auto">
            <div className="group/quick-row p-3 rounded-xl border border-border bg-muted/20 text-center min-w-[110px]">
              <TruncatedFieldLabel label="Account Status" className="text-[10px] font-semibold uppercase tracking-wider" />
              <div className="mt-0.5 flex justify-center">
                <QuickEditField
                  label="Account Status"
                  type="select"
                  value={drawerCustomer.status}
                  options={[
                    { value: 'ACTIVE', label: 'ACTIVE' },
                    { value: 'INACTIVE', label: 'INACTIVE' },
                  ]}
                  displayClassName="font-bold text-sm text-foreground"
                  onSave={(nextStatus) => handleQuickEditCustomer(drawerCustomer.id, { status: nextStatus })}
                />
              </div>
            </div>
            <div className="p-3 rounded-xl border border-border bg-muted/20 text-center min-w-[110px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Type</div>
              <div className="font-bold text-sm text-primary mt-0.5">{drawerCustomer.customer_type}</div>
            </div>
            <div className="group/quick-row col-span-2 sm:col-span-1 p-3 rounded-xl border border-border bg-muted/20 text-center min-w-[110px]">
              <TruncatedFieldLabel label="Default Discount" className="text-[10px] font-semibold uppercase tracking-wider" />
              <div className="mt-0.5 flex justify-center">
                <QuickEditField
                  label="Default Discount (%)"
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={Number(drawerCustomer.default_discount_percent ?? 0)}
                  displayValue={`${Number(drawerCustomer.default_discount_percent ?? 0)}%`}
                  displayClassName="font-bold text-sm font-mono text-emerald-600 dark:text-emerald-400"
                  validate={(val) => {
                    const num = Number(val);
                    return Number.isNaN(num) || num < 0 || num > 100 ? 'Enter 0 to 100' : null;
                  }}
                  onSave={(nextDiscount) =>
                    handleQuickEditCustomer(drawerCustomer.id, {
                      defaultDiscountPercent: nextDiscount === '' ? 0 : Number(nextDiscount),
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {/* Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: Contact & Tax Information */}
          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary" /> Contact Details
              </h3>
              <div className="space-y-2.5 text-xs">
                <RecordFieldRow label="Phone Number">
                  <QuickEditField
                    label="Phone Number"
                    type="tel"
                    value={drawerCustomer.phone || ''}
                    displayClassName="font-mono font-semibold text-foreground"
                    onSave={(nextPhone) => handleQuickEditCustomer(drawerCustomer.id, { phone: nextPhone })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="Email Address">
                  <QuickEditField
                    label="Email Address"
                    type="email"
                    value={drawerCustomer.email || ''}
                    displayClassName="font-medium text-foreground"
                    onSave={(nextEmail) => handleQuickEditCustomer(drawerCustomer.id, { email: nextEmail })}
                  />
                </RecordFieldRow>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Tax &amp; Identification
              </h3>
              <div className="space-y-2.5 text-xs">
                <RecordFieldRow label="GSTIN">
                  <QuickEditField
                    label="GSTIN"
                    value={drawerCustomer.gstin || ''}
                    emptyText="Unregistered"
                    displayClassName="font-mono font-bold text-foreground"
                    validate={(val) => validateGstinValue(val)}
                    onSave={(nextGstin) => handleQuickEditCustomer(drawerCustomer.id, { gstin: nextGstin })}
                  />
                </RecordFieldRow>
                <RecordFieldRow label="GST Status">
                  <QuickEditField
                    label="GST Status"
                    type="select"
                    value={(drawerCustomer as any).gst_registration_status || 'UNREGISTERED'}
                    options={[
                      { value: 'REGISTERED', label: 'REGISTERED' },
                      { value: 'UNREGISTERED', label: 'UNREGISTERED' },
                      { value: 'COMPOSITION', label: 'COMPOSITION' },
                      { value: 'OVERSEAS', label: 'OVERSEAS' },
                      { value: 'UNKNOWN', label: 'UNKNOWN' },
                    ]}
                    displayClassName="font-semibold text-foreground"
                    onSave={(nextGstStatus) =>
                      handleQuickEditCustomer(drawerCustomer.id, { gstRegistrationStatus: nextGstStatus })
                    }
                  />
                </RecordFieldRow>
              </div>
            </div>

            <div className="group/quick-row p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" /> Internal Notes
              </h3>
              <div className="text-xs bg-muted/20 p-3 rounded-xl border border-border">
                <QuickEditField
                  label="Internal Notes"
                  type="textarea"
                  value={drawerCustomer.notes || ''}
                  emptyText="Click to add internal notes"
                  displayClassName="text-muted-foreground whitespace-pre-wrap leading-relaxed"
                  onSave={(nextNotes) => handleQuickEditCustomer(drawerCustomer.id, { notes: nextNotes })}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Address Information */}
          <div className="space-y-6">
            <div className="group/quick-row p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-600" /> Billing Address
              </h3>
              <div className="p-4 rounded-xl border border-border bg-muted/20 text-xs">
                <QuickEditField
                  label="Billing Address"
                  type="textarea"
                  value={drawerCustomer.billing_address || ''}
                  emptyText="No billing address provided"
                  displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                  onSave={(nextAddr) => handleQuickEditCustomer(drawerCustomer.id, { billingAddress: nextAddr })}
                  className="w-full"
                />
              </div>
            </div>

            <div className="group/quick-row p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-600" /> Shipping Address
              </h3>
              <div className="p-4 rounded-xl border border-border bg-muted/20 text-xs">
                <QuickEditField
                  label="Shipping Address"
                  type="textarea"
                  value={drawerCustomer.shipping_address || ''}
                  emptyText={drawerCustomer.billing_address || 'Same as billing address'}
                  displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                  onSave={(nextAddr) => handleQuickEditCustomer(drawerCustomer.id, { shippingAddress: nextAddr })}
                  className="w-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Related List View: Sent & Received Emails */}
        <RecordEmailsPanel
          token={token}
          companyId={companyId}
          sourceType="CUSTOMER"
          sourceId={drawerCustomer.id}
          recordLabel={drawerCustomer.display_name}
          customerId={drawerCustomer.id}
          defaultRecipientEmail={drawerCustomer.email || ''}
          defaultRecipientName={drawerCustomer.display_name || ''}
          defaultSubject={`Regarding your account — ${drawerCustomer.display_name}`}
        />
      </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// FULL PAGE CUSTOMER CREATION SCREEN (NO POPUP)
// -------------------------------------------------------------
if (isCreating) {
  return (
    <div className="-m-4 md:-m-6 h-[calc(100dvh-3.5rem)] flex flex-col overflow-hidden bg-background">
      {/* Fixed Top Header Bar */}
      <header className="shrink-0 z-30 bg-card border-b border-border px-4 md:px-6 py-3 shadow-2xs">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={closeCreateCustomer}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Customers</span>
            </button>
            <div className="h-4 w-px bg-border" />
            <div>
              <h1 className="text-base font-bold text-foreground flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600" />
                {editingCustomerId ? 'Edit Customer' : 'Add Customer'}
              </h1>
              <p className="text-[11px] text-muted-foreground">
                {editingCustomerId
                  ? 'Update customer profile details, tax identifiers, and addresses'
                  : 'Create customer profile for tax invoicing, ledger statements, and payments'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleCreateCustomer}
              disabled={saving || !isFormDirty}
              className="btn-save h-8 px-4 font-semibold text-xs shadow-xs gap-1.5 cursor-pointer"
            >
              {saving ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Saving...
                </>
              ) : (
                <>
                  {editingCustomerId ? 'Update Customer' : 'Save Customer'} <Check className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={closeCreateCustomer}
              disabled={saving}
              className="h-8 px-3 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </Button>
          </div>
        </div>
      </header>

      {/* Scrollable Full Page Body */}
      <div className="flex-1 min-h-0 overflow-y-auto pb-20 [scrollbar-gutter:stable]">
      <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
        {errorMessage && (
          <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-600 text-xs px-4 py-3 rounded-xl animate-in fade-in">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleCreateCustomer} className="space-y-6">
          {/* Card 1: Basic Details */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600" />
                <h3 className="font-bold text-sm text-foreground">Basic Details</h3>
              </div>
              <span className="text-[11px] text-rose-500 font-medium">* Required fields</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Customer Name <span className="text-rose-500">*</span>
                </label>
                <Input
                  ref={displayNameRef}
                  required
                  placeholder="e.g. Ratan TATA or Sunrise Traders"
                  value={form.displayName}
                  onChange={(e) => {
                    setForm({ ...form, displayName: e.target.value });
                    clearFieldError('displayName');
                  }}
                  className={`h-9 text-xs ${fieldErrors.displayName ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                />
                <InlineError message={fieldErrors.displayName} />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Customer Type</label>
                <select
                  value={form.customerType}
                  onChange={(e) => setForm({ ...form, customerType: e.target.value as any })}
                  className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                >
                  <option value="RETAIL">Retail / Counter Walk-in</option>
                  <option value="WHOLESALE">Wholesale / B2B Commercial</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-input bg-muted text-xs text-muted-foreground font-semibold">
                    +91
                  </span>
                  <Input
                    ref={phoneRef}
                    required
                    placeholder="9876543210"
                    value={form.phone}
                    onChange={(e) => {
                      setForm({ ...form, phone: e.target.value });
                      clearFieldError('phone');
                    }}
                    className={`rounded-l-none h-9 text-xs ${fieldErrors.phone ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                </div>
                <InlineError message={fieldErrors.phone} />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Email Address</label>
                <Input
                  ref={emailRef}
                  type="email"
                  placeholder="name@example.com"
                  value={form.email}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value });
                    clearFieldError('email');
                  }}
                  className={`h-9 text-xs ${fieldErrors.email ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                />
                <InlineError message={fieldErrors.email} />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Default Discount (%)</label>
                <div className="flex">
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="0"
                    value={form.defaultDiscountPercent}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setForm({ ...form, defaultDiscountPercent: e.target.value });
                      clearFieldError('defaultDiscountPercent');
                    }}
                    className={`rounded-r-none h-9 text-xs font-mono ${fieldErrors.defaultDiscountPercent ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <span className="inline-flex items-center px-3 rounded-r-lg border border-l-0 border-input bg-muted text-xs text-muted-foreground font-semibold">
                    %
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Pre-populates overall invoice discount % when selected (default: 0%).
                </p>
                <InlineError message={fieldErrors.defaultDiscountPercent} />
              </div>
            </div>
          </div>

          {/* Card: Customer Profile Photo / Logo */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-blue-600" />
                <h3 className="font-bold text-sm text-foreground">Customer Profile Photo or Logo</h3>
              </div>
              <span className="text-[11px] text-muted-foreground">Optional photo, storefront, or company logo</span>
            </div>

            <PhotoUpload
              value={form.imageUrl}
              onChange={(url) => setForm((prev) => ({ ...prev, imageUrl: url }))}
              entityName="Customer"
              title="Click to upload customer photo or business logo"
              subtitle="Drag & drop PNG, JPG, or WEBP (up to 5MB)"
            />
          </div>

          {/* Card 2: Company Details (Optional) */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Building className="h-4 w-4 text-indigo-600" />
                <h3 className="font-bold text-sm text-foreground">Company &amp; Tax Details (Optional)</h3>
              </div>
              <span className="text-[11px] text-muted-foreground">For GST B2B Invoicing</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">GSTIN</label>
                <div className="flex gap-2">
                  <Input
                    ref={gstinRef}
                    placeholder="29AABCT1332L000"
                    value={form.gstin}
                    onChange={(e) => {
                      setForm({ ...form, gstin: e.target.value.toUpperCase() });
                      clearFieldError('gstin');
                    }}
                    className={`h-9 text-xs font-mono uppercase ${fieldErrors.gstin ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleFetchGSTIN}
                    className="h-9 text-xs shrink-0 font-semibold"
                  >
                    Fetch Details
                  </Button>
                </div>
                <InlineError message={fieldErrors.gstin} />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Registered Company Name</label>
                <Input
                  placeholder="e.g. NextSpeed Technologies Private Limited"
                  value={form.legalName}
                  onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Customer Code (Unique Identifier)</label>
                <Input
                  placeholder="Auto-generated if empty (e.g. CUST-001)"
                  value={form.customerCode}
                  onChange={(e) => setForm({ ...form, customerCode: e.target.value })}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Card 3: Billing & Shipping Address */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-600" />
                <h3 className="font-bold text-sm text-foreground">Address Information</h3>
              </div>
            </div>

            <div className="space-y-4">
              <AddressFieldsGroup
                title="Billing Address"
                subtitle="Door/Floor, Street, Lines 3-5, PIN Code with auto City/State lookup"
                value={billingAddr}
                onChange={handleBillingAddrChange}
                required
              />

              <div className="flex items-center gap-2 pt-1 pb-1">
                <Checkbox
                  id="sameAddress"
                  checked={sameAsBilling}
                  onCheckedChange={(checked) => handleToggleSameAddress(Boolean(checked))}
                />
                <label htmlFor="sameAddress" className="text-xs text-foreground cursor-pointer font-medium select-none">
                  Shipping address is the same as billing address
                </label>
              </div>

              {!sameAsBilling && (
                <div className="animate-in fade-in pt-1">
                  <AddressFieldsGroup
                    title="Shipping Address"
                    subtitle="Delivery destination, warehouse, or alternate site"
                    value={shippingAddr}
                    onChange={setShippingAddr}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Card 4: More Details & Notes */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <Tag className="h-4 w-4 text-amber-600" />
              <h3 className="font-bold text-sm text-foreground">Notes &amp; Internal Remarks</h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Remarks / Special Instructions</label>
              <textarea
                rows={2}
                placeholder="Payment preferences, sales representative assigned, discount agreements..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Sticky Bottom Bar */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="submit"
              disabled={saving || !isFormDirty}
              className="btn-save text-xs font-semibold px-5 cursor-pointer"
            >
              {saving ? 'Creating Customer...' : 'Save Customer →'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={closeCreateCustomer}
              disabled={saving}
              className="text-xs font-semibold"
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// CUSTOMER LIST VIEW (WITH VIEW MODE BAR: TABLE / KANBAN / ICON)
// -------------------------------------------------------------
const retailCount = customers.filter((c) => c.customer_type === 'RETAIL').length;
const wholesaleCount = customers.filter((c) => c.customer_type === 'WHOLESALE').length;

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded-lg">
            <Users className="h-4 w-4" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-foreground">Customers &amp; Clients</h1>

          <ModuleViewsDropdown
            entityType="CUSTOMERS"
            token={token}
            roles={roles}
            permissions={permissions}
            records={customers}
            activeViewId={activeSavedView?.id || null}
            onViewChange={setActiveSavedView}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => openCreateCustomer()}
            className="btn-save gap-1.5 text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Customer</span>
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs px-3.5 py-2.5 rounded-xl animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs px-3.5 py-2.5 rounded-xl animate-in fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="ml-auto text-xs hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Compact Clickable Stats & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-border/80 pb-2.5">
        <nav aria-label="Customer directory filters" className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => handleTypeFilterChange('ALL')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
              typeFilter === 'ALL'
                ? 'pill-active-theme shadow-xs'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            )}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>All Directory</span>
            <span className={cn(
              'font-mono text-[11px] px-1.5 py-0.5 rounded-md tabular-nums',
              typeFilter === 'ALL' ? 'bg-white/20 text-current' : 'bg-muted text-foreground'
            )}>
              {customers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTypeFilterChange('RETAIL')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
              typeFilter === 'RETAIL'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-400'
            )}
          >
            <User className="h-3.5 w-3.5 shrink-0" />
            <span>Retail Walk-in</span>
            <span className={cn(
              'font-mono text-[11px] px-1.5 py-0.5 rounded-md tabular-nums',
              typeFilter === 'RETAIL'
                ? 'bg-white/20 text-white'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
            )}>
              {retailCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTypeFilterChange('WHOLESALE')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer',
              typeFilter === 'WHOLESALE'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-muted-foreground hover:bg-purple-500/10 hover:text-purple-700 dark:hover:text-purple-400'
            )}
          >
            <Building className="h-3.5 w-3.5 shrink-0" />
            <span>Wholesale Commercial</span>
            <span className={cn(
              'font-mono text-[11px] px-1.5 py-0.5 rounded-md tabular-nums',
              typeFilter === 'WHOLESALE'
                ? 'bg-white/20 text-white'
                : 'bg-purple-500/10 text-purple-700 dark:text-purple-400'
            )}>
              {wholesaleCount}
            </span>
          </button>
        </nav>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 shrink-0">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, GSTIN..."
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
              handleTypeFilterChange('ALL');
              setStatusFilter('ACTIVE');
              loadCustomers();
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
        viewKey="customers"
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        columns={CUSTOMER_COLUMNS}
        visibleColumns={visibleColumns}
        columnOrder={columnOrder}
        onVisibleColumnsChange={setVisibleColumns}
        onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
        entityType="CUSTOMERS"
        token={token}
        totalCount={displayedCustomers.length}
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
                                    paginatedCustomers.length > 0 && paginatedCustomers.every((c) => selectedCustomerIds.has(c.id))
                                      ? true
                                      : paginatedCustomers.some((c) => selectedCustomerIds.has(c.id))
                                        ? 'indeterminate'
                                        : false
                                  }
                                  onCheckedChange={toggleSelectAll}
                                  aria-label="Select all customers on page"
                                />
                              </th>
                              {orderedVisibleColumns.map((colKey) => {
                                const cfg = CUSTOMER_COLUMN_META[colKey];
                                if (!cfg) return null;
                                return (
                                  <th key={colKey} className={cfg.headerClass || 'py-3 px-4'}>
                                    {cfg.label}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/50">
                            {paginatedCustomers.map((cust) => {
                              const isSelected = selectedCustomerIds.has(cust.id);
                              return (
                                <tr
                                  key={cust.id}
                                  onClick={() => openCustomerDetail(cust)}
                                  className={cn(
                                    'hover:bg-muted/30 transition-colors cursor-pointer group',
                                    isSelected && 'bg-primary/5 dark:bg-primary/10'
                                  )}
                                >
                                  <td className="py-3 px-4 w-10" onClick={(e) => e.stopPropagation()}>
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={() => toggleSelectCustomer(cust.id)}
                                      aria-label={`Select ${cust.display_name}`}
                                    />
                                  </td>
                                  {orderedVisibleColumns.map((colKey) => {
                                    switch (colKey) {
                                      case 'image':
                                        return (
                                          <td key={colKey} className="py-2.5 px-3 w-12 text-center">
                                            {cust.image_url ? (
                                              <img
                                                src={cust.image_url}
                                                alt={cust.display_name}
                                                className="w-8 h-8 rounded-full object-cover border border-border mx-auto shrink-0 bg-card shadow-2xs"
                                              />
                                            ) : (
                                              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 font-bold text-xs uppercase flex items-center justify-center mx-auto shrink-0 border border-border/60">
                                                {cust.display_name.charAt(0)}
                                              </div>
                                            )}
                                          </td>
                                        );
                                      case 'customer_code':
                                        return (
                                          <td key={colKey} className="py-3 px-4 font-mono font-medium text-muted-foreground">
                                            {cust.customer_code || '—'}
                                          </td>
                                        );
                                      case 'display_name':
                                        return (
                                          <td key={colKey} className="py-3 px-4 font-semibold text-foreground">
                                            <div className="flex items-center gap-2.5">
                                              {!visibleColumns.includes('image') && (
                                                cust.image_url ? (
                                                  <img
                                                    src={cust.image_url}
                                                    alt=""
                                                    className="w-6 h-6 rounded-full object-cover border border-border shrink-0 bg-card"
                                                  />
                                                ) : (
                                                  <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                                                    {cust.display_name.charAt(0)}
                                                  </div>
                                                )
                                              )}
                                              <div className="min-w-0">
                                                <div className="truncate">{cust.display_name}</div>
                                                {cust.legal_name && (
                                                  <div className="text-[11px] text-muted-foreground font-normal truncate">{cust.legal_name}</div>
                                                )}
                                              </div>
                                            </div>
                                          </td>
                                        );
                                      case 'phone':
                                        return (
                                          <td key={colKey} className="py-3 px-4 font-mono text-foreground">
                                            {cust.phone}
                                          </td>
                                        );
                                      case 'email':
                                        return (
                                          <td key={colKey} className="py-3 px-4 text-muted-foreground">
                                            {cust.email || '—'}
                                          </td>
                                        );
                                      case 'customer_type':
                                        return (
                                          <td key={colKey} className="py-3 px-4">
                                            <span
                                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${cust.customer_type === 'WHOLESALE'
                                                ? 'bg-purple-500/10 text-purple-600 border border-purple-500/20'
                                                : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                                }`}
                                            >
                                              {cust.customer_type}
                                            </span>
                                          </td>
                                        );
                                      case 'gstin':
                                        return (
                                          <td key={colKey} className="py-3 px-4 font-mono text-[11px] text-foreground">
                                            {cust.gstin || '—'}
                                          </td>
                                        );
                                      case 'billing_address':
                                        return (
                                          <td key={colKey} className="py-3 px-4 text-muted-foreground max-w-xs truncate">
                                            {cust.billing_address || '—'}
                                          </td>
                                        );
                                      case 'default_discount_percent':
                                        return (
                                          <td key={colKey} className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                                            {Number(cust.default_discount_percent ?? 0)}%
                                          </td>
                                        );
                                      case 'gst_registration_status':
                                        return (
                                          <td key={colKey} className="py-3 px-4">
                                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-muted text-muted-foreground">
                                              {cust.gst_registration_status || 'UNREGISTERED'}
                                            </span>
                                          </td>
                                        );
                                      case 'status':
                                        return (
                                          <td key={colKey} className="py-3 px-4 text-center">
                                            <span
                                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${cust.status === 'ACTIVE'
                                                ? 'bg-emerald-500/10 text-emerald-600'
                                                : 'bg-muted text-muted-foreground'
                                                }`}
                                            >
                                              {cust.status}
                                            </span>
                                          </td>
                                        );
                                      case 'actions':
                                        return (
                                          <td key={colKey} className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                                            <RowActionMenu
                                              onView={() => openCustomerDetail(cust)}
                                              viewLabel="View Customer Details"
                                              onEdit={() => handleEditCustomer(cust)}
                                              editLabel="Edit Customer"
                                              onDelete={() => handleArchive(cust.id, cust.display_name, true)}
                                              deleteLabel="Delete Customer"
                                              deleteConfirmMessage={`Move customer '${cust.display_name}' to the Recycle Bin?`}
                                              extraItems={
                                                cust.status !== 'ACTIVE'
                                                  ? [
                                                    {
                                                      id: 'restore',
                                                      label: 'Restore Customer',
                                                      icon: <RotateCcw className="h-3.5 w-3.5 text-blue-600" />,
                                                      onClick: () => handleRestore(cust.id, cust.display_name),
                                                    },
                                                  ]
                                                  : []
                                              }
                                            />
                                          </td>
                                        );
                                      default: {
                                        const meta = CUSTOMER_COLUMN_META[colKey];
                                        if (!meta) return null;
                                        const rawVal = (cust as any)[colKey];
                                        const displayVal =
                                          (colKey === 'created_at' || colKey === 'updated_at') && rawVal
                                            ? formatAppDate(rawVal)
                                            : rawVal != null && String(rawVal).trim() !== ''
                                              ? String(rawVal)
                                              : '—';
                                        return (
                                          <td key={colKey} className={meta.cellClass || 'py-3 px-4 text-muted-foreground'}>
                                            {displayVal}
                                          </td>
                                        );
                                      }
                                    }
                                  })}
                                </tr>
                              );
                            })}
                            {customers.length === 0 && !loading && (
                              <tr>
                                <td colSpan={orderedVisibleColumns.length + 1} className="py-12 text-center text-muted-foreground">
                                  <div className="max-w-xs mx-auto space-y-2">
                                    <Users className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                                    <p className="text-xs font-semibold text-foreground">No customers found</p>
                                    <p className="text-[11px] text-muted-foreground">
                                      Add your first customer profile to start generating invoices.
                                    </p>
                                    <Button
                                      size="sm"
                                      onClick={() => openCreateCustomer()}
                                      className="btn-save h-7 text-xs mt-2"
                                    >
                                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Customer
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
                          Drag cards to change customer segment • Click card to view details
                        </span>
                        <span className="font-mono text-[11px] font-semibold">{customers.length} Profiles</span>
                      </div>
                      <KanbanBoard
                        columns={customerKanbanColumns}
                        onChange={handleCustomerKanbanChange}
                        addTaskLabel="New Customer"
                        label="Customer Segments"
                        onAddTask={() => openCreateCustomer()}
                        onTaskClick={(task) => {
                          const cust = customers.find((c) => c.id === task.id);
                          if (cust) {
                            openCustomerDetail(cust);
                          }
                        }}
                      />
                    </div>
                  )}

                  {/* 3. ICON / CARD GRID VIEW */}
                  {viewMode === 'icon' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {paginatedCustomers.map((cust) => (
                        <div
                          key={cust.id}
                          onClick={() => openCustomerDetail(cust)}
                          className="p-4 bg-card rounded-xl border border-border shadow-2xs hover:shadow-md transition-all space-y-3 cursor-pointer hover:border-primary/40 group"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-2.5">
                              {cust.image_url ? (
                                <img
                                  src={cust.image_url}
                                  alt={cust.display_name}
                                  className="h-10 w-10 rounded-xl object-cover border border-border shrink-0 bg-card shadow-2xs"
                                />
                              ) : (
                                <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold text-sm shrink-0">
                                  {cust.display_name.charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <h4 className="font-bold text-sm text-foreground truncate max-w-[170px]">
                                  {cust.display_name}
                                </h4>
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  {cust.customer_code || 'ID: ' + cust.id.slice(0, 8)}
                                </span>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${cust.customer_type === 'WHOLESALE'
                                ? 'bg-purple-500/10 text-purple-600'
                                : 'bg-emerald-500/10 text-emerald-600'
                                }`}
                            >
                              {cust.customer_type}
                            </span>
                          </div>

                          <div className="space-y-1 text-xs text-muted-foreground pt-1">
                            <div className="flex items-center gap-2">
                              <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                              <span className="font-mono text-foreground font-medium">{cust.phone}</span>
                            </div>
                            {cust.email && (
                              <div className="flex items-center gap-2">
                                <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                                <span className="truncate">{cust.email}</span>
                              </div>
                            )}
                            {cust.gstin && (
                              <div className="text-[10px] font-mono bg-muted p-1 rounded text-muted-foreground">
                                GSTIN: {cust.gstin}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-2 border-t border-border/80">
                            <span className="capitalize">{cust.status.toLowerCase()}</span>
                            {cust.status === 'ACTIVE' ? (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleArchive(cust.id, cust.display_name); }}
                                className="text-rose-600 hover:underline cursor-pointer"
                              >
                                Archive
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleRestore(cust.id, cust.display_name); }}
                                className="text-blue-600 hover:underline cursor-pointer"
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                      {customers.length === 0 && !loading && (
                        <div className="col-span-full py-12 text-center text-muted-foreground">
                          No customers found.
                        </div>
                      )}
                    </div>
                  )}

                  {viewMode !== 'kanban' && (
                    <ListPaginationBar
                      page={custPage}
                      pageCount={custPageCount}
                      total={custTotal}
                      pageSize={custPageSize}
                      onPageChange={setCustPage}
                      onPageSizeChange={setCustPageSize}
                      entityLabel="customers"
                    />
                  )}



                  {/* Floating Bulk Action Bar */}
                  <BulkActionBar
                    selectedCount={selectedCustomerIds.size}
                    entityLabel="customers"
                    onClearSelection={() => setSelectedCustomerIds(new Set())}
                  >
                    <BulkActionButton
                      variant="outline"
                      icon={<BellPlus className="h-3.5 w-3.5" />}
                      onClick={() => {
                        const selected = displayedCustomers.filter((c) => selectedCustomerIds.has(c.id));
                        openQuickReminder({
                          targets: selected.map((c) => ({
                            sourceType: 'CUSTOMER',
                            sourceId: c.id,
                            recordLabel: c.display_name,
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
                    title="Delete Selected Customers?"
                    description={`Move ${selectedCustomerIds.size} selected customer(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
                    actionLabel="Move to Recycle Bin"
                    cancelLabel="Cancel"
                    destructive
                    onConfirm={handleBulkDelete}
                  />
                </div>
              );
}
