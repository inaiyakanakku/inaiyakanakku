import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  Plus,
  Search,
  Filter,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  DollarSign,
  X,
  CreditCard,
  Briefcase,
  CheckCircle2,
  Wallet,
  ShieldAlert,
  ArrowLeft,
  Check,
  ChevronRight,
  AlertCircle,
  Camera,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { InlineError } from '@/components/ui/inline-error';
import { PhotoUpload } from '@/components/ui/ProductImageUpload';

interface Account {
  id: string;
  account_code: string;
  account_name: string;
  account_type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
  classification: string;
  balance: string | number;
  currency: string;
  status: 'ACTIVE' | 'INACTIVE';
  image_url?: string;
  created_at: string;
}

interface AccountsViewProps {
  token: string;
  companyId: string;
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
}

const ACCOUNT_COLUMNS: ColumnDefinition[] = [
  { key: 'image', label: 'Photo / Logo', defaultVisible: true },
  { key: 'account_code', label: 'Code', required: true, defaultVisible: true },
  { key: 'account_name', label: 'Account Name', required: true, defaultVisible: true },
  { key: 'account_type', label: 'Type', defaultVisible: true },
  { key: 'classification', label: 'Classification', defaultVisible: true },
  { key: 'balance', label: 'Balance (₹)', required: true, defaultVisible: true },
  { key: 'currency', label: 'Currency', defaultVisible: false },
  { key: 'status', label: 'Status', defaultVisible: true },
];

