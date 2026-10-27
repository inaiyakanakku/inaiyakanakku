import React, { useState, useEffect } from 'react';
import {
  LayoutList,
  Columns,
  LayoutGrid,
  SlidersHorizontal,
  Check,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { Button } from './button';
import { DraggableFieldReorder, type ReorderableField } from '@/components/common/DraggableFieldReorder';

export type ViewMode = 'table' | 'kanban' | 'icon';

export interface ColumnDefinition {
  key: string;
  label: string;
  required?: boolean;
  defaultVisible?: boolean;
}

interface ViewModeBarProps {
  viewKey: string;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  columns?: ColumnDefinition[];
  visibleColumns?: string[];
  onVisibleColumnsChange?: (columns: string[]) => void;
  onColumnOrderChange?: (columns: ColumnDefinition[]) => void;
  totalCount?: number;
}

export function ViewModeBar({
  viewKey,
  viewMode,
  onViewModeChange,
  columns = [],
  visibleColumns = [],
  onVisibleColumnsChange,
  onColumnOrderChange,
  totalCount,
}: ViewModeBarProps) {
  const [columnPopoverOpen, setColumnPopoverOpen] = useState(false);

  // Initialize and track ordered columns (from localStorage or defaults)
  const [orderedColumns, setOrderedColumns] = useState<ColumnDefinition[]>(() => {
    try {
      const saved = localStorage.getItem(`view_col_order_${viewKey}`);
      if (saved) {
        const orderKeys: string[] = JSON.parse(saved);
        const map = new Map(columns.map((c) => [c.key, c]));
        const ordered: ColumnDefinition[] = [];
        for (const k of orderKeys) {
          if (map.has(k)) {
            ordered.push(map.get(k)!);
            map.delete(k);
          }
        }
        for (const remaining of map.values()) {
          ordered.push(remaining);
        }
        return ordered;
      }
    } catch {}
    return columns;
  });

  // Keep orderedColumns in sync if external columns change
  useEffect(() => {
    setOrderedColumns((prev) => {
      const map = new Map(columns.map((c) => [c.key, c]));
      const next: ColumnDefinition[] = [];
      for (const p of prev) {
        if (map.has(p.key)) {
          next.push({ ...map.get(p.key)!, ...p });
          map.delete(p.key);
        }
      }
      for (const remaining of map.values()) {
        next.push(remaining);
      }
      return next;
    });
  }, [columns]);

  const handleToggleVisibility = (key: string, isVisible: boolean) => {
    if (!onVisibleColumnsChange) return;
    const colDef = columns.find((c) => c.key === key);
    if (colDef?.required) return; // Cannot toggle required columns

    let next: string[];
    if (isVisible) {
      // Keep reordered sequence
      const activeKeys = new Set([...visibleColumns, key]);
      next = orderedColumns.map((c) => c.key).filter((k) => activeKeys.has(k));
    } else {
      next = visibleColumns.filter((k) => k !== key);
    }

    onVisibleColumnsChange(next);
    try {
      localStorage.setItem(`view_cols_${viewKey}`, JSON.stringify(next));
    } catch {}
  };

  const handleReorder = (newFields: ReorderableField[]) => {
    const reorderedDefs = newFields.map((f) => ({
      key: f.key,
      label: f.label,
      required: f.required,
      defaultVisible: f.defaultVisible,
    }));
    setOrderedColumns(reorderedDefs);

    // Save column order to localStorage
    try {
      const orderKeys = reorderedDefs.map((c) => c.key);
      localStorage.setItem(`view_col_order_${viewKey}`, JSON.stringify(orderKeys));
    } catch {}

    // Notify listeners of new column order
    if (onColumnOrderChange) {
      onColumnOrderChange(reorderedDefs);
    }

    // Update visibleColumns sequence to match new drag-and-drop order
    if (onVisibleColumnsChange) {
      const visibleSet = new Set(visibleColumns);
      const reorderedVisible = reorderedDefs
        .map((c) => c.key)
        .filter((k) => visibleSet.has(k));
      onVisibleColumnsChange(reorderedVisible);
      try {
        localStorage.setItem(`view_cols_${viewKey}`, JSON.stringify(reorderedVisible));
      } catch {}
    }
  };

  const resetToDefault = () => {
    setOrderedColumns([...columns]);
    try {
      localStorage.removeItem(`view_col_order_${viewKey}`);
      localStorage.removeItem(`view_cols_${viewKey}`);
    } catch {}

    if (onColumnOrderChange) {
      onColumnOrderChange([...columns]);
    }

    if (onVisibleColumnsChange) {
      const defaults = columns.filter((c) => c.defaultVisible !== false).map((c) => c.key);
      onVisibleColumnsChange(defaults);
    }
  };

  // Convert orderedColumns to ReorderableField items
  const reorderableItems: ReorderableField[] = orderedColumns.map((col) => ({
    key: col.key,
    label: col.label,
    required: col.required,
    visible: visibleColumns.includes(col.key),
    defaultVisible: col.defaultVisible,
  }));

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      {/* Left: Total count & Customize columns button if in table mode */}
      <div className="flex items-center gap-2">
        {totalCount !== undefined && (
          <span className="text-xs text-muted-foreground font-medium">
            {totalCount} total records
          </span>
        )}

        {viewMode === 'table' && columns.length > 0 && onVisibleColumnsChange && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setColumnPopoverOpen(!columnPopoverOpen)}
              className="h-8 px-2.5 rounded-lg border border-border bg-card hover:bg-accent text-xs font-semibold text-foreground flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
              <span>Customize Columns</span>
              <span className="text-[10px] bg-muted px-1.5 py-0.2 rounded font-mono text-muted-foreground">
                {visibleColumns.length}/{columns.length}
              </span>
            </button>

            {/* Column customizer popover dropdown with Drag-and-Drop Reorder */}
            {columnPopoverOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent"
                  onClick={() => setColumnPopoverOpen(false)}
                />
                <div className="absolute left-0 top-full mt-1.5 w-80 sm:w-96 bg-card border border-border rounded-xl shadow-xl z-50 p-3.5 animate-in fade-in zoom-in-95 duration-100 text-foreground">
                  <DraggableFieldReorder
                    title="List View Columns"
                    subtitle="Drag & drop fields to customize your column order"
                    fields={reorderableItems}
                    onReorder={handleReorder}
                    onToggleVisibility={handleToggleVisibility}
                    showVisibilityToggle={true}
                    showSearch={true}
                    allowMoveButtons={true}
                    onReset={resetToDefault}
                  />
                  <div className="mt-3 pt-2.5 border-t border-border flex justify-end">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => setColumnPopoverOpen(false)}
                      className="text-xs h-7.5 px-3"
                    >
                      Done
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right: 3-Way View Mode Switcher (Table, Kanban, Icon View) */}
      <div className="flex items-center p-0.5 bg-slate-100 dark:bg-muted/60 border border-slate-200/80 dark:border-border rounded-lg shadow-2xs">
        <button
          type="button"
          onClick={() => onViewModeChange('table')}
          className={`h-7 px-2.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
            viewMode === 'table'
              ? 'bg-white dark:bg-card text-blue-600 dark:text-primary shadow-xs'
              : 'text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground'
          }`}
          title="Table view with customized columns"
        >
          <LayoutList className="h-3.5 w-3.5" />
          <span>Table</span>
        </button>

        <button
          type="button"
          onClick={() => onViewModeChange('kanban')}
          className={`h-7 px-2.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
            viewMode === 'kanban'
              ? 'bg-white dark:bg-card text-blue-600 dark:text-primary shadow-xs'
              : 'text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground'
          }`}
          title="Kanban status board view"
        >
          <Columns className="h-3.5 w-3.5" />
          <span>Kanban</span>
        </button>

        <button
          type="button"
          onClick={() => onViewModeChange('icon')}
          className={`h-7 px-2.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
            viewMode === 'icon'
              ? 'bg-white dark:bg-card text-blue-600 dark:text-primary shadow-xs'
              : 'text-slate-600 dark:text-muted-foreground hover:text-slate-900 dark:hover:text-foreground'
          }`}
          title="Icon & card grid view"
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>Icon View</span>
        </button>
      </div>
    </div>
  );
}
