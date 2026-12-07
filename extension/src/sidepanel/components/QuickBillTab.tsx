import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { apiFetchText, apiRequest, extractArray } from '../../shared/api';
import { ApiEnv, ExtensionCompany, getWebBaseUrl } from '../../shared/storage';
import { formatMoney } from '../../shared/themes';
import { SandboxPreviewModal } from './SandboxPreviewModal';

const GST_RATES = [0, 5, 12, 18, 28];
const PAYMENT_MODES = ['UPI', 'CASH', 'BANK_TRANSFER', 'CARD', 'CHEQUE'] as const;

interface DraftLine {
  key: string;
  productId: string | null;
  productName: string;
  unit: string;
  quantity: string;
  unitPrice: string;
  taxRate: number;
  isTaxInclusive: boolean;
}

interface QuickBillTabProps {
  company: ExtensionCompany;
  apiEnv: ApiEnv;
  prefillCustomer?: any | null;
  prefillProduct?: any | null;
  contextText?: string | null;
  onConsumePrefill?: () => void;
  onDataChanged: () => void;
}

function getCustomerName(c: any): string {
  return String(c?.display_name || c?.legal_name || c?.name || 'Customer').trim();
}

function resolveProductPrice(p: any): number {
  const rate =
    p?.pricing?.unitRate ??
    p?.pricing?.unit_rate ??
    p?.unit_rate ??
    p?.selling_price ??
    p?.sellingPrice ??
    0;
  return Number.isFinite(Number(rate)) ? Number(rate) : 0;
}

function createEmptyLine(): DraftLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId: null,
    productName: '',
    unit: 'PCS',
    quantity: '1',
    unitPrice: '0',
    taxRate: 5,
    isTaxInclusive: true,
  };
}

