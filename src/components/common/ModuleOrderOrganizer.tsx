import React, { useState } from 'react';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  RotateCcw,
  EyeOff,
  ListOrdered,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DEFAULT_MODULE_NAV_CONFIG,
  getOrderedModulesForDisplay,
  normalizeModuleNavigationConfig,
  type ModuleNavigationConfig,
} from '@/lib/modulesConfig';

interface ModuleOrderOrganizerProps {
  config: ModuleNavigationConfig;
  onChange: (nextConfig: ModuleNavigationConfig) => void;
  compact?: boolean;
}

export function ModuleOrderOrganizer({
  config,
  onChange,
  compact = false,
}: ModuleOrderOrganizerProps) {
  const normalized = normalizeModuleNavigationConfig(config);
  const items = getOrderedModulesForDisplay(normalized);
  const visibleItems = items.filter((m) => !m.hidden);
  const hiddenItems = items.filter((m) => m.hidden);

  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const moveVisibleItem = (key: string, direction: -1 | 1) => {
    const visibleKeys = visibleItems.map((m) => m.key);
    const curIdx = visibleKeys.indexOf(key);
    if (curIdx < 0) return;
    const targetIdx = curIdx + direction;
    if (targetIdx < 0 || targetIdx >= visibleKeys.length) return;

    const swapped = [...visibleKeys];
    const [moved] = swapped.splice(curIdx, 1);
    swapped.splice(targetIdx, 0, moved);

    const hiddenKeys = normalized.order.filter((k) => normalized.hidden.includes(k));
    onChange({
      order: [...swapped, ...hiddenKeys],
      hidden: normalized.hidden,
    });
  };

  const handleReorderDrop = (sourceKey: string, targetKey: string) => {
    if (!sourceKey || !targetKey || sourceKey === targetKey) return;
    const visibleKeys = visibleItems.map((m) => m.key);
    const fromIdx = visibleKeys.indexOf(sourceKey);
    const toIdx = visibleKeys.indexOf(targetKey);
    if (fromIdx < 0 || toIdx < 0) return;

    const updated = [...visibleKeys];
    const [moved] = updated.splice(fromIdx, 1);
    updated.splice(toIdx, 0, moved);

    const hiddenKeys = normalized.order.filter((k) => normalized.hidden.includes(k));
    onChange({
      order: [...updated, ...hiddenKeys],
      hidden: normalized.hidden,
    });
  };

  const handleHideModule = (key: string) => {
    if (visibleItems.length <= 1) return; // Keep at least one module active
    if (normalized.hidden.includes(key)) return;
    onChange({
      order: normalized.order,
      hidden: [...normalized.hidden, key],
    });
  };

  const handleRestoreModule = (key: string) => {
    onChange({
      order: normalized.order,
      hidden: normalized.hidden.filter((k) => k !== key),
    });
  };

  const handleResetDefault = () => {
    onChange({
      order: [...DEFAULT_MODULE_NAV_CONFIG.order],
      hidden: [],
    });
  };

  const isCustomized =
    normalized.hidden.length > 0 ||
    normalized.order.join(',') !== DEFAULT_MODULE_NAV_CONFIG.order.join(',');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ListOrdered className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
          <div>
            <h4 className="text-xs font-semibold text-foreground">
              Modules List Order &amp; Visibility
            </h4>
            <p className="text-[11px] text-muted-foreground">
              Drag rows or use arrows to reorder the sidebar menu. Remove modules you don&apos;t use—you can restore them anytime.
            </p>
          </div>
        </div>

        {isCustomized && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetDefault}
            className="h-7 px-2.5 text-[11px] gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset Default</span>
          </Button>
        )}
      </div>

      {/* Active / Ordered Modules List */}
      <ul
        role="list"
        className={cn(
          'divide-y divide-border rounded-xl border border-border bg-background overflow-y-auto',
          compact ? 'max-h-64' : 'max-h-96'
        )}
      >
        {visibleItems.map((mod, idx) => {
          const isDragging = dragKey === mod.key;
          const isOver = dragOverKey === mod.key && dragKey !== mod.key;
          const isLastVisible = visibleItems.length <= 1;

          return (
            <li
              key={mod.key}
              draggable
              onDragStart={(e) => {
                setDragKey(mod.key);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', mod.key);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverKey !== mod.key) setDragOverKey(mod.key);
              }}
              onDragLeave={() => {
                if (dragOverKey === mod.key) setDragOverKey(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedKey = e.dataTransfer.getData('text/plain') || dragKey;
                if (droppedKey) handleReorderDrop(droppedKey, mod.key);
                setDragKey(null);
                setDragOverKey(null);
              }}
              onDragEnd={() => {
                setDragKey(null);
                setDragOverKey(null);
              }}
              className={cn(
                'flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors',
                isDragging ? 'opacity-50 bg-muted/40' : 'hover:bg-muted/30',
                isOver && 'border-t-2 border-t-primary bg-primary/5'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="text-muted-foreground/60 hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
                  title="Drag to reorder"
                >
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="w-5 text-[10px] font-mono text-muted-foreground shrink-0">
                  {idx + 1}.
                </span>
                <div className="min-w-0">
                  <div className="font-semibold text-foreground truncate flex items-center gap-1.5">
                    <span>{mod.label}</span>
                    <Badge tone="neutral" size="sm" className="text-[9px] font-medium">
                      {mod.group === 'WORKSPACE'
                        ? 'Workspace'
                        : mod.group === 'AUTOMATION & MESSAGING'
                        ? 'Automation'
                        : 'Core'}
                    </Badge>
                  </div>
                  {!compact && (
                    <div className="text-[11px] text-muted-foreground truncate">
                      {mod.description}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveVisibleItem(mod.key, -1)}
                  aria-label={`Move ${mod.label} up`}
                  title="Move up"
                  className="h-7 w-7 rounded-md border border-border/70 bg-card hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === visibleItems.length - 1}
                  onClick={() => moveVisibleItem(mod.key, 1)}
                  aria-label={`Move ${mod.label} down`}
                  title="Move down"
                  className="h-7 w-7 rounded-md border border-border/70 bg-card hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={isLastVisible}
                  onClick={() => handleHideModule(mod.key)}
                  aria-label={`Remove ${mod.label} from menu`}
                  title={isLastVisible ? 'At least one module must remain visible' : 'Remove module from sidebar menu'}
                  className="h-7 px-2 rounded-md border border-border/70 bg-card hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 dark:hover:bg-rose-950/40 dark:hover:border-rose-800 text-muted-foreground flex items-center gap-1 text-[11px] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden sm:inline">Remove</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Removed / Hidden Modules Restore Pool */}
      {hiddenItems.length > 0 && (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Removed Modules ({hiddenItems.length}) &mdash; click to restore</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {hiddenItems.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => handleRestoreModule(m.key)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border bg-card hover:border-primary hover:bg-primary/5 text-xs font-medium text-foreground transition-colors cursor-pointer"
              >
                <Plus className="h-3 w-3 text-primary" aria-hidden="true" />
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
