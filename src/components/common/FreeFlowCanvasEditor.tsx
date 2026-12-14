import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Copy,
  Eye,
  Grid,
  Heading2,
  Layers,
  LayoutTemplate,
  Magnet,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Square,
  StickyNote,
  Tag,
  Trash2,
  TrendingUp,
  Type,
  Undo2,
  Redo2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { appPrompt } from '@/lib/appDialog';
import { notifySuccess } from '@/lib/notify';

export type CanvasWidgetKind =
  | 'FIELD'
  | 'STAT_CARD'
  | 'HEADING'
  | 'BADGE'
  | 'NOTES_BOX'
  | 'SECTION_BOX'
  | 'DIVIDER';

export interface FreeFlowItemStyle {
  bgColor?: string;
  borderColor?: string;
  textColor?: string;
  borderRadius?: number;
  fontSize?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  fontWeight?: 'normal' | 'medium' | 'semibold' | 'bold';
  textAlign?: 'left' | 'center' | 'right';
  showBorder?: boolean;
}

export interface FreeFlowCanvasItem {
  id: string;
  type: CanvasWidgetKind;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  title: string;
  subtitle?: string;
  fieldId?: string;
  fieldApiName?: string;
  fieldLabel?: string;
  fieldType?: string;
  sampleValue?: string;
  style?: FreeFlowItemStyle;
}

export interface FreeFlowCanvasViewDef {
  id: string;
  name: string;
  isDefault?: boolean;
  artboardWidth: number;
  artboardHeight: number;
  gridSize: number;
  items: FreeFlowCanvasItem[];
}

export interface CanvasFieldRef {
  id: string;
  api_name: string;
  label: string;
  field_type: string;
}

export interface LegacyCanvasRowLike {
  id: string;
  title: string;
  slots: Array<{
    id: string;
    widget?: string;
    title?: string;
    fieldId?: string;
    fieldLabel?: string;
    fieldType?: string;
    widthPercent?: number;
  }>;
}

const DEFAULT_ARTBOARD_WIDTH = 960;
const DEFAULT_ARTBOARD_HEIGHT = 760;
const GRID_STEP = 16;

const FILL_SWATCHES = [
  { label: 'White', value: '#ffffff' },
  { label: 'Slate', value: '#f8fafc' },
  { label: 'Sky', value: '#eff6ff' },
  { label: 'Emerald', value: '#ecfdf5' },
  { label: 'Amber', value: '#fffbeb' },
  { label: 'Rose', value: '#fff1f2' },
];

const BORDER_SWATCHES = [
  { label: 'Subtle', value: '#e2e8f0' },
  { label: 'Blue', value: '#93c5fd' },
  { label: 'Emerald', value: '#6ee7b7' },
  { label: 'Amber', value: '#fcd34d' },
  { label: 'Slate', value: '#94a3b8' },
];

const WIDGET_PALETTE: Array<{
  type: CanvasWidgetKind;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultW: number;
  defaultH: number;
  defaultTitle: string;
}> = [
  { type: 'HEADING', label: 'Header Banner', icon: Heading2, defaultW: 440, defaultH: 64, defaultTitle: 'Record Overview' },
  { type: 'STAT_CARD', label: 'KPI Card', icon: TrendingUp, defaultW: 208, defaultH: 96, defaultTitle: 'Key Metric' },
  { type: 'FIELD', label: 'Field Card', icon: Type, defaultW: 256, defaultH: 80, defaultTitle: 'Field Value' },
  { type: 'BADGE', label: 'Status Pill', icon: Tag, defaultW: 160, defaultH: 48, defaultTitle: 'Active' },
  { type: 'NOTES_BOX', label: 'Notes Card', icon: StickyNote, defaultW: 320, defaultH: 144, defaultTitle: 'Summary Notes' },
  { type: 'SECTION_BOX', label: 'Group Frame', icon: Square, defaultW: 448, defaultH: 224, defaultTitle: 'Section Group' },
  { type: 'DIVIDER', label: 'Divider Line', icon: Minus, defaultW: 400, defaultH: 32, defaultTitle: 'Divider' },
];

function snapValue(val: number, gridSize: number, enabled: boolean): number {
  if (!enabled || gridSize <= 1) return Math.round(val);
  return Math.round(val / gridSize) * gridSize;
}

function defaultSampleForFieldType(fieldType?: string): string {
  switch (String(fieldType || '').toUpperCase()) {
    case 'CURRENCY':
      return '₹24,500.00';
    case 'NUMBER':
    case 'DECIMAL':
      return '142';
    case 'PERCENT':
      return '18%';
    case 'EMAIL':
      return 'contact@company.in';
    case 'PHONE':
      return '+91 98400 12345';
    case 'DATE':
    case 'DATETIME':
      return '15 Dec 2026';
    case 'CHECKBOX':
    case 'BOOLEAN':
      return 'Verified';
    case 'AUTO_NUMBER':
      return 'REC-0042';
    default:
      return 'Sample Value';
  }
}

