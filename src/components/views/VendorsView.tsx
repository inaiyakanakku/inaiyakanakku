import React, { useState, useEffect } from 'react';
import {
  Truck,
  Search,
  Plus,
  Phone,
  Mail,
  MapPin,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Building2,
  CreditCard,
  X,
  Download,
  CheckCircle,
  Ban,
  Edit,
  Trash2,
  ArrowLeft,
  ShieldCheck,
  Clock,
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
import { exportToCSV, cn } from '@/lib/utils';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { Drawer, DrawerContent, DrawerFooter } from '@/components/ui/drawer';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { RecordEmailsPanel } from '@/components/common/RecordEmailsPanel';
import { QuickEditField } from '@/components/common/QuickEditField';
import { quickEditRecord } from '@/lib/quickEditApi';
import {
  validateEmailValue,
  validateGstinValue,
  validateMinLengthValue,
  validatePhoneValue,
} from '@/lib/fieldValidation';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

export interface Vendor {
  id: string;
  vendor_code: string;
  display_name: string;
  contact_person?: string;
  phone?: string;
  email?: string;
  address?: string;
  gstin?: string;
  pan?: string;
  payment_terms?: string;
  status: 'ACTIVE' | 'INACTIVE';
  notes?: string;
  created_at: string;
}

interface VendorsViewProps {
  token: string;
  companyId: string;
  permissions: string[];
  initialVendorId?: string;
}

export function VendorsView({ token, companyId, initialVendorId }: VendorsViewProps) {
  useUserDateTimePreferences();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const {
    page: venPage,
    setPage: setVenPage,
    pageSize: venPageSize,
    setPageSize: setVenPageSize,
    pageCount: venPageCount,
    total: venTotal,
    paginatedItems: paginatedVendors,
  } = usePagination(vendors, 'vendors');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Multi-select & Bulk operations
  const [selectedVendorIds, setSelectedVendorIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);

  // Detail View and Edit States
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);

  const openVendorDetail = (vendor: Vendor, replaceHistory = false) => {
    setSelectedVendor(vendor);
    setEditingVendor(null);
    setShowModal(false);
    if (typeof window !== 'undefined') {
      const targetId = (vendor as any).org_record_id || (vendor as any).public_id || vendor.id;
      const targetHash = `#/vendors/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'vendors', vendorId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'vendors', vendorId: targetId }, '', targetHash);
      }
    }
  };

  const closeVendorDetail = () => {
    setSelectedVendor(null);
    setEditingVendor(null);
    setShowModal(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'vendors' }, '', '#/vendors');
    }
  };

  const handleQuickEditVendor = async (vendorId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<Vendor>(
      `/api/v1/vendors/${vendorId}`,
      token,
      companyId,
      patch
    );
    setSelectedVendor((prev) => (prev && prev.id === vendorId ? { ...prev, ...updated } : prev));
    setVendors((prev) => prev.map((v) => (v.id === vendorId ? { ...v, ...updated } : v)));
    notifySuccess('Vendor updated.');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first !== 'vendors' && first !== 'vendor') return;

      if (parts[1] && parts[1] !== 'create' && parts[1] !== 'new') {
        const id = parts[1];
        const isEdit = parts[2] === 'edit' || window.location.hash.endsWith('/edit');
        const found = vendors.find(
          (v) =>
            String(v.id) === String(id) ||
            String((v as any).org_record_id) === String(id) ||
            String((v as any).public_id) === String(id)
        );
        if (found) {
          if (isEdit) {
            handleEditVendor(found);
          } else {
            setSelectedVendor(found);
            setEditingVendor(null);
            setShowModal(false);
          }
        } else {
          fetch(`/api/v1/vendors/${id}`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => r.json())
            .then((d) => {
              if (d.data) {
                if (isEdit) {
                  handleEditVendor(d.data);
                } else {
                  setSelectedVendor(d.data);
                  setEditingVendor(null);
                  setShowModal(false);
                }
              }
            })
            .catch(() => {});
        }
      } else {
        setSelectedVendor(null);
        if (parts[1] === 'create' || parts[1] === 'new') {
          setEditingVendor(null);
          setShowModal(true);
        } else {
          setShowModal(false);
        }
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    syncFromLocation();
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [vendors, token]);

  useEffect(() => {
    if (initialVendorId && vendors.length > 0) {
      const isEdit = typeof window !== 'undefined' && window.location.hash.includes('/edit');
      const found = vendors.find((v) => String(v.id) === String(initialVendorId) || String((v as any).org_record_id) === String(initialVendorId) || String((v as any).public_id) === String(initialVendorId));
      if (found) {
        if (isEdit) {
          handleEditVendor(found);
        } else {
          setSelectedVendor(found);
        }
      }
    }
  }, [initialVendorId, vendors]);

  useEffect(() => {
    setSelectedVendorIds(new Set());
  }, [statusFilter]);

  const toggleSelectVendor = (id: string) => {
    setSelectedVendorIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedVendors.map((v) => v.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedVendorIds.has(id));
    setSelectedVendorIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkStatusChange = async (newStatus: 'ACTIVE' | 'INACTIVE') => {
    if (selectedVendorIds.size === 0) return;
    const ids = Array.from(selectedVendorIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/vendors/${id}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ status: newStatus }),
          })
        )
      );
      notifySuccess(`Updated ${ids.length} vendors to ${newStatus}.`);
      setSelectedVendorIds(new Set());
      loadVendors();
    } catch (err: any) {
      notifyError(err.message || 'Bulk status update failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeleteVendors = async () => {
    if (selectedVendorIds.size === 0) return;
    const ids = Array.from(selectedVendorIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/vendors/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} vendor(s) to Recycle Bin.`);
      setSelectedVendorIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadVendors();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedVendorIds.size === 0) return;
    const selected = vendors.filter((v) => selectedVendorIds.has(v.id));
    const rows = selected.map((v) => ({
      'Vendor Code': v.vendor_code,
      'Display Name': v.display_name,
      'Contact Person': v.contact_person || '',
      Phone: v.phone || '',
      Email: v.email || '',
      Address: v.address || '',
      GSTIN: v.gstin || '',
      PAN: v.pan || '',
      'Payment Terms': v.payment_terms || '',
      Status: v.status,
    }));
    exportToCSV(`vendors_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} vendors to CSV.`);
  };

  // New Vendor Modal
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    vendorCode: '',
    displayName: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstin: '',
    pan: '',
    paymentTerms: 'Net 15',
    address: '',
    notes: '',
  });

  const isFormDirty =
    form.displayName.trim() !== '' ||
    form.phone.trim() !== '' ||
    form.email.trim() !== '' ||
    form.gstin.trim() !== '' ||
    form.contactPerson.trim() !== '' ||
    form.address.trim() !== '';

  const loadVendors = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams();
      params.append('limit', '1000');
      if (search.trim()) params.append('search', search.trim());
      if (statusFilter !== 'ALL') params.append('status', statusFilter);

      const res = await fetch(`/api/v1/vendors?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to load vendors');
      setVendors(data.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, [statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadVendors();
  };

  const handleEditVendor = (vendor: Vendor) => {
    setEditingVendor(vendor);
    setForm({
      vendorCode: vendor.vendor_code || '',
      displayName: vendor.display_name || '',
      contactPerson: vendor.contact_person || '',
      phone: vendor.phone || '',
      email: vendor.email || '',
      gstin: vendor.gstin || '',
      pan: vendor.pan || '',
      paymentTerms: vendor.payment_terms || 'Net 15',
      address: vendor.address || '',
      notes: '',
    });
    setSelectedVendor(null);
    setShowModal(true);
    if (typeof window !== 'undefined') {
      const targetId = (vendor as any).org_record_id || (vendor as any).public_id || vendor.id;
      const targetHash = `#/vendors/${targetId}/edit`;
      if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'vendors', vendorId: targetId, isEdit: true }, '', targetHash);
      }
    }
  };

  const handleDeleteVendor = async (vendor: Vendor) => {
    try {
      const res = await fetch(`/api/v1/vendors/${vendor.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete vendor');
      notifySuccess(`Vendor '${vendor.display_name}' deleted successfully.`);
      if (selectedVendor?.id === vendor.id) {
        setSelectedVendor(null);
      }
      loadVendors();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete vendor');
    }
  };

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstError =
      validateMinLengthValue(form.displayName, 2, 'Vendor Display Name') ||
      validatePhoneValue(form.phone) ||
      validateEmailValue(form.email) ||
      validateGstinValue(form.gstin);
    if (firstError) {
      setErrorMessage(firstError);
      notifyError(firstError);
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      const isUpdating = !!editingVendor;
      const endpoint = isUpdating ? `/api/v1/vendors/${editingVendor.id}` : '/api/v1/vendors';
      const method = isUpdating ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || (isUpdating ? 'Failed to update vendor' : 'Failed to create vendor'));

      setShowModal(false);
      setEditingVendor(null);
      if (data?.data) {
        openVendorDetail(data.data, true);
      } else {
        closeVendorDetail();
      }
      setForm({
        vendorCode: '',
        displayName: '',
        contactPerson: '',
        phone: '',
        email: '',
        gstin: '',
        pan: '',
        paymentTerms: 'Net 15',
        address: '',
        notes: '',
      });
      const msg = isUpdating
        ? `Vendor '${form.displayName}' updated successfully.`
        : `Vendor '${data.data.display_name}' created successfully.`;
      notifySuccess(msg);
      loadVendors();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setSaving(false);
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE VENDOR DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (selectedVendor && !showModal) {
    return (
      <div className="min-h-screen bg-background pb-20 animate-in fade-in duration-150">
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeVendorDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Vendors</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-base font-bold text-foreground truncate">{selectedVendor.display_name}</h1>
                <Badge tone={selectedVendor.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm" dot>
                  {selectedVendor.status}
                </Badge>
                <Badge tone="outline" className="font-mono text-[10px] hidden sm:inline-flex">
                  {selectedVendor.vendor_code}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Vendor', message: `Are you sure you want to delete vendor '${selectedVendor.display_name}'?`, confirmLabel: 'Delete Vendor' })) {
                    const toDelete = selectedVendor;
                    closeVendorDetail();
                    handleDeleteVendor(toDelete);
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
                  openEmailCompose({
                    entrySource: 'record',
                    moduleApiName: 'vendors',
                    sourceType: 'VENDOR',
                    sourceId: selectedVendor.id,
                    recordLabel: selectedVendor.display_name,
                    defaultRecipientEmail: selectedVendor.email || '',
                    defaultRecipientName: selectedVendor.display_name || '',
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
                    sourceType: 'VENDOR',
                    sourceId: selectedVendor.id,
                    recordLabel: selectedVendor.display_name,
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
                  const toEdit = selectedVendor;
                  closeVendorDetail();
                  handleEditVendor(toEdit);
                }}
                className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Vendor</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center font-bold text-2xl shrink-0 border border-amber-500/20">
                {selectedVendor.display_name.charAt(0).toUpperCase()}
              </div>
              <div>
                <QuickEditField
                  label="Vendor Name"
                  value={selectedVendor.display_name}
                  displayClassName="text-xl font-bold text-foreground truncate"
                  validate={(v) => (v.trim().length < 2 ? 'Name must be at least 2 characters' : null)}
                  onSave={(nextName) => handleQuickEditVendor(selectedVendor.id, { displayName: nextName.trim() })}
                />
                <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1 flex-wrap">
                  <span className="font-mono text-primary font-semibold">Code: {selectedVendor.vendor_code}</span>
                  {selectedVendor.contact_person && (
                    <>
                      <span>•</span>
                      <span>Contact: {selectedVendor.contact_person}</span>
                    </>
                  )}
                  {selectedVendor.payment_terms && (
                    <>
                      <span>•</span>
                      <span className="font-medium">Terms: {selectedVendor.payment_terms}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <QuickEditField
                label="Vendor Status"
                type="select"
                value={selectedVendor.status}
                options={[
                  { value: 'ACTIVE', label: 'ACTIVE' },
                  { value: 'INACTIVE', label: 'INACTIVE' },
                ]}
                onSave={(nextStatus) => handleQuickEditVendor(selectedVendor.id, { status: nextStatus })}
                displayValue={
                  <Badge tone={selectedVendor.status === 'ACTIVE' ? 'success' : 'neutral'} className="text-xs px-3 py-1">
                    {selectedVendor.status}
                  </Badge>
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column: Contact & Tax */}
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Phone className="h-4 w-4 text-primary" /> Contact Details
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Contact Person</span>
                    <QuickEditField
                      label="Contact Person"
                      value={selectedVendor.contact_person || ''}
                      displayClassName="font-semibold text-foreground"
                      onSave={(val) => handleQuickEditVendor(selectedVendor.id, { contactPerson: val })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Phone</span>
                    <QuickEditField
                      label="Phone"
                      type="tel"
                      value={selectedVendor.phone || ''}
                      displayClassName="font-mono font-medium text-foreground"
                      onSave={(val) => handleQuickEditVendor(selectedVendor.id, { phone: val })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Email</span>
                    <QuickEditField
                      label="Email"
                      type="email"
                      value={selectedVendor.email || ''}
                      displayClassName="font-medium text-foreground"
                      onSave={(val) => handleQuickEditVendor(selectedVendor.id, { email: val })}
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" /> Tax &amp; Business Information
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">GSTIN</span>
                    <QuickEditField
                      label="GSTIN"
                      value={selectedVendor.gstin || ''}
                      displayClassName="font-mono font-bold text-foreground"
                      validate={(val) => validateGstinValue(val)}
                      onSave={(val) => handleQuickEditVendor(selectedVendor.id, { gstin: val })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Payment Terms</span>
                    <QuickEditField
                      label="Payment Terms"
                      value={selectedVendor.payment_terms || ''}
                      emptyText="Net 30"
                      displayClassName="font-medium text-foreground"
                      onSave={(val) => handleQuickEditVendor(selectedVendor.id, { paymentTerms: val })}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Address & Audit */}
            <div className="space-y-6">
              <div className="group/quick-row p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-amber-600" /> Vendor Address
                </h3>
                <div className="p-4 rounded-xl border border-border bg-muted/20 text-xs">
                  <QuickEditField
                    label="Vendor Address"
                    type="textarea"
                    value={selectedVendor.address || ''}
                    emptyText="No physical address provided."
                    displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                    onSave={(val) => handleQuickEditVendor(selectedVendor.id, { address: val })}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" /> Notes &amp; Timestamps
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium block mb-1">Notes</span>
                    <QuickEditField
                      label="Notes"
                      type="textarea"
                      value={selectedVendor.notes || ''}
                      emptyText="Click to add vendor notes"
                      displayClassName="text-foreground whitespace-pre-wrap leading-relaxed"
                      onSave={(val) => handleQuickEditVendor(selectedVendor.id, { notes: val })}
                      className="w-full"
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium">Registered Date</span>
                    <span className="font-medium text-foreground">
                      {formatAppDate(selectedVendor.created_at)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <RecordEmailsPanel
            token={token}
            companyId={companyId}
            sourceType="VENDOR"
            sourceId={selectedVendor.id}
            recordLabel={selectedVendor.display_name}
            defaultRecipientEmail={selectedVendor.email || ''}
            defaultRecipientName={selectedVendor.display_name || ''}
            defaultSubject={`Purchase & Account Inquiry — ${selectedVendor.display_name}`}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg">
              <Truck className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Vendors &amp; Suppliers</h1>
            <Badge tone="outline" className="font-mono text-xs bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/40">
              {vendors.length} Total
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Supplier accounts, raw material procurement terms, payment tenures, and GSTIN compliance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={loadVendors}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button
            size="sm"
            onClick={() => setShowModal(true)}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Add Vendor
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-sm px-4 py-3 rounded-xl animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/20 text-destructive text-sm px-4 py-3 rounded-xl animate-in fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="ml-auto text-xs hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-card border border-border p-3 rounded-2xl shadow-xs">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by vendor name, code, contact person, or GSTIN..."
            className="pl-9 bg-background h-10 w-full"
          />
        </form>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground font-medium">Status:</span>
          {(['ACTIVE', 'ALL', 'INACTIVE'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                statusFilter === st
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Vendors Grid */}
      {vendors.length > 0 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-muted-foreground bg-muted/30 border border-border/60 rounded-xl">
          <div className="flex items-center gap-2">
            <Checkbox
              checked={
                paginatedVendors.length > 0 && paginatedVendors.every((v) => selectedVendorIds.has(v.id))
                  ? true
                  : paginatedVendors.some((v) => selectedVendorIds.has(v.id))
                  ? 'indeterminate'
                  : false
              }
              onCheckedChange={toggleSelectAll}
              aria-label="Select all vendors"
            />
            <span className="font-medium text-foreground">Select Page ({paginatedVendors.length} of {vendors.length} vendors)</span>
          </div>
          {selectedVendorIds.size > 0 && (
            <span className="font-semibold text-primary">{selectedVendorIds.size} selected</span>
          )}
        </div>
      )}

      {loading && vendors.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card border border-border rounded-2xl">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mb-3" />
          <p className="text-sm text-muted-foreground">Loading vendors directory...</p>
        </div>
      ) : vendors.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 bg-card border border-dashed border-border rounded-2xl text-center">
          <Truck className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <h3 className="font-semibold text-foreground">No vendors found</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            {search ? `No vendor matched "${search}".` : 'Add your first supplier or farmer collective profile to register purchase receipts.'}
          </p>
          <Button
            size="sm"
            onClick={() => setShowModal(true)}
            className="mt-4 gap-2"
          >
            <Plus className="h-4 w-4" />
            Add First Vendor
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedVendors.map((vendor) => {
            const isSelected = selectedVendorIds.has(vendor.id);
            return (
            <div
              key={vendor.id}
              onClick={() => openVendorDetail(vendor)}
              className={cn(
                "flex flex-col justify-between p-5 rounded-2xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all duration-200 cursor-pointer",
                isSelected && "border-primary ring-1 ring-primary/40 bg-primary/5 dark:bg-primary/10"
              )}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectVendor(vendor.id)}
                        aria-label={`Select ${vendor.display_name}`}
                      />
                    </div>
                    <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground leading-tight">{vendor.display_name}</h3>
                      <span className="text-[11px] font-mono text-muted-foreground">{vendor.vendor_code}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <Badge tone={vendor.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm" dot>
                      {vendor.status}
                    </Badge>
                    <RowActionMenu
                      onView={() => openVendorDetail(vendor)}
                      viewLabel="View Vendor"
                      onEdit={() => handleEditVendor(vendor)}
                      editLabel="Edit Vendor"
                      onDelete={() => handleDeleteVendor(vendor)}
                      deleteLabel="Delete Vendor"
                      deleteConfirmMessage={`Are you sure you want to delete vendor '${vendor.display_name}'?`}
                    />
                  </div>
                </div>

                {vendor.contact_person && (
                  <p className="text-xs text-muted-foreground">Contact: <span className="font-medium text-foreground">{vendor.contact_person}</span></p>
                )}

                <div className="space-y-1.5 text-xs text-muted-foreground pt-1 border-t border-border/50">
                  {vendor.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
                      <span className="font-medium text-foreground">{vendor.phone}</span>
                    </div>
                  )}

                  {vendor.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
                      <span className="truncate">{vendor.email}</span>
                    </div>
                  )}

                  {vendor.address && (
                    <div className="flex items-start gap-2 line-clamp-2">
                      <MapPin className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{vendor.address}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    {vendor.payment_terms && (
                      <div className="flex items-center gap-1 font-mono text-[11px] bg-muted px-2 py-0.5 rounded-md">
                        <CreditCard className="h-3 w-3 text-muted-foreground" />
                        <span>{vendor.payment_terms}</span>
                      </div>
                    )}

                    {vendor.gstin && (
                      <div className="flex items-center gap-1 font-mono text-[11px] bg-muted px-2 py-0.5 rounded-md">
                        <span className="text-muted-foreground">GSTIN:</span>
                        <span className="font-semibold text-foreground">{vendor.gstin}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 mt-3 border-t border-border/50 text-[11px] text-muted-foreground">
                <span>Registered {formatAppDate(vendor.created_at)}</span>
                {vendor.pan && <span>PAN: {vendor.pan}</span>}
              </div>
            </div>
            );
          })}
        </div>
      )}

      <ListPaginationBar
        page={venPage}
        pageCount={venPageCount}
        total={venTotal}
        pageSize={venPageSize}
        onPageChange={setVenPage}
        onPageSizeChange={setVenPageSize}
        entityLabel="vendors"
      />

      {/* New Vendor Modal */}
      {showModal && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  {editingVendor ? <Edit className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-foreground">
                    {editingVendor ? 'Edit Vendor Profile' : 'Add New Vendor'}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {editingVendor ? 'Update supplier contact details and tax credentials.' : 'Register raw material or packaging supplier profile.'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditingVendor(null);
                }}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-600 text-xs px-3 py-2 rounded-lg">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleCreateVendor} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Vendor Code (Optional)</label>
                  <Input
                    placeholder="Auto-generated if empty"
                    value={form.vendorCode}
                    onChange={(e) => setForm({ ...form, vendorCode: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Payment Terms</label>
                  <select
                    className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                    value={form.paymentTerms}
                    onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                  >
                    <option value="Immediate">Immediate / Cash on Delivery</option>
                    <option value="Net 7">Net 7 Days</option>
                    <option value="Net 15">Net 15 Days</option>
                    <option value="Net 30">Net 30 Days</option>
                    <option value="Net 45">Net 45 Days</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  Display Name <span className="text-destructive">*</span>
                </label>
                <Input
                  required
                  placeholder="e.g. Coimbatore Millet Organic Farms"
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Contact Person</label>
                  <Input
                    placeholder="e.g. Murugan K."
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">Phone Number</label>
                  <Input
                    placeholder="Mobile / Office phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">GSTIN</label>
                  <Input
                    placeholder="15-char GSTIN"
                    value={form.gstin}
                    onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground">PAN</label>
                  <Input
                    placeholder="10-char PAN"
                    value={form.pan}
                    onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Supplier Address</label>
                <textarea
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-primary"
                  placeholder="Street, City, District, PIN"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="submit"
                  disabled={saving || !isFormDirty || !form.displayName.trim()}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  {saving ? (editingVendor ? 'Saving...' : 'Creating...') : (editingVendor ? 'Save Changes' : 'Create Vendor')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowModal(false);
                    setEditingVendor(null);
                  }}
                  disabled={saving}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedVendorIds.size}
        entityLabel="vendors"
        onClearSelection={() => setSelectedVendorIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = vendors.filter((v) => selectedVendorIds.has(v.id));
            openQuickReminder({
              targets: selected.map((v) => ({
                sourceType: 'VENDOR',
                sourceId: v.id,
                recordLabel: v.display_name,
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
          onClick={() => handleBulkStatusChange('ACTIVE')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Active'}
        </BulkActionButton>
        <BulkActionButton
          variant="outline"
          icon={<Ban className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('INACTIVE')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Inactive'}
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
        title="Delete Selected Vendors?"
        description={`Move ${selectedVendorIds.size} selected vendor(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteVendors}
      />
    </div>
  );
}
