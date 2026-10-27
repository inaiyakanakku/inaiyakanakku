import React, { useState } from 'react';
import {
  GripVertical,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Search,
  Check,
  Eye,
  EyeOff,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ReorderableField {
  key: string;
  label: string;
  required?: boolean;
  visible?: boolean;
  type?: string;
  section?: string;
  [key: string]: any;
}

export interface DraggableFieldReorderProps {
  fields: ReorderableField[];
  onReorder: (newFields: ReorderableField[]) => void;
  onToggleVisibility?: (key: string, visible: boolean) => void;
  showVisibilityToggle?: boolean;
  showSearch?: boolean;
  allowMoveButtons?: boolean;
  defaultFields?: ReorderableField[];
  onReset?: () => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export function DraggableFieldReorder({
  fields,
  onReorder,
  onToggleVisibility,
  showVisibilityToggle = true,
  showSearch = true,
  allowMoveButtons = true,
  defaultFields,
  onReset,
  title,
  subtitle,
  compact = false,
  className = '',
}: DraggableFieldReorderProps) {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [dropPosition, setDropPosition] = useState<'above' | 'below' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    if (draggedIndex === null || draggedIndex === index) {
      setDragOverIndex(null);
      setDropPosition(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const isAbove = e.clientY < midY;

    setDragOverIndex(index);
    setDropPosition(isAbove ? 'above' : 'below');
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
    setDropPosition(null);
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      setDropPosition(null);
      return;
    }

    const updated = [...fields];
    const [movedItem] = updated.splice(draggedIndex, 1);
    
    // Calculate new insertion index
    let newIndex = targetIndex;
    if (dropPosition === 'below' && draggedIndex < targetIndex) {
      newIndex = targetIndex;
    } else if (dropPosition === 'below' && draggedIndex > targetIndex) {
      newIndex = targetIndex + 1;
    } else if (dropPosition === 'above' && draggedIndex < targetIndex) {
      newIndex = targetIndex - 1;
    }
    
    if (newIndex < 0) newIndex = 0;
    if (newIndex > updated.length) newIndex = updated.length;

    updated.splice(newIndex, 0, movedItem);
    onReorder(updated);

    setDraggedIndex(null);
    setDragOverIndex(null);
    setDropPosition(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
    setDropPosition(null);
  };

  const moveItem = (index: number, direction: 'UP' | 'DOWN') => {
    const targetIndex = direction === 'UP' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= fields.length) return;

    const updated = [...fields];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    onReorder(updated);
  };

  const handleReset = () => {
    if (onReset) {
      onReset();
    } else if (defaultFields) {
      onReorder([...defaultFields]);
    }
  };

  const filteredFields = fields.filter((f) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      f.label.toLowerCase().includes(query) ||
      f.key.toLowerCase().includes(query)
    );
  });

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Header bar if title or actions provided */}
      {(title || showSearch || defaultFields || onReset) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-border/60">
          <div>
            {title && (
              <h4 className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                {title}
              </h4>
            )}
            {subtitle && (
              <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showSearch && (
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Filter fields..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-36 sm:w-44 h-7 pl-7 pr-2 text-xs rounded-md border border-border bg-background focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
            )}

            {(defaultFields || onReset) && (
              <button
                type="button"
                onClick={handleReset}
                className="text-[11px] text-primary hover:underline flex items-center gap-1 font-medium cursor-pointer"
                title="Reset column sequence to standard defaults"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Reorderable Field List with Drag-and-Drop */}
      <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
        {filteredFields.map((field) => {
          const actualIndex = fields.findIndex((f) => f.key === field.key);
          const isDragging = draggedIndex === actualIndex;
          const isOver = dragOverIndex === actualIndex;
          const isVisible = field.visible !== false;

          return (
            <div
              key={field.key}
              draggable
              onDragStart={(e) => handleDragStart(e, actualIndex)}
              onDragOver={(e) => handleDragOver(e, actualIndex)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, actualIndex)}
              onDragEnd={handleDragEnd}
              className={`group relative flex items-center justify-between gap-3 p-2 rounded-lg border transition-all select-none ${
                isDragging
                  ? 'opacity-40 ring-2 ring-primary/40 bg-primary/5 scale-[0.99] border-dashed border-primary cursor-grabbing'
                  : isVisible
                  ? 'bg-card border-border hover:border-primary/40 hover:shadow-xs text-foreground'
                  : 'bg-muted/30 border-dashed border-border/80 text-muted-foreground opacity-60'
              } ${
                isOver && dropPosition === 'above' ? 'border-t-2 border-t-primary' : ''
              } ${
                isOver && dropPosition === 'below' ? 'border-b-2 border-b-primary' : ''
              }`}
            >
              {/* Drop indicator glowing marker */}
              {isOver && (
                <div
                  className={`absolute left-0 right-0 h-0.5 bg-primary z-10 pointer-events-none ${
                    dropPosition === 'above' ? '-top-0.5' : '-bottom-0.5'
                  }`}
                />
              )}

              {/* Left: Drag Handle & Field Details */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div
                  className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-primary transition-colors p-1 rounded hover:bg-accent/60 shrink-0"
                  title="Drag and drop to reorder"
                >
                  <GripVertical className="h-4 w-4" />
                </div>

                {/* Index badge */}
                <span className="font-mono text-[10px] font-semibold text-muted-foreground w-4 text-center shrink-0">
                  {actualIndex + 1}
                </span>

                {/* Visibility Checkbox */}
                {showVisibilityToggle && (
                  <input
                    type="checkbox"
                    checked={isVisible}
                    disabled={field.required}
                    onChange={(e) => onToggleVisibility?.(field.key, e.target.checked)}
                    aria-label={`Toggle visibility of ${field.label}`}
                    className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer disabled:opacity-50 shrink-0"
                  />
                )}

                {/* Field Label and Key */}
                <div className="min-w-0 flex-1 flex items-center gap-2">
                  <span
                    className={`text-xs font-semibold truncate ${
                      isVisible ? 'text-foreground' : 'text-muted-foreground line-through'
                    }`}
                  >
                    {field.label}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/75 truncate hidden sm:inline">
                    ({field.key})
                  </span>
                </div>
              </div>

              {/* Right: Badges & Move Buttons */}
              <div className="flex items-center gap-1.5 shrink-0">
                {field.required && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/60">
                    Required
                  </span>
                )}

                {allowMoveButtons && (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={actualIndex === 0}
                      onClick={() => moveItem(actualIndex, 'UP')}
                      className="p-1 hover:bg-accent rounded text-muted-foreground hover:text-foreground disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Move Up"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={actualIndex === fields.length - 1}
                      onClick={() => moveItem(actualIndex, 'DOWN')}
                      className="p-1 hover:bg-accent rounded text-muted-foreground hover:text-foreground disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Move Down"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filteredFields.length === 0 && (
          <div className="p-4 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
            No fields found matching &ldquo;{searchQuery}&rdquo;.
          </div>
        )}
      </div>

      {/* Drag & Drop helper caption */}
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
        <Info className="h-3.5 w-3.5 text-primary shrink-0" />
        <span>Grab the handle on the left to drag &amp; drop fields into your preferred order.</span>
      </div>
    </div>
  );
}
