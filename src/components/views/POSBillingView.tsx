import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  QrCode,
  CheckCircle2,
  Printer,
  FileText,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  User,
  Store,
  Sparkles,
  X,
  Percent,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { Checkbox } from '../ui/checkbox';
import { notifyError, notifySuccess } from '@/lib/notify';
import { generatePaymentQrCode } from '@/lib/qrCodeHelper';
import { InvoicePreviewModal } from '../common/InvoicePreviewModal';
import { formatAppDateTime, formatAppTime, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

interface POSProduct {
  id: string;
  name: string;
  sku?: string;
  hsn_sac?: string;
  category?: string;
  selling_price: number;
  tax_rate: number;
  is_tax_inclusive?: boolean;
  unit_of_measure: string;
  current_stock?: number;
}

interface POSCartItem {
  productId: string;
  productName: string;
  sku?: string;
  hsnSac: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  taxPercent: number;
  isTaxInclusive: boolean;
  discountPercent: number;
}

interface HeldBill {
  id: string;
  label: string;
  savedAt: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  placeOfSupply: string;
  cart: POSCartItem[];
  extraDiscount: number;
  roundOff: boolean;
}

interface POSBillingViewProps {
  token: string;
  companyId: string;
  companyName?: string;
  baseCurrency?: string;
  isGstRegistered?: boolean;
  onBack: () => void;
  onSaleCompleted?: (invoice: any) => void;
}

const INDIAN_STATES = [
  '33-Tamil Nadu',
  '29-Karnataka',
  '32-Kerala',
  '36-Telangana',
  '37-Andhra Pradesh',
  '27-Maharashtra',
  '07-Delhi',
  '24-Gujarat',
  '09-Uttar Pradesh',
  '19-West Bengal',
];

export function POSBillingView({
  token,
  companyId,
  companyName = 'AK Millet Snacks',
  baseCurrency = '₹',
  isGstRegistered = true,
  onBack,
  onSaleCompleted,
}: POSBillingViewProps) {
  const [products, setProducts] = useState<POSProduct[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([
    { id: 'cash', name: 'Cash pay', type: 'CASH', enabled: true, is_default: true },
    { id: 'upi', name: 'UPI', type: 'UPI', enabled: true, upi_id: '' },
    { id: 'card', name: 'Card / POS', type: 'CARD', enabled: true },
  ]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [defaultSig, setDefaultSig] = useState<any>(null);
  const [sequencePreview, setSequencePreview] = useState<string>('INV-AUTO');
  const [supplierState, setSupplierState] = useState<string>('33-Tamil Nadu');
  const [loadingMaster, setLoadingMaster] = useState<boolean>(true);

  // Catalog filters & search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Cart & checkout state
  const [cart, setCart] = useState<POSCartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerSearchOpen, setCustomerSearchOpen] = useState<boolean>(false);
  const [customerFilter, setCustomerFilter] = useState<string>('');
  const [placeOfSupply, setPlaceOfSupply] = useState<string>('33-Tamil Nadu');
  const [extraDiscountMode, setExtraDiscountMode] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [extraDiscount, setExtraDiscount] = useState<number>(0);
  const [showExtraDiscountInput, setShowExtraDiscountInput] = useState<boolean>(false);
  const [roundOff, setRoundOff] = useState<boolean>(true);

  // Tender / payment state
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>('cash');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');

  // Held bills & live accessibility announcement
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [showHeldDrawer, setShowHeldDrawer] = useState<boolean>(false);
  const [liveStatus, setLiveStatus] = useState<string>('');

  // Submission & completed sale modal
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [completedSale, setCompletedSale] = useState<{
    invoice: any;
    paymentMode: string;
    changeDue: number;
    amountPaid: number;
  } | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<any | null>(null);

  // Fetch master catalog, customers, bank accounts, settings, sequence
  useEffect(() => {
    let active = true;
    const headers = { Authorization: `Bearer ${token}` };

    async function loadPosMasterData() {
      setLoadingMaster(true);
      try {
        const [prodRes, custRes, accRes, settingsRes, seqRes, sigRes, gstRes] = await Promise.all([
          fetch('/api/v1/products?limit=1000', { headers }),
          fetch('/api/v1/customers', { headers }),
          fetch('/api/v1/accounts', { headers }),
          fetch(`/api/v1/companies/${companyId}/settings`, { headers }),
          fetch(`/api/v1/companies/${companyId}/sequences`, { headers }),
          fetch('/api/v1/signatures', { headers }),
          fetch(`/api/v1/companies/${companyId}/gst-profile`, { headers }),
        ]);

        if (!active) return;

        if (prodRes.ok) {
          const pData = await prodRes.json();
          const normalized: POSProduct[] = (pData.data || []).map((p: any) => ({
            id: p.id,
            name: p.product_name || p.name || 'Item',
            sku: p.sku || '',
            hsn_sac: p.hsn_sac || p.hsn_code || '1904',
            category: p.category_name || p.category || 'General',
            selling_price: Number(p.selling_price ?? p.unit_rate ?? p.per_kg_rate ?? 0),
            tax_rate: isGstRegistered ? Number(p.tax_rate || 0) : 0,
            is_tax_inclusive: isGstRegistered ? Boolean(p.is_tax_inclusive) : false,
            unit_of_measure: p.unit_of_measure || p.unit_label || 'PCS',
            current_stock: p.current_stock !== undefined && p.current_stock !== null ? Number(p.current_stock) : undefined,
          }));
          setProducts(normalized);
        }

        if (custRes.ok) {
          const cData = await custRes.json();
          setCustomers(cData.data || []);
        }

        if (accRes.ok) {
          const aData = await accRes.json();
          const banks = (aData.data || []).filter(
            (a: any) => a.account_type === 'ASSET' && (a.classification === 'BANK' || a.classification === 'CASH')
          );
          setBankAccounts(banks.length > 0 ? banks : (aData.data || []));
        }

        if (settingsRes.ok) {
          const sData = await settingsRes.json();
          const methods = sData.data?.payment_methods;
          if (Array.isArray(methods) && methods.length > 0) {
            const enabledMethods = methods.filter((m: any) => m.enabled !== false);
            const list = enabledMethods.length > 0 ? enabledMethods : methods;
            setPaymentMethods(list);
            const def = list.find((m: any) => m.is_default) || list.find((m: any) => m.type === 'CASH') || list[0];
            if (def) setSelectedPaymentId(def.id);
          }
        }

        if (seqRes.ok) {
          const seqJson = await seqRes.json();
          const invSeq = (seqJson.data || []).find((s: any) => s.document_type === 'INVOICE' && s.active !== false);
          if (invSeq) {
            const width = Math.max(1, Number(invSeq.padding_width) || 4);
            const nextStr = String(invSeq.next_number ?? 1).padStart(width, '0');
            setSequencePreview(`${invSeq.prefix ?? 'INV-'}${nextStr}`);
          }
        }

        if (sigRes.ok) {
          const sigJson = await sigRes.json();
          if (Array.isArray(sigJson.data) && sigJson.data.length > 0) {
            setDefaultSig(sigJson.data[0]);
          }
        }

        if (gstRes.ok) {
          const gJson = await gstRes.json();
          if (gJson.data?.state_code && gJson.data?.state_name) {
            const stateFmt = `${gJson.data.state_code}-${gJson.data.state_name}`;
            setSupplierState(stateFmt);
            setPlaceOfSupply(stateFmt);
          }
        }
      } catch (err) {
        console.error('[POSBillingView] Failed to load POS master data:', err);
      } finally {
        if (active) {
          setLoadingMaster(false);
          setTimeout(() => searchInputRef.current?.focus(), 80);
        }
      }
    }

    loadPosMasterData();
    return () => {
      active = false;
    };
  }, [token, companyId, isGstRegistered]);

  // Categories derived cleanly from products
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category && p.category.trim()) set.add(p.category.trim());
    });
    return ['ALL', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory !== 'ALL' && (p.category || 'General') !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.hsn_sac && p.hsn_sac.toLowerCase().includes(q)) ||
        (p.category && p.category.toLowerCase().includes(q))
      );
    });
  }, [products, searchQuery, activeCategory]);

  const filteredCustomers = useMemo(() => {
    const q = customerFilter.trim().toLowerCase();
    if (!q) return customers.slice(0, 12);
    return customers
      .filter((c) => {
        const name = (c.display_name || c.customer_name || c.name || '').toLowerCase();
        const phone = (c.phone || c.mobile || '').toLowerCase();
        return name.includes(q) || phone.includes(q);
      })
      .slice(0, 12);
  }, [customers, customerFilter]);

  const addProductToCart = (prod: POSProduct) => {
    setCart((prev) => {
      const idx = prev.findIndex((it) => it.productId === prod.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          hsnSac: prod.hsn_sac || '1904',
          unit: prod.unit_of_measure || 'PCS',
          unitPrice: prod.selling_price,
          quantity: 1,
          taxPercent: isGstRegistered ? Number(prod.tax_rate || 0) : 0,
          isTaxInclusive: isGstRegistered ? Boolean(prod.is_tax_inclusive) : false,
          discountPercent: 0,
        },
      ];
    });
    setLiveStatus(`Added ${prod.name} to bill`);
  };

  const updateCartQty = (productId: string, deltaOrExact: number, isExact = false) => {
    setCart((prev) =>
      prev
        .map((it) => {
          if (it.productId !== productId) return it;
          const nextQty = isExact ? deltaOrExact : it.quantity + deltaOrExact;
          return nextQty <= 0 ? null : { ...it, quantity: Number(nextQty) };
        })
        .filter(Boolean) as POSCartItem[]
    );
  };

  const updateCartDiscount = (productId: string, discPct: number) => {
    const clamped = Math.min(100, Math.max(0, isNaN(discPct) ? 0 : discPct));
    setCart((prev) => prev.map((it) => (it.productId === productId ? { ...it, discountPercent: clamped } : it)));
  };

  const removeCartItem = (productId: string) => {
    setCart((prev) => prev.filter((it) => it.productId !== productId));
  };

  // Exact taxEngine-aligned live calculations
  const totals = useMemo(() => {
    const isInterState = supplierState.slice(0, 2) !== placeOfSupply.slice(0, 2);
    let grossTotal = 0;
    let itemDiscountTotal = 0;
    let taxableTotal = 0;
    let taxTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    for (const it of cart) {
      const gross = Math.round(it.quantity * it.unitPrice * 100) / 100;
      const discAmt = it.discountPercent > 0 ? Math.round(gross * (it.discountPercent / 100) * 100) / 100 : 0;
      const net = Math.max(0, gross - discAmt);
      const rate = isGstRegistered ? Math.max(0, Number(it.taxPercent || 0)) : 0;

      let taxable = net;
      let taxAmt = 0;
      if (rate > 0) {
        if (it.isTaxInclusive) {
          taxable = Math.round((net / (1 + rate / 100)) * 100) / 100;
          taxAmt = Math.round((net - taxable) * 100) / 100;
        } else {
          taxAmt = Math.round(taxable * (rate / 100) * 100) / 100;
        }
      }

      if (taxAmt > 0) {
        if (isInterState) {
          igstTotal += taxAmt;
        } else {
          const half = Math.round((taxAmt / 2) * 100) / 100;
          cgstTotal += half;
          sgstTotal += Math.round((taxAmt - half) * 100) / 100;
        }
      }

      grossTotal += gross;
      itemDiscountTotal += discAmt;
      taxableTotal += taxable;
      taxTotal += taxAmt;
    }

    grossTotal = Math.round(grossTotal * 100) / 100;
    itemDiscountTotal = Math.round(itemDiscountTotal * 100) / 100;
    const preExtraNetBase = Math.max(0, Math.round((taxableTotal + taxTotal) * 100) / 100);
    const rawExtra = Math.max(0, Number(extraDiscount || 0));
    const extraDisc =
      extraDiscountMode === 'PERCENT'
        ? Math.round(preExtraNetBase * (Math.min(100, rawExtra) / 100) * 100) / 100
        : Math.min(preExtraNetBase, rawExtra);
    const totalDiscount = Math.round((itemDiscountTotal + extraDisc) * 100) / 100;
    taxableTotal = Math.round(taxableTotal * 100) / 100;
    taxTotal = Math.round(taxTotal * 100) / 100;
    cgstTotal = Math.round(cgstTotal * 100) / 100;
    sgstTotal = Math.round(sgstTotal * 100) / 100;
    igstTotal = Math.round(igstTotal * 100) / 100;

    const rawNet = Math.max(0, Math.round((taxableTotal + taxTotal - extraDisc) * 100) / 100);
    const payable = roundOff ? Math.round(rawNet) : rawNet;
    const roundOffAmt = roundOff ? Math.round((payable - rawNet) * 100) / 100 : 0;

    return {
      isInterState,
      grossTotal,
      itemDiscountTotal,
      extraDisc,
      totalDiscount,
      taxableTotal,
      taxTotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      roundOffAmt,
      payable,
      totalQty: cart.reduce((sum, it) => sum + it.quantity, 0),
    };
  }, [cart, extraDiscount, extraDiscountMode, roundOff, isGstRegistered, supplierState, placeOfSupply]);

  const activePaymentMethod = useMemo(
    () => paymentMethods.find((m) => m.id === selectedPaymentId) || paymentMethods[0],
    [paymentMethods, selectedPaymentId]
  );

  const isCashMode = activePaymentMethod?.type === 'CASH';
  const isUpiMode = activePaymentMethod?.type === 'UPI';

  // Generate dynamic UPI QR whenever UPI tender is active & cart total > 0
  useEffect(() => {
    if (!isUpiMode || totals.payable <= 0) {
      setUpiQrDataUrl('');
      return;
    }
    const upiTarget = (activePaymentMethod?.upi_id || '').trim() || '9841788855@upi';
    generatePaymentQrCode({
      upiId: upiTarget,
      payeeName: companyName,
      amount: totals.payable.toFixed(2),
      note: `POS Bill ${sequencePreview}`,
    })
      .then((res) => setUpiQrDataUrl(res.dataUrl))
      .catch(() => setUpiQrDataUrl(''));
  }, [isUpiMode, activePaymentMethod, totals.payable, companyName, sequencePreview]);

  const numericCashTendered = cashTendered === '' ? totals.payable : Math.max(0, parseFloat(cashTendered) || 0);
  const changeReturn = isCashMode ? Math.max(0, Math.round((numericCashTendered - totals.payable) * 100) / 100) : 0;

  // Barcode / Quick-add on Enter in search input
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchQuery.trim()) {
      e.preventDefault();
      const q = searchQuery.trim().toLowerCase();
      const exactSku = products.find((p) => p.sku && p.sku.toLowerCase() === q);
      const target = exactSku || (filteredProducts.length === 1 ? filteredProducts[0] : filteredProducts[0]);
      if (target) {
        addProductToCart(target);
        setSearchQuery('');
      } else {
        notifyError(`No matching product found for "${searchQuery.trim()}"`);
      }
    }
  };

  // Hold current bill
  const handleHoldBill = () => {
    if (cart.length === 0) return;
    const held: HeldBill = {
      id: `hold-${Date.now()}`,
      label: customerName !== 'Walk-in Customer' ? customerName : `Bill #${heldBills.length + 1} (${cart.length} items)`,
      savedAt: formatAppTime(new Date()),
      customerId: selectedCustomerId || null,
      customerName,
      customerPhone,
      placeOfSupply,
      cart,
      extraDiscount,
      roundOff,
    };
    setHeldBills((prev) => [held, ...prev]);
    setCart([]);
    setExtraDiscount(0);
    setCashTendered('');
    setSelectedCustomerId('');
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    notifySuccess(`Parked ${held.label} on hold.`);
    searchInputRef.current?.focus();
  };

  const handleResumeHeldBill = (heldId: string) => {
    const target = heldBills.find((h) => h.id === heldId);
    if (!target) return;
    setCart(target.cart);
    setSelectedCustomerId(target.customerId || '');
    setCustomerName(target.customerName);
    setCustomerPhone(target.customerPhone);
    setPlaceOfSupply(target.placeOfSupply);
    setExtraDiscount(target.extraDiscount);
    setRoundOff(target.roundOff);
    setHeldBills((prev) => prev.filter((h) => h.id !== heldId));
    setShowHeldDrawer(false);
    setLiveStatus(`Resumed ${target.label}`);
  };

  // Complete POS checkout -> POST /api/v1/invoices
  const handleCompleteSale = async () => {
    if (cart.length === 0 || submitting) return;
    if (isCashMode && cashTendered !== '' && numericCashTendered < totals.payable) {
      notifyError(`Cash received (${baseCurrency}${numericCashTendered.toFixed(2)}) is less than payable (${baseCurrency}${totals.payable.toFixed(2)}).`);
      return;
    }

    setSubmitting(true);
    try {
      const bankAcc = bankAccounts.find((b) =>
        isCashMode ? b.classification === 'CASH' : b.classification === 'BANK'
      ) || bankAccounts[0];

      const res = await fetch('/api/v1/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          customerId: selectedCustomerId || null,
          customerName: customerName.trim() || 'Walk-in Customer',
          customerPhone: customerPhone.trim() || undefined,
          placeOfSupply,
          status: 'PAID',
          amountPaid: totals.payable,
          paymentMode: activePaymentMethod?.name || 'Cash pay',
          bankAccountId: bankAcc?.id || null,
          bankName: bankAcc?.account_name || null,
          signatureId: defaultSig?.id || null,
          signatureName: defaultSig?.signer_name || null,
          signatureImageUrl: defaultSig?.image_data || null,
          extraDiscount: totals.extraDisc,
          roundOff,
          notes: 'POS Counter Sale — Thank you for your purchase!',
          items: cart.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            hsnSac: it.hsnSac,
            quantity: it.quantity,
            unit: it.unit,
            unitPrice: it.unitPrice,
            taxPercent: it.taxPercent,
            isTaxInclusive: it.isTaxInclusive,
            discountPercent: it.discountPercent,
          })),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to complete POS sale.');
      }

      const created = json.data;
      setCompletedSale({
        invoice: created,
        paymentMode: activePaymentMethod?.name || 'Cash pay',
        changeDue: changeReturn,
        amountPaid: totals.payable,
      });
      setLiveStatus(`Sale ${created.invoice_number} completed for ${baseCurrency}${totals.payable.toFixed(2)}`);
      notifySuccess(`POS Bill ${created.invoice_number} completed!`);
      if (onSaleCompleted) onSaleCompleted(created);
    } catch (err: any) {
      notifyError(err?.message || 'Unable to complete POS sale.');
    } finally {
      setSubmitting(false);
    }
  };

  // Keyboard shortcuts: / focuses search, F8 completes sale, Esc clears active modal/search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !completedSale) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F8' && !completedSale && cart.length > 0 && !submitting) {
        e.preventDefault();
        handleCompleteSale();
      } else if (e.key === 'Escape') {
        if (completedSale) {
          handleStartNewSale();
        } else if (customerSearchOpen) {
          setCustomerSearchOpen(false);
        } else if (showHeldDrawer) {
          setShowHeldDrawer(false);
        } else if (searchQuery) {
          setSearchQuery('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleStartNewSale = () => {
    setCompletedSale(null);
    setCart([]);
    setExtraDiscount(0);
    setShowExtraDiscountInput(false);
    setCashTendered('');
    setSelectedCustomerId('');
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    // Optimistically bump sequence preview display
    setSequencePreview((prev) => {
      const m = prev.match(/^(.*?)(\d+)$/);
      if (!m) return prev;
      const nextNum = String(parseInt(m[2], 10) + 1).padStart(m[2].length, '0');
      return `${m[1]}${nextNum}`;
    });
    setTimeout(() => searchInputRef.current?.focus(), 60);
  };

  // Thermal 80mm / 58mm Receipt Printer
  const handlePrintThermalReceipt = (paperWidth: '80mm' | '58mm' = '80mm') => {
    if (!completedSale?.invoice) return;
    const inv = completedSale.invoice;
    const invItems = Array.isArray(inv.items) ? inv.items : cart;
    const invGross = invItems.reduce((s: number, it: any) => s + (Number(it.unitPrice ?? it.unit_price ?? 0) * Number(it.quantity ?? it.qty ?? 1)), 0);
    const invDiscount = Number(inv.discount_total || 0);
    const invSub = Number(inv.subtotal || 0);
    const invCgst = Number(inv.cgst_total || 0);
    const invSgst = Number(inv.sgst_total || 0);
    const invIgst = Number(inv.igst_total || 0);
    const invGrand = Number(inv.grand_total || totals.payable);

    const win = window.open('', '_blank', 'width=420,height=720');
    if (!win) {
      notifyError('Pop-up blocked. Please allow pop-ups to print receipt.');
      return;
    }

    const escHtml = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const rowsHtml = invItems
      .map((it: any) => {
        const name = escHtml(it.productName || it.product_name || it.name || 'Item');
        const qty = Number(it.quantity ?? it.qty ?? 1);
        const price = Number(it.unitPrice ?? it.unit_price ?? 0).toFixed(2);
        const total = Number(it.lineTotal ?? it.line_total ?? it.total ?? qty * Number(price)).toFixed(2);
        return `<tr>
          <td style="padding:3px 0;vertical-align:top;">${name}<br><span style="font-size:10px;color:#555;">${qty} x ${price}</span></td>
          <td style="padding:3px 0;text-align:right;vertical-align:top;font-weight:600;">${escHtml(baseCurrency)}${total}</td>
        </tr>`;
      })
      .join('');

    win.document.write(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Receipt ${escHtml(inv.invoice_number)}</title>
<style>
  @page { size: ${paperWidth} auto; margin: 4mm; }
  body { font-family: 'Courier New', Courier, monospace; width: ${paperWidth === '58mm' ? '48mm' : '70mm'}; margin: 0 auto; font-size: 11px; color: #000; }
  .center { text-align: center; }
  .line { border-top: 1px dashed #333; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  .tot-row { display: flex; justify-content: space-between; margin: 2px 0; }
  .bold { font-weight: 700; }
</style>
</head>
<body>
  <div class="center">
    <div class="bold" style="font-size:14px;">${escHtml(companyName)}</div>
    <div style="font-size:10px;">POS RETAIL RECEIPT</div>
  </div>
  <div class="line"></div>
  <div>Bill #: <span class="bold">${escHtml(inv.invoice_number)}</span></div>
  <div>Date: ${escHtml(formatAppDateTime(new Date()))}</div>
  <div>Customer: ${escHtml(inv.customer_name || 'Walk-in Customer')}</div>
  <div>Mode: ${escHtml(completedSale.paymentMode)}</div>
  <div class="line"></div>
  <table>
    <thead><tr><th style="text-align:left;">Item</th><th style="text-align:right;">Amt</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="line"></div>
  <div class="tot-row"><span>${isGstRegistered ? 'Grand Total' : 'Subtotal'}:</span><span>${baseCurrency}${invGross.toFixed(2)}</span></div>
  <div class="tot-row"><span>Discount:</span><span>${invDiscount > 0 ? `- ${baseCurrency}${invDiscount.toFixed(2)}` : `${baseCurrency}0.00`}</span></div>
  ${isGstRegistered ? `<div class="tot-row"><span>Taxable Total:</span><span>${baseCurrency}${invSub.toFixed(2)}</span></div>` : ''}
  ${isGstRegistered && invIgst > 0 ? `<div class="tot-row"><span>IGST:</span><span>${baseCurrency}${invIgst.toFixed(2)}</span></div>` : ''}
  ${isGstRegistered && invIgst <= 0 ? `<div class="tot-row"><span>CGST:</span><span>${baseCurrency}${invCgst.toFixed(2)}</span></div><div class="tot-row"><span>SGST:</span><span>${baseCurrency}${invSgst.toFixed(2)}</span></div>` : ''}
  <div class="line"></div>
  <div class="tot-row bold" style="font-size:13px;"><span>NET AMOUNT:</span><span>${baseCurrency}${invGrand.toFixed(2)}</span></div>
  ${completedSale.changeDue > 0 ? `<div class="tot-row"><span>Change Returned:</span><span>${baseCurrency}${completedSale.changeDue.toFixed(2)}</span></div>` : ''}
  <div class="line"></div>
  <div class="center" style="font-size:10px;margin-top:6px;">Thank you! Visit Again.</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="space-y-3 animate-in fade-in duration-150 pb-4">
      {/* Screen-reader live region */}
      <div className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </div>

      {/* Compact Top Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 bg-card border border-border rounded-xl px-3.5 py-2.5 shadow-2xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onBack}
            aria-label="Back to Sales and Invoices"
            className="h-8 px-2.5 text-xs gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Sales</span>
          </Button>

          <div className="h-5 w-px bg-border" aria-hidden="true" />

          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
              <Store className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-foreground leading-tight flex items-center gap-2">
                <span>POS Billing Terminal</span>
                <Badge tone="primary" size="sm" className="font-mono text-[10px]">
                  {sequencePreview}
                </Badge>
              </h1>
              <p className="text-[11px] text-muted-foreground hidden md:block">
                Fast counter checkout &middot; Press <kbd className="px-1 py-0.5 rounded bg-muted text-[10px] font-mono">/</kbd> to search &middot; <kbd className="px-1 py-0.5 rounded bg-muted text-[10px] font-mono">F8</kbd> to complete
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Badge tone={isGstRegistered ? 'success' : 'neutral'} size="sm" className="text-[10px]">
            {isGstRegistered ? 'GST Enabled' : 'Non-GST'}
          </Badge>

          {heldBills.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowHeldDrawer(!showHeldDrawer)}
              className="h-8 text-xs gap-1.5 border-amber-300 bg-amber-50/70 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800 cursor-pointer"
            >
              <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Held ({heldBills.length})</span>
            </Button>
          )}
        </div>
      </header>

      {/* Held Bills Quick Drawer */}
      {showHeldDrawer && heldBills.length > 0 && (
        <section
          aria-label="Held Bills"
          className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 space-y-2"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-foreground">Parked / Held Bills</h2>
            <button
              type="button"
              onClick={() => setShowHeldDrawer(false)}
              aria-label="Close held bills panel"
              className="p-1 rounded hover:bg-muted text-muted-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {heldBills.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-2 bg-card border border-border rounded-lg px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-foreground truncate">{h.label}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {h.cart.length} item(s) &middot; {h.savedAt}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleResumeHeldBill(h.id)}
                  className="h-7 px-2.5 text-[11px] gap-1 shrink-0 cursor-pointer"
                >
                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Split Workspace: Left Product Catalog (7 cols) + Right Checkout Rail (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Compact Searchable Catalog */}
        <section
          aria-label="Product Catalog"
          className="lg:col-span-7 bg-card border border-border rounded-xl p-3.5 shadow-2xs space-y-3"
        >
          {/* Barcode / Search Input + Category Filter */}
          <div className="space-y-2.5">
            <div className="relative">
              <label htmlFor="pos-product-search" className="sr-only">
                Search products by name, SKU, barcode, or HSN
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="pos-product-search"
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Scan barcode or search product, SKU, HSN... (Press Enter to add)"
                className="h-10 pl-9 pr-16 text-xs rounded-lg bg-background focus-visible:ring-2 focus-visible:ring-primary"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear product search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground rounded bg-muted cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {categories.length > 2 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Product Categories">
                {categories.map((cat) => {
                  const selected = activeCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveCategory(cat)}
                      className={cn(
                        'min-h-7 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                        selected
                          ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                          : 'bg-muted/40 text-muted-foreground border-border hover:bg-muted hover:text-foreground'
                      )}
                    >
                      {cat === 'ALL' ? 'All Items' : cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Product Quick-Tap Grid */}
          {loadingMaster ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 py-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-24 rounded-lg bg-muted/50 animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-xs font-medium text-muted-foreground">No products matched "{searchQuery}".</p>
              {searchQuery && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveCategory('ALL');
                  }}
                  className="h-7 text-xs cursor-pointer"
                >
                  Reset Filters
                </Button>
              )}
            </div>
          ) : (
            <ul
              role="list"
              className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[calc(100vh-270px)] min-h-[260px] overflow-y-auto pr-0.5"
            >
              {filteredProducts.map((prod) => {
                const inCart = cart.find((c) => c.productId === prod.id);
                return (
                  <li key={prod.id}>
                    <button
                      type="button"
                      onClick={() => addProductToCart(prod)}
                      aria-label={`Add ${prod.name}, ${baseCurrency}${prod.selling_price.toFixed(2)} per ${prod.unit_of_measure}${inCart ? `, ${inCart.quantity} in cart` : ''}`}
                      className={cn(
                        'w-full h-full min-h-[92px] p-2.5 rounded-xl border text-left flex flex-col justify-between gap-1.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:scale-[0.98]',
                        inCart
                          ? 'border-primary bg-primary/5 ring-1 ring-primary/40 shadow-2xs'
                          : 'border-border bg-background hover:border-primary/50 hover:bg-accent/40'
                      )}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="text-xs font-semibold text-foreground line-clamp-2 leading-snug">
                          {prod.name}
                        </span>
                        {inCart && (
                          <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">
                            {inCart.quantity}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-sm font-bold text-primary">
                            {baseCurrency}{prod.selling_price.toFixed(2)}
                          </span>
                          <span className="text-[10px] uppercase font-medium text-muted-foreground">
                            /{prod.unit_of_measure}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
                          {isGstRegistered && prod.tax_rate > 0 ? (
                            <span className="px-1.5 py-0.2 rounded bg-muted font-medium">
                              {prod.is_tax_inclusive ? `Incl. ${prod.tax_rate}%` : `+${prod.tax_rate}% GST`}
                            </span>
                          ) : (
                            <span>{prod.sku ? `SKU: ${prod.sku}` : 'No Tax'}</span>
                          )}
                          {prod.current_stock !== undefined && (
                            <span className={prod.current_stock <= 5 ? 'text-amber-600 font-semibold' : ''}>
                              Qty {prod.current_stock}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* RIGHT: Compact Checkout Cart & Fast Tender */}
        <aside
          aria-label="Current POS Bill & Payment"
          className="lg:col-span-5 bg-card border border-border rounded-xl p-3.5 shadow-2xs space-y-3 lg:sticky lg:top-4"
        >
          {/* Compact Customer + Place of Supply Header */}
          <div className="space-y-2 pb-2.5 border-b border-border">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <User className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-foreground truncate">{customerName}</div>
                  {customerPhone && (
                    <div className="text-[10px] text-muted-foreground font-mono">{customerPhone}</div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {customerName !== 'Walk-in Customer' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId('');
                      setCustomerName('Walk-in Customer');
                      setCustomerPhone('');
                      setExtraDiscountMode('PERCENT');
                      setExtraDiscount(0);
                    }}
                    className="text-[11px] text-muted-foreground hover:text-foreground px-1.5 py-1 rounded hover:bg-muted cursor-pointer"
                  >
                    Walk-in
                  </button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setCustomerSearchOpen(!customerSearchOpen)}
                  className="h-7 px-2.5 text-[11px] cursor-pointer"
                >
                  {customerSearchOpen ? 'Close' : 'Change Customer'}
                </Button>
              </div>
            </div>

            {customerSearchOpen && (
              <div className="p-2.5 rounded-lg bg-muted/40 border border-border space-y-2 animate-in fade-in duration-100">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="pos-customer-name" className="text-[10px] font-medium text-muted-foreground block mb-0.5">
                      Search / Customer Name
                    </label>
                    <Input
                      id="pos-customer-name"
                      value={customerFilter}
                      onChange={(e) => {
                        setCustomerFilter(e.target.value);
                        setCustomerName(e.target.value || 'Walk-in Customer');
                        setSelectedCustomerId('');
                      }}
                      placeholder="Walk-in or search..."
                      className="h-7 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="pos-customer-phone" className="text-[10px] font-medium text-muted-foreground block mb-0.5">
                      Phone (Optional)
                    </label>
                    <Input
                      id="pos-customer-phone"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Mobile number"
                      className="h-7 text-xs font-mono"
                    />
                  </div>
                </div>

                {isGstRegistered && (
                  <div>
                    <label htmlFor="pos-place-of-supply" className="text-[10px] font-medium text-muted-foreground block mb-0.5">
                      Place of Supply
                    </label>
                    <select
                      id="pos-place-of-supply"
                      value={placeOfSupply}
                      onChange={(e) => setPlaceOfSupply(e.target.value)}
                      className="w-full h-7 rounded border border-border bg-background px-2 text-xs text-foreground"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {filteredCustomers.length > 0 && (
                  <div className="max-h-32 overflow-y-auto divide-y divide-border/50 rounded border border-border bg-background">
                    {filteredCustomers.map((c) => {
                      const cName = c.display_name || c.customer_name || c.name || 'Customer';
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomerId(c.id);
                            setCustomerName(cName);
                            setCustomerPhone(c.phone || c.mobile || '');
                            if (c.state_code && c.state_name) {
                              setPlaceOfSupply(`${c.state_code}-${c.state_name}`);
                            }
                            const custDisc = Math.min(
                              100,
                              Math.max(0, Number(c.default_discount_percent ?? 0) || 0)
                            );
                            setExtraDiscountMode('PERCENT');
                            setExtraDiscount(custDisc);
                            if (custDisc > 0) setShowExtraDiscountInput(true);
                            setCustomerSearchOpen(false);
                            setCustomerFilter('');
                          }}
                          className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-accent flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-foreground truncate">{cName}</span>
                          {c.phone && <span className="text-[10px] text-muted-foreground font-mono">{c.phone}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Cart Items List */}
          {cart.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 border border-dashed border-border rounded-lg bg-muted/20">
              <Sparkles className="h-5 w-5 text-muted-foreground mx-auto" aria-hidden="true" />
              <p className="text-xs font-semibold text-foreground">Cart is empty</p>
              <p className="text-[11px] text-muted-foreground">Tap any product card or scan a barcode to start billing.</p>
            </div>
          ) : (
            <ul role="list" className="divide-y divide-border max-h-[240px] overflow-y-auto pr-0.5">
              {cart.map((it) => {
                const gross = it.quantity * it.unitPrice;
                const lineFinal = Math.max(0, gross - (gross * it.discountPercent) / 100);
                return (
                  <li key={it.productId} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground truncate">{it.productName}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                        <span className="font-mono">
                          {baseCurrency}{it.unitPrice.toFixed(2)}
                        </span>
                        <label className="inline-flex items-center gap-0.5">
                          <span className="sr-only">Discount percentage for {it.productName}</span>
                          <Percent className="h-2.5 w-2.5" aria-hidden="true" />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={it.discountPercent || ''}
                            placeholder="0"
                            aria-label={`Discount % for ${it.productName}`}
                            onChange={(e) => updateCartDiscount(it.productId, parseFloat(e.target.value))}
                            className="w-10 h-5 px-1 text-right rounded border border-border bg-muted/40 font-mono text-[10px]"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${it.productName}`}
                        onClick={() => updateCartQty(it.productId, -1)}
                        className="h-7 w-7 rounded-md border border-border bg-muted/40 hover:bg-muted flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center font-mono font-bold text-foreground" aria-label={`Quantity ${it.quantity}`}>
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${it.productName}`}
                        onClick={() => updateCartQty(it.productId, 1)}
                        className="h-7 w-7 rounded-md border border-border bg-muted/40 hover:bg-muted flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Line Total & Remove */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-mono font-bold text-foreground w-16 text-right">
                        {baseCurrency}{lineFinal.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${it.productName} from bill`}
                        onClick={() => removeCartItem(it.productId)}
                        className="h-7 w-7 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Option 1 Totals Breakdown */}
          <div className="rounded-lg bg-muted/30 border border-border p-2.5 space-y-1 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>{isGstRegistered ? 'Grand Total' : 'Subtotal'} ({cart.length} items / {totals.totalQty} qty)</span>
              <span className="font-mono font-semibold text-foreground">{baseCurrency}{totals.grossTotal.toFixed(2)}</span>
            </div>

            <div className="flex items-center justify-between text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span>Discount</span>
                <button
                  type="button"
                  onClick={() => setShowExtraDiscountInput(!showExtraDiscountInput)}
                  className="text-[10px] text-primary hover:underline cursor-pointer"
                >
                  {showExtraDiscountInput ? 'Hide Extra' : '+ Extra'}
                </button>
              </div>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {totals.totalDiscount > 0 ? `- ${baseCurrency}${totals.totalDiscount.toFixed(2)}` : `${baseCurrency}0.00`}
              </span>
            </div>

            {showExtraDiscountInput && (
              <div className="flex items-center justify-between py-1 gap-2">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="pos-extra-discount" className="text-[11px] text-muted-foreground">
                    Overall Discount ({extraDiscountMode === 'PERCENT' ? '%' : baseCurrency})
                  </label>
                  <div className="inline-flex rounded border border-border overflow-hidden text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        setExtraDiscountMode('PERCENT');
                        setExtraDiscount((prev) => (prev > 100 ? 0 : prev));
                      }}
                      className={cn(
                        'px-1.5 py-0.5 font-semibold cursor-pointer',
                        extraDiscountMode === 'PERCENT'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-background text-muted-foreground'
                      )}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtraDiscountMode('FLAT')}
                      className={cn(
                        'px-1.5 py-0.5 font-semibold cursor-pointer',
                        extraDiscountMode === 'FLAT'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-background text-muted-foreground'
                      )}
                    >
                      {baseCurrency}
                    </button>
                  </div>
                </div>
                <Input
                  id="pos-extra-discount"
                  type="number"
                  min={0}
                  max={extraDiscountMode === 'PERCENT' ? 100 : undefined}
                  step="any"
                  value={extraDiscount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value) || 0;
                    setExtraDiscount(
                      extraDiscountMode === 'PERCENT'
                        ? Math.min(100, Math.max(0, parsed))
                        : Math.max(0, parsed)
                    );
                  }}
                  placeholder="0"
                  className="w-24 h-6 px-2 text-right text-xs font-mono"
                />
              </div>
            )}

            {isGstRegistered && (
              <>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Taxable Total</span>
                  <span className="font-mono text-foreground">{baseCurrency}{totals.taxableTotal.toFixed(2)}</span>
                </div>
                {totals.isInterState ? (
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>IGST</span>
                    <span className="font-mono text-foreground">{baseCurrency}{totals.igstTotal.toFixed(2)}</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>CGST + SGST</span>
                    <span className="font-mono text-foreground">
                      {baseCurrency}{totals.cgstTotal.toFixed(2)} + {baseCurrency}{totals.sgstTotal.toFixed(2)}
                    </span>
                  </div>
                )}
              </>
            )}

            <div className="flex items-center justify-between text-muted-foreground pt-0.5">
              <label className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                <Checkbox checked={roundOff} onCheckedChange={(c) => setRoundOff(Boolean(c))} />
                <span>Round Off</span>
              </label>
              <span className="font-mono text-[11px]">
                {totals.roundOffAmt >= 0 ? `+${totals.roundOffAmt.toFixed(2)}` : totals.roundOffAmt.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center justify-between pt-1.5 border-t border-border font-bold text-sm">
              <span className="text-foreground">Net Amount</span>
              <span className="font-mono text-base text-primary">{baseCurrency}{totals.payable.toFixed(2)}</span>
            </div>
          </div>

          {/* Fast Payment Mode Pills + Cash / UPI Helper */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
              Payment Mode
            </div>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Payment Mode">
              {paymentMethods.slice(0, 6).map((m) => {
                const selected = m.id === selectedPaymentId;
                const Icon = m.type === 'UPI' ? QrCode : m.type === 'CASH' ? Banknote : CreditCard;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setSelectedPaymentId(m.id)}
                    className={cn(
                      'min-h-8 px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-primary',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                        : 'border-border bg-background text-foreground hover:bg-accent'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{m.name}</span>
                  </button>
                );
              })}
            </div>

            {isCashMode && totals.payable > 0 && (
              <div className="p-2.5 rounded-lg bg-muted/30 border border-border space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="pos-cash-tendered" className="text-[11px] font-medium text-muted-foreground">
                    Cash Received ({baseCurrency})
                  </label>
                  <Input
                    id="pos-cash-tendered"
                    type="number"
                    min={0}
                    step="any"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    placeholder={totals.payable.toFixed(2)}
                    className="w-28 h-7 px-2 text-right font-mono text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1">
                    {[
                      { label: 'Exact', val: totals.payable },
                      { label: `${baseCurrency}100`, val: 100 },
                      { label: `${baseCurrency}500`, val: 500 },
                      { label: `${baseCurrency}2000`, val: 2000 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setCashTendered(String(preset.val))}
                        className="px-2 py-0.5 rounded border border-border bg-background hover:bg-muted text-[10px] font-mono cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="text-[11px] font-semibold">
                    Change:{' '}
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {baseCurrency}{changeReturn.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {isUpiMode && upiQrDataUrl && totals.payable > 0 && (
              <div className="p-2.5 rounded-lg bg-muted/30 border border-border flex items-center gap-3 text-xs">
                <img
                  src={upiQrDataUrl}
                  alt={`UPI QR code for ${baseCurrency}${totals.payable.toFixed(2)}`}
                  className="w-16 h-16 rounded border border-border bg-white p-1 shrink-0"
                />
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-foreground">Scan &amp; Pay via UPI</div>
                  <div className="text-[11px] text-muted-foreground font-mono truncate">
                    {activePaymentMethod?.upi_id || '9841788855@upi'}
                  </div>
                  <div className="text-xs font-bold text-primary font-mono">
                    {baseCurrency}{totals.payable.toFixed(2)}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary Action Bar */}
          <div className="pt-1 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={cart.length === 0 || submitting}
              onClick={handleHoldBill}
              title="Park current cart and serve next customer"
              className="h-10 px-3 text-xs gap-1.5 cursor-pointer"
            >
              <PauseCircle className="h-4 w-4" aria-hidden="true" />
              <span>Hold</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={cart.length === 0 || submitting}
              onClick={() => {
                setCart([]);
                setExtraDiscount(0);
                setCashTendered('');
                searchInputRef.current?.focus();
              }}
              aria-label="Clear cart"
              className="h-10 px-2.5 text-xs text-muted-foreground hover:text-destructive cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              disabled={cart.length === 0 || submitting}
              onClick={handleCompleteSale}
              className="btn-save flex-1 h-10 text-xs font-bold gap-2 shadow-sm cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Processing...'
                  : `Complete Sale (${baseCurrency}${totals.payable.toFixed(2)})`}
              </span>
            </Button>
          </div>
        </aside>
      </div>

      {/* Sale Completed Quick Receipt Modal */}
      {completedSale && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pos-sale-complete-title"
          className="fixed inset-0 z-50 freeze-screen-backdrop bg-background/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl p-6 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 id="pos-sale-complete-title" className="text-base font-bold text-foreground">
                  Sale Completed!
                </h2>
                <p className="text-xs text-muted-foreground">
                  Bill <span className="font-mono font-semibold text-foreground">{completedSale.invoice.invoice_number}</span> &middot; Paid via {completedSale.paymentMode}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-muted/40 border border-border p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Amount Collected</span>
                <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                  {baseCurrency}{completedSale.amountPaid.toFixed(2)}
                </span>
              </div>
              {completedSale.changeDue > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Change Returned</span>
                  <span className="font-mono font-semibold text-foreground">
                    {baseCurrency}{completedSale.changeDue.toFixed(2)}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handlePrintThermalReceipt('80mm')}
                className="h-9 text-xs gap-1.5 cursor-pointer"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print 80mm Receipt</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handlePrintThermalReceipt('58mm')}
                className="h-9 text-xs gap-1.5 cursor-pointer"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print 58mm Receipt</span>
              </Button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPreviewInvoice(completedSale.invoice)}
                className="flex-1 h-9 text-xs gap-1.5 cursor-pointer"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>PDF / A4 Preview</span>
              </Button>
              <Button
                type="button"
                onClick={handleStartNewSale}
                autoFocus
                className="btn-save flex-1 h-9 text-xs font-bold gap-1.5 cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New Sale</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* A4 / Template PDF Preview Modal */}
      {previewInvoice && (
        <InvoicePreviewModal
          isOpen={true}
          onClose={() => setPreviewInvoice(null)}
          invoice={previewInvoice}
          companyName={companyName}
          companyId={companyId}
          token={token}
          isGstRegistered={isGstRegistered}
        />
      )}
    </div>
  );
}
