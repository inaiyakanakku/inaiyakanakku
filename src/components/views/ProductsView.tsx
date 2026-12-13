import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Package,
  Search,
  Plus,
  Tag,
  Calculator,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FolderPlus,
  Trash2,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Sliders,
  DollarSign,
  Layers,
  Scale,
  Wine,
  Boxes,
  X,
  Check,
  Barcode,
  HelpCircle,
  ShoppingBag,
  Eye,
  Edit,
  SlidersHorizontal,
  Image as ImageIcon,
  Printer,
  Download,
  CheckCircle,
  Ban,
  BellPlus,
} from 'lucide-react';
import { openQuickReminder } from '@/lib/quickReminder';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { BulkActionBar, BulkActionButton } from '@/components/ui/bulk-action-bar';
import { ConfirmDialog } from '@/components/ui/dialog';
import { ListPaginationBar, usePagination } from '@/components/common/ListPaginationBar';
import { exportToCSV, cn } from '@/lib/utils';
import { ViewModeBar, ViewMode, ColumnDefinition } from '@/components/ui/view-mode-bar';
import { KanbanBoard, type KanbanColumn, type KanbanTask } from '@/components/ui/kanban-board';
import { Drawer, DrawerContent, DrawerFooter } from '@/components/ui/drawer';
import { notifySuccess, notifyError } from '@/lib/notify';
import { appConfirm } from '@/lib/appDialog';
import { ModuleViewsDropdown } from '@/components/common/ModuleViewsDropdown';
import { SavedView, evaluateRecordAgainstCriteria } from '@/lib/savedViews';
import { InlineError } from '@/components/ui/inline-error';
import { ProductImageUpload } from '@/components/ui/ProductImageUpload';
import { BarcodeDisplay } from '@/components/ui/BarcodeDisplay';
import { RowActionMenu } from '@/components/common/RowActionMenu';
import { useListViewColumns } from '@/lib/listViewLayout';
import { buildSelectUnitOptions, resolveMeasurementTypeFromUnit } from '@/lib/productUnits';
import { QuickEditField } from '@/components/common/QuickEditField';
import { quickEditRecord } from '@/lib/quickEditApi';

export interface ProductCategory {
  id: string;
  name: string;
  measurement_type?: 'WEIGHT' | 'VOLUME' | 'QUANTITY';
  in_counter_billing: boolean;
  display_order: number;
  product_count?: string | number;
}

export interface ProductSalesOption {
  id: string;
  option_code: string;
  option_label: string;
  measurement_value: number;
  price: string | number;
}

export interface Product {
  id: string;
  category_id?: string;
  category_name?: string;
  name: string;
  sku?: string | null;
  hsn_sac?: string | null;
  measurement_type: 'WEIGHT' | 'VOLUME' | 'QUANTITY';
  sale_status: 'AVAILABLE' | 'UNAVAILABLE' | 'ARCHIVED';
  tax_rate: string | number;
  is_tax_inclusive?: boolean;
  selling_mode?: string;
  per_kg_rate?: string | number;
  unit_rate?: string | number;
  unit_label?: string;
  image_url?: string;
  barcode_image_url?: string;
  description?: string;
  sales_options?: ProductSalesOption[];
}

interface ProductsViewProps {
  token: string;
  companyId: string;
  roles?: string[];
  permissions?: string[];
  initialCreate?: boolean;
  createTrigger?: number;
  initialProductId?: string;
  isGstRegistered?: boolean;
}

const PRODUCT_COLUMNS: ColumnDefinition[] = [
  { key: 'image', label: 'Photo', defaultVisible: true },
  { key: 'sku', label: 'SKU / Barcode', required: true, defaultVisible: true },
  { key: 'name', label: 'Product Name', required: true, defaultVisible: true },
  { key: 'category_name', label: 'Category', defaultVisible: true },
  { key: 'measurement_type', label: 'Measure Type', defaultVisible: true },
  { key: 'price', label: 'Selling Price (₹)', defaultVisible: true },
  { key: 'barcode', label: 'Barcode', defaultVisible: false },
  { key: 'tax_rate', label: 'GST Tax %', defaultVisible: true },
  { key: 'hsn_sac', label: 'HSN/SAC', defaultVisible: false },
  { key: 'sale_status', label: 'Status', defaultVisible: true },
  { key: 'actions', label: 'Actions', required: true, defaultVisible: true },
];

/**
 * Filters catalog products by search text (safely handling nullable SKU/HSN/name/category fields),
 * category pill selection, and optional saved view criteria.
 */
export function filterProductsList(
  products: Product[],
  search: string,
  selectedCategory: string = 'ALL',
  activeSavedView?: { criteria?: any } | null
): Product[] {
  const q = String(search || '').trim().toLowerCase();
  return (products || []).filter((p) => {
    if (activeSavedView && !evaluateRecordAgainstCriteria(p, activeSavedView.criteria, 'PRODUCTS')) {
      return false;
    }
    const matchesSearch =
      q === '' ||
      String(p?.name ?? '').toLowerCase().includes(q) ||
      String(p?.sku ?? '').toLowerCase().includes(q) ||
      String(p?.hsn_sac ?? '').toLowerCase().includes(q) ||
      String(p?.category_name ?? '').toLowerCase().includes(q);
    const matchesCat = selectedCategory === 'ALL' || p?.category_id === selectedCategory;
    return matchesSearch && matchesCat;
  });
}

