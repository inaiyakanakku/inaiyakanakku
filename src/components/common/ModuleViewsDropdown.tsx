import React, { useState, useEffect, useRef } from 'react';
import {
  Layers,
  ChevronDown,
  Check,
  Plus,
  Shield,
  ShieldAlert,
  Globe,
  Lock,
  Users,
  Trash2,
  Edit2,
  X,
  Filter,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import {
  SavedView,
  ViewCriteria,
  ViewVisibility,
  CriteriaOperator,
  FilterCondition,
  MODULE_VIEW_FIELDS,
  evaluateRecordAgainstCriteria,
} from '@/lib/savedViews';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';

interface ModuleViewsDropdownProps {
  entityType: string;
  token: string;
  roles?: string[];
  permissions?: string[];
  records?: any[];
  activeViewId: string | null;
  onViewChange: (view: SavedView | null) => void;
  className?: string;
}

export function ModuleViewsDropdown({
  entityType,
  token,
  roles = [],
  permissions = [],
  records = [],
  activeViewId,
  onViewChange,
  className = '',
}: ModuleViewsDropdownProps) {
  const [views, setViews] = useState<SavedView[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingView, setEditingView] = useState<SavedView | null>(null);

  // Form state for creating/editing view
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formMatch, setFormMatch] = useState<'AND' | 'OR'>('AND');
  const [formConditions, setFormConditions] = useState<FilterCondition[]>([]);
  const [formVisibility, setFormVisibility] = useState<ViewVisibility>('PUBLIC');
  const [formAllowedRoles, setFormAllowedRoles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

  // Check if current user is admin
  const normalizedRoles = (roles || []).map(r => String(r).toLowerCase());
  const isAdmin =
    normalizedRoles.some(r => ['owner', 'admin', 'administrator'].includes(r)) ||
    (permissions || []).includes('roles:manage') ||
    (permissions || []).includes('company:manage');

  // Available fields for current module
  const availableFields = MODULE_VIEW_FIELDS[entityType] || [
    { key: 'total', label: 'Amount / Total', type: 'number' },
    { key: 'status', label: 'Status', type: 'text' },
    { key: 'name', label: 'Name / Customer', type: 'text' },
  ];

  // Fetch saved views
  const fetchViews = async () => {
    if (!token) return;
    try {
      setLoading(true);
      const res = await fetch(`/api/v1/saved-views?entityType=${entityType}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setViews(data.data || []);

        // If no active view is set, pick default view
        if (!activeViewId && data.data && data.data.length > 0) {
          const defaultView = data.data.find((v: SavedView) => v.is_default) || data.data[0];
          onViewChange(defaultView);
        }
      }
    } catch (err) {
      console.error('[ModuleViewsDropdown] Failed to fetch views:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchViews();
  }, [entityType, token]);

  // Click outside listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeView = views.find(v => v.id === activeViewId) || null;

  // Real-time matched records count for a given view
  const getMatchedCount = (view: SavedView) => {
    if (!records || records.length === 0) return 0;
    return records.filter(r => evaluateRecordAgainstCriteria(r, view.criteria, entityType)).length;
  };

  // Open modal to create new view
  const handleOpenCreateModal = () => {
    setEditingView(null);
    setFormName('');
    setFormDescription('');
    setFormMatch('AND');
    setFormConditions([
      {
        field: availableFields[0]?.key || 'total',
        operator: 'greater_than',
        value: '',
      },
    ]);
    setFormVisibility('PUBLIC');
    setFormAllowedRoles([]);
    setDropdownOpen(false);
    setModalOpen(true);
  };

  // Open modal to edit existing view
  const handleOpenEditModal = (view: SavedView, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingView(view);
    setFormName(view.name);
    setFormDescription(view.description || '');
    setFormMatch(view.criteria?.match || 'AND');
    setFormConditions(
      view.criteria?.conditions && view.criteria.conditions.length > 0
        ? [...view.criteria.conditions]
        : [{ field: availableFields[0]?.key || 'total', operator: 'equals', value: '' }]
    );
    setFormVisibility(view.visibility || 'PUBLIC');
    setFormAllowedRoles(view.allowed_roles || []);
    setDropdownOpen(false);
    setModalOpen(true);
  };

  // Delete view
  const handleDeleteView = async (view: SavedView, e: React.MouseEvent) => {
    e.stopPropagation();
    if (view.is_default && !view.created_by) {
      notifyError('Default system views cannot be deleted.');
      return;
    }
    if (!(await appConfirm({ title: 'Delete View', message: `Are you sure you want to delete view "${view.name}"?`, confirmLabel: 'Delete View' }))) return;

    try {
      const res = await fetch(`/api/v1/saved-views/${view.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        notifySuccess(`View "${view.name}" deleted.`);
        const remaining = views.filter(v => v.id !== view.id);
        setViews(remaining);
        if (activeViewId === view.id) {
          const fallback = remaining.find(v => v.is_default) || remaining[0] || null;
          onViewChange(fallback);
        }
      } else {
        notifyError(data.error?.message || 'Failed to delete view.');
      }
    } catch (err: any) {
      notifyError(err.message || 'Error deleting view.');
    }
  };

  // Add condition row
  const handleAddCondition = () => {
    setFormConditions([
      ...formConditions,
      {
        field: availableFields[0]?.key || 'total',
        operator: 'equals',
        value: '',
      },
    ]);
  };

  // Remove condition row
  const handleRemoveCondition = (index: number) => {
    setFormConditions(formConditions.filter((_, idx) => idx !== index));
  };

  // Update condition row
  const handleConditionChange = (index: number, key: keyof FilterCondition, val: any) => {
    const updated = [...formConditions];
    updated[index] = { ...updated[index], [key]: val };
    setFormConditions(updated);
  };

  // Submit save/update
  const handleSaveView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      notifyError('Please enter a view name.');
      return;
    }

    // Clean conditions
    const cleanedConditions = formConditions.filter(c => c.field && c.operator);

    const payload = {
      entityType,
      name: formName.trim(),
      description: formDescription.trim(),
      criteria: {
        match: formMatch,
        conditions: cleanedConditions,
      },
      visibility: formVisibility,
      allowedRoles: formVisibility === 'SPECIFIC_ROLES' ? formAllowedRoles : [],
    };

    try {
      setSaving(true);
      const url = editingView ? `/api/v1/saved-views/${editingView.id}` : `/api/v1/saved-views`;
      const method = editingView ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        notifySuccess(editingView ? `View "${formName}" updated!` : `View "${formName}" created!`);
        await fetchViews();
        onViewChange(data.data);
        setModalOpen(false);
      } else {
        notifyError(data.error?.message || 'Failed to save view.');
      }
    } catch (err: any) {
      notifyError(err.message || 'Network error saving view.');
    } finally {
      setSaving(false);
    }
  };

  const getVisibilityBadge = (visibility: ViewVisibility) => {
    switch (visibility) {
      case 'ADMIN_ONLY':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-amber-500/10 text-amber-500 border border-amber-500/30">
            <Shield className="w-3 h-3 text-amber-500" />
            Admin Only
          </span>
        );
      case 'PRIVATE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground border border-border">
            <Lock className="w-3 h-3 text-muted-foreground" />
            Private
          </span>
        );
      case 'SPECIFIC_ROLES':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Users className="w-3 h-3 text-purple-400" />
            Roles
          </span>
        );
      case 'PUBLIC':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Globe className="w-3 h-3 text-emerald-400" />
            Public
          </span>
        );
    }
  };

  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setDropdownOpen(!dropdownOpen)}
        className="flex items-center gap-2.5 px-3.5 py-2 rounded-lg border border-border bg-card/90 hover:bg-muted/70 text-foreground transition-all duration-150 shadow-sm text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/40"
        title="Switch or customize view criteria"
      >
        <div className="flex items-center gap-1.5 text-primary">
          <Layers className="w-4 h-4" />
        </div>

        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground tracking-tight">
            {activeView ? activeView.name : 'All Records'}
          </span>

          {activeView?.visibility === 'ADMIN_ONLY' && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30"
              title="Restricted view: visible to Administrators alone"
            >
              <Shield className="w-2.5 h-2.5" />
              Admin
            </span>
          )}

          {activeView && (
            <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-primary/10 text-primary border border-primary/20">
              {getMatchedCount(activeView)}
            </span>
          )}
        </div>

        <ChevronDown
          className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${
            dropdownOpen ? 'rotate-180 text-primary' : ''
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      {dropdownOpen && (
        <div className="absolute left-0 mt-2 w-84 min-w-[320px] max-w-sm rounded-xl border border-border bg-popover shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="p-3 border-b border-border bg-muted/40 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Saved Module Views
              </div>
              <div className="text-[11px] text-muted-foreground/80 mt-0.5">
                Switch or filter records by criteria
              </div>
            </div>

            {isAdmin && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                <Shield className="w-3 h-3" />
                Admin Active
              </span>
            )}
          </div>

          {/* List of Views */}
          <div className="max-h-72 overflow-y-auto p-1.5 divide-y divide-border/40">
            {views.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                No saved views found for this module.
              </div>
            ) : (
              views.map(view => {
                const isSelected = view.id === activeViewId;
                const matchCount = getMatchedCount(view);

                return (
                  <div
                    key={view.id}
                    onClick={() => {
                      onViewChange(view);
                      setDropdownOpen(false);
                    }}
                    className={`group flex items-start justify-between p-2.5 rounded-lg cursor-pointer transition-all duration-150 ${
                      isSelected
                        ? 'bg-primary/10 text-primary border border-primary/30 font-medium'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 pr-2">
                      <div className="mt-0.5 flex-shrink-0">
                        {isSelected ? (
                          <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                            <Check className="w-2.5 h-2.5" />
                          </div>
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-muted-foreground/40 group-hover:border-primary/60" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs truncate ${
                              isSelected ? 'font-semibold text-primary' : 'font-medium text-foreground'
                            }`}
                          >
                            {view.name}
                          </span>
                          {getVisibilityBadge(view.visibility)}
                        </div>

                        {view.description && (
                          <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                            {view.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
                      <span className="px-1.5 py-0.5 text-[11px] font-medium rounded bg-muted text-muted-foreground">
                        {matchCount}
                      </span>

                      {/* Edit / Delete action buttons */}
                      {(!view.is_default || view.created_by !== null) && (
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={e => handleOpenEditModal(view, e)}
                            className="p-1 rounded hover:bg-muted-foreground/20 text-muted-foreground hover:text-foreground"
                            title="Edit View"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={e => handleDeleteView(view, e)}
                            className="p-1 rounded hover:bg-rose-500/20 text-muted-foreground hover:text-rose-500"
                            title="Delete View"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Action */}
          <div className="p-2 border-t border-border bg-muted/20">
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Custom View
            </button>
          </div>
        </div>
      )}

      {/* Modal: Create or Edit Saved View */}
      {modalOpen && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="relative w-full max-w-2xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted/30">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {editingView ? `Edit View: ${editingView.name}` : `Create New View for ${entityType}`}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Filter records based on criteria and set visibility permissions
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveView} className="overflow-y-auto p-6 space-y-5 flex-1">
              {/* View Name & Description */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    View Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={e => setFormName(e.target.value)}
                    placeholder="e.g. High-Value Deals (> ₹50,000)"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={formDescription}
                    onChange={e => setFormDescription(e.target.value)}
                    placeholder="Brief summary of records in this view"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>

              {/* Conditions Match Logic */}
              <div className="rounded-xl border border-border p-4 bg-muted/20 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Filter Criteria
                    </span>
                    <p className="text-xs text-muted-foreground">
                      Show records matching the following field criteria
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 bg-background border border-border rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setFormMatch('AND')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                        formMatch === 'AND'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Match ALL (AND)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormMatch('OR')}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                        formMatch === 'OR'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Match ANY (OR)
                    </button>
                  </div>
                </div>

                {/* Condition Rows */}
                <div className="space-y-2.5 pt-1">
                  {formConditions.map((cond, idx) => {
                    const fieldDef = availableFields.find(f => f.key === cond.field);

                    return (
                      <div
                        key={idx}
                        className="flex items-center gap-2 p-2 rounded-lg bg-card border border-border/80 shadow-xs"
                      >
                        {/* Field Selector */}
                        <select
                          value={cond.field}
                          onChange={e => handleConditionChange(idx, 'field', e.target.value)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary w-40"
                        >
                          {availableFields.map(field => (
                            <option key={field.key} value={field.key}>
                              {field.label}
                            </option>
                          ))}
                        </select>

                        {/* Operator Selector */}
                        <select
                          value={cond.operator}
                          onChange={e =>
                            handleConditionChange(idx, 'operator', e.target.value as CriteriaOperator)
                          }
                          className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary w-36"
                        >
                          <option value="equals">Equals (=)</option>
                          <option value="not_equals">Does Not Equal (≠)</option>
                          <option value="greater_than">Greater than (&gt;)</option>
                          <option value="greater_than_or_equal">Greater or equal (≥)</option>
                          <option value="less_than">Less than (&lt;)</option>
                          <option value="less_than_or_equal">Less or equal (≤)</option>
                          <option value="contains">Contains</option>
                          <option value="not_contains">Does Not Contain</option>
                          <option value="starts_with">Starts With</option>
                          <option value="is_empty">Is Empty</option>
                          <option value="is_not_empty">Is Not Empty</option>
                        </select>

                        {/* Value Input */}
                        {!['is_empty', 'is_not_empty'].includes(cond.operator) && (
                          <div className="flex-1">
                            {fieldDef?.type === 'select' && fieldDef.options ? (
                              <select
                                value={cond.value ?? ''}
                                onChange={e => handleConditionChange(idx, 'value', e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                              >
                                <option value="">-- Select {fieldDef.label} --</option>
                                {fieldDef.options.map(opt => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={fieldDef?.type === 'number' ? 'number' : 'text'}
                                value={cond.value ?? ''}
                                onChange={e => handleConditionChange(idx, 'value', e.target.value)}
                                placeholder="Enter value..."
                                className="w-full px-2.5 py-1.5 text-xs rounded-md border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                              />
                            )}
                          </div>
                        )}

                        {/* Remove Button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveCondition(idx)}
                          className="p-1.5 rounded-md hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 transition-colors"
                          title="Remove condition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleAddCondition}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Filter Condition
                  </button>
                </div>
              </div>

              {/* View Permissions & Audience */}
              <div className="rounded-xl border border-border p-4 bg-muted/20 space-y-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Audience & Permissions
                  </span>
                  <p className="text-xs text-muted-foreground">
                    Choose which users are permitted to view and query this saved view
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* Option 1: PUBLIC */}
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      formVisibility === 'PUBLIC'
                        ? 'border-primary bg-primary/5 text-foreground ring-1 ring-primary/40'
                        : 'border-border bg-card hover:bg-muted/40 text-foreground'
                    }`}
                  >
                    <input
                      type="radio"
                      name="view_visibility"
                      value="PUBLIC"
                      checked={formVisibility === 'PUBLIC'}
                      onChange={() => setFormVisibility('PUBLIC')}
                      className="mt-0.5 text-primary focus:ring-primary"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Globe className="w-3.5 h-3.5 text-emerald-500" />
                        All Users (Public)
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Shared across all team members and roles in the company.
                      </p>
                    </div>
                  </label>

                  {/* Option 2: ADMIN_ONLY (High-Level / Confidential) */}
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${
                      !isAdmin
                        ? 'opacity-50 cursor-not-allowed border-border bg-card'
                        : formVisibility === 'ADMIN_ONLY'
                        ? 'border-amber-500 bg-amber-500/10 text-foreground ring-1 ring-amber-500/50'
                        : 'border-border bg-card hover:bg-muted/40 cursor-pointer text-foreground'
                    }`}
                  >
                    <input
                      type="radio"
                      name="view_visibility"
                      value="ADMIN_ONLY"
                      disabled={!isAdmin}
                      checked={formVisibility === 'ADMIN_ONLY'}
                      onChange={() => setFormVisibility('ADMIN_ONLY')}
                      className="mt-0.5 text-amber-500 focus:ring-amber-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-500">
                        <Shield className="w-3.5 h-3.5" />
                        Admin Alone (High-Level)
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Restricted to Administrator alone. Confidential high-value deals are hidden from staff.
                      </p>
                    </div>
                  </label>

                  {/* Option 3: SPECIFIC_ROLES */}
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      formVisibility === 'SPECIFIC_ROLES'
                        ? 'border-purple-500 bg-purple-500/5 text-foreground ring-1 ring-purple-500/40'
                        : 'border-border bg-card hover:bg-muted/40 text-foreground'
                    }`}
                  >
                    <input
                      type="radio"
                      name="view_visibility"
                      value="SPECIFIC_ROLES"
                      checked={formVisibility === 'SPECIFIC_ROLES'}
                      onChange={() => setFormVisibility('SPECIFIC_ROLES')}
                      className="mt-0.5 text-purple-500 focus:ring-purple-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-purple-400">
                        <Users className="w-3.5 h-3.5" />
                        Specific Roles
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Restrict visibility to users with assigned roles (e.g. Billing, Accountant).
                      </p>
                    </div>
                  </label>

                  {/* Option 4: PRIVATE */}
                  <label
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                      formVisibility === 'PRIVATE'
                        ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary/40'
                        : 'border-border bg-card hover:bg-muted/40 text-foreground'
                    }`}
                  >
                    <input
                      type="radio"
                      name="view_visibility"
                      value="PRIVATE"
                      checked={formVisibility === 'PRIVATE'}
                      onChange={() => setFormVisibility('PRIVATE')}
                      className="mt-0.5 text-primary focus:ring-primary"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                        <Lock className="w-3.5 h-3.5" />
                        Only Me (Private)
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Personal custom view. Only visible to you in this workspace.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Role picker if SPECIFIC_ROLES selected */}
                {formVisibility === 'SPECIFIC_ROLES' && (
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                      Allowed Roles:
                    </label>
                    <div className="flex items-center gap-2 flex-wrap">
                      {['Administrator', 'Billing', 'Accountant', 'Sales', 'Operations', 'Read-only'].map(role => {
                        const isChecked = formAllowedRoles.includes(role);
                        return (
                          <button
                            key={role}
                            type="button"
                            onClick={() => {
                              if (isChecked) {
                                setFormAllowedRoles(formAllowedRoles.filter(r => r !== role));
                              } else {
                                setFormAllowedRoles([...formAllowedRoles, role]);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                              isChecked
                                ? 'bg-purple-500 text-white border-purple-500'
                                : 'bg-background text-muted-foreground border-border hover:bg-muted'
                            }`}
                          >
                            {role}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-border text-foreground hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingView ? 'Update View' : 'Save as View'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
