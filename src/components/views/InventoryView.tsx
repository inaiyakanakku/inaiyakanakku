import React, { useState, useEffect } from 'react';
import {
  Boxes,
  Plus,
  Search,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Eye,
  Package,
  Layers,
  History,
  Archive,
  Download,
  Trash2,
} from 'lucide-react';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { exportToCSV, cn } from '@/lib/utils';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { useListViewColumns } from '@/lib/listViewLayout';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface StockMovement {
  id: string;
  movement_number: string;
  product_id: string;
  product_name: string;
  movement_type: 'OPENING_STOCK' | 'PURCHASE_RECEIPT' | 'SALES_ISSUE' | 'ADJUSTMENT' | 'RETURN';
  quantity: string | number;
  unit_cost: string | number;
  reference_type?: string;
  reference_id?: string;
  notes?: string;
  created_at: string;
  sku?: string;
  unit_of_measure?: string;
}

interface ProductStockSummary {
  product_id: string;
  product_name: string;
  sku?: string;
  unit_price: string | number;
  unit_of_measure?: string;
  current_stock: number;
  valuation: number;
  is_low_stock: boolean;
  last_movement_at: string;
  movement_count: number;
}

interface InventoryViewProps {
  token: string;
  companyId: string;
  initialCreate?: boolean;
  createTrigger?: number;
}

