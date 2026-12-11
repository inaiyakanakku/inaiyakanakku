import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Trash2,
  RotateCcw,
  Search,
  Calendar,
  RefreshCw,
  AlertTriangle,
  CheckSquare,
  Square,
  Layers,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/dialog';
import { notifySuccess, notifyError } from '@/lib/notify';

export interface RecycleBinItem {
  id: string;
  internalId: string;
  module: string;
  moduleLabel: string;
  recordNumber: string;
  title: string;
  subtitle: string;
  deletedAt: string;
  deletedByName: string | null;
  deletedByEmail: string | null;
}

interface RecycleBinPanelProps {
  token: string;
  activeCompany: any;
  onRefreshAudit?: () => void;
  showToast?: (msg: string, isError?: boolean) => void;
}

type ConfirmActionState =
  | null
  | {
      mode: 'SINGLE' | 'SELECTED' | 'FILTERED' | 'ALL';
      item?: RecycleBinItem;
      count: number;
      title: string;
      description: string;
    };

export function RecycleBinPanel({
  token,
  activeCompany,
  onRefreshAudit,
  showToast,
}: RecycleBinPanelProps) {
  const [items, setItems] = useState<RecycleBinItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalMatching, setTotalMatching] = useState<number>(0);
  const [countsByModule, setCountsByModule] = useState<Record<string, number>>({});
  const [availableModules, setAvailableModules] = useState<Array<{ key: string; label: string; isSystem: boolean }>>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [acting, setActing] = useState<boolean>(false);

  // Filters
  const [selectedModule, setSelectedModule] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selection keyed by `${module}::${id}`
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [confirmState, setConfirmState] = useState<ConfirmActionState>(null);

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const emitToast = useCallback(
    (msg: string, isError = false) => {
      if (showToastRef.current) showToastRef.current(msg, isError);
      else if (isError) notifyError(msg);
      else notifySuccess(msg);
    },
    []
  );

  const fetchItems = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedModule && selectedModule !== 'ALL') params.set('module', selectedModule);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await fetch(`/api/v1/data/recycle-bin?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Failed to load Recycle Bin items.');
      }
      const d = json.data || {};
      setItems(Array.isArray(d.items) ? d.items : []);
      setTotalCount(Number(d.totalCount || 0));
      setTotalMatching(Number(d.totalMatching || 0));
      setCountsByModule(d.countsByModule || {});
      setAvailableModules(Array.isArray(d.availableModules) ? d.availableModules : []);
      setSelectedKeys(new Set());
    } catch (err: any) {
      emitToast(err?.message || 'Failed to load Recycle Bin items.', true);
    } finally {
      setLoading(false);
    }
  }, [token, selectedModule, startDate, endDate, searchQuery, emitToast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems, activeCompany?.id]);

  const itemKey = (it: RecycleBinItem) => `${it.module}::${it.id}`;

  const allVisibleSelected = useMemo(
    () => items.length > 0 && items.every((it) => selectedKeys.has(itemKey(it))),
    [items, selectedKeys]
  );

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(items.map(itemKey)));
    }
  };

  const toggleRow = (it: RecycleBinItem) => {
    const k = itemKey(it);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };

  const selectedItemsPayload = useMemo(() => {
    return items
      .filter((it) => selectedKeys.has(itemKey(it)))
      .map((it) => ({ module: it.module, id: it.id }));
  }, [items, selectedKeys]);

  const hasActiveFilter = Boolean(
    selectedModule !== 'ALL' || startDate || endDate || searchQuery.trim()
  );

  const applyQuickDateRange = (daysBack: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - daysBack);
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  };

  const handleRestore = async (payload: {
    scope: 'SELECTED' | 'FILTERED' | 'ALL';
    items?: Array<{ module: string; id: string }>;
  }) => {
    setActing(true);
    try {
      const res = await fetch('/api/v1/data/recycle-bin/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...payload,
          module: selectedModule,
          startDate,
          endDate,
          search: searchQuery.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Restore failed.');
      }
      const restoredCount = json?.data?.restoredCount ?? 0;
      emitToast(`Restored ${restoredCount} record(s) back to their module.`);
      await fetchItems();
      onRefreshAudit?.();
    } catch (err: any) {
      emitToast(err?.message || 'Failed to restore records.', true);
    } finally {
      setActing(false);
    }
  };

  const executePermanentDelete = async () => {
    if (!confirmState) return;
    setActing(true);
    try {
      const bodyPayload: Record<string, any> =
        confirmState.mode === 'SINGLE' && confirmState.item
          ? { scope: 'SELECTED', items: [{ module: confirmState.item.module, id: confirmState.item.id }] }
          : confirmState.mode === 'SELECTED'
            ? { scope: 'SELECTED', items: selectedItemsPayload }
            : confirmState.mode === 'FILTERED'
              ? {
                  scope: 'FILTERED',
                  module: selectedModule,
                  startDate,
                  endDate,
                  search: searchQuery.trim(),
                }
              : { scope: 'ALL' };

      const res = await fetch('/api/v1/data/recycle-bin/permanent-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error?.message || 'Permanent deletion failed.');
      }
      const deletedCount = json?.data?.deletedCount ?? 0;
      emitToast(`Permanently deleted ${deletedCount} record(s).`);
      setConfirmState(null);
      await fetchItems();
      onRefreshAudit?.();
    } catch (err: any) {
      emitToast(err?.message || 'Failed to permanently delete records.', true);
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Summary & Global Purge Controls */}
      <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Trash2 className="h-4 w-4" />
              </div>
              <h2 className="text-base font-bold text-foreground">Recycle Bin</h2>
              <Badge tone="outline" className="font-mono text-xs">
                {totalCount} item{totalCount === 1 ? '' : 's'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Deleted records are moved here and hidden from all module lists, reports, and exports. Restore them at any time or permanently purge by selection, module, date range, search query, or all data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchItems}
              disabled={loading || acting}
              className="gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            {totalMatching > 0 && hasActiveFilter && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={acting}
                  onClick={() => handleRestore({ scope: 'FILTERED' })}
                  className="gap-1.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400 dark:border-emerald-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore Matching ({totalMatching})
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={acting}
                  onClick={() =>
                    setConfirmState({
                      mode: 'FILTERED',
                      count: totalMatching,
                      title: 'Permanently Delete Filtered Data?',
                      description: `This will permanently delete all ${totalMatching} matching record(s) from the database. This action cannot be undone.`,
                    })
                  }
                  className="gap-1.5 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Matching ({totalMatching})
                </Button>
              </>
            )}

            {totalCount > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={acting}
                onClick={() =>
                  setConfirmState({
                    mode: 'ALL',
                    count: totalCount,
                    title: 'Empty Recycle Bin (All Data)?',
                    description: `This will permanently delete ALL ${totalCount} record(s) in the Recycle Bin across every module. This action cannot be undone.`,
                  })
                }
                className="gap-1.5 text-xs"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Empty Recycle Bin (All {totalCount})
              </Button>
            )}
          </div>
        </div>

        {/* Module-Wise Filter Strip */}
        <div className="space-y-2 pt-2 border-t border-border/60">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            <Layers className="h-3.5 w-3.5" />
            <span>Filter Scope (All Data / Module-Wise)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedModule('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                selectedModule === 'ALL'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground'
              }`}
            >
              All Data ({totalCount})
            </button>
            {availableModules.map((mod) => {
              const cnt = countsByModule[mod.key] || 0;
              const active = selectedModule === mod.key;
              return (
                <button
                  key={mod.key}
                  type="button"
                  onClick={() => setSelectedModule(mod.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground border-border hover:bg-muted/60 hover:text-foreground'
                  }`}
                >
                  <span>{mod.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      active
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : cnt > 0
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {cnt}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Range + Search Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-border/60 items-end">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              Search Deleted Records (Name, Number, Details, User)
            </label>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search e.g. INV-2026, customer name, SKU..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              Deleted From Date
            </label>
            <div className="relative">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full pl-8 pr-2.5 py-2 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
              Deleted To Date
            </label>
            <div className="relative">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full pl-8 pr-2.5 py-2 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>

          <div className="md:col-span-1 flex md:justify-end">
            {hasActiveFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedModule('ALL');
                  setStartDate('');
                  setEndDate('');
                  setSearchQuery('');
                }}
                className="text-xs px-2.5"
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Date Presets */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span>Quick Range:</span>
          <button
            type="button"
            onClick={() => applyQuickDateRange(0)}
            className="px-2 py-0.5 rounded border border-border hover:bg-muted text-foreground cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => applyQuickDateRange(7)}
            className="px-2 py-0.5 rounded border border-border hover:bg-muted text-foreground cursor-pointer"
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => applyQuickDateRange(30)}
            className="px-2 py-0.5 rounded border border-border hover:bg-muted text-foreground cursor-pointer"
          >
            Last 30 Days
          </button>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
              className="px-2 py-0.5 rounded text-rose-600 hover:underline cursor-pointer"
            >
              Clear Dates
            </button>
          )}
        </div>
      </div>

      {/* Selected Bulk Actions Strip */}
      {selectedItemsPayload.length > 0 && (
        <div className="bg-primary/5 border border-primary/25 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <CheckSquare className="h-4 w-4 text-primary" />
            <span>{selectedItemsPayload.length} item(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={acting}
              onClick={() => handleRestore({ scope: 'SELECTED', items: selectedItemsPayload })}
              className="gap-1.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Selected ({selectedItemsPayload.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={acting}
              onClick={() =>
                setConfirmState({
                  mode: 'SELECTED',
                  count: selectedItemsPayload.length,
                  title: 'Permanently Delete Selected Records?',
                  description: `Are you sure you want to permanently delete ${selectedItemsPayload.length} selected record(s)? This cannot be undone.`,
                })
              }
              className="gap-1.5 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Permanent Delete Selected ({selectedItemsPayload.length})
            </Button>
          </div>
        </div>
      )}

      {/* Recycle Bin Table */}
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                <th className="py-3 px-4 w-10">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Select all deleted items"
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="h-4 w-4 text-primary" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-3">Module</th>
                <th className="py-3 px-3">Record / Title</th>
                <th className="py-3 px-3">Identifier / Details</th>
                <th className="py-3 px-3">Deleted At</th>
                <th className="py-3 px-3">Deleted By</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    Loading Recycle Bin records...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center">
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <Trash2 className="h-8 w-8 opacity-30" />
                      <p className="font-semibold text-foreground text-sm">
                        {hasActiveFilter ? 'No matching records in Recycle Bin' : 'Recycle Bin is empty'}
                      </p>
                      <p className="text-xs max-w-md">
                        {hasActiveFilter
                          ? 'Try adjusting your module filter, search query, or date range.'
                          : 'When records are deleted from any module, they will safely land here before permanent removal.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((it) => {
                  const key = itemKey(it);
                  const checked = selectedKeys.has(key);
                  return (
                    <tr
                      key={key}
                      className={`hover:bg-muted/30 transition-colors ${checked ? 'bg-primary/5' : ''}`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRow(it)}
                          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                          aria-label={`Select ${it.title}`}
                        />
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <Badge tone="outline" className="text-[11px] font-medium">
                          {it.moduleLabel}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-foreground">{it.title}</div>
                        {it.recordNumber && (
                          <div className="text-[11px] font-mono text-muted-foreground">{it.recordNumber}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground max-w-xs truncate">
                        {it.subtitle || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-muted-foreground font-mono text-[11px]">
                        {it.deletedAt ? new Date(it.deletedAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-muted-foreground">
                        {it.deletedByName || it.deletedByEmail || 'System / Admin'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={acting}
                            onClick={() =>
                              handleRestore({
                                scope: 'SELECTED',
                                items: [{ module: it.module, id: it.id }],
                              })
                            }
                            className="h-7 px-2.5 text-[11px] gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Restore
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={acting}
                            onClick={() =>
                              setConfirmState({
                                mode: 'SINGLE',
                                item: it,
                                count: 1,
                                title: 'Permanently Delete Record?',
                                description: `Are you sure you want to permanently delete "${it.title}" from ${it.moduleLabel}? This action cannot be undone.`,
                              })
                            }
                            className="h-7 px-2.5 text-[11px] gap-1 text-rose-600 border-rose-300 hover:bg-rose-50 dark:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete Permanently
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Dialog for Permanent Deletion */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => {
          if (!open && !acting) setConfirmState(null);
        }}
        title={confirmState?.title || 'Confirm Permanent Delete'}
        description={confirmState?.description || 'This action cannot be undone.'}
        actionLabel={acting ? 'Deleting...' : 'Delete Permanently'}
        cancelLabel="Cancel"
        destructive
        onConfirm={executePermanentDelete}
      />
    </div>
  );
}