export function createStarterCanvasView(
  name: string,
  fields: CanvasFieldRef[],
  moduleTitle: string,
  blank = false
): FreeFlowCanvasViewDef {
  const viewId = `cv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  if (blank) {
    return {
      id: viewId,
      name,
      artboardWidth: DEFAULT_ARTBOARD_WIDTH,
      artboardHeight: DEFAULT_ARTBOARD_HEIGHT,
      gridSize: GRID_STEP,
      items: [],
    };
  }

  const items: FreeFlowCanvasItem[] = [
    {
      id: `item-${Date.now()}-hdr`,
      type: 'HEADING',
      x: 24,
      y: 24,
      width: 608,
      height: 72,
      zIndex: 2,
      title: `${moduleTitle} Overview`,
      subtitle: 'Custom Free-Flow Record Layout',
      style: {
        bgColor: '#f8fafc',
        borderColor: '#e2e8f0',
        borderRadius: 12,
        fontSize: 'lg',
        fontWeight: 'bold',
        showBorder: true,
      },
    },
    {
      id: `item-${Date.now()}-badge`,
      type: 'BADGE',
      x: 656,
      y: 36,
      width: 176,
      height: 48,
      zIndex: 2,
      title: 'Active Record',
      style: {
        bgColor: '#ecfdf5',
        borderColor: '#6ee7b7',
        textColor: '#047857',
        borderRadius: 999,
        fontSize: 'xs',
        fontWeight: 'semibold',
        textAlign: 'center',
        showBorder: true,
      },
    },
  ];

  // Auto-arrange first 6 fields into clean 2D cards + KPIs
  fields.slice(0, 6).forEach((f, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const isKpi = idx < 3 && ['CURRENCY', 'NUMBER', 'PERCENT', 'AUTO_NUMBER'].includes(String(f.field_type).toUpperCase());
    items.push({
      id: `item-${Date.now()}-f-${idx}`,
      type: isKpi ? 'STAT_CARD' : 'FIELD',
      x: 24 + col * 288,
      y: 120 + row * 112,
      width: 272,
      height: 92,
      zIndex: 3,
      title: f.label,
      fieldId: f.id,
      fieldApiName: f.api_name,
      fieldLabel: f.label,
      fieldType: f.field_type,
      sampleValue: defaultSampleForFieldType(f.field_type),
      style: {
        bgColor: isKpi ? '#eff6ff' : '#ffffff',
        borderColor: isKpi ? '#93c5fd' : '#e2e8f0',
        borderRadius: 12,
        fontSize: 'sm',
        fontWeight: 'semibold',
        showBorder: true,
      },
    });
  });

  return {
    id: viewId,
    name,
    isDefault: true,
    artboardWidth: DEFAULT_ARTBOARD_WIDTH,
    artboardHeight: DEFAULT_ARTBOARD_HEIGHT,
    gridSize: GRID_STEP,
    items,
  };
}

export function migrateLegacyRowsToCanvasView(
  rows: LegacyCanvasRowLike[],
  fields: CanvasFieldRef[],
  moduleTitle: string
): FreeFlowCanvasViewDef {
  const items: FreeFlowCanvasItem[] = [];
  let cursorY = 24;

  rows.forEach((row) => {
    let cursorX = 24;
    let rowMaxH = 96;
    const slots = Array.isArray(row.slots) ? row.slots : [];
    slots.forEach((slot) => {
      const pct = Math.max(15, Math.min(100, Number(slot.widthPercent || 25)));
      const w = snapValue(Math.max(144, ((DEFAULT_ARTBOARD_WIDTH - 48) * pct) / 100 - 12), GRID_STEP, true);
      if (cursorX + w > DEFAULT_ARTBOARD_WIDTH - 16) {
        cursorX = 24;
        cursorY += rowMaxH + 16;
      }
      const matchedField = fields.find((f) => f.id === slot.fieldId || f.label === slot.fieldLabel);
      items.push({
        id: slot.id || `migrated-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: slot.widget === 'STAT_CARD' ? 'STAT_CARD' : 'FIELD',
        x: cursorX,
        y: cursorY,
        width: w,
        height: 92,
        zIndex: 2,
        title: slot.fieldLabel || slot.title || 'Canvas Block',
        fieldId: matchedField?.id || slot.fieldId,
        fieldApiName: matchedField?.api_name,
        fieldLabel: matchedField?.label || slot.fieldLabel,
        fieldType: matchedField?.field_type || slot.fieldType,
        sampleValue: defaultSampleForFieldType(matchedField?.field_type || slot.fieldType),
        style: {
          bgColor: slot.widget === 'STAT_CARD' ? '#eff6ff' : '#ffffff',
          borderColor: '#e2e8f0',
          borderRadius: 12,
          fontSize: 'sm',
          fontWeight: 'semibold',
          showBorder: true,
        },
      });
      cursorX += w + 16;
    });
    cursorY += rowMaxH + 24;
  });

  return {
    id: `cv-default-${Date.now()}`,
    name: `${moduleTitle} Canvas View`,
    isDefault: true,
    artboardWidth: DEFAULT_ARTBOARD_WIDTH,
    artboardHeight: Math.max(DEFAULT_ARTBOARD_HEIGHT, cursorY + 80),
    gridSize: GRID_STEP,
    items,
  };
}

function getFieldValue(recordData: Record<string, any> | undefined, item: FreeFlowCanvasItem): string {
  if (!recordData) return item.sampleValue || '—';
  const key = item.fieldApiName || '';
  if (!key) return item.sampleValue || '—';
  const raw = recordData[key];
  if (raw === undefined || raw === null || raw === '') return '—';
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
  return String(raw);
}

/**
 * Runtime renderer that displays a user-created Free-Flow Canvas View against real record data.
 */