const MOVEMENT_COLUMNS: ColumnDefinition[] = [
  { key: 'movement_number', label: 'Movement #', required: true, defaultVisible: true },
  { key: 'product_name', label: 'Product', required: true, defaultVisible: true },
  { key: 'movement_type', label: 'Type', required: true, defaultVisible: true },
  { key: 'quantity', label: 'Quantity', required: true, defaultVisible: true },
  { key: 'unit_cost', label: 'Unit Cost (₹)', defaultVisible: true },
  { key: 'reference_type', label: 'Ref Type', defaultVisible: true },
  { key: 'reference_id', label: 'Ref ID', defaultVisible: true },
  { key: 'created_at', label: 'Date & Time', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

export function InventoryView({ token, companyId, initialCreate = false, createTrigger }: InventoryViewProps) {
  useUserDateTimePreferences();
  const [activeTab, setActiveTab] = useState<'movements' | 'summary'>('summary');
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [stockItems, setStockItems] = useState<ProductStockSummary[]>([]);
  const [summaryStats, setSummaryStats] = useState({
    totalProducts: 0,
    totalStockUnits: 0,
    totalStockValuation: 0,
    lowStockCount: 0,
  });

  const [productsList, setProductsList] = useState<{ id: string; name: string; sku?: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');

  // Full-page Create Mode (NO POPUPS)
  const [isCreating, setIsCreating] = useState(initialCreate);
  const [selectedMovement, setSelectedMovement] = useState<StockMovement | null>(null);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setSelectedMovement(null);
    }
  }, [initialCreate, createTrigger]);

  // Reset back to inventory list when navigating via sidebar/history to #/inventory
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      const first = parts[0]?.toLowerCase();
      if (first !== 'inventory') return;

      if (parts[1] === 'create' || parts[1] === 'new') {
        setIsCreating(true);
        setSelectedMovement(null);
      } else {
        setIsCreating(false);
        setSelectedMovement(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  // Form State
  const [productId, setProductId] = useState('');
  const [movementType, setMovementType] = useState<'OPENING_STOCK' | 'PURCHASE_RECEIPT' | 'SALES_ISSUE' | 'ADJUSTMENT' | 'RETURN'>('ADJUSTMENT');
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('0.00');
  const [referenceType, setReferenceType] = useState('PHYSICAL_AUDIT');
  const [referenceId, setReferenceId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Multi-select & Bulk operations
  const [selectedStockIds, setSelectedStockIds] = useState<Set<string>>(new Set());
  const [selectedMovementIds, setSelectedMovementIds] = useState<Set<string>>(new Set());

  const {
    page: stockPage,
    setPage: setStockPage,
    pageSize: stockPageSize,
    setPageSize: setStockPageSize,
    pageCount: stockPageCount,
    total: stockTotal,
    paginatedItems: paginatedStockItems,
  } = usePagination(stockItems, 'inventory_summary');

  const {
    page: movPage,
    setPage: setMovPage,
    pageSize: movPageSize,
    setPageSize: setMovPageSize,
    pageCount: movPageCount,
    total: movTotal,
    paginatedItems: paginatedMovements,
  } = usePagination(movements, 'inventory_movements');

  useEffect(() => {
    setSelectedStockIds(new Set());
    setSelectedMovementIds(new Set());
  }, [activeTab]);

  const toggleSelectStock = (id: string) => {
    setSelectedStockIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllStock = () => {
    const pageIds = paginatedStockItems.map((s) => s.product_id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedStockIds.has(id));
    setSelectedStockIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleSelectMovement = (id: string) => {
    setSelectedMovementIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllMovements = () => {
    const pageIds = paginatedMovements.map((m) => m.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedMovementIds.has(id));
    setSelectedMovementIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleBulkExportStockCSV = () => {
    if (selectedStockIds.size === 0) return;
    const selected = stockItems.filter((s) => selectedStockIds.has(s.product_id));
    const rows = selected.map((s) => ({
      Product: s.product_name,
      SKU: s.sku || '',
      'Unit Price': s.unit_price,
      'Current Stock': `${s.current_stock} ${s.unit_of_measure || 'Units'}`,
      Valuation: s.valuation,
      Status: s.is_low_stock ? 'LOW STOCK' : 'OPTIMAL',
      'Last Movement': s.last_movement_at,
    }));
    exportToCSV(`stock_summary_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} items to CSV.`);
  };

  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeleteMovements = async () => {
    if (selectedMovementIds.size === 0) return;
    const ids = Array.from(selectedMovementIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/inventory/movements/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} stock movement(s) to Recycle Bin.`);
      setSelectedMovementIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadInventoryData();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportMovementsCSV = () => {
    if (selectedMovementIds.size === 0) return;
    const selected = movements.filter((m) => selectedMovementIds.has(m.id));
    const rows = selected.map((m) => ({
      'Movement #': m.movement_number,
      Product: m.product_name,
      Type: m.movement_type,
      Quantity: m.quantity,
      'Unit Cost': m.unit_cost,
      'Ref Type': m.reference_type || '',
      'Ref ID': m.reference_id || '',
      Date: m.created_at,
    }));
    exportToCSV(`stock_movements_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} movements to CSV.`);
  };

  const isFormDirty = productId.trim() !== '' && quantity.trim() !== '';

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_inventory') as ViewMode) || 'table';
    } catch {
      return 'table';
    }
  });

  const {
    columnOrder,
    setColumnOrder,
    visibleColumns,
    setVisibleColumns,
    orderedVisibleColumns,
  } = useListViewColumns({
    viewKey: 'inventory',
    columns: MOVEMENT_COLUMNS,
  });

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_inventory', mode);
    } catch {}
  };

  const handleColumnsChange = (cols: string[]) => {
    setVisibleColumns(cols);
    try {
      localStorage.setItem('view_cols_inventory', JSON.stringify(cols));
    } catch {}
  };

  const loadInventoryData = async () => {
    setLoading(true);
    try {
      // 1. Load Summary
      const sumRes = await fetch('/api/v1/inventory/summary', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (sumRes.ok) {
        const sumJson = await sumRes.json();
        setStockItems(sumJson.data.items || []);
        setSummaryStats(sumJson.data.summary || {});
      }

      // 2. Load Movements
      let movUrl = `/api/v1/inventory/movements?limit=1000&`;
      if (typeFilter !== 'ALL') movUrl += `movementType=${typeFilter}&`;
      if (search.trim()) movUrl += `search=${encodeURIComponent(search.trim())}&`;

      const movRes = await fetch(movUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (movRes.ok) {
        const movJson = await movRes.json();
        setMovements(movJson.data || []);
      }

      // 3. Load Products List for creator dropdown
      const prodRes = await fetch('/api/v1/products?limit=1000', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (prodRes.ok) {
        const prodJson = await prodRes.json();
        setProductsList(prodJson.data || []);
        if (prodJson.data?.length > 0 && !productId) {
          setProductId(prodJson.data[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load inventory data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteMovement = async (movementId: string) => {
    try {
      const res = await fetch(`/api/v1/inventory/movements/${movementId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete movement');
      notifySuccess('Stock movement record deleted successfully.');
      if (selectedMovement?.id === movementId) {
        setSelectedMovement(null);
      }
      loadInventoryData();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete movement');
    }
  };

  const inventoryKanbanColumns: KanbanColumn[] = React.useMemo(() => {
    const receipts: KanbanTask[] = [];
    const adjustments: KanbanTask[] = [];
    const openingStock: KanbanTask[] = [];

    movements.forEach((m) => {
      const isPositive = parseFloat(m.quantity as any) >= 0;
      const task: KanbanTask = {
        id: m.id,
        title: `${m.movement_number} • ${isPositive ? `+${m.quantity}` : m.quantity}`,
        note: `${m.product_name} • ${m.reference_type || 'Audit'}`,
        priority: isPositive ? 'normal' : 'high',
        category: m.movement_type,
        icon: 'infra',
        due: formatAppDate(m.created_at),
        metadata: {
          movement: m,
        },
      };

      if (m.movement_type === 'PURCHASE_RECEIPT') receipts.push(task);
      else if (m.movement_type === 'ADJUSTMENT') adjustments.push(task);
      else openingStock.push(task);
    });

    return [
      {
        id: 'PURCHASE_RECEIPT',
        name: 'Purchase Receipts',
        accent: 'emerald',
        tasks: receipts,
      },
      {
        id: 'ADJUSTMENT',
        name: 'Stock Adjustments',
        accent: 'amber',
        tasks: adjustments,
      },
      {
        id: 'OPENING_STOCK',
        name: 'Opening Stock',
        accent: 'blue',
        tasks: openingStock,
      },
    ];
  }, [movements]);

  useEffect(() => {
    loadInventoryData();
  }, [typeFilter, companyId]);

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !quantity || parseFloat(quantity) === 0) {
      const msg = 'Please select a product and enter a non-zero quantity.';
      setCreateError(msg);
      notifyError(msg);
      return;
    }

    setSubmitting(true);
    setCreateError('');

    try {
      const matchedProd = productsList.find((p) => p.id === productId);
      const res = await fetch('/api/v1/inventory/movements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId,
          productName: matchedProd?.name || 'Inventory Product',
          movementType,
          quantity: parseFloat(quantity),
          unitCost: parseFloat(unitCost || '0'),
          referenceType,
          referenceId: referenceId.trim() || null,
          notes: notes.trim(),
        }),
      });

      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        setIsCreating(false);
        setQuantity('');
        setUnitCost('0.00');
        setReferenceId('');
        setNotes('');
        const movNum = json.data?.movement_number || '';
        const msg = movNum
          ? `Stock movement ${movNum} committed successfully!`
          : 'Stock movement committed successfully!';
        notifySuccess(msg);
        loadInventoryData();
      } else {
        const errJson = await res.json();
        const msg = errJson.error?.message || 'Failed to record movement.';
        setCreateError(msg);
        notifyError(msg);
      }
    } catch (err: any) {
      const msg = err.message || 'Network error recording stock movement.';
      setCreateError(msg);
      notifyError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const getMovementBadge = (type: string) => {
    switch (type) {
      case 'OPENING_STOCK':
        return <Badge className="bg-blue-600 text-white font-mono text-[11px]">OPENING</Badge>;
      case 'PURCHASE_RECEIPT':
        return <Badge className="bg-emerald-600 text-white font-mono text-[11px]">RECEIPT</Badge>;
      case 'SALES_ISSUE':
        return <Badge className="bg-purple-600 text-white font-mono text-[11px]">SALES ISSUE</Badge>;
      case 'ADJUSTMENT':
        return <Badge className="bg-amber-600 text-white font-mono text-[11px]">ADJUSTMENT</Badge>;
      case 'RETURN':
        return <Badge className="bg-teal-600 text-white font-mono text-[11px]">RETURN</Badge>;
      default:
        return <Badge tone="outline">{type}</Badge>;
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE STOCK MOVEMENT CREATOR (NO POPUPS)
  // -------------------------------------------------------------
  if (isCreating) {
    return (
      <div className="space-y-6 pb-20 animate-in fade-in duration-200">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCreating(false)}
              className="h-9 w-9 p-0 rounded-lg"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <Boxes className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  Record Stock Movement / Adjustment
                </h1>
                <Badge tone="outline" className="bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 font-mono text-xs">
                  Phase 8 Inventory
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Maintain an auditable stock movement ledger for warehouse audits, purchase receipts, and inventory adjustments.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleRecordMovement}
              disabled={submitting || !isFormDirty}
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs gap-1.5 shadow-xs"
            >
              <Check className="h-3.5 w-3.5" />
              {submitting ? 'Saving...' : 'Record Movement'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCreating(false)}
              className="text-xs"
            >
              Cancel
            </Button>
          </div>
        </div>

        {createError && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{createError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Package className="h-4 w-4 text-amber-600" /> Stock Movement Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Select Product <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    {productsList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.sku ? `(${p.sku})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Movement Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={movementType}
                    onChange={(e) => setMovementType(e.target.value as any)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="PURCHASE_RECEIPT">Purchase Receipt (Stock Intake)</option>
                    <option value="ADJUSTMENT">Physical Audit / Stock Adjustment</option>
                    <option value="OPENING_STOCK">Opening Stock Initial Count</option>
                    <option value="SALES_ISSUE">Manual Sales Issue</option>
                    <option value="RETURN">Customer Return</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Quantity <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 50 (use negative for issue)"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="text-xs h-9 font-semibold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Unit Cost / Price (₹)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Reference Type
                  </label>
                  <select
                    value={referenceType}
                    onChange={(e) => setReferenceType(e.target.value)}
                    className="w-full text-xs h-9 rounded-md border border-input bg-background px-3 font-medium"
                  >
                    <option value="PHYSICAL_AUDIT">Physical Audit Count</option>
                    <option value="PO_RECEIPT">Purchase Order / Goods Receipt</option>
                    <option value="DAMAGED_DISPOSAL">Damaged / Expired Disposal</option>
                    <option value="CUSTOMER_RETURN">Customer Return</option>
                    <option value="OTHER">Other Movement</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Reference ID / PO # / Batch #
                  </label>
                  <Input
                    placeholder="e.g. PO-9922 or AUDIT-OCT26"
                    value={referenceId}
                    onChange={(e) => setReferenceId(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-foreground mb-1">
                    Notes / Auditor Remarks
                  </label>
                  <Input
                    placeholder="e.g. Verified count at Madurai central warehouse rack B-4"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="text-xs h-9"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Summary Card */}
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Layers className="h-4 w-4 text-amber-600" /> Movement Impact
              </h2>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Movement Type:</span>
                  <span className="font-semibold text-foreground">{movementType}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">Quantity Change:</span>
                  <span className={`font-mono font-bold ${parseFloat(quantity || '0') >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {parseFloat(quantity || '0') >= 0 ? `+${quantity}` : quantity} Units
                  </span>
                </div>
                <div className="flex justify-between py-2 bg-amber-50/60 dark:bg-amber-950/30 px-2 rounded-lg">
                  <span className="font-semibold text-amber-900 dark:text-amber-300">Total Movement Value:</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-base">
                    ₹{(Math.abs(parseFloat(quantity || '0')) * parseFloat(unitCost || '0')).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <Button
                  size="sm"
                  onClick={handleRecordMovement}
                  disabled={submitting || !isFormDirty || !quantity || parseFloat(quantity) === 0}
                  className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-xs"
                >
                  {submitting ? 'Recording...' : 'Commit Movement to Ledger'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCreating(false)}
                  className="w-full text-xs"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // LIST VIEW WITH TABS: CURRENT STOCK vs MOVEMENTS LEDGER
  // -------------------------------------------------------------
  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <Boxes className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Inventory &amp; Stock Ledger</h1>
            <Badge tone="outline" className="font-mono text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/40">
              Phase 8 Inventory
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Traceable stock ledger, warehouse audit adjustments, low-stock thresholds, and stock valuation.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            onClick={() => setIsCreating(true)}
            className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white font-semibold shadow-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" /> Record Stock Movement
          </Button>
        </div>
      </div>

      {/* Notifications (Green for Success) */}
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

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Catalog Products</div>
          <div className="text-xl font-bold text-foreground mt-1 font-mono">
            {summaryStats.totalProducts}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Tracked items in warehouse
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Total On-Hand Stock</div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
            {summaryStats.totalStockUnits.toLocaleString('en-IN', { maximumFractionDigits: 2 })} Units
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
            <TrendingUp className="h-3 w-3 text-emerald-500" /> Across all product sizes
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Stock Asset Valuation</div>
          <div className="text-xl font-bold text-foreground mt-1 font-mono">
            ₹{summaryStats.totalStockValuation.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1">
            Cost valuation on-hand
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
          <div className="text-xs text-muted-foreground font-medium">Low Stock Alerts</div>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono">
            {summaryStats.lowStockCount}
          </div>
          <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" /> Products $\le 10$ units threshold
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border gap-6 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('summary')}
          className={`pb-2.5 flex items-center gap-1.5 transition-colors border-b-2 cursor-pointer ${
            activeTab === 'summary'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Package className="h-3.5 w-3.5" /> Current Stock & Valuation
        </button>
        <button
          onClick={() => setActiveTab('movements')}
          className={`pb-2.5 flex items-center gap-1.5 transition-colors border-b-2 cursor-pointer ${
            activeTab === 'movements'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <History className="h-3.5 w-3.5" /> Movement Ledger ({movements.length})
        </button>
      </div>

      {/* Tab 1: Current Stock & Valuation */}
      {activeTab === 'summary' && (
        <div className="space-y-4">
        <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                <tr>
                  <th className="p-3 w-10">
                    <Checkbox
                      checked={
                        paginatedStockItems.length > 0 && paginatedStockItems.every((s) => selectedStockIds.has(s.product_id))
                          ? true
                          : paginatedStockItems.some((s) => selectedStockIds.has(s.product_id))
                          ? 'indeterminate'
                          : false
                      }
                      onCheckedChange={toggleSelectAllStock}
                      aria-label="Select all stock items"
                    />
                  </th>
                  <th className="p-3 text-left">Product Name</th>
                  <th className="p-3 text-left">SKU</th>
                  <th className="p-3 text-right">Unit Price (₹)</th>
                  <th className="p-3 text-right">Current Stock</th>
                  <th className="p-3 text-right">Valuation (₹)</th>
                  <th className="p-3 text-left">Stock Status</th>
                  <th className="p-3 text-left">Last Movement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {stockItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      No stock data recorded.
                    </td>
                  </tr>
                ) : (
                  paginatedStockItems.map((item) => {
                    const isSelected = selectedStockIds.has(item.product_id);
                    return (
                    <tr
                      key={item.product_id}
                      onClick={() => {
                        setSearch(item.product_name);
                        setActiveTab('movements');
                      }}
                      className={cn(
                        "hover:bg-muted/30 transition-colors cursor-pointer",
                        isSelected && "bg-primary/5 dark:bg-primary/10"
                      )}
                    >
                      <td className="p-3 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectStock(item.product_id)}
                          aria-label={`Select ${item.product_name}`}
                        />
                      </td>
                      <td className="p-3 font-medium text-foreground">{item.product_name}</td>
                      <td className="p-3 font-mono text-muted-foreground">{item.sku || '—'}</td>
                      <td className="p-3 text-right font-mono">₹{parseFloat(item.unit_price as any).toFixed(2)}</td>
                      <td className="p-3 text-right font-mono font-bold text-foreground">
                        {item.current_stock.toFixed(2)} {item.unit_of_measure || 'Units'}
                      </td>
                      <td className="p-3 text-right font-mono font-semibold text-foreground">
                        ₹{item.valuation.toFixed(2)}
                      </td>
                      <td className="p-3">
                        {item.is_low_stock ? (
                          <Badge className="bg-rose-600 text-white font-mono text-[11px] gap-1">
                            <AlertTriangle className="h-2.5 w-2.5" /> LOW STOCK
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-600 text-white font-mono text-[11px]">OPTIMAL</Badge>
                        )}
                      </td>
                      <td className="p-3 text-muted-foreground text-[11px]">
                        {formatAppDate(item.last_movement_at)}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        <ListPaginationBar
          page={stockPage}
          pageCount={stockPageCount}
          total={stockTotal}
          pageSize={stockPageSize}
          onPageChange={setStockPage}
          onPageSizeChange={setStockPageSize}
          entityLabel="products"
        />
        </div>
      )}

      {/* Tab 2: Movements Ledger */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search movement #, product..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadInventoryData()}
                  className="pl-8 text-xs h-8"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="text-xs h-8 rounded-md border border-input bg-background px-2.5 font-medium"
              >
                <option value="ALL">All Types</option>
                <option value="OPENING_STOCK">Opening Stock</option>
                <option value="PURCHASE_RECEIPT">Purchase Receipt</option>
                <option value="SALES_ISSUE">Sales Issue</option>
                <option value="ADJUSTMENT">Adjustment</option>
                <option value="RETURN">Return</option>
              </select>
              <Button
                size="sm"
                variant="ghost"
                onClick={loadInventoryData}
                className="h-8 w-8 p-0"
                title="Refresh"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>

            <ViewModeBar
              viewKey="inventory"
              viewMode={viewMode}
              onViewModeChange={handleViewModeChange}
              columns={MOVEMENT_COLUMNS}
              visibleColumns={visibleColumns}
              columnOrder={columnOrder}
              onVisibleColumnsChange={handleColumnsChange}
              onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
            />
          </div>

          {/* Table View */}
          {viewMode === 'table' && (
            <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-3 w-10">
                        <Checkbox
                          checked={
                            paginatedMovements.length > 0 && paginatedMovements.every((m) => selectedMovementIds.has(m.id))
                              ? true
                              : paginatedMovements.some((m) => selectedMovementIds.has(m.id))
                              ? 'indeterminate'
                              : false
                          }
                          onCheckedChange={toggleSelectAllMovements}
                          aria-label="Select all movements"
                        />
                      </th>
                      {orderedVisibleColumns.map((colKey) => {
                        const headerMap: Record<string, { label: string; className?: string }> = {
                          movement_number: { label: 'Movement #', className: 'p-3 text-left' },
                          product_name: { label: 'Product', className: 'p-3 text-left' },
                          movement_type: { label: 'Type', className: 'p-3 text-left' },
                          quantity: { label: 'Quantity', className: 'p-3 text-right' },
                          unit_cost: { label: 'Cost (₹)', className: 'p-3 text-right' },
                          reference_type: { label: 'Ref Type', className: 'p-3 text-left' },
                          reference_id: { label: 'Ref ID', className: 'p-3 text-left' },
                          created_at: { label: 'Date', className: 'p-3 text-left' },
                          actions: { label: 'Actions', className: 'p-3 text-right' },
                        };
                        const cfg = headerMap[colKey];
                        if (!cfg) return null;
                        return <th key={colKey} className={cfg.className}>{cfg.label}</th>;
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {movements.length === 0 ? (
                      <tr>
                        <td colSpan={orderedVisibleColumns.length + 1} className="p-8 text-center text-muted-foreground">
                          No movements found.
                        </td>
                      </tr>
                    ) : (
                      paginatedMovements.map((m) => {
                        const isSelected = selectedMovementIds.has(m.id);
                        return (
                        <tr
                          key={m.id}
                          onClick={() => setSelectedMovement(m)}
                          className={cn(
                            "hover:bg-muted/30 transition-colors cursor-pointer",
                            isSelected && "bg-primary/5 dark:bg-primary/10"
                          )}
                        >
                          <td className="p-3 w-10" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleSelectMovement(m.id)}
                              aria-label={`Select movement ${m.movement_number}`}
                            />
                          </td>
                          {orderedVisibleColumns.map((colKey) => {
                            switch (colKey) {
                              case 'movement_number':
                                return (
                                  <td key={colKey} className="p-3 font-mono font-medium text-amber-700 dark:text-amber-400">
                                    {m.movement_number}
                                  </td>
                                );
                              case 'product_name':
                                return (
                                  <td key={colKey} className="p-3 font-medium text-foreground">{m.product_name}</td>
                                );
                              case 'movement_type':
                                return (
                                  <td key={colKey} className="p-3">{getMovementBadge(m.movement_type)}</td>
                                );
                              case 'quantity':
                                return (
                                  <td key={colKey} className={`p-3 text-right font-mono font-bold ${parseFloat(m.quantity as any) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                    {parseFloat(m.quantity as any) >= 0 ? `+${m.quantity}` : m.quantity}
                                  </td>
                                );
                              case 'unit_cost':
                                return (
                                  <td key={colKey} className="p-3 text-right font-mono text-muted-foreground">
                                    ₹{parseFloat(m.unit_cost as any).toFixed(2)}
                                  </td>
                                );
                              case 'reference_type':
                                return (
                                  <td key={colKey} className="p-3 text-muted-foreground">{m.reference_type || '—'}</td>
                                );
                              case 'reference_id':
                                return (
                                  <td key={colKey} className="p-3 font-mono text-muted-foreground">{m.reference_id || '—'}</td>
                                );
                              case 'created_at':
                                return (
                                  <td key={colKey} className="p-3 text-muted-foreground">{formatAppDate(m.created_at)}</td>
                                );
                              case 'actions':
                                return (
                                  <td key={colKey} className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                                    <div className="flex items-center justify-end">
                                      <RowActionMenu
                                        onView={() => setSelectedMovement(m)}
                                        viewLabel="View Movement Details"
                                        onDelete={() => handleDeleteMovement(m.id)}
                                        deleteLabel="Delete / Void Movement"
                                        deleteConfirmMessage={`Are you sure you want to delete movement #${m.movement_number}?`}
                                      />
                                    </div>
                                  </td>
                                );
                              default:
                                return null;
                            }
                          })}
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Kanban View (Layro Pro KanbanBoard) */}
          {viewMode === 'kanban' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
                <span className="font-medium text-foreground">
                  Stock movements and ledger audit board • Click card to view details
                </span>
                <span className="font-mono text-[11px] font-semibold">{movements.length} Movements</span>
              </div>
              <KanbanBoard
                columns={inventoryKanbanColumns}
                addTaskLabel="Record Movement"
                label="Inventory Ledger"
                onAddTask={() => setIsCreating(true)}
                onTaskClick={(task) => {
                  const m = movements.find((x) => x.id === task.id);
                  if (m) setSelectedMovement(m);
                }}
              />
            </div>
          )}

          {/* Icon Grid View */}
          {viewMode === 'icon' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {paginatedMovements.map((m) => (
                <div
                  key={m.id}
                  onClick={() => setSelectedMovement(m)}
                  className="bg-card border border-border rounded-xl p-4 shadow-2xs hover:border-amber-500/50 cursor-pointer transition-all space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-9 w-9 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                      <Package className="h-5 w-5" />
                    </div>
                    {getMovementBadge(m.movement_type)}
                  </div>
                  <div>
                    <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                      {m.movement_number}
                    </div>
                    <div className="text-sm font-bold text-foreground truncate mt-0.5">{m.product_name}</div>
                  </div>
                  <div className="pt-2 border-t border-border flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{m.reference_type || 'Internal'}</span>
                    <span className={`font-mono text-sm font-bold ${parseFloat(m.quantity as any) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {parseFloat(m.quantity as any) >= 0 ? `+${m.quantity}` : m.quantity}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {viewMode !== 'kanban' && (
            <ListPaginationBar
              page={movPage}
              pageCount={movPageCount}
              total={movTotal}
              pageSize={movPageSize}
              onPageChange={setMovPage}
              onPageSizeChange={setMovPageSize}
              entityLabel="movements"
            />
          )}
        </div>
      )}

      {/* Movement Detail Drawer */}
      {selectedMovement && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 bg-black/50 backdrop-blur-xs flex justify-end">
          <div className="bg-card w-full max-w-md h-full shadow-2xl border-l border-border flex flex-col p-6 overflow-y-auto animate-in slide-in-from-right duration-200 space-y-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <Boxes className="h-5 w-5 text-amber-600" />
                <h2 className="text-base font-bold text-foreground">{selectedMovement.movement_number}</h2>
              </div>
              <button
                onClick={() => setSelectedMovement(null)}
                className="text-muted-foreground hover:text-foreground text-sm font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <span className="text-muted-foreground">Product:</span>
                <div className="font-semibold text-foreground text-sm mt-0.5">{selectedMovement.product_name}</div>
              </div>
              <div>
                <span className="text-muted-foreground">Movement Type:</span>
                <div className="mt-0.5">{getMovementBadge(selectedMovement.movement_type)}</div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-muted-foreground">Quantity:</span>
                  <div className={`font-mono font-bold text-base mt-0.5 ${parseFloat(selectedMovement.quantity as any) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {parseFloat(selectedMovement.quantity as any) >= 0 ? `+${selectedMovement.quantity}` : selectedMovement.quantity}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Unit Cost:</span>
                  <div className="font-mono font-semibold text-foreground mt-0.5">₹{parseFloat(selectedMovement.unit_cost as any).toFixed(2)}</div>
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Reference:</span>
                <div className="font-mono text-foreground mt-0.5">{selectedMovement.reference_type} — {selectedMovement.reference_id || 'N/A'}</div>
              </div>
              {selectedMovement.notes && (
                <div>
                  <span className="text-muted-foreground">Notes / Auditor Remarks:</span>
                  <div className="text-foreground mt-0.5 p-2 bg-muted/40 rounded-lg">{selectedMovement.notes}</div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border mt-auto flex items-center justify-between gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Movement', message: `Are you sure you want to delete movement #${selectedMovement.movement_number}?`, confirmLabel: 'Delete Movement' })) {
                    handleDeleteMovement(selectedMovement.id);
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 border-rose-200 dark:border-rose-900/40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1 text-rose-500" /> Delete Movement
              </Button>
              <Button
                size="sm"
                onClick={() => setSelectedMovement(null)}
                className="h-8 text-xs cursor-pointer"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar */}
      {activeTab === 'summary' ? (
        <BulkActionBar
          selectedCount={selectedStockIds.size}
          entityLabel="stock items"
          onClearSelection={() => setSelectedStockIds(new Set())}
        >
          <BulkActionButton
            variant="default"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={handleBulkExportStockCSV}
          >
            Export CSV
          </BulkActionButton>
        </BulkActionBar>
      ) : (
        <BulkActionBar
          selectedCount={selectedMovementIds.size}
          entityLabel="movements"
          onClearSelection={() => setSelectedMovementIds(new Set())}
        >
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
            onClick={handleBulkExportMovementsCSV}
            disabled={bulkProcessing}
          >
            Export CSV
          </BulkActionButton>
        </BulkActionBar>
      )}

      <ConfirmDialog
        open={showBulkDeleteConfirm}
        onOpenChange={setShowBulkDeleteConfirm}
        title="Delete Selected Stock Movements?"
        description={`Move ${selectedMovementIds.size} selected stock movement(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteMovements}
      />
    </div>
  );
}
