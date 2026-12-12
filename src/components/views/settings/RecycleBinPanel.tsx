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
  const [showDateFilters, setShowDateFilters] = useState<boolean>(false);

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
    <div className="space-y-4">
      {/* Compact Search, Module & Action Toolbar */}
      <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search deleted records..."
              className="w-full h-8 pl-9 pr-8 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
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

          <select
            aria-label="Filter by module"
            value={selectedModule}
            onChange={(e) => setSelectedModule(e.target.value)}
            className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
          >
            <option value="ALL">All Modules ({totalCount})</option>
            {availableModules.map((mod) => {
              const cnt = countsByModule[mod.key] || 0;
              return (
                <option key={mod.key} value={mod.key}>
                  {mod.label} ({cnt})
                </option>
              );
            })}
          </select>

          <Button
            type="button"
            variant={showDateFilters || startDate || endDate ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowDateFilters((v) => !v)}
            className="h-8 gap-1.5 text-xs"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Date Range</span>
            {(startDate || endDate) && (
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchItems}
            disabled={loading || acting}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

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
              className="h-8 text-xs px-2.5"
            >
              Reset
            </Button>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground font-mono">
              {totalCount} item{totalCount === 1 ? '' : 's'}
            </span>

            {totalMatching > 0 && hasActiveFilter && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={acting}
                  onClick={() => handleRestore({ scope: 'FILTERED' })}
                  className="h-8 gap-1.5 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400 dark:border-emerald-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore ({totalMatching})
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
                  className="h-8 gap-1.5 text-xs"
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
                className="h-8 gap-1.5 text-xs"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Empty Bin
              </Button>
            )}
          </div>
        </div>

        {(showDateFilters || startDate || endDate) && (
          <div className="flex flex-wrap items-end gap-3 pt-2.5 border-t border-border/60 text-xs">
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1">From Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1">To Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickDateRange(0)}
                className="h-8 px-2.5 rounded-lg border border-border hover:bg-muted text-foreground cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyQuickDateRange(7)}
                className="h-8 px-2.5 rounded-lg border border-border hover:bg-muted text-foreground cursor-pointer"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => applyQuickDateRange(30)}
                className="h-8 px-2.5 rounded-lg border border-border hover:bg-muted text-foreground cursor-pointer"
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
                  className="h-8 px-2 text-rose-600 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}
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