export function QuickBillTab({
  company,
  apiEnv,
  prefillCustomer,
  prefillProduct,
  contextText,
  onConsumePrefill,
  onDataChanged,
}: QuickBillTabProps) {
  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [customerQuery, setCustomerQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [showCustomerList, setShowCustomerList] = useState(false);

  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustGstin, setNewCustGstin] = useState('');
  const [newCustCity, setNewCustCity] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  const [lines, setLines] = useState<DraftLine[]>([createEmptyLine()]);
  const [productSearchIndex, setProductSearchIndex] = useState<number | null>(null);
  const [productSearchTerm, setProductSearchTerm] = useState('');

  const [showNewProduct, setShowNewProduct] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdHsn, setNewProdHsn] = useState('');
  const [newProdGst, setNewProdGst] = useState<number>(5);
  const [newProdInclusive, setNewProdInclusive] = useState<boolean>(true);
  const [creatingProduct, setCreatingProduct] = useState(false);

  const [discountType, setDiscountType] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT');
  const [discountValue, setDiscountValue] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [paymentMode, setPaymentMode] = useState<string>('UPI');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<any | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; html: string } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [custRes, prodRes] = await Promise.all([
        apiRequest('/customers?limit=200').catch(() => []),
        apiRequest('/products?limit=200').catch(() => []),
      ]);
      setCustomers(extractArray(custRes));
      setProducts(extractArray(prodRes));
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [company.id, loadCatalog]);

  useEffect(() => {
    if (prefillCustomer?.id) {
      setSelectedCustomerId(String(prefillCustomer.id));
      setCustomerQuery(getCustomerName(prefillCustomer));
      setShowCustomerList(false);
      onConsumePrefill?.();
    }
  }, [prefillCustomer, onConsumePrefill]);

  useEffect(() => {
    if (prefillProduct?.id) {
      const rate = resolveProductPrice(prefillProduct);
      const nextLine: DraftLine = {
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: String(prefillProduct.id),
        productName: String(prefillProduct.name || 'Item'),
        unit: String(prefillProduct.pricing?.unit_label || prefillProduct.unit_of_measure || 'PCS'),
        quantity: '1',
        unitPrice: String(rate || 0),
        taxRate: Number(prefillProduct.tax_rate ?? 5),
        isTaxInclusive:
          prefillProduct.is_tax_inclusive !== undefined
            ? Boolean(prefillProduct.is_tax_inclusive)
            : true,
      };
      setLines((prev) =>
        prev.length === 1 && !prev[0].productId && !prev[0].productName.trim()
          ? [nextLine]
          : [...prev, nextLine]
      );
      onConsumePrefill?.();
    }
  }, [prefillProduct, onConsumePrefill]);

  useEffect(() => {
    if (contextText && contextText.trim()) {
      const snippet = contextText.trim();
      setNotes((prev) => (prev ? `${prev}\n${snippet}` : snippet));
      setCustomerQuery(snippet.split(/\s+/).slice(0, 3).join(' '));
      onConsumePrefill?.();
    }
  }, [contextText, onConsumePrefill]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 20);
    return customers
      .filter((c) =>
        [c.display_name, c.legal_name, c.phone, c.email, c.gstin]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(q))
      )
      .slice(0, 20);
  }, [customers, customerQuery]);

  const filteredProducts = useMemo(() => {
    const q = productSearchTerm.trim().toLowerCase();
    if (!q) return products.slice(0, 20);
    return products
      .filter((p) =>
        [p.name, p.sku, p.hsn_sac]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(q))
      )
      .slice(0, 20);
  }, [products, productSearchTerm]);

  const parsedLines = useMemo(
    () =>
      lines
        .map((l) => ({
          ...l,
          qtyNum: Math.max(0.01, Number(l.quantity) || 0),
          rateNum: Math.max(0, Number(l.unitPrice) || 0),
        }))
        .filter((l) => l.productName.trim().length > 0),
    [lines]
  );

  const summary = useMemo(() => {
    let grossTotal = 0;
    let eligibleBase = 0;
    let hasTaxable = false;

    for (const it of parsedLines) {
      const gross = it.qtyNum * it.rateNum;
      grossTotal += gross;
      if (it.taxRate > 0) hasTaxable = true;
      if (it.taxRate > 0 || !hasTaxable) {
        eligibleBase += gross;
      }
    }

    const rawDisc = Math.max(0, Number(discountValue) || 0);
    const extraDiscount =
      discountType === 'PERCENT'
        ? Math.round(grossTotal * (Math.min(100, rawDisc) / 100) * 100) / 100
        : Math.min(grossTotal, rawDisc);

    let subtotal = 0;
    let taxTotal = 0;
    let unappliedDiscount = 0;

    if (parsedLines.length > 0) {
      if (extraDiscount > 0 && hasTaxable && eligibleBase > 0) {
        let remaining = extraDiscount;
        parsedLines.forEach((it, idx) => {
          const gross = it.qtyNum * it.rateNum;
          const share =
            idx === parsedLines.length - 1
              ? Math.min(gross, Math.round(remaining * 100) / 100)
              : Math.min(
                  gross,
                  Math.round(extraDiscount * (gross / eligibleBase) * 100) / 100
                );
          remaining = Math.max(0, Math.round((remaining - share) * 100) / 100);
          const post = Math.max(0, gross - share);
          if (it.taxRate <= 0) {
            subtotal += post;
          } else if (it.isTaxInclusive) {
            const taxable = post / (1 + it.taxRate / 100);
            subtotal += taxable;
            taxTotal += post - taxable;
          } else {
            subtotal += post;
            taxTotal += post * (it.taxRate / 100);
          }
        });
      } else {
        parsedLines.forEach((it) => {
          const gross = it.qtyNum * it.rateNum;
          if (it.taxRate <= 0) {
            subtotal += gross;
          } else if (it.isTaxInclusive) {
            const taxable = gross / (1 + it.taxRate / 100);
            subtotal += taxable;
            taxTotal += gross - taxable;
          } else {
            subtotal += gross;
            taxTotal += gross * (it.taxRate / 100);
          }
        });
        unappliedDiscount = extraDiscount;
      }
    }

    const grandTotal = Math.max(0, Math.round(subtotal + taxTotal - unappliedDiscount));
    const paid = Math.max(0, Number(amountPaid) || 0);
    const balanceDue = Math.max(0, grandTotal - paid);

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      taxTotal: Math.round(taxTotal * 100) / 100,
      extraDiscount,
      grandTotal,
      paid,
      balanceDue,
    };
  }, [parsedLines, discountType, discountValue, amountPaid]);

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCustName.trim().length < 2) return;
    setCreatingCustomer(true);
    setError(null);
    try {
      const created = await apiRequest<any>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          displayName: newCustName.trim(),
          phone: newCustPhone.trim() || undefined,
          gstin: newCustGstin.trim().toUpperCase() || undefined,
          billingCity: newCustCity.trim() || undefined,
          customerType: newCustGstin.trim() ? 'B2B' : 'RETAIL',
        }),
      });
      setCustomers((prev) => [created, ...prev]);
      setSelectedCustomerId(String(created.id));
      setCustomerQuery(getCustomerName(created));
      setShowNewCustomer(false);
      setShowCustomerList(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustGstin('');
      setNewCustCity('');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer.');
    } finally {
      setCreatingCustomer(false);
    }
  };

  const handleQuickCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newProdName.trim().length < 2) return;
    setCreatingProduct(true);
    setError(null);
    try {
      const priceNum = Math.max(0, Number(newProdPrice) || 0);
      const created = await apiRequest<any>('/products', {
        method: 'POST',
        body: JSON.stringify({
          name: newProdName.trim(),
          sellingPrice: priceNum,
          hsnSac: newProdHsn.trim() || undefined,
          taxRate: newProdGst,
          isTaxInclusive: newProdInclusive,
          measurementType: 'QUANTITY',
          unitOfMeasure: 'PCS',
        }),
      });
      setProducts((prev) => [created, ...prev]);
      const addedLine: DraftLine = {
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: String(created.id),
        productName: created.name,
        unit: 'PCS',
        quantity: '1',
        unitPrice: String(priceNum),
        taxRate: Number(created.tax_rate ?? newProdGst),
        isTaxInclusive:
          created.is_tax_inclusive !== undefined
            ? Boolean(created.is_tax_inclusive)
            : newProdInclusive,
      };
      setLines((prev) =>
        prev.length === 1 && !prev[0].productId && !prev[0].productName.trim()
          ? [addedLine]
          : [...prev, addedLine]
      );
      setShowNewProduct(false);
      setNewProdName('');
      setNewProdPrice('');
      setNewProdHsn('');
      setNewProdGst(5);
      setNewProdInclusive(true);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product.');
    } finally {
      setCreatingProduct(false);
    }
  };

  const handlePickProduct = (index: number, prod: any) => {
    const rate = resolveProductPrice(prod);
    setLines((prev) =>
      prev.map((line, i) =>
        i === index
          ? {
              ...line,
              productId: String(prod.id),
              productName: String(prod.name || ''),
              unit: String(prod.pricing?.unit_label || prod.unit_of_measure || 'PCS'),
              unitPrice: String(rate),
              taxRate: Number(prod.tax_rate ?? 5),
              isTaxInclusive:
                prod.is_tax_inclusive !== undefined ? Boolean(prod.is_tax_inclusive) : true,
            }
          : line
      )
    );
    setProductSearchIndex(null);
    setProductSearchTerm('');
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedCustomer) {
      setError('Please select or create a customer.');
      return;
    }
    if (parsedLines.length === 0) {
      setError('Please add at least one product line.');
      return;
    }

    setSaving(true);
    try {
      const created = await apiRequest<any>('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          customerName: getCustomerName(selectedCustomer),
          extraDiscount: summary.extraDiscount,
          amountPaid: summary.paid,
          paymentMode,
          notes: notes.trim(),
          items: parsedLines.map((it) => ({
            productId: it.productId,
            productName: it.productName.trim(),
            unit: it.unit || 'PCS',
            quantity: it.qtyNum,
            unitPrice: it.rateNum,
            taxRate: it.taxRate,
            isTaxInclusive: it.isTaxInclusive,
          })),
        }),
      });
      setCreatedInvoice(created);
      setCopiedSummary(false);
      onDataChanged();
      chrome.runtime?.sendMessage?.({
        type: 'NOTIFY',
        title: `Invoice ${created?.invoice_number || ''} Issued`,
        message: `${getCustomerName(selectedCustomer)} • ${formatMoney(created?.grand_total ?? summary.grandTotal, currency)}`,
      }).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to issue invoice.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!createdInvoice) return;
    const invNum = createdInvoice.invoice_number || 'Invoice';
    const totalStr = formatMoney(createdInvoice.grand_total ?? summary.grandTotal, currency);
    const balStr = formatMoney(createdInvoice.balance_due ?? summary.balanceDue, currency);
    const cust = createdInvoice.customer_name || (selectedCustomer ? getCustomerName(selectedCustomer) : 'Customer');
    const text = [
      `*${company.displayName}*`,
      `Invoice: *${invNum}*`,
      `Customer: ${cust}`,
      `Total: *${totalStr}*`,
      `Balance Due: ${balStr}`,
      'Thank you for your business!',
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleOpenPreview = async () => {
    if (!createdInvoice?.id) return;
    setPreviewBusy(true);
    setError(null);
    try {
      const doc = await apiRequest<any>('/documents/generate', {
        method: 'POST',
        body: JSON.stringify({
          moduleApiName: 'invoices',
          recordId: createdInvoice.id,
          documentNumber: createdInvoice.invoice_number || 'INV',
          documentPurpose: 'INVOICE',
        }),
      });
      let html = doc?.renderedHtml || '';
      if (!html && doc?.id) {
        html = await apiFetchText(`/documents/${doc.id}/preview-html`);
      }
      if (!html) {
        throw new Error('Preview HTML was not returned by server.');
      }
      setPreviewDoc({
        title: `Invoice ${createdInvoice.invoice_number || ''}`,
        html,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to render invoice preview.');
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleOpenWebInvoices = () => {
    const url = `${getWebBaseUrl(apiEnv)}/?view=invoices`;
    if (chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const resetBill = () => {
    setCreatedInvoice(null);
    setLines([createEmptyLine()]);
    setDiscountValue('');
    setAmountPaid('');
    setNotes('');
    setError(null);
  };

  return (
    <div className="panel-scroll">
      {error && <div className="banner banner-error">{error}</div>}

      {createdInvoice && (
        <div className="card" style={{ borderColor: 'var(--primary)' }}>
          <div className="card-title">
            <span>Invoice Created</span>
            <span className="pill">{createdInvoice.invoice_number || 'ISSUED'}</span>
          </div>
          <div className="totals-row">
            <span>{createdInvoice.customer_name || 'Customer'}</span>
            <strong>{formatMoney(createdInvoice.grand_total ?? summary.grandTotal, currency)}</strong>
          </div>
          <div className="row-3">
            <button type="button" className="btn btn-soft btn-sm" onClick={handleCopyWhatsApp}>
              {copiedSummary ? <Check size={13} /> : <Copy size={13} />}
              {copiedSummary ? 'Copied' : 'Share'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={previewBusy}
              onClick={handleOpenPreview}
            >
              <Eye size={13} /> {previewBusy ? 'Loading…' : 'Preview'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleOpenWebInvoices}>
              <ExternalLink size={13} /> Web App
            </button>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={resetBill}>
            <Plus size={13} /> New Quick Bill
          </button>
        </div>
      )}

      <form onSubmit={handleIssueInvoice} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Customer Picker */}
        <div className="card">
          <div className="card-title">
            <span>Customer</span>
            <button
              type="button"
              className="link-btn"
              onClick={() => setShowNewCustomer((v) => !v)}
            >
              <UserPlus size={12} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              {showNewCustomer ? 'Close' : '+ New Customer'}
            </button>
          </div>

          {!showNewCustomer ? (
            <div className="field">
              <input
                className="input"
                placeholder={loadingCatalog ? 'Loading customers…' : 'Search customer by name, phone, GSTIN…'}
                value={customerQuery}
                onFocus={() => setShowCustomerList(true)}
                onChange={(e) => {
                  setCustomerQuery(e.target.value);
                  setSelectedCustomerId('');
                  setShowCustomerList(true);
                }}
              />
              {showCustomerList && (
                <div className="dropdown-results">
                  {filteredCustomers.length === 0 ? (
                    <div className="dropdown-option item-sub">No matching customer found</div>
                  ) : (
                    filteredCustomers.map((c) => (
                      <button
                        type="button"
                        key={c.id}
                        className="dropdown-option"
                        onClick={() => {
                          setSelectedCustomerId(String(c.id));
                          setCustomerQuery(getCustomerName(c));
                          setShowCustomerList(false);
                        }}
                      >
                        <strong>{getCustomerName(c)}</strong>
                        <span className="item-sub">
                          {[c.phone, c.gstin, c.billing_city].filter(Boolean).join(' · ') || 'No phone/GSTIN'}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
              {selectedCustomer && (
                <div className="item-sub">
                  Selected: <strong>{getCustomerName(selectedCustomer)}</strong>
                  {selectedCustomer.gstin ? ` · GSTIN ${selectedCustomer.gstin}` : ''}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <input
                className="input"
                placeholder="Customer / Business Name *"
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
              />
              <div className="row-2">
                <input
                  className="input"
                  placeholder="Phone"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="City"
                  value={newCustCity}
                  onChange={(e) => setNewCustCity(e.target.value)}
                />
              </div>
              <input
                className="input"
                placeholder="GSTIN (Optional)"
                value={newCustGstin}
                onChange={(e) => setNewCustGstin(e.target.value.toUpperCase())}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={creatingCustomer || newCustName.trim().length < 2}
                onClick={handleQuickCreateCustomer}
              >
                {creatingCustomer ? 'Saving…' : 'Save & Select Customer'}
              </button>
            </div>
          )}
        </div>

        {/* Line Items */}
        <div className="card">
          <div className="card-title">
            <span>Line Items ({lines.length})</span>
            <button
              type="button"
              className="link-btn"
              onClick={() => setShowNewProduct((v) => !v)}
            >
              {showNewProduct ? 'Close' : '+ New Product'}
            </button>
          </div>

          {showNewProduct && (
            <div className="list-item" style={{ background: 'var(--bg)' }}>
              <div className="item-title">Quick Create Product</div>
              <input
                className="input"
                placeholder="Product Name *"
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
              />
              <div className="row-2">
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Rate (₹)"
                  value={newProdPrice}
                  onChange={(e) => setNewProdPrice(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="HSN / SAC"
                  value={newProdHsn}
                  onChange={(e) => setNewProdHsn(e.target.value)}
                />
              </div>
              <div className="field-label">
                <span>
                  GST Rate:{' '}
                  <select
                    className="select"
                    style={{ width: 'auto', display: 'inline-block', padding: '2px 6px' }}
                    value={newProdGst}
                    onChange={(e) => setNewProdGst(Number(e.target.value))}
                  >
                    {GST_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}% GST
                      </option>
                    ))}
                  </select>
                </span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setNewProdInclusive((v) => !v)}
                >
                  {newProdInclusive ? 'Includes GST ✓' : '+ Exclude GST'}
                </button>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={creatingProduct || newProdName.trim().length < 2}
                onClick={handleQuickCreateProduct}
              >
                {creatingProduct ? 'Saving…' : 'Save & Add to Bill'}
              </button>
            </div>
          )}

          {lines.map((line, idx) => (
            <div key={line.key} className="list-item">
              <div className="list-item-head">
                <input
                  className="input"
                  placeholder={`Item ${idx + 1} (search product or type name)`}
                  value={line.productName}
                  onFocus={() => {
                    setProductSearchIndex(idx);
                    setProductSearchTerm(line.productName);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLines((prev) =>
                      prev.map((l, i) =>
                        i === idx ? { ...l, productName: val, productId: null } : l
                      )
                    );
                    setProductSearchIndex(idx);
                    setProductSearchTerm(val);
                  }}
                />
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Remove line"
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              {productSearchIndex === idx && filteredProducts.length > 0 && (
                <div className="dropdown-results">
                  {filteredProducts.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      className="dropdown-option"
                      onClick={() => handlePickProduct(idx, p)}
                    >
                      <strong>{p.name}</strong>
                      <span className="item-sub">
                        {formatMoney(resolveProductPrice(p), currency)} · GST {p.tax_rate ?? 0}%
                        {p.hsn_sac ? ` · HSN ${p.hsn_sac}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="row-3">
                <div className="field">
                  <span className="field-label">Qty</span>
                  <input
                    className="input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l))
                      )
                    }
                  />
                </div>
                <div className="field">
                  <span className="field-label">Rate ({currency.trim()})</span>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) => (i === idx ? { ...l, unitPrice: e.target.value } : l))
                      )
                    }
                  />
                </div>
                <div className="field">
                  <span className="field-label">GST</span>
                  <select
                    className="select"
                    value={line.taxRate}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, taxRate: Number(e.target.value) } : l
                        )
                      )
                    }
                  >
                    {GST_RATES.map((r) => (
                      <option key={r} value={r}>
                        {r}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-label">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    setLines((prev) =>
                      prev.map((l, i) =>
                        i === idx ? { ...l, isTaxInclusive: !l.isTaxInclusive } : l
                      )
                    )
                  }
                >
                  {line.isTaxInclusive ? 'Price includes GST ✓' : 'Price excludes GST (change)'}
                </button>
                <span>
                  {formatMoney(
                    (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
                    currency
                  )}
                </span>
              </div>
            </div>
          ))}

          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => setLines((prev) => [...prev, createEmptyLine()])}
          >
            <Plus size={13} /> Add Another Item
          </button>
        </div>

        {/* Discount & Payment */}
        <div className="card">
          <div className="card-title">Discount & Collection</div>
          <div className="row-2">
            <div className="field">
              <span className="field-label">
                <span>Discount</span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    setDiscountType((prev) => (prev === 'AMOUNT' ? 'PERCENT' : 'AMOUNT'))
                  }
                >
                  {discountType === 'AMOUNT' ? '₹' : '%'}
                </button>
              </span>
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                placeholder={discountType === 'AMOUNT' ? '0.00' : '0 %'}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>

            <div className="field">
              <span className="field-label">Paid Now</span>
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
              />
            </div>
          </div>

          <div className="row-2">
            <div className="field">
              <span className="field-label">Mode</span>
              <select
                className="select"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
              >
                {PAYMENT_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <span className="field-label">Notes</span>
              <input
                className="input"
                placeholder="Optional note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="divider" />
          <div className="totals-row">
            <span className="item-sub">Taxable Subtotal</span>
            <span>{formatMoney(summary.subtotal, currency)}</span>
          </div>
          <div className="totals-row">
            <span className="item-sub">GST</span>
            <span>{formatMoney(summary.taxTotal, currency)}</span>
          </div>
          {summary.extraDiscount > 0 && (
            <div className="totals-row">
              <span className="item-sub">Extra Discount</span>
              <span>-{formatMoney(summary.extraDiscount, currency)}</span>
            </div>
          )}
          <div className="totals-row totals-grand">
            <span>Grand Total</span>
            <span>{formatMoney(summary.grandTotal, currency)}</span>
          </div>
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          <Receipt size={15} /> {saving ? 'Issuing Invoice…' : 'Create & Issue Invoice'}
        </button>
      </form>

      {previewDoc && (
        <SandboxPreviewModal
          title={previewDoc.title}
          html={previewDoc.html}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
}
