import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Star,
  Check,
  X,
  Phone,
  Mail,
  Percent,
  Search,
  UserCheck,
  UserX,
  BadgeCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { notifySuccess, notifyError } from '@/lib/notify';

export interface SalesPersonItem {
  id: string;
  company_id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  code?: string | null;
  commission_rate?: number | string | null;
  is_active: boolean;
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
}

interface SalesPersonsSettingsViewProps {
  token: string;
  companyId: string;
  onSalesPersonsUpdated?: () => void;
}

export const SalesPersonsSettingsView: React.FC<SalesPersonsSettingsViewProps> = ({
  token,
  companyId,
  onSalesPersonsUpdated,
}) => {
  const [salesPersons, setSalesPersons] = useState<SalesPersonItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Search filter
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [commissionRate, setCommissionRate] = useState<string>('0.0');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isDefault, setIsDefault] = useState<boolean>(false);
  const [initialSnapshot, setInitialSnapshot] = useState<any>(null);

  const isFormDirty = initialSnapshot ? (
    name !== initialSnapshot.name ||
    code !== initialSnapshot.code ||
    email !== initialSnapshot.email ||
    phone !== initialSnapshot.phone ||
    commissionRate !== initialSnapshot.commissionRate ||
    isActive !== initialSnapshot.isActive ||
    isDefault !== initialSnapshot.isDefault
  ) : false;

  // 1. Fetch Sales Persons
  const fetchSalesPersons = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/v1/sales-persons', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setSalesPersons(json.data);
      } else {
        throw new Error(json.error?.message || 'Failed to fetch sales persons.');
      }
    } catch (err: any) {
      console.error('Fetch sales persons error:', err);
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalesPersons();
  }, [companyId]);

  // Open modal for Create
  const handleOpenCreateModal = () => {
    setEditingId(null);
    const generatedCode = `SP-${String(salesPersons.length + 1).padStart(3, '0')}`;
    setName('');
    setCode(generatedCode);
    setEmail('');
    setPhone('');
    setCommissionRate('2.0');
    setIsActive(true);
    setIsDefault(salesPersons.length === 0);
    setInitialSnapshot({
      name: '',
      code: generatedCode,
      email: '',
      phone: '',
      commissionRate: '2.0',
      isActive: true,
      isDefault: salesPersons.length === 0,
    });
    setModalOpen(true);
  };

  // Open modal for Edit
  const handleOpenEditModal = (item: SalesPersonItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCode(item.code || '');
    setEmail(item.email || '');
    setPhone(item.phone || '');
    setCommissionRate(String(item.commission_rate ?? '0.0'));
    setIsActive(item.is_active);
    setIsDefault(item.is_default);
    setInitialSnapshot({
      name: item.name,
      code: item.code || '',
      email: item.email || '',
      phone: item.phone || '',
      commissionRate: String(item.commission_rate ?? '0.0'),
      isActive: item.is_active,
      isDefault: item.is_default,
    });
    setModalOpen(true);
  };

  // 2. Submit Add / Edit Form
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const payload = {
      name: name.trim(),
      code: code.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      commissionRate: parseFloat(commissionRate) || 0.0,
      isActive,
      isDefault,
    };

    try {
      const url = editingId ? `/api/v1/sales-persons/${editingId}` : '/api/v1/sales-persons';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to save sales person.');
      }

      const msg = editingId ? `Sales Person "${payload.name}" updated successfully.` : `Sales Person "${payload.name}" added successfully.`;
      setStatusMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setStatusMessage(null), 3500);
      setModalOpen(false);
      fetchSalesPersons();
      if (onSalesPersonsUpdated) onSalesPersonsUpdated();
    } catch (err: any) {
      const errMsg = err.message || 'Failed to save sales person.';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    } finally {
      setSaving(false);
    }
  };

  // 3. Make Default
  const handleSetDefault = async (item: SalesPersonItem) => {
    if (item.is_default) return;
    try {
      const res = await fetch(`/api/v1/sales-persons/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: item.name,
          email: item.email,
          phone: item.phone,
          code: item.code,
          commissionRate: item.commission_rate,
          isActive: item.is_active,
          isDefault: true,
        }),
      });

      if (res.ok) {
        const msg = `"${item.name}" set as the default sales person for new invoices.`;
        setStatusMessage(msg);
        notifySuccess(msg);
        setTimeout(() => setStatusMessage(null), 3000);
        fetchSalesPersons();
        if (onSalesPersonsUpdated) onSalesPersonsUpdated();
      } else {
        const json = await res.json();
        throw new Error(json.error?.message || 'Failed to set default sales person.');
      }
    } catch (err: any) {
      const errMsg = err.message || 'Failed to set default sales person.';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    }
  };

  // 4. Toggle Active Status
  const handleToggleActive = async (item: SalesPersonItem) => {
    try {
      const res = await fetch(`/api/v1/sales-persons/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: item.name,
          email: item.email,
          phone: item.phone,
          code: item.code,
          commissionRate: item.commission_rate,
          isActive: !item.is_active,
          isDefault: item.is_active && item.is_default ? false : item.is_default,
        }),
      });

      if (res.ok) {
        fetchSalesPersons();
        if (onSalesPersonsUpdated) onSalesPersonsUpdated();
      }
    } catch (err: any) {
      setErrorMessage(err.message);
    }
  };

  // 5. Delete Sales Person
  const handleDelete = async (item: SalesPersonItem) => {
    if (!window.confirm(`Are you sure you want to delete sales person "${item.name}"?`)) return;

    try {
      const res = await fetch(`/api/v1/sales-persons/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const msg = `Sales person "${item.name}" deleted successfully.`;
        setStatusMessage(msg);
        notifySuccess(msg);
        setTimeout(() => setStatusMessage(null), 3000);
        fetchSalesPersons();
        if (onSalesPersonsUpdated) onSalesPersonsUpdated();
      } else {
        const json = await res.json();
        throw new Error(json.error?.message || 'Failed to delete sales person.');
      }
    } catch (err: any) {
      const errMsg = err.message || 'Failed to delete sales person.';
      setErrorMessage(errMsg);
      notifyError(errMsg);
    }
  };

  const filteredSalesPersons = salesPersons.filter(
    (sp) =>
      sp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (sp.code && sp.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (sp.email && sp.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (sp.phone && sp.phone.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-6 animate-in fade-in duration-200">
      {/* Header (Fixed & Sticky) */}
      <div className="sticky top-0 z-20 bg-card/95 backdrop-blur-md pt-2 pb-4 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4 -mt-2">
        <div>
          <h3 className="text-base font-bold text-foreground flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" /> Sales Persons &amp; Commercial Reps
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Configure the sales executives, commercial representatives, and default agents available for invoices and proposals.
          </p>
        </div>

        <Button
          type="button"
          variant="save"
          size="sm"
          onClick={handleOpenCreateModal}
          className="gap-1.5 text-xs h-9 shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add Sales Person</span>
        </Button>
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

      {/* Search Bar & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-xs w-full">
          <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" />
          <Input
            placeholder="Search sales persons..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="text-xs pl-8 h-8"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Total: <strong className="text-foreground">{salesPersons.length}</strong> configured
          </span>
          <span>•</span>
          <span>
            Active: <strong className="text-emerald-600">{salesPersons.filter((s) => s.is_active).length}</strong>
          </span>
        </div>
      </div>

      {/* Sales Persons Table */}
      <div className="border border-border rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
              <tr>
                <th className="py-2.5 px-4">Sales Person Name</th>
                <th className="py-2.5 px-3">Rep Code</th>
                <th className="py-2.5 px-4">Contact Info</th>
                <th className="py-2.5 px-3 text-center">Commission</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Default Assignment</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredSalesPersons.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-muted-foreground text-xs">
                    {searchQuery ? 'No sales persons match your search.' : 'No sales persons configured yet. Click "Add Sales Person" to create one.'}
                  </td>
                </tr>
              ) : (
                filteredSalesPersons.map((person) => (
                  <tr key={person.id} className="hover:bg-muted/20 transition-colors">
                    {/* Name */}
                    <td className="py-2.5 px-4 font-semibold text-foreground">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-[11px] shrink-0">
                          {person.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span>{person.name}</span>
                            {person.is_default && (
                              <Badge tone="outline" className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-400 py-0 px-1.5">
                                Default
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Code */}
                    <td className="py-2.5 px-3 font-mono text-[11px] text-muted-foreground">
                      {person.code || '—'}
                    </td>

                    {/* Contact Info */}
                    <td className="py-2.5 px-4 text-[11px] text-muted-foreground">
                      <div className="space-y-0.5">
                        {person.email && (
                          <div className="flex items-center gap-1">
                            <Mail className="h-3 w-3 text-muted-foreground/70" />
                            <span>{person.email}</span>
                          </div>
                        )}
                        {person.phone && (
                          <div className="flex items-center gap-1">
                            <Phone className="h-3 w-3 text-muted-foreground/70" />
                            <span>{person.phone}</span>
                          </div>
                        )}
                        {!person.email && !person.phone && <span>—</span>}
                      </div>
                    </td>

                    {/* Commission Rate */}
                    <td className="py-2.5 px-3 text-center font-mono text-[11px] text-foreground">
                      {Number(person.commission_rate || 0) > 0 ? `${person.commission_rate}%` : '0%'}
                    </td>

                    {/* Active Status */}
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(person)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                          person.is_active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-100'
                            : 'bg-muted text-muted-foreground hover:bg-muted/80'
                        }`}
                        title="Click to toggle active status"
                      >
                        {person.is_active ? (
                          <>
                            <UserCheck className="h-3 w-3" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <UserX className="h-3 w-3" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Default Toggle */}
                    <td className="py-2.5 px-3 text-center">
                      {person.is_default ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                          <span>Default</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetDefault(person)}
                          className="text-[11px] text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                        >
                          Set as Default
                        </button>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(person)}
                          className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Edit Sales Person"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(person)}
                          className="p-1 hover:bg-rose-50 text-rose-500 rounded cursor-pointer"
                          title="Delete Sales Person"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Add / Edit Sales Person */}
      {modalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                <h3 className="font-bold text-base text-foreground">
                  {editingId ? 'Edit Sales Person' : 'Add New Sales Person'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 hover:bg-muted rounded text-muted-foreground cursor-pointer"
              >
                ✕
              </button>
            </div>

            {errorMessage && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 rounded-lg text-xs text-rose-900 dark:text-rose-100 flex items-center justify-between shadow-sm animate-in fade-in">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span className="font-medium">{errorMessage}</span>
                </div>
                <button type="button" onClick={() => setErrorMessage(null)} className="text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-200">
                  ✕
                </button>
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              <div>
                <label className="font-semibold text-foreground block mb-1">Full Name *</label>
                <Input
                  required
                  placeholder="e.g. Anand Kumar, Kavitha M."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Rep / Employee Code</label>
                  <Input
                    placeholder="e.g. SP-001, AK-REP-02"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">Commission Rate (%)</label>
                  <Input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 2.5"
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(e.target.value)}
                    className="text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">Email Address</label>
                  <Input
                    type="email"
                    placeholder="rep@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="text-xs"
                  />
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">Phone Number</label>
                  <Input
                    placeholder="+91 98401 12345"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="spDefault"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                  />
                  <label htmlFor="spDefault" className="text-xs font-medium text-foreground cursor-pointer">
                    Set as default sales person for new invoices
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="spActive"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-border text-primary focus:ring-primary cursor-pointer"
                  />
                  <label htmlFor="spActive" className="text-xs font-medium text-foreground cursor-pointer">
                    Active (available for selection in invoices and proposals)
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button
                  type="submit"
                  variant="save"
                  size="sm"
                  disabled={saving || !isFormDirty || !name.trim()}
                  className="text-xs gap-1.5"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : editingId ? 'Update Sales Person' : 'Save Sales Person'}</span>
                </Button>
                <Button
                  type="button"
                  variant="cancel"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