export function AccountsView({ token, companyId, initialCreate = false, createTrigger }: AccountsViewProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  
  // Full-page Create Mode (NO POPUPS)
  const [isCreating, setIsCreating] = useState(initialCreate);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
    }
  }, [initialCreate, createTrigger]);

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_accounts') as ViewMode) || 'table';
    } catch {
      return 'table';
    }
  });

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('view_cols_accounts');
      if (saved) return JSON.parse(saved);
    } catch {}
    return ACCOUNT_COLUMNS.filter((c) => c.defaultVisible !== false).map((c) => c.key);
  });

  // Form State
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'>('ASSET');
  const [newClassification, setNewClassification] = useState('CURRENT_ASSET');
  const [newBalance, setNewBalance] = useState('0.00');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Validation focus refs
  const newCodeRef = useRef<HTMLInputElement>(null);
  const newNameRef = useRef<HTMLInputElement>(null);

  const clearFieldError = (fieldName: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
    setErrorMessage(null);
  };
  const isFormDirty = newCode.trim() !== '' || newName.trim() !== '' || newImageUrl.trim() !== '';

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_accounts', mode);
    } catch {}
  };

  const loadAccounts = async () => {
    setLoading(true);
    try {
      let url = `/api/v1/accounts?`;
      if (typeFilter !== 'ALL') url += `type=${typeFilter}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setAccounts(json.data || []);
      }
    } catch (err) {
      console.error('Failed to load accounts:', err);
    } finally {
      setLoading(false);
    }
  };

  const accountsKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const assets: KanbanTask[] = [];
    const liabilities: KanbanTask[] = [];
    const revenue: KanbanTask[] = [];
    const expenses: KanbanTask[] = [];

    accounts.forEach((acc) => {
      const task: KanbanTask = {
        id: acc.id,
        title: `${acc.account_code} • ${acc.account_name}`,
        note: `${acc.classification} • Balance: ₹${Number(acc.balance).toLocaleString('en-IN')}`,
        priority: acc.account_type === 'EXPENSE' || acc.account_type === 'LIABILITY' ? 'high' : 'normal',
        category: acc.account_type,
        icon: 'dashboard',
        due: `₹${Number(acc.balance).toLocaleString('en-IN')}`,
        assignees: acc.image_url ? [{ name: acc.account_name, avatar: acc.image_url }] : undefined,
        metadata: {
          account: acc,
        },
      };

      if (acc.account_type === 'LIABILITY') liabilities.push(task);
      else if (acc.account_type === 'REVENUE') revenue.push(task);
      else if (acc.account_type === 'EXPENSE') expenses.push(task);
      else assets.push(task);
    });

    return [
      {
        id: 'ASSET',
        name: 'Assets',
        accent: 'blue',
        tasks: assets,
      },
      {
        id: 'LIABILITY',
        name: 'Liabilities',
        accent: 'amber',
        tasks: liabilities,
      },
      {
        id: 'REVENUE',
        name: 'Revenue',
        accent: 'emerald',
        tasks: revenue,
      },
      {
        id: 'EXPENSE',
        name: 'Expenses',
        accent: 'violet',
        tasks: expenses,
      },
    ];
  }, [accounts]);

  useEffect(() => {
    loadAccounts();
  }, [typeFilter, companyId]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!newCode.trim()) {
      errs.newCode = 'Account Code is required.';
    }
    if (!newName.trim()) {
      errs.newName = 'Account Name is required.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setErrorMessage(null);
      const firstMsg = Object.values(errs)[0];
      notifyError(firstMsg);
      setTimeout(() => {
        if (errs.newCode) {
          newCodeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          newCodeRef.current?.focus();
        } else if (errs.newName) {
          newNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          newNameRef.current?.focus();
        }
      }, 50);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});
    try {
      const res = await fetch('/api/v1/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          accountCode: newCode.trim(),
          accountName: newName.trim(),
          accountType: newType,
          classification: newClassification,
          initialBalance: parseFloat(newBalance) || 0,
          imageUrl: newImageUrl.trim() || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to create general ledger account');
      }

      setIsCreating(false);
      setNewCode('');
      setNewName('');
      setNewBalance('0.00');
      setNewImageUrl('');
      const msg = `General Ledger account '${newName}' (${newCode}) created successfully!`;
      setSuccessMessage(msg);
      notifySuccess(msg);
      setTimeout(() => setSuccessMessage(null), 3500);
      loadAccounts();
    } catch (err: any) {
      const msg = err.message || 'Failed to create general ledger account.';
      setErrorMessage(msg);
      notifyError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE ACCOUNT CREATOR (NO POPUPS)
  // -------------------------------------------------------------
  if (isCreating) {
    return (
      <div className="min-h-screen bg-background pb-20">
        {/* Top Sticky Bar */}
        <div className="sticky top-0 z-30 bg-card border-b border-border px-4 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center gap-1 text-xs font-semibold"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Chart of Accounts</span>
              </button>
              <div className="h-4 w-px bg-border" />
              <div>
                <h1 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-indigo-600" />
                  New General Ledger Account
                </h1>
                <p className="text-[11px] text-muted-foreground">
                  Configure GL code, category classification, and opening balance
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleCreateAccount}
                disabled={submitting || !isFormDirty || !newName.trim()}
                className="btn-save h-8 px-4 font-semibold text-xs shadow-xs gap-1.5 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Saving...
                  </>
                ) : (
                  <>
                    Save Account <Check className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCreating(false)}
                disabled={submitting}
                className="h-8 text-xs font-semibold"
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

          <form onSubmit={handleCreateAccount} className="space-y-6">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <h3 className="font-bold text-sm text-foreground">Account Classification &amp; Identifiers</h3>
                </div>
                <span className="text-[11px] text-rose-500 font-medium">* Required</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Account Code <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    ref={newCodeRef}
                    required
                    placeholder="e.g. 1010, 2020, 4010"
                    value={newCode}
                    onChange={(e) => {
                      setNewCode(e.target.value);
                      clearFieldError('newCode');
                    }}
                    className={`h-9 text-xs font-mono ${fieldErrors.newCode ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <InlineError message={fieldErrors.newCode} />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Account Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    ref={newNameRef}
                    required
                    placeholder="e.g. Indian Bank (Current A/C), Sales Revenue"
                    value={newName}
                    onChange={(e) => {
                      setNewName(e.target.value);
                      clearFieldError('newName');
                    }}
                    className={`h-9 text-xs ${fieldErrors.newName ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <InlineError message={fieldErrors.newName} />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Account Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as any)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <option value="ASSET">ASSET (Cash, Bank, Receivables)</option>
                    <option value="LIABILITY">LIABILITY (Payables, Loans)</option>
                    <option value="EQUITY">EQUITY (Capital, Retained Earnings)</option>
                    <option value="REVENUE">REVENUE (Sales, Service Income)</option>
                    <option value="EXPENSE">EXPENSE (Cost of Goods, Overheads)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Classification</label>
                  <select
                    value={newClassification}
                    onChange={(e) => setNewClassification(e.target.value)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <option value="CURRENT_ASSET">Current Asset</option>
                    <option value="BANK">Bank Account</option>
                    <option value="CASH">Cash on Hand</option>
                    <option value="FIXED_ASSET">Fixed Asset</option>
                    <option value="CURRENT_LIABILITY">Current Liability</option>
                    <option value="OPERATING_REVENUE">Operating Revenue</option>
                    <option value="DIRECT_EXPENSE">Direct Expense</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Opening Balance (₹)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs font-mono text-muted-foreground">₹</span>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={newBalance}
                      onChange={(e) => setNewBalance(e.target.value)}
                      className="pl-7 h-9 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Account Photo / Bank Logo Upload Card */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-emerald-600" />
                  <h3 className="font-bold text-sm text-foreground">Account Photo or Bank / Branch Logo</h3>
                </div>
                <span className="text-[11px] text-muted-foreground">Optional institution logo, passbook, or check image</span>
              </div>

              <PhotoUpload
                value={newImageUrl}
                onChange={setNewImageUrl}
                entityName="Account"
                title="Click to upload account photo or bank logo"
                subtitle="Drag & drop PNG, JPG, or WEBP (up to 5MB)"
              />
            </div>

            {/* Bottom Save Bar */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={submitting || !isFormDirty || !newName.trim()}
                className="btn-save text-xs font-semibold px-5 cursor-pointer"
              >
                {submitting ? 'Creating...' : 'Save Account →'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreating(false)}
                disabled={submitting}
                className="text-xs font-semibold"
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
  // ACCOUNTS LIST VIEW
  // -------------------------------------------------------------
  const totalAssets = accounts
    .filter((a) => a.account_type === 'ASSET')
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const totalLiabilities = accounts
    .filter((a) => a.account_type === 'LIABILITY')
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const totalRevenue = accounts
    .filter((a) => a.account_type === 'REVENUE')
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  const bankAndCash = accounts
    .filter((a) => a.classification === 'BANK' || a.classification === 'CASH')
    .reduce((sum, a) => sum + Number(a.balance || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-500/10 text-indigo-600 rounded-lg">
              <Building2 className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Chart of Accounts</h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            General ledger accounts, financial balance classification, and asset-liability reporting.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setIsCreating(true)}
            className="btn-save gap-1.5 text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Account</span>
          </Button>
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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Bank &amp; Cash Reserves</span>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
            ₹{bankAndCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground">Liquid funds available</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Total Assets</span>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-xl font-bold text-foreground font-mono">
            ₹{totalAssets.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground">Current &amp; fixed assets</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Total Liabilities</span>
            <TrendingDown className="h-4 w-4 text-rose-500" />
          </div>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400 font-mono">
            ₹{totalLiabilities.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground">Payables and debt</div>
        </div>

        <div className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-1">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Recorded Revenue</span>
            <DollarSign className="h-4 w-4 text-purple-500" />
          </div>
          <div className="text-xl font-bold text-foreground font-mono">
            ₹{totalRevenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground">Fiscal period turnover</div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-border/80 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'ALL', label: 'All Accounts' },
            { id: 'ASSET', label: 'Assets' },
            { id: 'LIABILITY', label: 'Liabilities' },
            { id: 'EQUITY', label: 'Equity' },
            { id: 'REVENUE', label: 'Revenue' },
            { id: 'EXPENSE', label: 'Expenses' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                typeFilter === tab.id
                  ? 'pill-active-theme shadow-xs'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={loadAccounts}
          className="h-8 w-8 p-0"
          title="Refresh list"
        >
          <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </div>

      {/* View Mode Bar: Table (customizable columns) | Kanban | Icon */}
      <ViewModeBar
        viewKey="accounts"
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        columns={ACCOUNT_COLUMNS}
        visibleColumns={visibleColumns}
        onVisibleColumnsChange={setVisibleColumns}
        totalCount={accounts.length}
      />

      {/* 1. TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  {visibleColumns.includes('image') && <th className="py-3 px-3 w-12 text-center">Photo</th>}
                  {visibleColumns.includes('account_code') && <th className="py-3 px-4">Account Code</th>}
                  {visibleColumns.includes('account_name') && <th className="py-3 px-4">Account Title</th>}
                  {visibleColumns.includes('account_type') && <th className="py-3 px-4">Type</th>}
                  {visibleColumns.includes('classification') && <th className="py-3 px-4">Classification</th>}
                  {visibleColumns.includes('balance') && <th className="py-3 px-4 text-right">Balance (₹)</th>}
                  {visibleColumns.includes('currency') && <th className="py-3 px-4">Currency</th>}
                  {visibleColumns.includes('status') && <th className="py-3 px-4 text-center">Status</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {accounts.map((acc) => (
                  <tr key={acc.id} className="hover:bg-muted/20 transition-colors">
                    {visibleColumns.includes('image') && (
                      <td className="py-2.5 px-3 w-12 text-center">
                        {acc.image_url ? (
                          <img
                            src={acc.image_url}
                            alt={acc.account_name}
                            className="w-8 h-8 rounded-lg object-contain border border-border mx-auto shrink-0 bg-card p-0.5 shadow-2xs"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 font-bold text-xs uppercase flex items-center justify-center mx-auto shrink-0 border border-border/60">
                            {acc.account_code.slice(0, 2)}
                          </div>
                        )}
                      </td>
                    )}
                    {visibleColumns.includes('account_code') && (
                      <td className="py-3 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {acc.account_code}
                      </td>
                    )}
                    {visibleColumns.includes('account_name') && (
                      <td className="py-3 px-4 font-semibold text-foreground">
                        <div className="flex items-center gap-2.5">
                          {!visibleColumns.includes('image') && (
                            acc.image_url ? (
                              <img
                                src={acc.image_url}
                                alt=""
                                className="w-6 h-6 rounded-md object-contain border border-border shrink-0 bg-card p-0.5"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                                {acc.account_code.slice(0, 2)}
                              </div>
                            )
                          )}
                          <span>{acc.account_name}</span>
                        </div>
                      </td>
                    )}
                    {visibleColumns.includes('account_type') && (
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            acc.account_type === 'ASSET'
                              ? 'bg-blue-500/10 text-blue-600'
                              : acc.account_type === 'LIABILITY'
                              ? 'bg-rose-500/10 text-rose-600'
                              : acc.account_type === 'REVENUE'
                              ? 'bg-emerald-500/10 text-emerald-600'
                              : 'bg-purple-500/10 text-purple-600'
                          }`}
                        >
                          {acc.account_type}
                        </span>
                      </td>
                    )}
                    {visibleColumns.includes('classification') && (
                      <td className="py-3 px-4 text-muted-foreground">
                        {acc.classification}
                      </td>
                    )}
                    {visibleColumns.includes('balance') && (
                      <td className="py-3 px-4 text-right font-mono font-bold text-foreground">
                        ₹{Number(acc.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    )}
                    {visibleColumns.includes('currency') && (
                      <td className="py-3 px-4 text-muted-foreground font-mono">
                        {acc.currency}
                      </td>
                    )}
                    {visibleColumns.includes('status') && (
                      <td className="py-3 px-4 text-center">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600">
                          {acc.status}
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
                {accounts.length === 0 && !loading && (
                  <tr>
                    <td colSpan={visibleColumns.length} className="py-12 text-center text-muted-foreground">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Building2 className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                        <p className="text-xs font-semibold text-foreground">No accounts found</p>
                        <p className="text-[11px] text-muted-foreground">
                          Create an account in your chart of accounts.
                        </p>
                        <Button
                          size="sm"
                          onClick={() => setIsCreating(true)}
                          className="btn-save h-7 text-xs mt-2"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Account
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
              General Ledger accounts categorized by financial structure
            </span>
            <span className="font-mono text-[11px] font-semibold">{accounts.length} Accounts</span>
          </div>
          <KanbanBoard
            columns={accountsKanbanColumns}
            addTaskLabel="New GL Account"
            label="General Ledger"
            onAddTask={() => setIsCreating(true)}
          />
        </div>
      )}

      {/* 3. ICON / CARD GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="p-4 bg-card rounded-xl border border-border shadow-2xs hover:shadow-md transition-all space-y-3"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  {acc.image_url ? (
                    <img
                      src={acc.image_url}
                      alt={acc.account_name}
                      className="h-10 w-10 rounded-xl object-contain border border-border shrink-0 bg-card p-1 shadow-2xs"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                      <Building2 className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <span className="font-mono text-xs font-bold text-indigo-600">{acc.account_code}</span>
                    <h4 className="font-bold text-sm text-foreground truncate max-w-[170px]">{acc.account_name}</h4>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-muted text-foreground">
                  {acc.account_type}
                </span>
              </div>

              <div className="bg-muted/40 p-2.5 rounded-lg flex items-center justify-between text-xs font-mono">
                <span className="text-muted-foreground">Balance:</span>
                <span className="font-bold text-foreground text-sm">
                  ₹{Number(acc.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/80">
                <span>Class: {acc.classification}</span>
              </div>
            </div>
          ))}
          {accounts.length === 0 && !loading && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              No accounts found.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