export function FreeFlowCanvasRenderer({
  view,
  recordData,
  recordTitle,
  onSelectFieldForQuickEdit,
}: {
  view: FreeFlowCanvasViewDef;
  recordData?: Record<string, any>;
  recordTitle?: string;
  onSelectFieldForQuickEdit?: (item: FreeFlowCanvasItem) => void;
}) {
  const sortedItems = useMemo(
    () => [...(view.items || [])].sort((a, b) => (a.zIndex || 1) - (b.zIndex || 1)),
    [view.items]
  );

  return (
    <div className="w-full overflow-x-auto rounded-xl border border-border bg-white dark:bg-slate-950/60 shadow-2xs">
      <div
        className="relative mx-auto"
        style={{
          width: `${view.artboardWidth || DEFAULT_ARTBOARD_WIDTH}px`,
          minHeight: `${view.artboardHeight || DEFAULT_ARTBOARD_HEIGHT}px`,
        }}
      >
        {sortedItems.map((item) => {
          const s = item.style || {};
          const fontSizeCls =
            s.fontSize === 'xl'
              ? 'text-xl'
              : s.fontSize === 'lg'
              ? 'text-base'
              : s.fontSize === 'md'
              ? 'text-sm'
              : s.fontSize === 'xs'
              ? 'text-[11px]'
              : 'text-xs';
          const alignCls =
            s.textAlign === 'center' ? 'text-center' : s.textAlign === 'right' ? 'text-right' : 'text-left';

          return (
            <div
              key={item.id}
              onClick={() => item.fieldApiName && onSelectFieldForQuickEdit?.(item)}
              style={{
                position: 'absolute',
                left: `${item.x}px`,
                top: `${item.y}px`,
                width: `${item.width}px`,
                height: `${item.height}px`,
                zIndex: item.zIndex || 2,
                backgroundColor: item.type === 'DIVIDER' ? 'transparent' : s.bgColor || '#ffffff',
                borderColor: s.showBorder === false ? 'transparent' : s.borderColor || '#e2e8f0',
                borderWidth: item.type === 'DIVIDER' || s.showBorder === false ? 0 : 1,
                borderStyle: 'solid',
                borderRadius: `${s.borderRadius ?? 12}px`,
                color: s.textColor || '#0f172a',
              }}
              className={`p-3 overflow-hidden flex flex-col justify-center ${alignCls} ${
                item.fieldApiName && onSelectFieldForQuickEdit ? 'cursor-pointer hover:ring-2 hover:ring-primary/40 transition-shadow' : ''
              }`}
            >
              {item.type === 'DIVIDER' ? (
                <div className="w-full h-px bg-border" style={{ backgroundColor: s.borderColor || '#cbd5e1' }} />
              ) : item.type === 'HEADING' ? (
                <div>
                  <div className={`font-bold leading-snug ${fontSizeCls}`}>{recordTitle || item.title}</div>
                  {item.subtitle && <div className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</div>}
                </div>
              ) : item.type === 'BADGE' ? (
                <div className={`font-semibold ${fontSizeCls}`}>
                  {item.fieldApiName ? getFieldValue(recordData, item) : item.title}
                </div>
              ) : item.type === 'SECTION_BOX' ? (
                <div className="h-full flex flex-col justify-start">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{item.title}</span>
                </div>
              ) : item.type === 'NOTES_BOX' ? (
                <div className="h-full flex flex-col justify-start gap-1">
                  <div className="text-[11px] font-semibold text-slate-500">{item.title}</div>
                  <div className={`text-slate-700 whitespace-pre-wrap ${fontSizeCls}`}>
                    {item.fieldApiName ? getFieldValue(recordData, item) : item.subtitle || item.sampleValue || '—'}
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-slate-500 truncate">
                    {item.fieldLabel || item.title}
                  </div>
                  <div
                    className={`${
                      item.type === 'STAT_CARD' ? 'text-lg font-bold font-mono' : `font-semibold ${fontSizeCls}`
                    } truncate`}
                  >
                    {getFieldValue(recordData, item)}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface FreeFlowCanvasEditorProps {
  views: FreeFlowCanvasViewDef[];
  activeViewId: string;
  onChangeViews: (views: FreeFlowCanvasViewDef[], activeViewId: string) => void;
  availableFields: CanvasFieldRef[];
  moduleTitle: string;
  dragItemRef?: React.MutableRefObject<any>;
  onCreateFieldFromPalette?: (paletteItem: any) => CanvasFieldRef;
}

export function FreeFlowCanvasEditor({
  views,
  activeViewId,
  onChangeViews,
  availableFields,
  moduleTitle,
  dragItemRef,
  onCreateFieldFromPalette,
}: FreeFlowCanvasEditorProps) {
  const onChangeViewsRef = useRef(onChangeViews);
  onChangeViewsRef.current = onChangeViews;

  const activeView = useMemo(
    () => views.find((v) => v.id === activeViewId) || views[0],
    [views, activeViewId]
  );

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [previewMode, setPreviewMode] = useState(false);
  const [renamingView, setRenamingView] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  // Undo / Redo stacks scoped per current edit session
  const [undoStack, setUndoStack] = useState<FreeFlowCanvasItem[][]>([]);
  const [redoStack, setRedoStack] = useState<FreeFlowCanvasItem[][]>([]);

  const artboardRef = useRef<HTMLDivElement | null>(null);

  const interactionRef = useRef<{
    mode: 'move' | 'resize-se' | 'resize-e' | 'resize-s';
    itemId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    snapshotItems: FreeFlowCanvasItem[];
  } | null>(null);

  const selectedItem = useMemo(
    () => activeView?.items.find((it) => it.id === selectedItemId) || null,
    [activeView, selectedItemId]
  );

  const commitActiveItems = useCallback(
    (nextItems: FreeFlowCanvasItem[], pushUndo = true) => {
      if (!activeView) return;
      if (pushUndo) {
        setUndoStack((prev) => [...prev.slice(-24), activeView.items]);
        setRedoStack([]);
      }
      const nextViews = views.map((v) => (v.id === activeView.id ? { ...v, items: nextItems } : v));
      onChangeViewsRef.current(nextViews, activeView.id);
    },
    [activeView, views]
  );

  const updateActiveViewMeta = useCallback(
    (patch: Partial<FreeFlowCanvasViewDef>) => {
      if (!activeView) return;
      const nextViews = views.map((v) => {
        if (v.id === activeView.id) return { ...v, ...patch };
        if (patch.isDefault) return { ...v, isDefault: false };
        return v;
      });
      onChangeViewsRef.current(nextViews, activeView.id);
    },
    [activeView, views]
  );

  const handleUndo = useCallback(() => {
    if (!activeView || undoStack.length === 0) return;
    const prevItems = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, activeView.items]);
    const nextViews = views.map((v) => (v.id === activeView.id ? { ...v, items: prevItems } : v));
    onChangeViewsRef.current(nextViews, activeView.id);
  }, [activeView, undoStack, views]);

  const handleRedo = useCallback(() => {
    if (!activeView || redoStack.length === 0) return;
    const nextItems = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, activeView.items]);
    const nextViews = views.map((v) => (v.id === activeView.id ? { ...v, items: nextItems } : v));
    onChangeViewsRef.current(nextViews, activeView.id);
  }, [activeView, redoStack, views]);

  // Global pointer listeners for smooth free-flow drag & corner resizing
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const state = interactionRef.current;
      if (!state || !activeView) return;

      const dx = e.clientX - state.startClientX;
      const dy = e.clientY - state.startClientY;
      const g = activeView.gridSize || GRID_STEP;

      let nextGuideX: number | null = null;
      let nextGuideY: number | null = null;

      const updatedItems = state.snapshotItems.map((it) => {
        if (it.id !== state.itemId) return it;

        if (state.mode === 'move') {
          let nextX = Math.max(0, Math.min(activeView.artboardWidth - it.width, state.origX + dx));
          let nextY = Math.max(0, Math.min(activeView.artboardHeight - it.height, state.origY + dy));

          nextX = snapValue(nextX, g, snapToGrid);
          nextY = snapValue(nextY, g, snapToGrid);

          // Magnetic alignment to nearby elements within 6px
          for (const other of state.snapshotItems) {
            if (other.id === it.id) continue;
            if (Math.abs(other.x - nextX) <= 6) {
              nextX = other.x;
              nextGuideX = other.x;
            }
            if (Math.abs(other.y - nextY) <= 6) {
              nextY = other.y;
              nextGuideY = other.y;
            }
          }

          return { ...it, x: nextX, y: nextY };
        }

        let nextW = state.origW;
        let nextH = state.origH;
        if (state.mode === 'resize-se' || state.mode === 'resize-e') {
          nextW = snapValue(Math.max(72, Math.min(activeView.artboardWidth - it.x, state.origW + dx)), g, snapToGrid);
        }
        if (state.mode === 'resize-se' || state.mode === 'resize-s') {
          nextH = snapValue(Math.max(28, Math.min(activeView.artboardHeight - it.y, state.origH + dy)), g, snapToGrid);
        }
        return { ...it, width: nextW, height: nextH };
      });

      setGuides({ x: nextGuideX, y: nextGuideY });
      const nextViews = views.map((v) => (v.id === activeView.id ? { ...v, items: updatedItems } : v));
      onChangeViewsRef.current(nextViews, activeView.id);
    };

    const handlePointerUp = () => {
      const state = interactionRef.current;
      if (!state) return;
      interactionRef.current = null;
      setGuides({ x: null, y: null });
      setUndoStack((prev) => [...prev.slice(-24), state.snapshotItems]);
      setRedoStack([]);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeView, views, snapToGrid]);

  // Keyboard nudge, delete, and Undo/Redo shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (previewMode || !activeView) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (!selectedItemId) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        commitActiveItems(activeView.items.filter((it) => it.id !== selectedItemId));
        setSelectedItemId(null);
        return;
      }

      const step = e.shiftKey ? 16 : 4;
      const nudgeMap: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = nudgeMap[e.key];
      if (delta) {
        e.preventDefault();
        commitActiveItems(
          activeView.items.map((it) =>
            it.id === selectedItemId
              ? {
                  ...it,
                  x: Math.max(0, Math.min(activeView.artboardWidth - it.width, it.x + delta[0])),
                  y: Math.max(0, Math.min(activeView.artboardHeight - it.height, it.y + delta[1])),
                }
              : it
          )
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, selectedItemId, previewMode, handleUndo, handleRedo, commitActiveItems]);

  const placeItemAt = (partial: Omit<FreeFlowCanvasItem, 'id' | 'zIndex'>, rawX?: number, rawY?: number) => {
    if (!activeView) return;
    const g = activeView.gridSize || GRID_STEP;
    const offset = (activeView.items.length % 5) * 24;
    const x = snapValue(
      Math.max(0, Math.min(activeView.artboardWidth - partial.width, rawX ?? 32 + offset)),
      g,
      snapToGrid
    );
    const y = snapValue(
      Math.max(0, Math.min(activeView.artboardHeight - partial.height, rawY ?? 32 + offset)),
      g,
      snapToGrid
    );
    const maxZ = activeView.items.reduce((m, it) => Math.max(m, it.zIndex || 1), 1);
    const created: FreeFlowCanvasItem = {
      ...partial,
      id: `item-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      x,
      y,
      zIndex: maxZ + 1,
    };
    commitActiveItems([...activeView.items, created]);
    setSelectedItemId(created.id);
  };

  const handleCreateView = async () => {
    const viewName = await appPrompt({
      title: 'Create New Canvas View',
      message: 'Give this free-flow canvas layout a clear name (e.g. Executive 360°, Operations Card):',
      placeholder: `${moduleTitle} Custom View ${views.length + 1}`,
      defaultValue: `${moduleTitle} Custom View ${views.length + 1}`,
      confirmLabel: 'Create View',
    });
    if (!viewName || !viewName.trim()) return;
    const newView = createStarterCanvasView(viewName.trim(), availableFields, moduleTitle, false);
    newView.isDefault = views.length === 0;
    onChangeViewsRef.current([...views, newView], newView.id);
    setSelectedItemId(null);
    setPreviewMode(false);
    notifySuccess(`Created canvas view "${viewName.trim()}". Drag elements anywhere to customize.`);
  };

  const handleDuplicateView = () => {
    if (!activeView) return;
    const copy: FreeFlowCanvasViewDef = {
      ...JSON.parse(JSON.stringify(activeView)),
      id: `cv-${Date.now()}`,
      name: `${activeView.name} (Copy)`,
      isDefault: false,
    };
    onChangeViewsRef.current([...views, copy], copy.id);
    notifySuccess(`Duplicated view "${activeView.name}".`);
  };

  const handleDeleteView = () => {
    if (!activeView || views.length <= 1) return;
    const remaining = views.filter((v) => v.id !== activeView.id);
    if (!remaining.some((v) => v.isDefault) && remaining[0]) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    onChangeViewsRef.current(remaining, remaining[0].id);
    setSelectedItemId(null);
  };

  const handleDropOnArtboard = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!activeView || !artboardRef.current) return;
    const rect = artboardRef.current.getBoundingClientRect();
    const dropX = e.clientX - rect.left - 96;
    const dropY = e.clientY - rect.top - 32;

    try {
      let data = dragItemRef?.current;
      if (!data) {
        const raw = e.dataTransfer.getData('application/json') || e.dataTransfer.getData('text/plain');
        if (raw) data = JSON.parse(raw);
      }
      if (dragItemRef) dragItemRef.current = null;
      if (!data) return;

      if (data.source === 'CANVAS_WIDGET' && data.widget) {
        const spec = WIDGET_PALETTE.find((w) => w.type === data.widget);
        if (!spec) return;
        placeItemAt(
          {
            type: spec.type,
            x: 0,
            y: 0,
            width: spec.defaultW,
            height: spec.defaultH,
            title: spec.defaultTitle,
            style: {
              bgColor: spec.type === 'STAT_CARD' ? '#eff6ff' : spec.type === 'BADGE' ? '#ecfdf5' : '#ffffff',
              borderColor: spec.type === 'BADGE' ? '#6ee7b7' : '#e2e8f0',
              borderRadius: spec.type === 'BADGE' ? 999 : 12,
              fontSize: spec.type === 'HEADING' ? 'lg' : 'sm',
              fontWeight: spec.type === 'HEADING' ? 'bold' : 'semibold',
              showBorder: spec.type !== 'DIVIDER',
            },
          },
          dropX,
          dropY
        );
      } else if (data.source === 'AVAILABLE_FIELD' && data.field) {
        const f: CanvasFieldRef = data.field;
        placeItemAt(
          {
            type: 'FIELD',
            x: 0,
            y: 0,
            width: 256,
            height: 88,
            title: f.label,
            fieldId: f.id,
            fieldApiName: f.api_name,
            fieldLabel: f.label,
            fieldType: f.field_type,
            sampleValue: defaultSampleForFieldType(f.field_type),
            style: {
              bgColor: '#ffffff',
              borderColor: '#e2e8f0',
              borderRadius: 12,
              fontSize: 'sm',
              fontWeight: 'semibold',
              showBorder: true,
            },
          },
          dropX,
          dropY
        );
      } else if (data.source === 'PALETTE' && data.item) {
        const createdField: CanvasFieldRef = onCreateFieldFromPalette
          ? onCreateFieldFromPalette(data.item)
          : {
              id: `f-${Date.now()}`,
              api_name: data.item.defaultLabel.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
              label: data.item.label,
              field_type: data.item.type,
            };
        placeItemAt(
          {
            type: 'FIELD',
            x: 0,
            y: 0,
            width: 256,
            height: 88,
            title: createdField.label,
            fieldId: createdField.id,
            fieldApiName: createdField.api_name,
            fieldLabel: createdField.label,
            fieldType: createdField.field_type,
            sampleValue: defaultSampleForFieldType(createdField.field_type),
            style: {
              bgColor: '#ffffff',
              borderColor: '#e2e8f0',
              borderRadius: 12,
              fontSize: 'sm',
              fontWeight: 'semibold',
              showBorder: true,
            },
          },
          dropX,
          dropY
        );
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  if (!activeView) return null;

  const updateSelectedItem = (patch: Partial<FreeFlowCanvasItem>) => {
    if (!selectedItem) return;
    commitActiveItems(
      activeView.items.map((it) => (it.id === selectedItem.id ? { ...it, ...patch } : it))
    );
  };

  const updateSelectedStyle = (stylePatch: Partial<FreeFlowItemStyle>) => {
    if (!selectedItem) return;
    updateSelectedItem({ style: { ...(selectedItem.style || {}), ...stylePatch } });
  };

  return (
    <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden flex flex-col">
      {/* Top View Bar: Switch Named Views, Create New View, Undo/Redo, Snap, Preview */}
      <div className="px-4 py-3 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <LayoutTemplate className="h-4 w-4 text-primary" />
            {renamingView ? (
              <div className="flex items-center gap-1">
                <Input
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  className="h-7 w-48 text-xs"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && renameDraft.trim()) {
                      updateActiveViewMeta({ name: renameDraft.trim() });
                      setRenamingView(false);
                    } else if (e.key === 'Escape') {
                      setRenamingView(false);
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (renameDraft.trim()) updateActiveViewMeta({ name: renameDraft.trim() });
                    setRenamingView(false);
                  }}
                  className="h-7 px-2 text-xs"
                >
                  OK
                </Button>
              </div>
            ) : (
              <>
                <select
                  value={activeView.id}
                  onChange={(e) => {
                    onChangeViewsRef.current(views, e.target.value);
                    setSelectedItemId(null);
                  }}
                  className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
                >
                  {views.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.isDefault ? '(Default)' : ''}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setRenameDraft(activeView.name);
                    setRenamingView(true);
                  }}
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                  title="Rename view"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            onClick={handleCreateView}
            className="btn-save h-8 text-xs font-semibold gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create View</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleDuplicateView}
            className="h-8 px-2.5 text-xs gap-1"
            title="Duplicate current view"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>

          {!activeView.isDefault && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => updateActiveViewMeta({ isDefault: true })}
              className="h-8 px-2.5 text-xs gap-1"
              title="Set as Default Canvas View"
            >
              <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Set Default</span>
            </Button>
          )}

          {views.length > 1 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleDeleteView}
              className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600"
              title="Delete view"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="h-8 w-8 p-0"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="h-8 w-8 p-0"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={snapToGrid ? 'primary' : 'outline'}
            onClick={() => setSnapToGrid((s) => !s)}
            className="h-8 px-2.5 text-xs gap-1"
            title="Toggle 16px magnetic grid snapping"
          >
            <Magnet className="h-3.5 w-3.5" />
            <span>Snap</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={previewMode ? 'primary' : 'outline'}
            onClick={() => {
              setPreviewMode((p) => !p);
              setSelectedItemId(null);
            }}
            className="h-8 px-2.5 text-xs gap-1.5"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{previewMode ? 'Back to Editor' : 'Preview View'}</span>
          </Button>
        </div>
      </div>

      {/* Draggable Widget Toolbar (Edit mode) */}
      {!previewMode && (
        <div className="px-4 py-2 border-b border-border bg-card flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted-foreground mr-1">
              Drag onto canvas or click to add:
            </span>
            {WIDGET_PALETTE.map((w) => {
              const Icon = w.icon;
              return (
                <button
                  key={w.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    const payload = { source: 'CANVAS_WIDGET', widget: w.type };
                    if (dragItemRef) dragItemRef.current = payload;
                    e.dataTransfer.setData('application/json', JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onClick={() =>
                    placeItemAt({
                      type: w.type,
                      x: 0,
                      y: 0,
                      width: w.defaultW,
                      height: w.defaultH,
                      title: w.defaultTitle,
                      style: {
                        bgColor: w.type === 'STAT_CARD' ? '#eff6ff' : w.type === 'BADGE' ? '#ecfdf5' : '#ffffff',
                        borderColor: w.type === 'BADGE' ? '#6ee7b7' : '#e2e8f0',
                        borderRadius: w.type === 'BADGE' ? 999 : 12,
                        fontSize: w.type === 'HEADING' ? 'lg' : 'sm',
                        fontWeight: w.type === 'HEADING' ? 'bold' : 'semibold',
                        showBorder: w.type !== 'DIVIDER',
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-muted/30 hover:bg-accent hover:border-primary/40 text-[11px] font-medium text-foreground cursor-grab active:cursor-grabbing transition-colors"
                >
                  <Icon className="h-3.5 w-3.5 text-primary" />
                  <span>{w.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{activeView.items.length} elements</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                updateActiveViewMeta({ artboardHeight: (activeView.artboardHeight || DEFAULT_ARTBOARD_HEIGHT) + 200 })
              }
              className="h-7 px-2 text-[11px] text-primary"
            >
              + Extend Height
            </Button>
          </div>
        </div>
      )}

      {/* Main Studio Body: Open 2D Dot-Grid Canvas + Progressive Style Inspector */}
      <div className="flex flex-col lg:flex-row min-h-[600px] bg-slate-50/70 dark:bg-slate-950/30">
        <div className="flex-1 overflow-auto p-4 sm:p-6">
          {previewMode ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Live Preview: <strong className="text-foreground">{activeView.name}</strong></span>
                <Badge tone="outline" className="text-[10px]">Sample Record Data</Badge>
              </div>
              <FreeFlowCanvasRenderer view={activeView} />
            </div>
          ) : (
            <div
              ref={artboardRef}
              onClick={(e) => {
                if (e.target === artboardRef.current) setSelectedItemId(null);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
              }}
              onDrop={handleDropOnArtboard}
              style={{
                width: `${activeView.artboardWidth || DEFAULT_ARTBOARD_WIDTH}px`,
                height: `${activeView.artboardHeight || DEFAULT_ARTBOARD_HEIGHT}px`,
                backgroundImage: snapToGrid
                  ? 'radial-gradient(circle, rgba(148, 163, 184, 0.38) 1px, transparent 1px)'
                  : undefined,
                backgroundSize: `${activeView.gridSize || GRID_STEP}px ${activeView.gridSize || GRID_STEP}px`,
              }}
              className="relative mx-auto rounded-2xl border border-border bg-white shadow-sm select-none"
            >
              {/* Empty onboarding state */}
              {activeView.items.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <Sparkles className="h-8 w-8 mb-2 text-primary/50" />
                  <p className="text-sm font-semibold text-slate-600">Free-Flow Canvas Artboard</p>
                  <p className="text-xs max-w-sm mt-1">
                    Drag fields from the left palette or widgets above anywhere onto this open canvas, then drag and resize freely.
                  </p>
                </div>
              )}

              {/* Magnetic Alignment Guides */}
              {guides.x !== null && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-primary/70 z-50"
                  style={{ left: `${guides.x}px` }}
                />
              )}
              {guides.y !== null && (
                <div
                  className="pointer-events-none absolute left-0 right-0 h-px bg-primary/70 z-50"
                  style={{ top: `${guides.y}px` }}
                />
              )}

              {/* Positioned Free-Flow Elements */}
              {activeView.items.map((item) => {
                const isSelected = item.id === selectedItemId;
                const s = item.style || {};
                const fontSizeCls =
                  s.fontSize === 'xl'
                    ? 'text-xl'
                    : s.fontSize === 'lg'
                    ? 'text-base'
                    : s.fontSize === 'md'
                    ? 'text-sm'
                    : s.fontSize === 'xs'
                    ? 'text-[11px]'
                    : 'text-xs';
                const alignCls =
                  s.textAlign === 'center' ? 'text-center' : s.textAlign === 'right' ? 'text-right' : 'text-left';

                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedItemId(item.id);
                      interactionRef.current = {
                        mode: 'move',
                        itemId: item.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: item.x,
                        origY: item.y,
                        origW: item.width,
                        origH: item.height,
                        snapshotItems: activeView.items,
                      };
                    }}
                    style={{
                      position: 'absolute',
                      left: `${item.x}px`,
                      top: `${item.y}px`,
                      width: `${item.width}px`,
                      height: `${item.height}px`,
                      zIndex: isSelected ? 40 : item.zIndex || 2,
                      backgroundColor: item.type === 'DIVIDER' ? 'transparent' : s.bgColor || '#ffffff',
                      borderColor: isSelected
                        ? '#2563eb'
                        : s.showBorder === false
                        ? 'transparent'
                        : s.borderColor || '#e2e8f0',
                      borderWidth: item.type === 'DIVIDER' ? 0 : isSelected ? 2 : s.showBorder === false ? 0 : 1,
                      borderStyle: 'solid',
                      borderRadius: `${s.borderRadius ?? 12}px`,
                      color: s.textColor || '#0f172a',
                    }}
                    className={`p-3 cursor-move group transition-shadow flex flex-col justify-center ${alignCls} ${
                      isSelected ? 'ring-4 ring-primary/15 shadow-md' : 'hover:shadow-xs'
                    }`}
                  >
                    {item.type === 'DIVIDER' ? (
                      <div className="w-full h-0.5 bg-slate-300" style={{ backgroundColor: s.borderColor || '#cbd5e1' }} />
                    ) : item.type === 'HEADING' ? (
                      <div className="pointer-events-none overflow-hidden">
                        <div className={`font-bold truncate ${fontSizeCls}`}>{item.title}</div>
                        {item.subtitle && <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>}
                      </div>
                    ) : item.type === 'BADGE' ? (
                      <div className={`pointer-events-none font-semibold truncate ${fontSizeCls}`}>{item.title}</div>
                    ) : item.type === 'SECTION_BOX' ? (
                      <div className="pointer-events-none h-full flex flex-col justify-start">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">
                          {item.title}
                        </span>
                      </div>
                    ) : item.type === 'NOTES_BOX' ? (
                      <div className="pointer-events-none h-full flex flex-col justify-start gap-1 overflow-hidden">
                        <span className="text-[11px] font-semibold text-slate-500 truncate">{item.title}</span>
                        <span className="text-xs text-slate-600 line-clamp-4">
                          {item.subtitle || item.sampleValue || 'Free-form notes or instructions block'}
                        </span>
                      </div>
                    ) : (
                      <div className="pointer-events-none space-y-0.5 overflow-hidden">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium text-slate-500 truncate">
                            {item.fieldLabel || item.title}
                          </span>
                          {item.fieldApiName && (
                            <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-slate-100 text-slate-500 shrink-0">
                              {item.fieldApiName}
                            </span>
                          )}
                        </div>
                        <div
                          className={`${
                            item.type === 'STAT_CARD' ? 'text-lg font-bold font-mono' : `font-semibold ${fontSizeCls}`
                          } truncate`}
                        >
                          {item.sampleValue || defaultSampleForFieldType(item.fieldType)}
                        </div>
                      </div>
                    )}

                    {/* Resize Handles (visible when selected) */}
                    {isSelected && (
                      <>
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            interactionRef.current = {
                              mode: 'resize-e',
                              itemId: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origX: item.x,
                              origY: item.y,
                              origW: item.width,
                              origH: item.height,
                              snapshotItems: activeView.items,
                            };
                          }}
                          className="absolute top-1/2 -right-1.5 -translate-y-1/2 w-2.5 h-6 rounded-full bg-primary border border-white shadow cursor-ew-resize"
                          title="Drag to resize width"
                        />
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            interactionRef.current = {
                              mode: 'resize-s',
                              itemId: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origX: item.x,
                              origY: item.y,
                              origW: item.width,
                              origH: item.height,
                              snapshotItems: activeView.items,
                            };
                          }}
                          className="absolute left-1/2 -bottom-1.5 -translate-x-1/2 w-6 h-2.5 rounded-full bg-primary border border-white shadow cursor-ns-resize"
                          title="Drag to resize height"
                        />
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            interactionRef.current = {
                              mode: 'resize-se',
                              itemId: item.id,
                              startClientX: e.clientX,
                              startClientY: e.clientY,
                              origX: item.x,
                              origY: item.y,
                              origW: item.width,
                              origH: item.height,
                              snapshotItems: activeView.items,
                            };
                          }}
                          className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-full bg-primary border-2 border-white shadow cursor-nwse-resize"
                          title="Drag to resize width & height"
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Progressive Disclosure Side Inspector (Only shown when an item is selected) */}
        {!previewMode && selectedItem && (
          <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-border bg-card p-4 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs font-bold text-foreground">Element Properties</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="text-muted-foreground hover:text-foreground p-0.5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">Label / Title</label>
                <Input
                  value={selectedItem.title}
                  onChange={(e) => updateSelectedItem({ title: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>

              {(selectedItem.type === 'HEADING' || selectedItem.type === 'NOTES_BOX') && (
                <div>
                  <label className="block text-[11px] font-medium text-muted-foreground mb-1">
                    {selectedItem.type === 'HEADING' ? 'Subtitle' : 'Body Copy'}
                  </label>
                  <Input
                    value={selectedItem.subtitle || ''}
                    onChange={(e) => updateSelectedItem({ subtitle: e.target.value })}
                    placeholder="Optional text..."
                    className="h-8 text-xs"
                  />
                </div>
              )}

              {(selectedItem.type === 'FIELD' ||
                selectedItem.type === 'STAT_CARD' ||
                selectedItem.type === 'BADGE' ||
                selectedItem.type === 'NOTES_BOX') && (
                <div>
                  <label className="block text-[11px] font-medium text-muted-foreground mb-1">Bind to Field</label>
                  <select
                    value={selectedItem.fieldApiName || ''}
                    onChange={(e) => {
                      const f = availableFields.find((af) => af.api_name === e.target.value);
                      if (!f) {
                        updateSelectedItem({
                          fieldId: undefined,
                          fieldApiName: undefined,
                          fieldLabel: undefined,
                          fieldType: undefined,
                        });
                      } else {
                        updateSelectedItem({
                          fieldId: f.id,
                          fieldApiName: f.api_name,
                          fieldLabel: f.label,
                          fieldType: f.field_type,
                          title: f.label,
                          sampleValue: defaultSampleForFieldType(f.field_type),
                        });
                      }
                    }}
                    className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs"
                  >
                    <option value="">-- Static / Custom Text --</option>
                    {availableFields.map((f) => (
                      <option key={f.id || f.api_name} value={f.api_name}>
                        {f.label} ({f.field_type})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Coordinates & Dimensions */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-0.5">X (px)</label>
                  <Input
                    type="number"
                    value={selectedItem.x}
                    onChange={(e) => updateSelectedItem({ x: Math.max(0, Number(e.target.value) || 0) })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-0.5">Y (px)</label>
                  <Input
                    type="number"
                    value={selectedItem.y}
                    onChange={(e) => updateSelectedItem({ y: Math.max(0, Number(e.target.value) || 0) })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-0.5">Width (px)</label>
                  <Input
                    type="number"
                    min={40}
                    value={selectedItem.width}
                    onChange={(e) => updateSelectedItem({ width: Math.max(40, Number(e.target.value) || 120) })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-muted-foreground mb-0.5">Height (px)</label>
                  <Input
                    type="number"
                    min={24}
                    value={selectedItem.height}
                    onChange={(e) => updateSelectedItem({ height: Math.max(24, Number(e.target.value) || 64) })}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Fill & Border */}
              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">Fill Color</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {FILL_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() => updateSelectedStyle({ bgColor: sw.value })}
                      style={{ backgroundColor: sw.value }}
                      className={`h-6 w-6 rounded-md border ${
                        selectedItem.style?.bgColor === sw.value ? 'ring-2 ring-primary border-primary' : 'border-border'
                      }`}
                      title={sw.label}
                    />
                  ))}
                  <input
                    type="color"
                    value={selectedItem.style?.bgColor || '#ffffff'}
                    onChange={(e) => updateSelectedStyle({ bgColor: e.target.value })}
                    className="h-6 w-7 cursor-pointer rounded border border-border bg-transparent p-0"
                    title="Custom fill color"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted-foreground mb-1">Border &amp; Radius</label>
                <div className="flex items-center gap-1.5 mb-2">
                  {BORDER_SWATCHES.map((sw) => (
                    <button
                      key={sw.value}
                      type="button"
                      onClick={() => updateSelectedStyle({ borderColor: sw.value, showBorder: true })}
                      style={{ backgroundColor: sw.value }}
                      className="h-5 w-5 rounded-full border border-border"
                      title={sw.label}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {[0, 8, 12, 20, 999].map((rad) => (
                    <button
                      key={rad}
                      type="button"
                      onClick={() => updateSelectedStyle({ borderRadius: rad })}
                      className={`px-2 py-0.5 rounded text-[10px] border ${
                        (selectedItem.style?.borderRadius ?? 12) === rad
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border text-muted-foreground'
                      }`}
                    >
                      {rad === 999 ? 'Pill' : `${rad}px`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Alignment & Font Size */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-md border border-border p-0.5">
                  {[
                    { id: 'left', icon: AlignLeft },
                    { id: 'center', icon: AlignCenter },
                    { id: 'right', icon: AlignRight },
                  ].map((al) => {
                    const Icon = al.icon;
                    return (
                      <button
                        key={al.id}
                        type="button"
                        onClick={() => updateSelectedStyle({ textAlign: al.id as any })}
                        className={`p-1 rounded ${
                          (selectedItem.style?.textAlign || 'left') === al.id
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>

                <select
                  value={selectedItem.style?.fontSize || 'sm'}
                  onChange={(e) => updateSelectedStyle({ fontSize: e.target.value as any })}
                  className="h-7 rounded-md border border-border bg-background px-1.5 text-[11px]"
                >
                  <option value="xs">Text XS</option>
                  <option value="sm">Text SM</option>
                  <option value="md">Text MD</option>
                  <option value="lg">Heading LG</option>
                  <option value="xl">Banner XL</option>
                </select>
              </div>

              {/* Layer & Actions */}
              <div className="pt-2 border-t border-border flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => updateSelectedItem({ zIndex: (selectedItem.zIndex || 1) + 1 })}
                    className="h-7 px-2 text-[11px]"
                    title="Bring Forward"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => updateSelectedItem({ zIndex: Math.max(1, (selectedItem.zIndex || 1) - 1) })}
                    className="h-7 px-2 text-[11px]"
                    title="Send Backward"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      placeItemAt(
                        {
                          ...JSON.parse(JSON.stringify(selectedItem)),
                          x: selectedItem.x + 16,
                          y: selectedItem.y + 16,
                        },
                        selectedItem.x + 16,
                        selectedItem.y + 16
                      )
                    }
                    className="h-7 px-2 text-[11px]"
                    title="Duplicate element"
                  >
                    <Grid className="h-3 w-3" />
                  </Button>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    commitActiveItems(activeView.items.filter((it) => it.id !== selectedItem.id));
                    setSelectedItemId(null);
                  }}
                  className="h-7 px-2.5 text-[11px] gap-1"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </Button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export default FreeFlowCanvasEditor;