export function ProductsView({
  token,
  companyId,
  roles = [],
  permissions = [],
  initialCreate = false,
  createTrigger,
  initialProductId,
  isGstRegistered,
}: ProductsViewProps) {
  const [isRegisteredGst, setIsRegisteredGst] = useState<boolean>(isGstRegistered ?? true);

  useEffect(() => {
    if (isGstRegistered !== undefined) {
      setIsRegisteredGst(isGstRegistered);
      return;
    }
    const checkGstProfile = async () => {
      try {
        const res = await fetch(`/api/v1/companies/${companyId}/gst-profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json();
          setIsRegisteredGst(json.data?.registration_type !== 'UNREGISTERED');
        }
      } catch (err) {
        console.warn('[ProductsView] GST profile check failed:', err);
      }
    };
    checkGstProfile();
  }, [companyId, token, isGstRegistered]);

  const activeProductColumns = useMemo(() => {
    if (!isRegisteredGst) {
      return PRODUCT_COLUMNS.filter((c) => c.key !== 'tax_rate' && c.key !== 'hsn_sac');
    }
    return PRODUCT_COLUMNS;
  }, [isRegisteredGst]);

  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);
  const [activeTab, setActiveTab] = useState<'catalog' | 'calculator'>('catalog');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Validation focus refs
  const itemNameRef = useRef<HTMLInputElement>(null);
  const itemPriceRef = useRef<HTMLInputElement>(null);

  const clearFieldError = (fieldName: string) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
    setErrorMessage(null);
  };

  // Full-page Create Mode (NO POPUPS)
  const isHashCreate = typeof window !== 'undefined' && (
    window.location.hash === '#/products/new' ||
    window.location.hash === '#/products/create' ||
    window.location.hash.startsWith('#/products/new?') ||
    window.location.hash.startsWith('#/products/edit/')
  );
  const hashEditId = typeof window !== 'undefined' && window.location.hash.startsWith('#/products/edit/')
    ? window.location.hash.replace(/^#\/products\/edit\//, '').split('?')[0].trim()
    : null;
  const [isCreating, setIsCreating] = useState(initialCreate || isHashCreate || !!initialProductId);
  const [editingProductId, setEditingProductId] = useState<string | null>(initialProductId || hashEditId);

  // Sync when initialCreate or createTrigger changes (e.g. from top Navbar Quick Create)
  useEffect(() => {
    if (initialCreate || createTrigger) {
      setIsCreating(true);
      setEditingProductId(null);
    }
  }, [initialCreate, createTrigger]);

  const openCreateProduct = (editId?: string) => {
    setIsCreating(true);
    if (editId) {
      setEditingProductId(editId);
      if (typeof window !== 'undefined') {
        window.history.pushState({ tab: 'products', editId }, '', `#/products/${editId}/edit`);
      }
    } else {
      setEditingProductId(null);
      setPriceInclusive(true);
      if (typeof window !== 'undefined' && !window.location.hash.includes('/products/create') && !window.location.hash.includes('/products/new')) {
        window.history.pushState({ tab: 'products', isCreate: true }, '', '#/products/create');
      }
    }
  };

  const closeCreateProduct = () => {
    setIsCreating(false);
    setEditingProductId(null);
    setDrawerProduct(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'products' }, '', '#/products');
    }
  };

  const openProductDetail = (prod: Product, replaceHistory = false) => {
    setDrawerProduct(prod);
    setIsCreating(false);
    setEditingProductId(null);
    if (typeof window !== 'undefined') {
      const targetId = (prod as any).org_record_id || prod.id;
      const targetHash = `#/products/${targetId}`;
      if (replaceHistory) {
        window.history.replaceState({ tab: 'products', productId: targetId }, '', targetHash);
      } else if (window.location.hash !== targetHash) {
        window.history.pushState({ tab: 'products', productId: targetId }, '', targetHash);
      }
    }
  };

  const closeProductDetail = () => {
    setDrawerProduct(null);
    setEditingProductId(null);
    setIsCreating(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState({ tab: 'products' }, '', '#/products');
    }
  };

  const handleQuickEditProduct = async (productId: string, patch: Record<string, any>) => {
    const updated = await quickEditRecord<Product>(
      `/api/v1/products/${productId}`,
      token,
      companyId,
      patch
    );
    setDrawerProduct((prev) => (prev && prev.id === productId ? { ...prev, ...updated } : prev));
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...updated } : p)));
    notifySuccess('Product updated.');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const rawLocation = (window.location.hash || '').replace(/^[#/!]+/, '').trim() ||
        (window.location.pathname !== '/' && window.location.pathname !== '/index.html' ? window.location.pathname.replace(/^\/+/, '').trim() : '');
      const parts = rawLocation.split('?')[0].split('/').filter(Boolean);
      if (parts.length === 0) return;

      const first = parts[0].toLowerCase();
      if (first !== 'products' && first !== 'product') return;

      if (parts[1] === 'create' || parts[1] === 'new') {
        setIsCreating(true);
        setEditingProductId(null);
        setDrawerProduct(null);
      } else if (parts[1] === 'edit' && parts[2]) {
        setIsCreating(true);
        setEditingProductId(parts[2]);
        setDrawerProduct(null);
      } else if (parts[1]) {
        const id = parts[1];
        if (parts[2] === 'edit') {
          setIsCreating(true);
          setEditingProductId(id);
          setDrawerProduct(null);
        } else {
          setIsCreating(false);
          setEditingProductId(null);
          const found = products.find(
            (p) =>
              String(p.id) === String(id) ||
              String((p as any).org_record_id) === String(id) ||
              String((p as any).public_id) === String(id)
          );
          if (found) {
            setDrawerProduct(found);
          } else {
            fetch(`/api/v1/products/${id}`, { headers: { Authorization: `Bearer ${token}` } })
              .then((r) => r.json())
              .then((d) => { if (d.data) setDrawerProduct(d.data); })
              .catch(() => { });
          }
        }
      } else {
        setIsCreating(false);
        setEditingProductId(null);
        setDrawerProduct(null);
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    syncFromLocation();
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, [products, token]);

  useEffect(() => {
    if (initialProductId && !hashEditId && products.length > 0) {
      const found = products.find((p) => p.id === initialProductId);
      if (found) {
        setIsCreating(false);
        setEditingProductId(null);
        setDrawerProduct(found);
      }
    }
  }, [initialProductId, hashEditId, products]);
  const [savingItem, setSavingItem] = useState(false);

  // Drawer & Kanban State (Layro Pro)
  const [drawerProduct, setDrawerProduct] = useState<Product | null>(null);
  const [kanbanGrouping, setKanbanGrouping] = useState<'category' | 'status'>('category');

  // View Mode: table | kanban | icon
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('view_mode_products') as ViewMode) || 'table';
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
    viewKey: 'products',
    columns: PRODUCT_COLUMNS,
    entityType: 'PRODUCTS',
    token,
  });

  const activeVisibleColumns = useMemo(() => {
    if (!isRegisteredGst) {
      return orderedVisibleColumns.filter((c) => c !== 'tax_rate' && c !== 'hsn_sac');
    }
    return orderedVisibleColumns;
  }, [orderedVisibleColumns, isRegisteredGst]);

  // Form State for Full-Page Add Item (matching Reference Image 5)
  const [itemType, setItemType] = useState<'product' | 'service'>('product');
  const [itemName, setItemName] = useState('');
  const [itemSellingPrice, setItemSellingPrice] = useState('');
  const [priceInclusive, setPriceInclusive] = useState(true);
  const [itemTaxRate, setItemTaxRate] = useState('5');
  const [itemUnit, setItemUnit] = useState('BOX');
  const [itemHsn, setItemHsn] = useState('');
  const [itemPurchasePrice, setItemPurchasePrice] = useState('');
  const [itemBarcode, setItemBarcode] = useState('');
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [itemBarcodeImageUrl, setItemBarcodeImageUrl] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemDescription, setItemDescription] = useState('');

  const isItemFormDirty =
    itemName.trim() !== '' ||
    itemSellingPrice.trim() !== '' ||
    itemHsn.trim() !== '' ||
    itemPurchasePrice.trim() !== '' ||
    itemBarcode.trim() !== '' ||
    itemImageUrl.trim() !== '' ||
    itemDescription.trim() !== '';

  // Counter Pricing Calculator State
  const [calcProductId, setCalcProductId] = useState<string>('');
  const [calcOptionCode, setCalcOptionCode] = useState<string>('');
  const [calcWeightGrams, setCalcWeightGrams] = useState<string>('');
  const [calcCount, setCalcCount] = useState<number>(1);
  const [calcResult, setCalcResult] = useState<any>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [calcPresetLabel, setCalcPresetLabel] = useState<string | null>(null);

  // Category Modal
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'WEIGHT' | 'VOLUME' | 'QUANTITY'>('WEIGHT');
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('view_mode_products', mode);
    } catch { }
  };

  const loadData = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [catsRes, prodsRes] = await Promise.all([
        fetch('/api/v1/products/categories', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/v1/products?limit=1000', { headers: { Authorization: `Bearer ${token}` } }),
      ]);

      const [catsData, prodsData] = await Promise.all([catsRes.json(), prodsRes.json()]);

      if (!catsRes.ok) throw new Error(catsData.error?.message || 'Failed to load categories');
      if (!prodsRes.ok) throw new Error(prodsData.error?.message || 'Failed to load products');

      setCategories(catsData.data || []);
      setProducts(prodsData.data || []);
    } catch (err: any) {
      setErrorMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [companyId]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatSaving(true);
    setCatError(null);
    try {
      const res = await fetch('/api/v1/products/categories', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newCatName.trim(),
          measurementType: newCatType,
          inCounterBilling: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to create category');

      const msg = `Category '${newCatName}' created.`;
      notifySuccess(msg);
      setShowCategoryModal(false);
      setNewCatName('');
      loadData();
    } catch (err: any) {
      setCatError(err.message);
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setCatSaving(false);
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (!(await appConfirm({ title: 'Delete Category', message: `Are you sure you want to delete category '${name}'?`, confirmLabel: 'Delete' }))) return;
    try {
      const res = await fetch(`/api/v1/products/categories/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete category');
      const msg = `Category '${name}' deleted.`;
      notifySuccess(msg);
      loadData();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!itemName.trim() || itemName.trim().length < 2) {
      errs.itemName = 'Product / Item name must be at least 2 characters.';
    }
    const parsedPrice = parseFloat(itemSellingPrice);
    if (!itemSellingPrice.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      errs.itemSellingPrice = 'Selling price is required and must be greater than 0.';
    }
    if (itemTaxRate.trim() !== '') {
      const parsedTax = Number(itemTaxRate);
      if (!Number.isFinite(parsedTax) || parsedTax < 0 || parsedTax > 100) {
        setErrorMessage('GST tax rate must be between 0% and 100%.');
        notifyError('GST tax rate must be between 0% and 100%.');
        return;
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setErrorMessage(null);
      const firstMsg = Object.values(errs)[0];
      notifyError(firstMsg);
      setTimeout(() => {
        if (errs.itemName) {
          itemNameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          itemNameRef.current?.focus();
        } else if (errs.itemSellingPrice) {
          itemPriceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          itemPriceRef.current?.focus();
        }
      }, 50);
      return;
    }

    setSavingItem(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      const sellingPriceNum = parseFloat(itemSellingPrice) || 0;
      const unitType = resolveMeasurementTypeFromUnit(itemUnit);

      const skuGen = itemBarcode.trim() || `SKU-${Date.now().toString().slice(-6)}`;

      const payload = {
        name: itemName.trim(),
        description: itemDescription.trim(),
        categoryId: itemCategoryId || null,
        sku: skuGen,
        hsnSac: isRegisteredGst ? (itemHsn.trim() || null) : null,
        measurementType: unitType,
        saleStatus: 'AVAILABLE',
        taxRate: isRegisteredGst ? (parseFloat(itemTaxRate) || 0) : 0,
        isTaxInclusive: isRegisteredGst ? priceInclusive : false,
        imageUrl: itemImageUrl || null,
        barcodeImageUrl: itemBarcodeImageUrl || null,
        pricingProfile: {
          sellingMode: 'UNIT_RATE',
          unitRate: sellingPriceNum,
          unitLabel: itemUnit,
          isTaxInclusive: isRegisteredGst ? priceInclusive : false,
        },
        salesOptions: [],
      };

      if (editingProductId) {
        const updatePayload = {
          name: itemName.trim(),
          description: itemDescription.trim(),
          categoryId: itemCategoryId || null,
          sku: itemBarcode.trim() || undefined,
          hsnSac: isRegisteredGst ? (itemHsn.trim() || null) : null,
          taxRate: isRegisteredGst ? (parseFloat(itemTaxRate) || 0) : 0,
          isTaxInclusive: isRegisteredGst ? priceInclusive : false,
          sellingPrice: sellingPriceNum,
          unitOfMeasure: itemUnit,
          measurementType: unitType,
          imageUrl: itemImageUrl || null,
          barcodeImageUrl: itemBarcodeImageUrl || null,
        };

        const res = await fetch(`/api/v1/products/${editingProductId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(updatePayload),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error?.message || 'Failed to update product');

        const msg = `Product '${itemName}' updated successfully.`;
        notifySuccess(msg);
        if (data?.data) {
          openProductDetail(data.data, true);
        } else {
          closeCreateProduct();
        }
      } else {
        const res = await fetch('/api/v1/products', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error?.message || 'Failed to create product');

        const msg = `Product '${itemName}' created successfully.`;
        notifySuccess(msg);
        if (data?.data) {
          openProductDetail(data.data, true);
        } else {
          closeCreateProduct();
        }
      }

      setItemName('');
      setItemSellingPrice('');
      setPriceInclusive(true);
      setItemBarcode('');
      setItemImageUrl('');
      setItemBarcodeImageUrl('');
      setItemHsn('');
      setItemPurchasePrice('');
      setItemDescription('');
      loadData();
    } catch (err: any) {
      setErrorMessage(err.message);
      notifyError(err.message);
    } finally {
      setSavingItem(false);
    }
  };

  const handleEditProduct = (p: Product) => {
    setItemName(p.name);
    setItemSellingPrice(String(p.unit_rate || p.per_kg_rate || ''));
    setPriceInclusive(Boolean(p.is_tax_inclusive));
    setItemTaxRate(String(p.tax_rate !== undefined && p.tax_rate !== null ? Number(p.tax_rate) : 5));
    setItemUnit(
      p.unit_label ||
      (p.measurement_type === 'WEIGHT' ? 'KG' : p.measurement_type === 'VOLUME' ? 'LTR' : 'BOX')
    );
    setItemHsn(p.hsn_sac || '');
    setItemBarcode(p.sku || '');
    setItemImageUrl(p.image_url || '');
    setItemBarcodeImageUrl(p.barcode_image_url || '');
    setItemCategoryId(p.category_id || '');
    setItemDescription('');
    openCreateProduct(p.id);
  };

  // Auto-populate form when editingProductId is present from URL / reload
  useEffect(() => {
    if (!editingProductId) return;
    const prod = products.find((p) => p.id === editingProductId);
    if (prod) {
      if (itemName !== prod.name || itemBarcode !== (prod.sku || '')) {
        handleEditProduct(prod);
      }
    } else if (token) {
      fetch(`/api/v1/products/${editingProductId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.data) handleEditProduct(d.data);
        })
        .catch(() => { });
    }
  }, [editingProductId, products, token]);

  const handleToggleProductStatus = async (
    prod: Product,
    targetStatus: 'AVAILABLE' | 'UNAVAILABLE' | 'ARCHIVED'
  ) => {
    try {
      const res = await fetch(`/api/v1/products/${prod.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ saleStatus: targetStatus }),
      });
      if (res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? { ...p, sale_status: targetStatus } : p))
        );
        if (drawerProduct?.id === prod.id) {
          setDrawerProduct({ ...drawerProduct, sale_status: targetStatus });
        }
        notifySuccess(`Status of "${prod.name}" changed to ${targetStatus}`);
      }
    } catch (e: any) {
      notifyError(e.message || 'Failed to update status');
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    try {
      const res = await fetch(`/api/v1/products/${p.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || 'Failed to delete product');
      notifySuccess(data.message || `Product '${p.name}' moved to Recycle Bin.`);
      loadData();
    } catch (err: any) {
      notifyError(err.message || 'Failed to delete product');
    }
  };

  const generateRandomBarcode = () => {
    const code = Math.floor(100000000000 + Math.random() * 900000000000).toString();
    setItemBarcode(code);
  };

  // Filtered products list
  const filteredProducts = useMemo(
    () => filterProductsList(products, search, selectedCategory, activeSavedView),
    [products, search, selectedCategory, activeSavedView]
  );

  const {
    page: prodPage,
    setPage: setProdPage,
    pageSize: prodPageSize,
    setPageSize: setProdPageSize,
    pageCount: prodPageCount,
    total: prodTotal,
    paginatedItems: paginatedProducts,
  } = usePagination(filteredProducts, 'products');

  // Multi-select & Bulk operations
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [bulkProcessing, setBulkProcessing] = useState(false);

  useEffect(() => {
    setSelectedProductIds(new Set());
  }, [selectedCategory, search]);

  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedProducts.map((p) => p.id);
    const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedProductIds.has(id));
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const handleBulkDeleteProducts = async () => {
    if (selectedProductIds.size === 0) return;
    const ids = Array.from(selectedProductIds);
    setBulkProcessing(true);
    try {
      const res = await fetch('/api/v1/products/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Bulk delete failed');
      notifySuccess(`Moved ${json?.data?.deletedCount ?? ids.length} product(s) to Recycle Bin.`);
      setSelectedProductIds(new Set());
      setShowBulkDeleteConfirm(false);
      loadData();
    } catch (err: any) {
      notifyError(err.message || 'Bulk delete failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkStatusChange = async (newStatus: 'AVAILABLE' | 'UNAVAILABLE') => {
    if (selectedProductIds.size === 0) return;
    const ids = Array.from(selectedProductIds);
    setBulkProcessing(true);
    try {
      await Promise.all(
        ids.map((id) =>
          fetch(`/api/v1/products/${id}/status`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ saleStatus: newStatus }),
          })
        )
      );
      notifySuccess(`Updated ${ids.length} products to ${newStatus}.`);
      setSelectedProductIds(new Set());
      loadData();
    } catch (err: any) {
      notifyError(err.message || 'Bulk status update failed');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkExportCSV = () => {
    if (selectedProductIds.size === 0) return;
    const selected = filteredProducts.filter((p) => selectedProductIds.has(p.id));
    const rows = selected.map((p) => ({
      'Item Name': p.name,
      SKU: p.sku,
      Barcode: (p as any).barcode || p.sku || '',
      Category: categories.find((c) => c.id === p.category_id)?.name || 'General',
      'Selling Price': p.unit_rate || p.per_kg_rate || '',
      'Tax Rate': `${p.tax_rate}%`,
      'HSN/SAC': p.hsn_sac || '',
      Status: p.sale_status || 'AVAILABLE',
    }));
    exportToCSV(`products_selected_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    notifySuccess(`Exported ${selected.length} products to CSV.`);
  };

  // Kanban Columns Calculation (Layro Pro)
  const kanbanColumns: KanbanColumn[] = React.useMemo(() => {
    if (kanbanGrouping === 'status') {
      const availableTasks: KanbanTask[] = [];
      const unavailableTasks: KanbanTask[] = [];

      filteredProducts.forEach((p) => {
        const task: KanbanTask = {
          id: p.id,
          title: p.name,
          note: `${p.sku} • ₹${Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}${p.unit_label ? ` / ${p.unit_label}` : ''}`,
          category: p.category_name || 'General',
          priority: p.sale_status === 'AVAILABLE' ? 'normal' : 'high',
          icon: p.measurement_type === 'WEIGHT' ? 'infra' : p.measurement_type === 'VOLUME' ? 'mobile' : 'dashboard',
          due: isRegisteredGst ? `GST ${p.tax_rate}%` : undefined,
          metadata: {
            product: p,
            price: `₹${Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}`,
            badge: p.measurement_type,
          },
        };

        if (p.sale_status === 'AVAILABLE') availableTasks.push(task);
        else unavailableTasks.push(task);
      });

      return [
        {
          id: 'AVAILABLE',
          name: 'Available / Active',
          accent: 'emerald',
          tasks: availableTasks,
        },
        {
          id: 'UNAVAILABLE',
          name: 'Unavailable / Out of Stock',
          accent: 'amber',
          tasks: unavailableTasks,
        },
      ];
    }

    // Default: Group by Category
    const accents: ('blue' | 'violet' | 'emerald' | 'amber' | 'slate')[] = [
      'blue',
      'emerald',
      'violet',
      'amber',
      'slate',
    ];

    const cols: KanbanColumn[] = categories.map((cat, idx) => {
      const catTasks: KanbanTask[] = filteredProducts
        .filter((p) => p.category_id === cat.id)
        .map((p) => ({
          id: p.id,
          title: p.name,
          note: `${p.sku} • ₹${Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}${p.unit_label ? ` / ${p.unit_label}` : ''}`,
          category: p.measurement_type,
          priority: p.sale_status === 'AVAILABLE' ? 'normal' : p.sale_status === 'UNAVAILABLE' ? 'high' : 'low',
          icon: p.measurement_type === 'WEIGHT' ? 'infra' : p.measurement_type === 'VOLUME' ? 'mobile' : 'dashboard',
          due: isRegisteredGst ? `GST ${p.tax_rate}%` : undefined,
          metadata: {
            product: p,
            price: `₹${Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}`,
            badge: p.sale_status,
          },
        }));

      return {
        id: cat.id,
        name: cat.name,
        accent: accents[idx % accents.length],
        tasks: catTasks,
      };
    });

    const uncategorized = filteredProducts.filter(
      (p) => !p.category_id || !categories.some((c) => c.id === p.category_id)
    );
    if (uncategorized.length > 0) {
      cols.push({
        id: 'uncategorized',
        name: 'Uncategorized',
        accent: 'slate',
        tasks: uncategorized.map((p) => ({
          id: p.id,
          title: p.name,
          note: `${p.sku} • ₹${Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}${p.unit_label ? ` / ${p.unit_label}` : ''}`,
          category: p.measurement_type,
          priority: p.sale_status === 'AVAILABLE' ? 'normal' : 'low',
          icon: 'docs',
          due: isRegisteredGst ? `GST ${p.tax_rate}%` : undefined,
          metadata: {
            product: p,
            price: `₹${Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}`,
            badge: p.sale_status,
          },
        })),
      });
    }

    return cols;
  }, [kanbanGrouping, filteredProducts, categories]);

  const handleKanbanChange = async (newCols: KanbanColumn[]) => {
    for (const col of newCols) {
      for (const t of col.tasks) {
        const prod = products.find((p) => p.id === t.id);
        if (!prod) continue;

        if (kanbanGrouping === 'category') {
          const targetCatId = col.id === 'uncategorized' ? null : col.id;
          if (prod.category_id !== targetCatId) {
            setProducts((prev) =>
              prev.map((p) =>
                p.id === t.id
                  ? { ...p, category_id: targetCatId || undefined, category_name: col.name }
                  : p
              )
            );

            try {
              const res = await fetch(`/api/v1/products/${t.id}`, {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ categoryId: targetCatId }),
              });
              if (res.ok) {
                notifySuccess(`Moved "${t.title}" to ${col.name}`);
              }
            } catch (e) {
              loadData();
            }
            return;
          }
        } else if (kanbanGrouping === 'status') {
          const targetStatus = col.id as 'AVAILABLE' | 'UNAVAILABLE' | 'ARCHIVED';
          if (prod.sale_status !== targetStatus) {
            setProducts((prev) =>
              prev.map((p) => (p.id === t.id ? { ...p, sale_status: targetStatus } : p))
            );

            try {
              const res = await fetch(`/api/v1/products/${t.id}/status`, {
                method: 'PATCH',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ saleStatus: targetStatus }),
              });
              if (res.ok) {
                notifySuccess(`Updated "${t.title}" status to ${col.name}`);
              }
            } catch (e) {
              loadData();
            }
            return;
          }
        }
      }
    }
  };

  // -------------------------------------------------------------
  // FULL PAGE PRODUCT DETAIL SCREEN (INSTEAD OF RIGHT PANEL)
  // -------------------------------------------------------------
  if (drawerProduct && !isCreating) {
    return (
      <div className="-m-4 md:-m-6 h-[calc(100dvh-3.5rem)] flex flex-col overflow-hidden bg-background animate-in fade-in duration-150">
        <header className="shrink-0 z-30 bg-card border-b border-border px-4 md:px-6 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={closeProductDetail}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent dark:hover:bg-muted cursor-pointer transition-colors flex items-center gap-1.5 text-xs font-semibold shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Back to Products</span>
              </button>
              <div className="h-4 w-px bg-border shrink-0" />
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-base font-bold text-foreground truncate">{drawerProduct.name}</h1>
                <Badge
                  tone={
                    drawerProduct.sale_status === 'AVAILABLE'
                      ? 'success'
                      : drawerProduct.sale_status === 'UNAVAILABLE'
                        ? 'warning'
                        : 'neutral'
                  }
                  size="sm"
                  dot
                >
                  {String(drawerProduct.sale_status || 'AVAILABLE').toLowerCase()}
                </Badge>
                {drawerProduct.sku && (
                  <Badge tone="outline" className="font-mono text-[10px] hidden sm:inline-flex">
                    {drawerProduct.sku}
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (await appConfirm({ title: 'Delete Product', message: `Delete '${drawerProduct.name}' and move to Recycle Bin?`, confirmLabel: 'Move to Recycle Bin' })) {
                    handleDeleteProduct(drawerProduct);
                    closeProductDetail();
                  }
                }}
                className="h-8 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 border-rose-200 dark:border-rose-900/40 gap-1.5 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  const toEdit = drawerProduct;
                  closeProductDetail();
                  handleEditProduct(toEdit);
                }}
                className="btn-save h-8 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit Product</span>
              </Button>
            </div>
          </div>
        </header>

        {/* Scrollable Content Body (clips cleanly beneath fixed header) */}
        <div className="flex-1 min-h-0 overflow-y-auto pb-20 [scrollbar-gutter:stable]">
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Top Hero Banner */}
          <div className="p-6 rounded-2xl bg-card border border-border shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              {drawerProduct.image_url ? (
                <img
                  src={drawerProduct.image_url}
                  alt={drawerProduct.name}
                  className="w-20 h-20 rounded-2xl object-cover border border-border shadow-xs shrink-0 bg-card"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-2xl shrink-0 border border-primary/20">
                  <Package className="h-9 w-9 text-primary/70" />
                </div>
              )}
              <div className="min-w-0">
                <QuickEditField
                  label="Product Name"
                  value={drawerProduct.name}
                  displayClassName="text-xl font-bold text-foreground truncate"
                  validate={(v) => (v.trim().length < 2 ? 'Product name must be at least 2 characters' : null)}
                  onSave={(nextName) => handleQuickEditProduct(drawerProduct.id, { name: nextName.trim() })}
                />
                <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1 flex-wrap">
                  <span className="inline-flex items-center gap-1 font-mono text-primary font-semibold">
                    <span>SKU:</span>
                    <QuickEditField
                      label="SKU"
                      value={drawerProduct.sku || ''}
                      displayClassName="font-mono text-primary font-semibold"
                      onSave={(nextSku) => handleQuickEditProduct(drawerProduct.id, { sku: nextSku.trim() })}
                    />
                  </span>
                  <span>•</span>
                  <span>Category: {drawerProduct.category_name || 'General'}</span>
                  <span>•</span>
                  <span className="capitalize">Type: {drawerProduct.measurement_type}</span>
                </div>
                <div className="mt-2">
                  <QuickEditField
                    label="Description"
                    type="textarea"
                    value={drawerProduct.description || ''}
                    emptyText="Click to add product description"
                    displayClassName="text-xs text-muted-foreground"
                    onSave={(nextDesc) => handleQuickEditProduct(drawerProduct.id, { description: nextDesc })}
                    className="w-full"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border bg-muted/20 text-right min-w-[150px]">
              <div className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">Unit Selling Price</div>
              <div className="font-mono text-2xl font-bold text-foreground mt-0.5">
                ₹{Number(drawerProduct.unit_rate || drawerProduct.per_kg_rate || 0).toFixed(2)}
              </div>
              <div className="text-[11px] text-muted-foreground">
                per {drawerProduct.unit_label || 'Unit'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column: Pricing, Tax, Status */}
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Tag className="h-4 w-4 text-primary" /> Pricing &amp; Tax Specifications
                </h3>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Base Rate</span>
                    <QuickEditField
                      label="Base Rate"
                      type="number"
                      min={0}
                      step="0.01"
                      value={Number(drawerProduct.unit_rate || drawerProduct.per_kg_rate || 0)}
                      displayValue={
                        <span className="font-mono font-bold text-foreground">
                          ₹{Number(drawerProduct.unit_rate || drawerProduct.per_kg_rate || 0).toFixed(2)}
                          {isRegisteredGst && drawerProduct.is_tax_inclusive && (
                            <span className="ml-1.5 text-[10px] font-sans font-semibold text-blue-600">with Tax</span>
                          )}
                        </span>
                      }
                      validate={(v) => (v.trim() === '' || Number.isNaN(Number(v)) || Number(v) < 0 ? 'Enter a valid price' : null)}
                      onSave={(nextRate) => handleQuickEditProduct(drawerProduct.id, { sellingPrice: Number(nextRate) })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">GST Rate</span>
                    <QuickEditField
                      label="GST Rate (%)"
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={Number(drawerProduct.tax_rate || 0)}
                      displayValue={`${Number(drawerProduct.tax_rate || 0)}% GST`}
                      displayClassName="font-mono font-semibold text-foreground"
                      validate={(v) => {
                        const n = Number(v);
                        return Number.isNaN(n) || n < 0 || n > 100 ? 'Enter 0 to 100' : null;
                      }}
                      onSave={(nextTax) => handleQuickEditProduct(drawerProduct.id, { taxRate: nextTax === '' ? 0 : Number(nextTax) })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">HSN / SAC Code</span>
                    <QuickEditField
                      label="HSN / SAC Code"
                      value={drawerProduct.hsn_sac || ''}
                      displayClassName="font-mono font-semibold text-foreground"
                      onSave={(nextHsn) => handleQuickEditProduct(drawerProduct.id, { hsnSac: nextHsn.trim() })}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Unit Measurement</span>
                    <QuickEditField
                      label="Unit Measurement"
                      type="select"
                      value={drawerProduct.unit_label || 'UNIT'}
                      options={buildSelectUnitOptions(drawerProduct.unit_label || 'UNIT')}
                      displayClassName="font-semibold text-foreground"
                      onSave={(nextUnit) =>
                        handleQuickEditProduct(drawerProduct.id, {
                          unitOfMeasure: nextUnit,
                          measurementType: resolveMeasurementTypeFromUnit(nextUnit),
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Status Controls */}
              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Availability &amp; Sale Status
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="sm"
                    variant={drawerProduct.sale_status === 'AVAILABLE' ? 'primary' : 'outline'}
                    onClick={() => handleToggleProductStatus(drawerProduct, 'AVAILABLE')}
                    className="text-xs h-8 cursor-pointer"
                  >
                    Available
                  </Button>
                  <Button
                    size="sm"
                    variant={drawerProduct.sale_status === 'UNAVAILABLE' ? 'primary' : 'outline'}
                    onClick={() => handleToggleProductStatus(drawerProduct, 'UNAVAILABLE')}
                    className="text-xs h-8 cursor-pointer"
                  >
                    Unavailable
                  </Button>
                </div>
              </div>
            </div>

            {/* Right Column: Barcode & Identification */}
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Barcode className="h-4 w-4 text-indigo-600" /> Commercial Barcode &amp; SKU
                </h3>
                {drawerProduct.sku ? (
                  <div className="p-4 rounded-xl border border-border bg-muted/20 flex flex-col items-center justify-center space-y-3">
                    <BarcodeDisplay
                      value={drawerProduct.sku}
                      productName={drawerProduct.name}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground p-3 border border-border rounded-xl bg-muted/20">
                    No SKU assigned to generate a barcode.
                  </p>
                )}
              </div>

              <div className="p-5 rounded-2xl bg-card border border-border shadow-2xs space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Product Classification
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium shrink-0">Category</span>
                    <QuickEditField
                      label="Category"
                      type="select"
                      value={drawerProduct.category_id || ''}
                      displayValue={drawerProduct.category_name || 'General'}
                      options={[
                        { value: '', label: 'General' },
                        ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
                      ]}
                      displayClassName="font-semibold text-foreground"
                      onSave={(nextCatId) => handleQuickEditProduct(drawerProduct.id, { categoryId: nextCatId || null })}
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-muted-foreground font-medium">Inventory Method</span>
                    <span className="font-mono text-foreground capitalize">{drawerProduct.measurement_type}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // FULL PAGE ITEM CREATOR (MATCHING REFERENCE IMAGE 5)
  // -------------------------------------------------------------
  if (isCreating) {
    return (
      <div className="-m-4 md:-m-6 h-[calc(100dvh-3.5rem)] flex flex-col overflow-hidden bg-background">
        {/* Fixed Top Header Bar */}
        <header className="shrink-0 z-30 bg-card border-b border-border px-4 md:px-6 py-3 shadow-2xs">
          <div className="max-w-5xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={closeCreateProduct}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Products</span>
              </button>
              <div className="h-4 w-px bg-border" />
              <div>
                <h1 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Package className="h-4 w-4 text-blue-600" />
                  Add Item
                </h1>
                <p className="text-[11px] text-muted-foreground">
                  Configure product SKU, GST rate, unit pricing, and inventory
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleCreateProduct}
                disabled={savingItem || !isItemFormDirty}
                className="btn-save h-8 px-4 font-semibold text-xs shadow-xs gap-1.5 cursor-pointer"
              >
                {savingItem ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Adding Item...
                  </>
                ) : (
                  <>
                    Add Item <Check className="h-3.5 w-3.5" />
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={closeCreateProduct}
                disabled={savingItem}
                className="h-8 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </div>
        </header>

        {/* Scrollable Full Page Body */}
        <div className="flex-1 min-h-0 overflow-y-auto pb-20 [scrollbar-gutter:stable]">
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
          {errorMessage && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-600 text-xs px-4 py-3 rounded-xl animate-in fade-in">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleCreateProduct} className="space-y-6">
            {/* Card 1: Basic Details (Image 5) */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  {/* Product / Service toggle pill */}
                  <div className="inline-flex rounded-lg bg-muted p-0.5">
                    <button
                      type="button"
                      onClick={() => setItemType('product')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${itemType === 'product'
                        ? 'pill-active-theme shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                      Product
                    </button>
                    <button
                      type="button"
                      onClick={() => setItemType('service')}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${itemType === 'service'
                        ? 'pill-active-theme shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                      Service
                    </button>
                  </div>
                </div>
                <span className="text-[11px] text-rose-500 font-medium">* Required fields</span>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Product Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    ref={itemNameRef}
                    required
                    placeholder="Enter Item Name (e.g. Thinai Adhirasam 250g)"
                    value={itemName}
                    onChange={(e) => {
                      setItemName(e.target.value);
                      clearFieldError('itemName');
                    }}
                    className={`h-9 text-xs ${fieldErrors.itemName ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                  />
                  <InlineError message={fieldErrors.itemName} />
                </div>

                <div className={`grid grid-cols-1 ${isRegisteredGst ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-foreground">Selling Price (₹)</label>
                      {isRegisteredGst && (
                        <button
                          type="button"
                          onClick={() => setPriceInclusive(!priceInclusive)}
                          className="text-[10px] text-blue-600 hover:underline"
                        >
                          {priceInclusive ? 'with Tax' : 'without Tax'}
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-mono text-muted-foreground">₹</span>
                      <Input
                        ref={itemPriceRef}
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="165.00"
                        value={itemSellingPrice}
                        onChange={(e) => {
                          setItemSellingPrice(e.target.value);
                          clearFieldError('itemSellingPrice');
                        }}
                        className={`pl-7 h-9 text-xs font-mono ${fieldErrors.itemSellingPrice ? 'border-destructive ring-1 ring-destructive/40' : ''}`}
                      />
                    </div>
                    <InlineError message={fieldErrors.itemSellingPrice} />
                  </div>

                  {isRegisteredGst && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-foreground">
                        * Tax % (GST)
                      </label>
                      <select
                        value={itemTaxRate}
                        onChange={(e) => setItemTaxRate(e.target.value)}
                        className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                      >
                        <option value="0">0% (Nil / Zero Rated)</option>
                        <option value="5">5% (CGST 2.5% + SGST 2.5%)</option>
                        <option value="12">12% Standard</option>
                        <option value="18">18% Products &amp; Services</option>
                        <option value="28">28% Luxury</option>
                      </select>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Primary Unit</label>
                    <select
                      value={itemUnit}
                      onChange={(e) => setItemUnit(e.target.value)}
                      className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                    >
                      {buildSelectUnitOptions(itemUnit).map((u) => (
                        <option key={u.value} value={u.value}>
                          {u.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Additional Information (HSN, Barcode, Purchase, Category) */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Barcode className="h-4 w-4 text-emerald-600" />
                  <h3 className="font-bold text-sm text-foreground">Inventory &amp; Codes (Optional)</h3>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {isRegisteredGst && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">HSN/SAC Code</label>
                    <Input
                      placeholder="e.g. 1905, 2106"
                      value={itemHsn}
                      onChange={(e) => setItemHsn(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                    <span className="text-[10px] text-blue-600 hover:underline cursor-pointer">
                      Click here to check GST approved HSN/SAC codes
                    </span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Purchase Price (₹)</label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs font-mono text-muted-foreground">₹</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="120.00"
                      value={itemPurchasePrice}
                      onChange={(e) => setItemPurchasePrice(e.target.value)}
                      className="pl-7 h-9 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Barcode className="h-3.5 w-3.5 text-primary" /> Barcode / SKU
                    </label>
                    <span className="text-[11px] text-muted-foreground">Code 128 / Retail scan standard</span>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="e.g. SKU-890123 or 2273548838467"
                      value={itemBarcode}
                      onChange={(e) => setItemBarcode(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={generateRandomBarcode}
                      className="h-9 text-xs shrink-0 font-semibold gap-1"
                    >
                      <Sparkles className="h-3 w-3 text-amber-500" /> Auto Generate Barcode
                    </Button>
                  </div>

                  {/* Live Barcode Image Display */}
                  {itemBarcode.trim() && (
                    <div className="pt-2">
                      <BarcodeDisplay
                        value={itemBarcode.trim()}
                        productName={itemName}
                        height={50}
                        showActions={true}
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold text-foreground">Category</label>
                  <select
                    value={itemCategoryId}
                    onChange={(e) => setItemCategoryId(e.target.value)}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground cursor-pointer"
                  >
                    <option value="">Select Category (None)</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-semibold text-foreground">Item Description</label>
                <textarea
                  rows={2}
                  placeholder="Ingredients, packaging size, batch specifications..."
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-input bg-background text-xs text-foreground focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Card 3: Product Image & Media */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-sm text-foreground">Product Image &amp; Media</h3>
                </div>
                <span className="text-[11px] text-muted-foreground">Upload product packaging, photo, or brand graphics</span>
              </div>

              <ProductImageUpload
                value={itemImageUrl}
                onChange={setItemImageUrl}
              />
            </div>

            {/* Bottom Save Bar */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={savingItem || !isItemFormDirty}
                className="btn-save text-xs font-semibold px-5 cursor-pointer"
              >
                {savingItem ? 'Adding Item...' : 'Save & Add Item →'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={closeCreateProduct}
                disabled={savingItem}
                className="text-xs font-semibold cursor-pointer"
              >
                Cancel
              </Button>
            </div>
          </form>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // PRODUCTS CATALOG & CALCULATOR LIST VIEW
  // -------------------------------------------------------------
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <Package className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Products &amp; Pricing Catalog</h1>

            <ModuleViewsDropdown
              entityType="PRODUCTS"
              token={token}
              roles={roles}
              permissions={permissions}
              records={products}
              activeViewId={activeSavedView?.id || null}
              onViewChange={setActiveSavedView}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Item master catalog, SKU barcode tracking, GST rates, and dynamic counter pricing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => openCreateProduct()}
            className="btn-save gap-1.5 text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Item</span>
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-xs px-4 py-3 rounded-xl animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs px-4 py-3 rounded-xl animate-in fade-in">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
          <button onClick={() => setErrorMessage(null)} className="ml-auto text-xs hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Category Pills & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/80 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${selectedCategory === 'ALL'
              ? 'pill-active-theme shadow-xs'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
          >
            All Products ({products.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${selectedCategory === cat.id
                ? 'pill-active-theme shadow-xs'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
            >
              {cat.name} ({cat.product_count || 0})
            </button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowCategoryModal(true)}
            className="h-8 text-xs gap-1"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Category</span>
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product or SKU..."
              className="pl-8 h-8 text-xs w-48 sm:w-60"
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={loadData}
            className="h-8 w-8 p-0"
            title="Refresh list"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-muted-foreground ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* View Mode Bar: Table (customizable columns) | Kanban | Icon */}
      <ViewModeBar
        viewKey="products"
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        columns={activeProductColumns}
        visibleColumns={activeVisibleColumns}
        columnOrder={columnOrder}
        onVisibleColumnsChange={setVisibleColumns}
        onColumnOrderChange={(cols) => setColumnOrder(cols.map((c) => c.key))}
        entityType="PRODUCTS"
        token={token}
        totalCount={filteredProducts.length}
      />

      {/* 1. TABLE VIEW */}
      {viewMode === 'table' && (
        <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3 px-4 w-10">
                    <Checkbox
                      checked={
                        paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedProductIds.has(p.id))
                          ? true
                          : paginatedProducts.some((p) => selectedProductIds.has(p.id))
                            ? 'indeterminate'
                            : false
                      }
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all products"
                    />
                  </th>
                  {activeVisibleColumns.map((colKey) => {
                    const colDef = PRODUCT_COLUMNS.find((c) => c.key === colKey);
                    if (!colDef) return null;
                    const isRightAlign = colKey === 'price' || colKey === 'tax_rate' || colKey === 'actions';
                    const isCenterAlign = colKey === 'sale_status';
                    return (
                      <th
                        key={colKey}
                        className={`py-3 px-4 ${isRightAlign ? 'text-right' : isCenterAlign ? 'text-center' : ''
                          }`}
                      >
                        {colDef.label}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginatedProducts.map((p) => {
                  const isSelected = selectedProductIds.has(p.id);
                  const displayPrice = p.unit_rate
                    ? `₹${Number(p.unit_rate).toFixed(2)} / ${p.unit_label || 'unit'}`
                    : p.per_kg_rate
                      ? `₹${Number(p.per_kg_rate).toFixed(2)} / kg`
                      : '—';

                  return (
                    <tr
                      key={p.id}
                      onClick={() => openProductDetail(p)}
                      className={cn(
                        "hover:bg-muted/30 transition-colors cursor-pointer group",
                        isSelected && "bg-primary/5 dark:bg-primary/10"
                      )}
                    >
                      <td className="py-2.5 px-4 w-10" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectProduct(p.id)}
                          aria-label={`Select ${p.name}`}
                        />
                      </td>
                      {activeVisibleColumns.map((colKey) => {
                        switch (colKey) {
                          case 'image':
                            return (
                              <td key={colKey} className="py-2.5 px-3">
                                {p.image_url ? (
                                  <img
                                    src={p.image_url}
                                    alt={p.name}
                                    className="w-10 h-10 rounded-lg object-contain border border-border bg-card p-0.5 shadow-2xs"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-lg bg-muted/40 border border-border flex items-center justify-center text-muted-foreground/60">
                                    <Package className="h-4 w-4" />
                                  </div>
                                )}
                              </td>
                            );
                          case 'barcode':
                            return (
                              <td key={colKey} className="py-2 px-3">
                                {p.sku ? (
                                  <div className="max-w-[130px]" onClick={(e) => e.stopPropagation()}>
                                    <BarcodeDisplay
                                      value={p.sku}
                                      productName={p.name}
                                      height={22}
                                      barWidth={1}
                                      includeText={true}
                                      showActions={false}
                                      className="p-1 shadow-none border-border/60"
                                    />
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground text-xs">—</span>
                                )}
                              </td>
                            );
                          case 'sku':
                            return (
                              <td key={colKey} className="py-3 px-4 font-mono font-bold text-blue-600 dark:text-blue-400">
                                {p.sku}
                              </td>
                            );
                          case 'name':
                            return (
                              <td key={colKey} className="py-3 px-4 font-semibold text-foreground group-hover:text-blue-600 transition-colors">
                                <div className="flex items-center gap-2">
                                  {p.image_url && !activeVisibleColumns.includes('image') && (
                                    <img
                                      src={p.image_url}
                                      alt=""
                                      className="w-7 h-7 rounded-md object-contain border border-border shrink-0 bg-card p-0.5"
                                    />
                                  )}
                                  <span>{p.name}</span>
                                </div>
                              </td>
                            );
                          case 'category_name':
                            return (
                              <td key={colKey} className="py-3 px-4 text-muted-foreground">
                                {p.category_name || 'General'}
                              </td>
                            );
                          case 'measurement_type':
                            return (
                              <td key={colKey} className="py-3 px-4">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-muted text-foreground">
                                  {p.measurement_type}
                                </span>
                              </td>
                            );
                          case 'price':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right font-mono font-bold text-foreground">
                                {displayPrice}
                                {isRegisteredGst && p.is_tax_inclusive && Number(p.tax_rate) > 0 && (
                                  <span className="ml-1 text-[10px] font-sans font-medium text-blue-600">(with Tax)</span>
                                )}
                              </td>
                            );
                          case 'tax_rate':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right font-mono text-muted-foreground">
                                {Number(p.tax_rate)}%
                              </td>
                            );
                          case 'hsn_sac':
                            return (
                              <td key={colKey} className="py-3 px-4 font-mono text-muted-foreground">
                                {p.hsn_sac || '—'}
                              </td>
                            );
                          case 'sale_status':
                            return (
                              <td key={colKey} className="py-3 px-4 text-center">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${p.sale_status === 'AVAILABLE'
                                    ? 'bg-emerald-500/10 text-emerald-600'
                                    : p.sale_status === 'UNAVAILABLE'
                                      ? 'bg-amber-500/10 text-amber-600'
                                      : 'bg-muted text-muted-foreground'
                                    }`}
                                >
                                  {p.sale_status}
                                </span>
                              </td>
                            );
                          case 'actions':
                            return (
                              <td key={colKey} className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end">
                                  <RowActionMenu
                                    onView={() => openProductDetail(p)}
                                    viewLabel="Inspect Details"
                                    onEdit={() => handleEditProduct(p)}
                                    editLabel="Edit Product"
                                    onDelete={() => handleDeleteProduct(p)}
                                    deleteLabel="Delete Product"
                                    deleteConfirmMessage={`Are you sure you want to delete product '${p.name}'?`}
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
                })}
                {filteredProducts.length === 0 && !loading && (
                  <tr>
                    <td colSpan={activeVisibleColumns.length + 1} className="py-12 text-center text-muted-foreground">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Package className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                        <p className="text-xs font-semibold text-foreground">No products found</p>
                        <p className="text-[11px] text-muted-foreground">
                          Add your first catalog item or adjust filters.
                        </p>
                        <Button
                          size="sm"
                          onClick={() => openCreateProduct()}
                          className="btn-save h-7 text-xs mt-2"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" /> Add Item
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

      {/* 2. KANBAN VIEW (LAYRO PRO KANBAN BOARD) */}
      {viewMode === 'kanban' && (
        <div className="space-y-4">
          {/* Kanban Controls Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted/40 p-3 rounded-xl border border-border">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">Group by:</span>
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                <button
                  type="button"
                  onClick={() => setKanbanGrouping('category')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${kanbanGrouping === 'category'
                    ? 'pill-active-theme shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                  Category ({categories.length})
                </button>
                <button
                  type="button"
                  onClick={() => setKanbanGrouping('status')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${kanbanGrouping === 'status'
                    ? 'pill-active-theme shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                    }`}
                >
                  Sale Status (3)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>
                Drag cards to reassign {kanbanGrouping === 'category' ? 'category' : 'status'}.
              </span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline font-medium text-foreground">Click card to inspect</span>
            </div>
          </div>

          {/* Layro Pro Kanban Board */}
          <KanbanBoard
            columns={kanbanColumns}
            onChange={handleKanbanChange}
            addTaskLabel="Add product"
            onAddTask={(columnId) => {
              if (kanbanGrouping === 'category') {
                if (columnId !== 'uncategorized') {
                  setItemCategoryId(columnId);
                }
              }
              openCreateProduct();
            }}
            onTaskClick={(task) => {
              const prod = products.find((p) => p.id === task.id);
              if (prod) {
                openProductDetail(prod);
              }
            }}
          />
        </div>
      )}

      {/* 3. ICON / CARD GRID VIEW */}
      {viewMode === 'icon' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {paginatedProducts.map((p) => (
            <div
              key={p.id}
              onClick={() => openProductDetail(p)}
              className="p-4 bg-card rounded-xl border border-border shadow-2xs hover:shadow-md hover:border-amber-500/40 transition-all space-y-3 cursor-pointer group"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.name}
                      className="h-10 w-10 rounded-xl object-contain bg-card border border-border p-1 shadow-2xs shrink-0"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold group-hover:bg-amber-600 group-hover:text-white transition-colors shrink-0">
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <h4 className="font-bold text-sm text-foreground truncate max-w-[170px] group-hover:text-amber-600 transition-colors">
                      {p.name}
                    </h4>
                    <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 font-bold">
                      {p.sku}
                    </span>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${p.sale_status === 'AVAILABLE'
                    ? 'bg-emerald-500/10 text-emerald-600'
                    : p.sale_status === 'UNAVAILABLE'
                      ? 'bg-amber-500/10 text-amber-600'
                      : 'bg-muted text-muted-foreground'
                    }`}
                >
                  {p.sale_status}
                </span>
              </div>

              {p.image_url && (
                <div className="w-full h-32 rounded-lg overflow-hidden bg-muted/20 border border-border/60 flex items-center justify-center p-1.5">
                  <img
                    src={p.image_url}
                    alt={p.name}
                    className="w-full h-full object-contain"
                  />
                </div>
              )}

              <div className="bg-muted/40 p-2.5 rounded-lg flex items-center justify-between text-xs font-mono">
                <span className="text-muted-foreground">Price:</span>
                <span className="font-bold text-foreground text-sm">
                  ₹{Number(p.unit_rate || p.per_kg_rate || 0).toFixed(2)}
                  {p.unit_label ? ` / ${p.unit_label}` : ''}
                </span>
              </div>

              {p.sku && (
                <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                  <BarcodeDisplay
                    value={p.sku}
                    productName={p.name}
                    height={22}
                    barWidth={1}
                    includeText={true}
                    showActions={false}
                    className="p-1.5 shadow-none border-border/50 bg-muted/20"
                  />
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/80">
                {isRegisteredGst && <span>GST: {Number(p.tax_rate)}%</span>}
                <span className="capitalize">{p.category_name || 'General'}</span>
              </div>
            </div>
          ))}
          {filteredProducts.length === 0 && !loading && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              No products found.
            </div>
          )}
        </div>
      )}

      {viewMode !== 'kanban' && (
        <ListPaginationBar
          page={prodPage}
          pageCount={prodPageCount}
          total={prodTotal}
          pageSize={prodPageSize}
          onPageChange={setProdPage}
          onPageSizeChange={setProdPageSize}
          entityLabel="products"
        />
      )}



      {/* New Category Modal (Small Utility Modal for adding a category tag) */}
      {showCategoryModal && (
        <div className="fixed inset-0 freeze-screen-backdrop z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-bold text-foreground">Create Product Category</h3>
              <button onClick={() => setShowCategoryModal(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {catError && (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-600 text-xs px-3 py-2 rounded-lg">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{catError}</span>
              </div>
            )}

            <form onSubmit={handleAddCategory} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Category Name</label>
                <Input
                  required
                  placeholder="e.g. Traditional Millet Podi"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Primary Measurement Type</label>
                <select
                  className="w-full h-10 px-3 rounded-lg border border-border bg-background text-sm text-foreground"
                  value={newCatType}
                  onChange={(e) => setNewCatType(e.target.value as any)}
                >
                  <option value="WEIGHT">WEIGHT (Grams / Kilograms)</option>
                  <option value="VOLUME">VOLUME (Millilitres / Litres)</option>
                  <option value="QUANTITY">QUANTITY (Pieces / Packs / Units)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <Button type="submit" disabled={catSaving || !newCatName.trim()}>
                  {catSaving ? 'Saving...' : 'Add Category'}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowCategoryModal(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar */}
      <BulkActionBar
        selectedCount={selectedProductIds.size}
        entityLabel="products"
        onClearSelection={() => setSelectedProductIds(new Set())}
      >
        <BulkActionButton
          variant="outline"
          icon={<BellPlus className="h-3.5 w-3.5" />}
          onClick={() => {
            const selected = filteredProducts.filter((p) => selectedProductIds.has(p.id));
            openQuickReminder({
              targets: selected.map((p) => ({
                sourceType: 'PRODUCT',
                sourceId: p.id,
                recordLabel: p.name,
              })),
            });
          }}
          disabled={bulkProcessing}
        >
          Add Reminder
        </BulkActionButton>
        <BulkActionButton
          variant="success"
          icon={<CheckCircle className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('AVAILABLE')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Available'}
        </BulkActionButton>
        <BulkActionButton
          variant="outline"
          icon={<Ban className="h-3.5 w-3.5" />}
          onClick={() => handleBulkStatusChange('UNAVAILABLE')}
          disabled={bulkProcessing}
        >
          {bulkProcessing ? 'Updating...' : 'Mark Unavailable'}
        </BulkActionButton>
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
          onClick={handleBulkExportCSV}
          disabled={bulkProcessing}
        >
          Export CSV
        </BulkActionButton>
      </BulkActionBar>

      <ConfirmDialog
        open={showBulkDeleteConfirm}
        onOpenChange={setShowBulkDeleteConfirm}
        title="Delete Selected Products?"
        description={`Move ${selectedProductIds.size} selected product(s) to the Recycle Bin? You can restore them later from Data Administration → Recycle Bin.`}
        actionLabel="Move to Recycle Bin"
        cancelLabel="Cancel"
        destructive
        onConfirm={handleBulkDeleteProducts}
      />
    </div>
  );
}
