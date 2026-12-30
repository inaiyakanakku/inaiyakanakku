import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Ban,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Plus,
  Search,
  Trash2,
  UserPlus,
  PackagePlus,
  X,
} from 'lucide-react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { WebView } from 'react-native-webview';
import { API_BASE_URL, apiRequest, extractArray, MobileCompany } from '../api/client';
import {
  cachedFetchList,
  generateOfflineTempId,
  isTempOfflineId,
  mutateWithOfflineQueue,
  readCachedResource,
  writeCachedResource,
} from '../offline/syncEngine';
import { formatMoney, formatShortDate, useAppTheme } from '../theme';
import {
  buildMobileInvoiceDocumentData,
  normalizeMobileInvoiceForDocument,
  parseMobileInvoiceItems,
} from '../utils/invoiceDocumentPayload';
import {
  CustomerFormModal,
  DropdownButton,
  GST_RATES,
  PickerOption,
  ProductFormModal,
  SearchablePickerModal,
} from '../components/QuickForms';

interface InvoicesScreenProps {
  company: MobileCompany;
  openInvoiceId?: string | null;
  openCreateTrigger?: number;
  refreshSignal?: number;
  onClearOpenInvoice?: () => void;
  onGoCatalog?: (sub: 'customers' | 'products', openAdd?: boolean) => void;
  onOpenCustomer?: (customerId?: string | null, customerName?: string | null) => void;
  onDataChanged?: () => void;
}

interface DraftLineItem {
  productId?: string | null;
  productName: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  isTaxInclusive?: boolean;
}

type InvoiceSubModal =
  | null
  | 'customerPicker'
  | 'productPicker'
  | 'customerForm'
  | 'productForm';

const STATUS_FILTERS = ['ALL', 'ISSUED', 'PAID', 'PARTIALLY_PAID', 'OVERDUE', 'CANCELLED'] as const;

function getCustomerLabel(c: any): string {
  return c?.display_name || c?.legal_name || c?.name || 'Customer';
}

function getProductLabel(p: any): string {
  return p?.name || p?.product_name || 'Item';
}

function getProductRate(p: any): number {
  const val =
    p?.pricingProfile?.unit_rate ??
    p?.pricingProfile?.unitRate ??
    p?.selling_price ??
    p?.unit_rate ??
    0;
  return Number.isFinite(Number(val)) ? Number(val) : 0;
}

function getProductUnit(p: any): string {
  return p?.pricingProfile?.unit_label || p?.unit_of_measure || 'PCS';
}

export function InvoicesScreen({
  company,
  openInvoiceId,
  openCreateTrigger = 0,
  refreshSignal = 0,
  onClearOpenInvoice,
  onGoCatalog,
  onOpenCustomer,
  onDataChanged,
}: InvoicesScreenProps) {
  const { colors } = useAppTheme();

  const [invoices, setInvoices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Detail modal state
  const [detailInvoice, setDetailInvoice] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'UPI' | 'BANK_TRANSFER' | 'CASH'>('UPI');
  const [payBusy, setPayBusy] = useState(false);

  // Template preview & PDF download state
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('default');
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState(false);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [subModal, setSubModal] = useState<InvoiceSubModal>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerNameInput, setCustomerNameInput] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [itemNameInput, setItemNameInput] = useState('');
  const [qtyInput, setQtyInput] = useState('1');
  const [rateInput, setRateInput] = useState('');
  const [taxRateInput, setTaxRateInput] = useState<number>(0);
  const [unitInput, setUnitInput] = useState<string>('PCS');
  const [taxInclusiveInput, setTaxInclusiveInput] = useState<boolean>(false);
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([]);
  const [discountMode, setDiscountMode] = useState<'FLAT' | 'PERCENT'>('FLAT');
  const [discountInput, setDiscountInput] = useState('');
  const [amountPaidInput, setAmountPaidInput] = useState('');
  const [paymentModeInput, setPaymentModeInput] = useState<'UPI' | 'BANK_TRANSFER' | 'CASH'>('UPI');
  const [notesInput, setNotesInput] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;
  const webOrigin = API_BASE_URL.replace(/\/api\/v1$/, '') || 'https://www.inaiyakanakku.com';

  const transitionSubModal = (next: InvoiceSubModal) => {
    if (subModal && next) {
      setSubModal(null);
      setTimeout(() => setSubModal(next), 120);
    } else {
      setSubModal(next);
    }
  };

  const applySelectedCustomer = (c: any) => {
    if (!c) return;
    setSelectedCustomerId(c.id || '');
    setCustomerNameInput(getCustomerLabel(c));
    const custDisc = Math.min(
      100,
      Math.max(0, Number(c.default_discount_percent ?? 0) || 0)
    );
    setDiscountMode('PERCENT');
    setDiscountInput(String(custDisc));
  };

  const applySelectedProduct = (p: any) => {
    if (!p) return;
    setSelectedProductId(p.id || '');
    setItemNameInput(getProductLabel(p));
    setUnitInput(getProductUnit(p));
    setRateInput(String(getProductRate(p)));
    const rate = Number(p.tax_rate || 0);
    setTaxRateInput(rate);
    setTaxInclusiveInput(rate > 0 ? Boolean(p.is_tax_inclusive) : false);
  };

  const loadInvoices = useCallback(async () => {
    setListError(null);
    try {
      const { items } = await cachedFetchList(
        company.id,
        'invoices',
        '/invoices?limit=100',
        'invoice'
      );
      setInvoices(items);
    } catch (err: any) {
      setListError(err?.message || 'Unable to load invoices.');
      setInvoices([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [company.id]);

  useEffect(() => {
    setLoading(true);
    loadInvoices();
  }, [company.id, refreshSignal, loadInvoices]);

  const openInvoiceDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      setDetailInvoice({ id });
      setPreviewHtml(null);
      setPreviewOpen(false);
      setTemplatePickerOpen(false);

      const listMatch = invoices.find((inv) => String(inv.id) === String(id)) || null;
      const cachedDetail = await readCachedResource<any>(company.id, `invoice_detail_${id}`);
      const fallback = cachedDetail || listMatch;

      if (isTempOfflineId(id)) {
        if (fallback) {
          setDetailInvoice(fallback);
        } else {
          Alert.alert('Offline Invoice', 'Saved locally and queued for sync.');
          setDetailInvoice(null);
        }
        setDetailLoading(false);
        return;
      }

      try {
        const [full, tmplRes] = await Promise.all([
          apiRequest(`/invoices/${id}`),
          cachedFetchList(company.id, 'templates_invoices', '/templates?module=INVOICES').catch(
            () => ({ items: [] as any[] })
          ),
        ]);
        setDetailInvoice(full);
        void writeCachedResource(company.id, `invoice_detail_${id}`, full);
        const tList = tmplRes.items;
        setTemplates(tList);
        if (tList.length > 0) {
          const def = tList.find((t: any) => t.is_default) || tList[0];
          setSelectedTemplateId((prev) =>
            tList.some((t: any) => String(t.id) === String(prev)) ? prev : String(def.id)
          );
        } else {
          setSelectedTemplateId('default');
        }
      } catch (err: any) {
        if (fallback) {
          setDetailInvoice(fallback);
        } else {
          Alert.alert('Error', err?.message || 'Failed to load invoice details.');
          setDetailInvoice(null);
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [company.id, invoices]
  );

  const prepareTemplateHtml = useCallback(
    (rawHtml: string) => {
      const withAbsUrls = rawHtml
        .replace(/(src|href)=(["'])\/(?!\/)/gi, `$1=$2${webOrigin}/`)
        .replace(/url\((["']?)\/(?!\/)/gi, `url($1${webOrigin}/`);
      if (/<meta[^>]*name=["']viewport["']/i.test(withAbsUrls)) {
        return withAbsUrls;
      }
      if (/<head[^>]*>/i.test(withAbsUrls)) {
        return withAbsUrls.replace(
          /<head[^>]*>/i,
          (m) => `${m}<meta name="viewport" content="width=device-width, initial-scale=1.0" />`
        );
      }
      return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head><body>${withAbsUrls}</body></html>`;
    },
    [webOrigin]
  );

  const buildFallbackInvoiceHtml = useCallback(() => {
    const inv = detailInvoice || {};
    const summary = normalizeMobileInvoiceForDocument(inv);
    const esc = (v: any) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const rowsHtml = summary.normalizedItems
      .map(
        (it, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${esc(it.name)}</strong></td>
            <td style="text-align:right">${esc(it.qty)} ${esc(it.unit)}</td>
            <td style="text-align:right">${esc(formatMoney(it.rate, currency))}</td>
            <td style="text-align:right">${esc(it.taxRate)}%${it.isTaxInclusive && it.taxRate > 0 ? ' (Incl.)' : ''}</td>
            <td style="text-align:right"><strong>${esc(formatMoney(it.lineTotal, currency))}</strong></td>
          </tr>`
      )
      .join('');
    const roundOffStr =
      summary.roundOffAmount !== 0
        ? `<div><span>Round Off</span><strong>${summary.roundOffAmount >= 0 ? '+' : '-'}${esc(formatMoney(Math.abs(summary.roundOffAmount), currency))}</strong></div>`
        : '';
    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #11221c; margin: 24px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #047857; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { font-size: 20px; font-weight: 800; color: #047857; }
    .invTitle { font-size: 18px; font-weight: 800; text-align: right; }
    .meta { font-size: 12px; color: #4b5563; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
    th { background: #ecfdf5; color: #065f46; text-align: left; padding: 8px; border-bottom: 1px solid #a7f3d0; }
    td { padding: 8px; border-bottom: 1px solid #e5e7eb; }
    .totals { margin-top: 18px; margin-left: auto; width: 260px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
    .grand { font-size: 16px; font-weight: 800; color: #047857; border-top: 2px solid #047857; padding-top: 8px; margin-top: 6px; }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <div class="brand">${esc(company.displayName || company.legalName)}</div>
      <div class="meta">Bill To: <strong>${esc(summary.customerName)}</strong></div>
      ${summary.customerPhone ? `<div class="meta">Phone: ${esc(summary.customerPhone)}</div>` : ''}
      ${summary.customerGstin ? `<div class="meta">GSTIN: ${esc(summary.customerGstin)}</div>` : ''}
    </div>
    <div>
      <div class="invTitle">TAX INVOICE</div>
      <div class="meta" style="text-align:right">#${esc(inv.invoice_number || '')}</div>
      <div class="meta" style="text-align:right">Date: ${esc(formatShortDate(inv.issue_date))}</div>
      <div class="meta" style="text-align:right">Status: ${esc(inv.status || 'ISSUED')}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Item</th>
        <th style="text-align:right">Qty</th>
        <th style="text-align:right">Rate</th>
        <th style="text-align:right">GST</th>
        <th style="text-align:right">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    ${
      summary.hasTaxInclusiveItems
        ? `<div><span>Total Amount (Incl. GST)</span><strong>${esc(formatMoney(summary.grossTotalInclGstAmount, currency))}</strong></div>`
        : ''
    }
    ${
      summary.totalDiscount > 0
        ? `<div><span>Discount</span><strong>-${esc(formatMoney(summary.totalDiscount, currency))}</strong></div>`
        : ''
    }
    <div><span>${summary.hasTaxInclusiveItems ? 'Taxable Total' : 'Subtotal'}</span><strong>${esc(formatMoney(summary.subtotalAmount, currency))}</strong></div>
    <div><span>Tax Total</span><strong>${esc(formatMoney(summary.effectiveTaxTotal, currency))}</strong></div>
    ${roundOffStr}
    <div class="grand"><span>Grand Total</span><span>${esc(formatMoney(summary.grandTotal, currency))}</span></div>
    <div><span>Amount Paid</span><strong>${esc(formatMoney(summary.amountPaidAmount, currency))}</strong></div>
    <div><span>Balance Due</span><strong>${esc(formatMoney(summary.netAmountPayable, currency))}</strong></div>
  </div>
</body>
</html>`;
  }, [detailInvoice, company, currency]);

  const fetchRenderedInvoiceHtml = useCallback(
    async (tmplId?: string) => {
      if (!detailInvoice?.id) throw new Error('Invoice not loaded');
      if (isTempOfflineId(detailInvoice.id) || detailInvoice.__offlinePending) {
        return buildFallbackInvoiceHtml();
      }
      const targetId = tmplId || selectedTemplateId || 'default';
      try {
        const data = await apiRequest<{ html?: string; rendered_html?: string }>(
          `/templates/${encodeURIComponent(targetId)}/preview`,
          {
            method: 'POST',
            body: JSON.stringify({
              entityId: detailInvoice.id,
              moduleApiName: 'invoices',
              data: buildMobileInvoiceDocumentData(detailInvoice),
            }),
          }
        );
        const raw = data?.rendered_html || data?.html || '';
        if (raw) return prepareTemplateHtml(raw);
      } catch (err: any) {
        if (targetId === 'default' || templates.length === 0 || err?.status === 404) {
          return buildFallbackInvoiceHtml();
        }
        throw err;
      }
      return buildFallbackInvoiceHtml();
    },
    [detailInvoice, selectedTemplateId, templates.length, prepareTemplateHtml, buildFallbackInvoiceHtml]
  );

  const handleOpenPreview = async (tmplIdOverride?: string) => {
    setPreviewBusy(true);
    try {
      const html = await fetchRenderedInvoiceHtml(tmplIdOverride);
      setPreviewHtml(html);
      setPreviewOpen(true);
    } catch (err: any) {
      Alert.alert('Preview Failed', err?.message || 'Unable to generate invoice preview.');
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleDownloadPdf = async (tmplIdOverride?: string) => {
    setDownloadBusy(true);
    try {
      const html = previewHtml && !tmplIdOverride ? previewHtml : await fetchRenderedInvoiceHtml(tmplIdOverride);
      setPreviewHtml(html);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: `${detailInvoice?.invoice_number || 'Invoice'}.pdf`,
        });
      } else {
        await Print.printAsync({ html });
      }
    } catch (err: any) {
      Alert.alert('Download Failed', err?.message || 'Unable to generate PDF.');
    } finally {
      setDownloadBusy(false);
    }
  };

  useEffect(() => {
    if (openInvoiceId) {
      openInvoiceDetail(openInvoiceId);
      onClearOpenInvoice?.();
    }
  }, [openInvoiceId, openInvoiceDetail, onClearOpenInvoice]);

  const openCreateModal = useCallback(async () => {
    setCreateOpen(true);
    setSubModal(null);
    setCatalogLoading(true);
    setCatalogError(null);
    setSelectedCustomerId('');
    setCustomerNameInput('');
    setSelectedProductId('');
    setItemNameInput('');
    setQtyInput('1');
    setRateInput('');
    setTaxRateInput(0);
    setUnitInput('PCS');
    setTaxInclusiveInput(false);
    setLineItems([]);
    setDiscountMode('PERCENT');
    setDiscountInput('0');
    setAmountPaidInput('');
    setNotesInput('');

    try {
      const [cRes, pRes] = await Promise.all([
        cachedFetchList(company.id, 'customers', '/customers?limit=200', 'customer'),
        cachedFetchList(company.id, 'products', '/products?limit=1000', 'product'),
      ]);
      const cList = cRes.items;
      const pList = pRes.items;
      setCustomers(cList);
      setProducts(pList);
      if (cList[0]) {
        applySelectedCustomer(cList[0]);
      }
      if (pList[0]) {
        applySelectedProduct(pList[0]);
      }
    } catch (err: any) {
      setCatalogError(err?.message || 'Unable to load saved customers & products.');
    } finally {
      setCatalogLoading(false);
    }
  }, [company.id]);

  useEffect(() => {
    if (openCreateTrigger > 0) {
      openCreateModal();
    }
  }, [openCreateTrigger, openCreateModal]);

  const addDraftLine = () => {
    const prod = products.find((p) => p.id === selectedProductId);
    if (!prod) {
      Alert.alert(
        'Product Required',
        'Select an existing product or create a new product with full details.'
      );
      return;
    }
    const productName = getProductLabel(prod).trim();
    const parsedQty = parseFloat(qtyInput);
    const quantity = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    const unitPrice = Math.max(0, parseFloat(rateInput) || getProductRate(prod));
    const unit = unitInput || getProductUnit(prod);
    setLineItems((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName,
        unit,
        quantity,
        unitPrice,
        taxRate: taxRateInput,
        isTaxInclusive: taxRateInput > 0 ? taxInclusiveInput : false,
      },
    ]);
    setItemNameInput('');
    setQtyInput('1');
    setRateInput('');
    setSelectedProductId('');
    setTaxRateInput(0);
    setTaxInclusiveInput(false);
  };

  const draftItemsPreview: DraftLineItem[] =
    lineItems.length > 0
      ? lineItems
      : selectedProductId
      ? [
          {
            productId: selectedProductId,
            productName: itemNameInput.trim() || 'Item',
            unit: unitInput,
            quantity:
              Number.isFinite(parseFloat(qtyInput)) && parseFloat(qtyInput) > 0
                ? parseFloat(qtyInput)
                : 1,
            unitPrice: Math.max(0, parseFloat(rateInput) || 0),
            taxRate: taxRateInput,
            isTaxInclusive: taxRateInput > 0 ? taxInclusiveInput : false,
          },
        ]
      : [];

  const totalEligibleBase = draftItemsPreview.reduce((s, it) => s + it.quantity * it.unitPrice, 0);
  const rawDiscountVal = Math.max(0, parseFloat(discountInput) || 0);
  const extraDiscountAmount =
    discountMode === 'PERCENT'
      ? Math.min(
          totalEligibleBase,
          Math.round(totalEligibleBase * (Math.min(100, rawDiscountVal) / 100) * 100) / 100
        )
      : Math.min(totalEligibleBase, rawDiscountVal);

  const hasTaxablePreview = draftItemsPreview.some((it) => it.taxRate > 0);
  let subtotalPreview = 0;
  let taxPreview = 0;
  let unappliedDiscount = 0;

  if (draftItemsPreview.length > 0) {
    if (extraDiscountAmount > 0 && hasTaxablePreview && totalEligibleBase > 0) {
      let remaining = extraDiscountAmount;
      draftItemsPreview.forEach((it, idx) => {
        const gross = it.quantity * it.unitPrice;
        const share =
          idx === draftItemsPreview.length - 1
            ? Math.min(gross, Math.round(remaining * 100) / 100)
            : Math.min(gross, Math.round(extraDiscountAmount * (gross / totalEligibleBase) * 100) / 100);
        remaining = Math.max(0, Math.round((remaining - share) * 100) / 100);
        const postBase = Math.max(0, gross - share);
        if (it.taxRate <= 0) {
          subtotalPreview += postBase;
        } else if (it.isTaxInclusive) {
          const taxable = postBase / (1 + it.taxRate / 100);
          subtotalPreview += taxable;
          taxPreview += postBase - taxable;
        } else {
          subtotalPreview += postBase;
          taxPreview += postBase * (it.taxRate / 100);
        }
      });
    } else {
      draftItemsPreview.forEach((it) => {
        const gross = it.quantity * it.unitPrice;
        if (it.taxRate <= 0) {
          subtotalPreview += gross;
        } else if (it.isTaxInclusive) {
          const taxable = gross / (1 + it.taxRate / 100);
          subtotalPreview += taxable;
          taxPreview += gross - taxable;
        } else {
          subtotalPreview += gross;
          taxPreview += gross * (it.taxRate / 100);
        }
      });
      unappliedDiscount = extraDiscountAmount;
    }
  }
  const grandTotalPreview = Math.max(0, Math.round(subtotalPreview + taxPreview - unappliedDiscount));

  const handleCreateInvoice = async () => {
    const custObj = customers.find((c) => c.id === selectedCustomerId);
    if (!custObj) {
      Alert.alert(
        'Customer Required',
        'Please choose an existing customer or add a new customer with full details.'
      );
      return;
    }
    const finalCustomerName = getCustomerLabel(custObj).trim();
    if (draftItemsPreview.length === 0) {
      Alert.alert(
        'Product Required',
        'Please select or create a product with full details before issuing the invoice.'
      );
      return;
    }

    setSaving(true);
    try {
      const paidAmt = Math.max(0, parseFloat(amountPaidInput) || 0);
      const payloadBody = {
        customerId: custObj?.id || null,
        customerName: finalCustomerName,
        extraDiscount: extraDiscountAmount,
        amountPaid: paidAmt,
        paymentMode: paymentModeInput,
        notes: notesInput.trim(),
        items: draftItemsPreview.map((it) => ({
          productId: it.productId || null,
          productName: it.productName,
          unit: it.unit || 'PCS',
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          taxRate: it.taxRate,
          isTaxInclusive: Boolean(it.isTaxInclusive),
        })),
      };
      const tempId = generateOfflineTempId('invoice');
      const provisionalNumber = `OFFLINE-${tempId.slice(-5).toUpperCase()}`;
      const provisionalStatus =
        paidAmt >= grandTotalPreview
          ? 'PAID'
          : paidAmt > 0
          ? 'PARTIALLY_PAID'
          : 'ISSUED';
      const optimisticInvoice = {
        id: tempId,
        invoice_number: provisionalNumber,
        customer_id: custObj?.id || null,
        customer_name: finalCustomerName,
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: new Date().toISOString().slice(0, 10),
        subtotal: Math.round(subtotalPreview * 100) / 100,
        tax_total: Math.round(taxPreview * 100) / 100,
        discount_total: extraDiscountAmount,
        extra_discount: extraDiscountAmount,
        discount_amount: unappliedDiscount,
        grand_total: grandTotalPreview,
        amount_paid: paidAmt,
        balance_due: Math.max(0, grandTotalPreview - paidAmt),
        status: provisionalStatus,
        notes: notesInput.trim() || null,
        items: draftItemsPreview.map((it, idx) => {
          const gross = it.quantity * it.unitPrice;
          const lineTotal =
            it.isTaxInclusive || it.taxRate <= 0
              ? Math.round(gross * 100) / 100
              : Math.round(gross * (1 + it.taxRate / 100) * 100) / 100;
          return {
            id: `${tempId}_item_${idx}`,
            product_id: it.productId || null,
            description: it.productName,
            product_name: it.productName,
            unit: it.unit || 'PCS',
            quantity: it.quantity,
            unit_price: it.unitPrice,
            tax_rate: it.taxRate,
            is_tax_inclusive: Boolean(it.isTaxInclusive),
            line_total: lineTotal,
          };
        }),
      };

      const res = await mutateWithOfflineQueue<any>({
        companyId: company.id,
        entity: 'invoice',
        op: 'CREATE',
        label: `Create invoice · ${finalCustomerName}`,
        path: '/invoices',
        method: 'POST',
        body: payloadBody,
        tempId,
        optimisticRecord: optimisticInvoice,
        cacheKeyToUpdate: 'invoices',
      });

      setCreateOpen(false);
      await loadInvoices();
      onDataChanged?.();
      if (res.queued) {
        Alert.alert(
          'Saved Offline',
          `Provisional invoice ${provisionalNumber} saved locally and will sync automatically with an official bill number when online.`
        );
      } else {
        Alert.alert('Invoice Issued', `Invoice ${res.data?.invoice_number || ''} created.`);
      }
    } catch (err: any) {
      Alert.alert(
        err?.upgradeRequired ? 'Plan Limit Reached' : 'Error',
        err?.message || 'Failed to create invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRecordInvoicePayment = async () => {
    if (!detailInvoice) return;
    const amt = parseFloat(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a positive payment amount.');
      return;
    }
    setPayBusy(true);
    try {
      const allocAmt = Math.min(amt, Number(detailInvoice.balance_due || amt));
      const paymentTempId = generateOfflineTempId('payment');
      const provisionalPayNumber = `OFFLINE-PAY-${paymentTempId.slice(-4).toUpperCase()}`;
      const optimisticPayment = {
        id: paymentTempId,
        payment_number: provisionalPayNumber,
        customer_id: detailInvoice.customer_id || undefined,
        customer_name: detailInvoice.customer_name || 'Customer',
        payment_date: new Date().toISOString().slice(0, 10),
        payment_method: payMethod,
        amount: amt,
        unallocated_amount: Math.max(0, amt - allocAmt),
        invoice_number: detailInvoice.invoice_number,
        status: 'COMPLETED',
      };

      const res = await mutateWithOfflineQueue({
        companyId: company.id,
        entity: 'payment',
        op: 'CREATE',
        label: `Record payment ₹${amt} · ${detailInvoice.invoice_number}`,
        path: '/payments',
        method: 'POST',
        body: {
          customerId: detailInvoice.customer_id || undefined,
          customerName: detailInvoice.customer_name || 'Customer',
          amount: amt,
          paymentMethod: payMethod,
          allocations: [
            {
              invoiceId: detailInvoice.id,
              invoiceNumber: detailInvoice.invoice_number,
              amount: allocAmt,
            },
          ],
        },
        tempId: paymentTempId,
        optimisticRecord: optimisticPayment,
        cacheKeyToUpdate: 'payments',
      });

      setPayModalOpen(false);
      setPayAmount('');
      if (res.syncedNow) {
        await openInvoiceDetail(detailInvoice.id);
      } else {
        const nextPaid = Number(detailInvoice.amount_paid || 0) + allocAmt;
        const nextDue = Math.max(0, Number(detailInvoice.balance_due || 0) - allocAmt);
        const updatedLocal = {
          ...detailInvoice,
          amount_paid: nextPaid,
          balance_due: nextDue,
          status: nextDue <= 0 ? 'PAID' : 'PARTIALLY_PAID',
          __offlinePending: true,
        };
        setDetailInvoice(updatedLocal);
        await writeCachedResource(company.id, `invoice_detail_${detailInvoice.id}`, updatedLocal);
      }
      await loadInvoices();
      onDataChanged?.();
      Alert.alert(
        res.queued ? 'Saved Offline' : 'Payment Recorded',
        res.queued
          ? 'Payment queued locally and will sync when online.'
          : 'Invoice balance updated.'
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to record payment.');
    } finally {
      setPayBusy(false);
    }
  };

  const handleCancelInvoice = () => {
    if (!detailInvoice) return;
    Alert.alert('Cancel Invoice?', 'This will void the invoice and mark its status as CANCELLED.', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel Invoice',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await mutateWithOfflineQueue({
              companyId: company.id,
              entity: 'invoice',
              op: 'CANCEL',
              label: `Cancel invoice · ${detailInvoice.invoice_number || detailInvoice.id}`,
              path: `/invoices/${detailInvoice.id}/cancel`,
              method: 'POST',
              body: { reason: 'Cancelled via Inaiya Kanakku mobile app' },
              tempId: String(detailInvoice.id),
            });
            if (res.syncedNow) {
              await openInvoiceDetail(detailInvoice.id);
            } else {
              const updatedLocal = {
                ...detailInvoice,
                status: 'CANCELLED',
                __offlinePending: true,
              };
              setDetailInvoice(updatedLocal);
              await writeCachedResource(
                company.id,
                `invoice_detail_${detailInvoice.id}`,
                updatedLocal
              );
              Alert.alert(
                'Queued Offline',
                'Invoice cancellation saved locally and will sync when online.'
              );
            }
            await loadInvoices();
            onDataChanged?.();
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to cancel invoice.');
          }
        },
      },
    ]);
  };

  const handleDeleteInvoice = () => {
    if (!detailInvoice) return;
    Alert.alert('Delete Invoice?', 'Move this invoice to Recycle Bin?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await mutateWithOfflineQueue({
              companyId: company.id,
              entity: 'invoice',
              op: 'DELETE',
              label: `Delete invoice · ${detailInvoice.invoice_number || detailInvoice.id}`,
              path: `/invoices/${detailInvoice.id}`,
              method: 'DELETE',
              tempId: String(detailInvoice.id),
              cacheKeyToUpdate: 'invoices',
            });
            setDetailInvoice(null);
            await loadInvoices();
            onDataChanged?.();
            if (res.queued) {
              Alert.alert(
                'Queued Offline',
                'Deletion saved locally and will sync when online.'
              );
            }
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Unable to delete invoice.');
          }
        },
      },
    ]);
  };

  const filtered = invoices.filter((inv) => {
    const st = String(inv.status || 'ISSUED').toUpperCase();
    if (statusFilter !== 'ALL' && st !== statusFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      String(inv.invoice_number || '').toLowerCase().includes(q) ||
      String(inv.customer_name || '').toLowerCase().includes(q)
    );
  });

  const detailItems = detailInvoice ? parseMobileInvoiceItems(detailInvoice) : [];
  const detailSummary = detailInvoice ? normalizeMobileInvoiceForDocument(detailInvoice) : null;

  const customerPickerOptions: PickerOption[] = customers.map((c) => {
    const details = [c.phone, c.billing_city, c.gstin ? `GSTIN ${c.gstin}` : '']
      .filter(Boolean)
      .join(' · ');
    return {
      value: String(c.id),
      label: getCustomerLabel(c),
      subtitle: details || c.email || c.customer_type || 'Customer',
    };
  });

  const productPickerOptions: PickerOption[] = products.map((p) => {
    const rate = getProductRate(p);
    const unit = getProductUnit(p);
    const gst = Number(p.tax_rate || 0);
    return {
      value: String(p.id),
      label: getProductLabel(p),
      subtitle: `${formatMoney(rate, currency)} / ${unit} · ${
        gst > 0
          ? `${gst}% GST (${p.is_tax_inclusive ? 'With Tax' : 'Without Tax'})`
          : 'Without GST'
      }${p.sku ? ` · ${p.sku}` : ''}`,
    };
  });

  const selectedCustomerObj = customers.find((c) => c.id === selectedCustomerId);
  const selectedProductObj = products.find((p) => p.id === selectedProductId);

  const templatePickerOptions: PickerOption[] =
    templates.length > 0
      ? templates.map((t) => ({
          value: String(t.id),
          label: t.name || 'Invoice Template',
          subtitle: t.is_default ? 'Company Default Template' : t.output_format || 'HTML / PDF',
        }))
      : [
          {
            value: 'default',
            label: 'Default Invoice Template',
            subtitle: 'Standard GST Invoice Layout',
          },
        ];
  const selectedTemplateObj = templatePickerOptions.find(
    (t) => t.value === String(selectedTemplateId)
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={styles.topBar}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Search size={16} color={colors.muted} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search invoice # or customer..."
            placeholderTextColor={colors.muted}
          />
        </View>
        <TouchableOpacity
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
          onPress={openCreateModal}
        >
          <Plus size={18} color={colors.primaryFg} />
        </TouchableOpacity>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <TouchableOpacity
                key={st}
                style={[
                  styles.filterChip,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  active && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => setStatusFilter(st)}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: colors.muted },
                    active && { color: colors.primaryFg },
                  ]}
                >
                  {st.replace('_', ' ')}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {listError && (
        <View
          style={{
            marginHorizontal: 14,
            marginBottom: 8,
            padding: 10,
            borderRadius: 10,
            backgroundColor: colors.dangerSoft,
          }}
        >
          <Text style={{ fontSize: 12, color: colors.danger, fontWeight: '600' }}>
            {listError}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadInvoices();
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <FileText size={30} color={colors.muted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No invoices found</Text>
              <Text style={[styles.emptySub, { color: colors.muted }]}>
                Tap + in the top right to create an invoice.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const st = String(item.status || 'ISSUED').toUpperCase();
            return (
              <TouchableOpacity
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => openInvoiceDetail(item.id)}
              >
                <View style={styles.cardLeft}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[styles.invNum, { color: colors.primary }]}>
                      {item.invoice_number}
                    </Text>
                    {item.__offlinePending && (
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 5,
                          backgroundColor: colors.warningSoft,
                        }}
                      >
                        <Text style={{ fontSize: 9, fontWeight: '800', color: colors.warning }}>
                          PENDING SYNC
                        </Text>
                      </View>
                    )}
                  </View>
                  {onOpenCustomer ? (
                    <TouchableOpacity
                      onPress={(e) => {
                        e?.stopPropagation?.();
                        onOpenCustomer(
                          item.customer_org_record_id || item.customer_public_id || item.customer_id,
                          item.customer_name
                        );
                      }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 2 }}
                      hitSlop={{ top: 4, bottom: 4, left: 2, right: 6 }}
                    >
                      <Text
                        style={[
                          styles.custName,
                          { color: colors.text, textDecorationLine: 'underline', marginTop: 0 },
                        ]}
                      >
                        {item.customer_name}
                      </Text>
                      <ExternalLink size={12} color={colors.primary} />
                    </TouchableOpacity>
                  ) : (
                    <Text style={[styles.custName, { color: colors.text }]}>
                      {item.customer_name}
                    </Text>
                  )}
                  <Text style={[styles.dateText, { color: colors.muted }]}>
                    Issued {formatShortDate(item.issue_date)}
                    {Number(item.balance_due || 0) > 0
                      ? ` · Due ${formatMoney(item.balance_due, currency)}`
                      : ''}
                  </Text>
                </View>
                <View style={styles.cardRight}>
                  <Text style={[styles.amount, { color: colors.text }]}>
                    {formatMoney(item.grand_total ?? 0, currency)}
                  </Text>
                  <View
                    style={[
                      styles.badge,
                      st === 'PAID'
                        ? { backgroundColor: colors.primarySoft }
                        : st === 'OVERDUE' || st === 'CANCELLED'
                        ? { backgroundColor: colors.dangerSoft }
                        : { backgroundColor: colors.warningSoft },
                    ]}
                  >
                    <Text style={[styles.badgeText, { color: colors.text }]}>
                      {st.replace('_', ' ')}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* INVOICE VIEW / DETAIL MODAL */}
      <Modal
        visible={!!detailInvoice}
        animationType="slide"
        onRequestClose={() => setDetailInvoice(null)}
      >
        <SafeAreaView style={[styles.modalWrap, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: colors.card, borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {detailInvoice?.invoice_number || 'Invoice Details'}
            </Text>
            <TouchableOpacity onPress={() => setDetailInvoice(null)}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          {detailLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : detailInvoice ? (
            <ScrollView style={styles.modalBody} contentContainerStyle={{ paddingBottom: 36, gap: 12 }}>
              <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.detailTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    {onOpenCustomer ? (
                      <TouchableOpacity
                        onPress={() => {
                          const targetCustId =
                            detailInvoice.customer_org_record_id ||
                            detailInvoice.customer_public_id ||
                            detailInvoice.customer_id;
                          const targetCustName = detailInvoice.customer_name;
                          setDetailInvoice(null);
                          onOpenCustomer(targetCustId, targetCustName);
                        }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' }}
                      >
                        <Text
                          style={[
                            styles.detailSub,
                            { color: colors.primary, textDecorationLine: 'underline' },
                          ]}
                        >
                          {detailInvoice.customer_name}
                        </Text>
                        <ExternalLink size={14} color={colors.primary} />
                      </TouchableOpacity>
                    ) : (
                      <Text style={[styles.detailSub, { color: colors.text }]}>
                        {detailInvoice.customer_name}
                      </Text>
                    )}
                    {detailInvoice.customer_phone ? (
                      <Text style={[styles.metaSmall, { color: colors.muted }]}>
                        {detailInvoice.customer_phone}
                      </Text>
                    ) : null}
                    {detailInvoice.customer_gstin ? (
                      <Text style={[styles.metaSmall, { color: colors.muted }]}>
                        GSTIN: {detailInvoice.customer_gstin}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.badge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.badgeText, { color: colors.text }]}>
                      {String(detailInvoice.status || 'ISSUED')}
                    </Text>
                  </View>
                </View>
                <View style={styles.splitDates}>
                  <Text style={[styles.metaSmall, { color: colors.muted }]}>
                    Issue: {formatShortDate(detailInvoice.issue_date)}
                  </Text>
                  <Text style={[styles.metaSmall, { color: colors.muted }]}>
                    Due: {formatShortDate(detailInvoice.due_date)}
                  </Text>
                </View>
                {detailInvoice.billing_address ? (
                  <Text style={[styles.metaSmall, { color: colors.muted }]}>
                    {detailInvoice.billing_address}
                  </Text>
                ) : null}
              </View>

              <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.sectionHeading, { color: colors.text }]}>
                  Line Items ({detailItems.length})
                </Text>
                {detailSummary && detailSummary.normalizedItems.length === 0 ? (
                  <Text style={[styles.metaSmall, { color: colors.muted }]}>
                    No itemized lines recorded.
                  </Text>
                ) : (
                  (detailSummary?.normalizedItems || []).map((it, idx) => (
                    <View key={idx} style={[styles.itemLine, { borderTopColor: colors.divider }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemLineName, { color: colors.text }]}>
                          {it.name}
                        </Text>
                        <Text style={[styles.metaSmall, { color: colors.muted }]}>
                          Qty {it.qty} × {formatMoney(it.rate, currency)}
                          {it.taxRate > 0
                            ? it.isTaxInclusive
                              ? ` (${it.taxRate}% GST Incl.)`
                              : ` (+${it.taxRate}% GST)`
                            : ''}
                        </Text>
                      </View>
                      <Text style={[styles.itemLineAmt, { color: colors.text }]}>
                        {formatMoney(it.lineTotal, currency)}
                      </Text>
                    </View>
                  ))
                )}
              </View>

              <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                {detailSummary?.hasTaxInclusiveItems && (
                  <DetailRow
                    label="Total Amount (Incl. GST)"
                    value={formatMoney(detailSummary.grossTotalInclGstAmount, currency)}
                  />
                )}
                {(detailSummary?.totalDiscount || 0) > 0 && (
                  <DetailRow
                    label="Discount"
                    value={`-${formatMoney(detailSummary!.totalDiscount, currency)}`}
                    color={colors.primary}
                  />
                )}
                <DetailRow
                  label={detailSummary?.hasTaxInclusiveItems ? 'Taxable Total' : 'Subtotal'}
                  value={formatMoney(detailSummary?.subtotalAmount ?? detailInvoice.subtotal ?? 0, currency)}
                />
                <DetailRow
                  label="Tax Total"
                  value={formatMoney(detailSummary?.effectiveTaxTotal ?? detailInvoice.tax_total ?? 0, currency)}
                />
                {(detailSummary?.roundOffAmount || 0) !== 0 && (
                  <DetailRow
                    label="Round Off"
                    value={`${detailSummary!.roundOffAmount >= 0 ? '+' : '-'}${formatMoney(
                      Math.abs(detailSummary!.roundOffAmount),
                      currency
                    )}`}
                  />
                )}
                <DetailRow
                  label="Grand Total"
                  value={formatMoney(detailSummary?.grandTotal ?? detailInvoice.grand_total ?? 0, currency)}
                  bold
                />
                <DetailRow
                  label="Amount Paid"
                  value={formatMoney(detailSummary?.amountPaidAmount ?? detailInvoice.amount_paid ?? 0, currency)}
                  color={colors.primary}
                />
                <DetailRow
                  label="Balance Due"
                  value={formatMoney(detailSummary?.netAmountPayable ?? detailInvoice.balance_due ?? 0, currency)}
                  bold
                  color={(detailSummary?.netAmountPayable ?? Number(detailInvoice.balance_due || 0)) > 0 ? colors.warning : colors.primary}
                />
              </View>

              {/* Invoice Template Selector, Live Preview & PDF Download */}
              <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.sectionHeading, { color: colors.text }]}>
                  Invoice Template &amp; PDF
                </Text>
                <DropdownButton
                  label="Choose Template"
                  valueText={selectedTemplateObj?.label || 'Default Invoice Template'}
                  placeholder="Select invoice template..."
                  onPress={() => setTemplatePickerOpen(true)}
                />
                <View style={styles.actionRow2}>
                  <TouchableOpacity
                    style={[
                      styles.outlineDangerBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderWidth: 1,
                        borderColor: colors.primary,
                      },
                    ]}
                    onPress={() => handleOpenPreview()}
                    disabled={previewBusy || downloadBusy}
                  >
                    {previewBusy ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <>
                        <Eye size={15} color={colors.primary} />
                        <Text style={[styles.outlineBtnText, { color: colors.primary }]}>
                          Preview
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.outlineDangerBtn,
                      { backgroundColor: colors.primary },
                    ]}
                    onPress={() => handleDownloadPdf()}
                    disabled={previewBusy || downloadBusy}
                  >
                    {downloadBusy ? (
                      <ActivityIndicator size="small" color={colors.primaryFg} />
                    ) : (
                      <>
                        <Download size={15} color={colors.primaryFg} />
                        <Text style={[styles.outlineBtnText, { color: colors.primaryFg }]}>
                          Download PDF
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {Array.isArray(detailInvoice.payments) && detailInvoice.payments.length > 0 && (
                <View style={[styles.detailCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text style={[styles.sectionHeading, { color: colors.text }]}>Linked Payments</Text>
                  {detailInvoice.payments.map((p: any) => (
                    <View key={p.id} style={[styles.itemLine, { borderTopColor: colors.divider }]}>
                      <View>
                        <Text style={[styles.itemLineName, { color: colors.text }]}>
                          {p.payment_number}
                        </Text>
                        <Text style={[styles.metaSmall, { color: colors.muted }]}>
                          {p.payment_method} · {formatShortDate(p.payment_date)}
                        </Text>
                      </View>
                      <Text style={[styles.itemLineAmt, { color: colors.primary }]}>
                        {formatMoney(p.allocated_amount ?? p.total_payment_amount, currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {Number(detailInvoice.balance_due || 0) > 0 &&
                detailInvoice.status !== 'CANCELLED' && (
                  <TouchableOpacity
                    style={[styles.payBtn, { backgroundColor: colors.primary }]}
                    onPress={() => {
                      setPayAmount(String(detailInvoice.balance_due));
                      setPayModalOpen(true);
                    }}
                  >
                    <CreditCard size={16} color={colors.primaryFg} />
                    <Text style={[styles.saveBtnText, { color: colors.primaryFg }]}>
                      Record Payment ({formatMoney(detailInvoice.balance_due, currency)})
                    </Text>
                  </TouchableOpacity>
                )}

              <View style={styles.actionRow2}>
                {detailInvoice.status !== 'CANCELLED' && (
                  <TouchableOpacity
                    style={[styles.outlineDangerBtn, { backgroundColor: colors.warningSoft }]}
                    onPress={handleCancelInvoice}
                  >
                    <Ban size={15} color={colors.warning} />
                    <Text style={[styles.outlineBtnText, { color: colors.warning }]}>
                      Cancel Invoice
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.deleteBtn, { backgroundColor: colors.dangerSoft }]}
                  onPress={handleDeleteInvoice}
                >
                  <Trash2 size={15} color={colors.danger} />
                  <Text style={[styles.outlineBtnText, { color: colors.danger }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : null}

          {/* Template Picker Modal */}
          <SearchablePickerModal
            visible={templatePickerOpen}
            title="Select Invoice Template"
            searchPlaceholder="Search templates..."
            options={templatePickerOptions}
            selectedValue={String(selectedTemplateId)}
            emptyText="No templates found."
            onSelect={(opt) => {
              setSelectedTemplateId(opt.value);
              setPreviewHtml(null);
            }}
            onClose={() => setTemplatePickerOpen(false)}
          />

          {/* Full-screen HTML Template Preview + Download Modal */}
          <Modal
            visible={previewOpen}
            animationType="slide"
            onRequestClose={() => setPreviewOpen(false)}
          >
            <SafeAreaView style={[styles.modalWrap, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
              <View
                style={[
                  styles.modalHeader,
                  { backgroundColor: colors.card, borderBottomColor: colors.border },
                ]}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.modalTitle, { color: colors.text }]} numberOfLines={1}>
                    {detailInvoice?.invoice_number || 'Preview'}
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.muted }} numberOfLines={1}>
                    {selectedTemplateObj?.label || 'Template Preview'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    style={[
                      styles.inlineNewPill,
                      { backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 7 },
                    ]}
                    onPress={() => handleDownloadPdf()}
                    disabled={downloadBusy}
                  >
                    {downloadBusy ? (
                      <ActivityIndicator size="small" color={colors.primaryFg} />
                    ) : (
                      <>
                        <Download size={14} color={colors.primaryFg} />
                        <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryFg }}>
                          Download PDF
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setPreviewOpen(false)}>
                    <X size={22} color={colors.text} />
                  </TouchableOpacity>
                </View>
              </View>
              {previewHtml ? (
                <WebView
                  originWhitelist={['*']}
                  source={{ html: previewHtml, baseUrl: webOrigin }}
                  style={{ flex: 1, backgroundColor: '#FFFFFF' }}
                  scalesPageToFit
                />
              ) : (
                <View style={styles.center}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              )}
            </SafeAreaView>
          </Modal>

          {/* Inline Record Payment Sheet */}
          <Modal
            visible={payModalOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setPayModalOpen(false)}
          >
            <View style={styles.overlayBackdrop}>
              <View style={[styles.overlayCard, { backgroundColor: colors.card }]}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Record Payment</Text>
                <Text style={[styles.label, { color: colors.text }]}>Amount ({currency})</Text>
                <TextInput
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                  ]}
                  value={payAmount}
                  onChangeText={setPayAmount}
                  keyboardType="numeric"
                />
                <Text style={[styles.label, { color: colors.text }]}>Method</Text>
                <View style={styles.rateRow}>
                  {(['UPI', 'BANK_TRANSFER', 'CASH'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[
                        styles.chip,
                        { backgroundColor: colors.inputBg, borderColor: colors.border },
                        payMethod === m && {
                          backgroundColor: colors.primary,
                          borderColor: colors.primary,
                        },
                      ]}
                      onPress={() => setPayMethod(m)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: colors.text },
                          payMethod === m && { color: colors.primaryFg },
                        ]}
                      >
                        {m.replace('_', ' ')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.overlayBtns}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        flex: 1,
                        alignItems: 'center',
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => setPayModalOpen(false)}
                  >
                    <Text style={[styles.chipText, { color: colors.text }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.saveBtn,
                      { flex: 1, marginTop: 0, height: 40, backgroundColor: colors.primary },
                    ]}
                    onPress={handleRecordInvoicePayment}
                    disabled={payBusy}
                  >
                    <Text style={[styles.saveBtnText, { color: colors.primaryFg }]}>
                      {payBusy ? 'Saving...' : 'Confirm'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        </SafeAreaView>
      </Modal>

      {/* CREATE INVOICE MODAL */}
      <Modal
        visible={createOpen}
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <SafeAreaView style={[styles.modalWrap, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View
              style={[
                styles.modalHeader,
                { backgroundColor: colors.card, borderBottomColor: colors.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>New Invoice</Text>
              <TouchableOpacity onPress={() => setCreateOpen(false)}>
                <X size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={{ paddingBottom: 36 }}
              keyboardShouldPersistTaps="handled"
            >
              {catalogLoading && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.helperText, { color: colors.muted }]}>
                    Loading saved customers and products...
                  </Text>
                </View>
              )}
              {catalogError && (
                <Text style={[styles.helperText, { color: colors.danger }]}>{catalogError}</Text>
              )}

              {/* CUSTOMER DROPDOWN + CREATE NEW */}
              <View style={styles.fieldHeaderRow}>
                <Text style={[styles.label, { color: colors.text, marginTop: 6, marginBottom: 0 }]}>
                  Customer *
                </Text>
                <TouchableOpacity
                  style={[styles.inlineNewPill, { backgroundColor: colors.primarySoft }]}
                  onPress={() => transitionSubModal('customerForm')}
                >
                  <UserPlus size={12} color={colors.primary} />
                  <Text style={[styles.inlineNewText, { color: colors.primary }]}>
                    + New Customer
                  </Text>
                </TouchableOpacity>
              </View>

              <DropdownButton
                valueText={
                  selectedCustomerObj
                    ? `${getCustomerLabel(selectedCustomerObj)}${
                        selectedCustomerObj.phone ? ` · ${selectedCustomerObj.phone}` : ''
                      }`
                    : ''
                }
                placeholder={
                  customers.length > 0
                    ? 'Tap to select customer...'
                    : 'No customers available — tap to create new'
                }
                onPress={() => transitionSubModal('customerPicker')}
              />

              {selectedCustomerObj ? (
                <Text style={[styles.helperText, { color: colors.muted, marginTop: 4 }]}>
                  {[selectedCustomerObj.billing_city, selectedCustomerObj.billing_state, selectedCustomerObj.gstin ? `GSTIN ${selectedCustomerObj.gstin}` : '']
                    .filter(Boolean)
                    .join(' · ') || 'Saved customer selected'}
                </Text>
              ) : !catalogLoading && customers.length === 0 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                  <Text style={{ fontSize: 11.5, color: colors.muted, flex: 1 }}>
                    No customers found yet. Tap dropdown or + New Customer.
                  </Text>
                  {onGoCatalog && (
                    <TouchableOpacity
                      onPress={() => {
                        setCreateOpen(false);
                        onGoCatalog('customers', true);
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary }}>
                        Customers Page →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ) : null}

              {/* PRODUCT DROPDOWN + CREATE NEW */}
              <View style={[styles.fieldHeaderRow, { marginTop: 14 }]}>
                <Text style={[styles.label, { color: colors.text, marginTop: 0, marginBottom: 0 }]}>
                  Product / Item *
                </Text>
                <TouchableOpacity
                  style={[styles.inlineNewPill, { backgroundColor: colors.primarySoft }]}
                  onPress={() => transitionSubModal('productForm')}
                >
                  <PackagePlus size={12} color={colors.primary} />
                  <Text style={[styles.inlineNewText, { color: colors.primary }]}>
                    + New Product
                  </Text>
                </TouchableOpacity>
              </View>

              <DropdownButton
                valueText={
                  selectedProductObj
                    ? `${getProductLabel(selectedProductObj)} (${formatMoney(
                        getProductRate(selectedProductObj),
                        currency
                      )} / ${getProductUnit(selectedProductObj)})`
                    : ''
                }
                placeholder={
                  products.length > 0
                    ? 'Tap to select product...'
                    : 'No products available — tap to create new'
                }
                onPress={() => transitionSubModal('productPicker')}
              />

              {!catalogLoading && products.length === 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
                  <Text style={{ fontSize: 11.5, color: colors.muted, flex: 1 }}>
                    No products found yet. Tap dropdown or + New Product.
                  </Text>
                  {onGoCatalog && (
                    <TouchableOpacity
                      onPress={() => {
                        setCreateOpen(false);
                        onGoCatalog('products', true);
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary }}>
                        Products Page →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={[styles.label, { color: colors.text }]}>Quantity</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                    value={qtyInput}
                    onChangeText={setQtyInput}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.label, { color: colors.text }]}>Unit Price ({currency})</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                    value={rateInput}
                    onChangeText={setRateInput}
                    keyboardType="numeric"
                    placeholder="0.00"
                    placeholderTextColor={colors.muted}
                  />
                </View>
              </View>

              <View style={styles.fieldHeaderRow}>
                <Text style={[styles.label, { color: colors.text, marginTop: 14, marginBottom: 0 }]}>
                  GST Rate (%)
                </Text>
                {taxRateInput > 0 && (
                  <TouchableOpacity onPress={() => setTaxInclusiveInput((v) => !v)}>
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.primary, marginTop: 14 }}>
                      {taxInclusiveInput ? 'With Tax (Incl.) · Tap to switch' : 'Without Tax (Excl.) · Tap to switch'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
              <View style={styles.rateRow}>
                {GST_RATES.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.chip,
                      { backgroundColor: colors.card, borderColor: colors.border },
                      taxRateInput === r && {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      },
                    ]}
                    onPress={() => {
                      setTaxRateInput(r);
                      if (r === 0) setTaxInclusiveInput(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: colors.text },
                        taxRateInput === r && { color: colors.primaryFg },
                      ]}
                    >
                      {r === 0 ? 'No GST (0%)' : `${r}%`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[
                  styles.addLineBtn,
                  { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                ]}
                onPress={addDraftLine}
              >
                <Plus size={15} color={colors.primary} />
                <Text style={[styles.addLineText, { color: colors.primary }]}>
                  Add Item to Invoice ({lineItems.length} added)
                </Text>
              </TouchableOpacity>

              {lineItems.length > 0 && (
                <View
                  style={[
                    styles.detailCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  {lineItems.map((it, idx) => (
                    <View key={idx} style={[styles.itemLine, { borderTopColor: colors.divider }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemLineName, { color: colors.text }]}>
                          {it.productName}
                        </Text>
                        <Text style={[styles.metaSmall, { color: colors.muted }]}>
                          {it.quantity} {it.unit || 'PCS'} × {formatMoney(it.unitPrice, currency)} (
                          {it.taxRate > 0
                            ? `${it.isTaxInclusive ? 'Incl.' : '+'} ${it.taxRate}% GST`
                            : 'Without GST'}
                          )
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          setLineItems((prev) => prev.filter((_, index) => index !== idx))
                        }
                      >
                        <X size={16} color={colors.danger} />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {/* OVERALL BILL DISCOUNT */}
              <View style={styles.fieldHeaderRow}>
                <Text style={[styles.label, { color: colors.text, marginTop: 10, marginBottom: 0 }]}>
                  Overall Bill Discount ({discountMode === 'FLAT' ? currency : '%'})
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                  {(['FLAT', 'PERCENT'] as const).map((m) => {
                    const active = discountMode === m;
                    return (
                      <TouchableOpacity
                        key={m}
                        style={[
                          styles.inlineNewPill,
                          {
                            backgroundColor: active ? colors.primary : colors.card,
                            borderWidth: 1,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                        onPress={() => setDiscountMode(m)}
                      >
                        <Text
                          style={[
                            styles.inlineNewText,
                            { color: active ? colors.primaryFg : colors.text },
                          ]}
                        >
                          {m === 'FLAT' ? `${currency} Flat` : '% Off'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={discountInput}
                onChangeText={setDiscountInput}
                keyboardType="numeric"
                placeholder={discountMode === 'FLAT' ? `0 (${currency} Optional)` : '0 (% Optional)'}
                placeholderTextColor={colors.muted}
              />

              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={[styles.label, { color: colors.text }]}>
                    Amount Paid Now ({currency})
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                    value={amountPaidInput}
                    onChangeText={setAmountPaidInput}
                    keyboardType="numeric"
                    placeholder="0 (Optional)"
                    placeholderTextColor={colors.muted}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={[styles.label, { color: colors.text }]}>Payment Mode</Text>
                  <TouchableOpacity
                    style={[
                      styles.input,
                      {
                        justifyContent: 'center',
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() =>
                      setPaymentModeInput((m) =>
                        m === 'UPI' ? 'BANK_TRANSFER' : m === 'BANK_TRANSFER' ? 'CASH' : 'UPI'
                      )
                    }
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
                      {paymentModeInput.replace('_', ' ')} (Tap)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View
                style={[
                  styles.detailCard,
                  { marginTop: 14, backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <DetailRow label="Subtotal" value={formatMoney(subtotalPreview, currency)} />
                {extraDiscountAmount > 0 && (
                  <DetailRow
                    label="Overall Discount"
                    value={`-${formatMoney(extraDiscountAmount, currency)}`}
                    color={colors.primary}
                  />
                )}
                <DetailRow label="Estimated GST" value={formatMoney(taxPreview, currency)} />
                <DetailRow
                  label="Estimated Total"
                  value={formatMoney(grandTotalPreview, currency)}
                  bold
                  color={colors.primary}
                />
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
                onPress={handleCreateInvoice}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={colors.primaryFg} />
                ) : (
                  <Text style={[styles.saveBtnText, { color: colors.primaryFg }]}>
                    Issue Invoice
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

      {/* SUB-MODALS: CUSTOMER & PRODUCT PICKERS + INLINE CREATE FORMS */}
      <SearchablePickerModal
        visible={subModal === 'customerPicker'}
        title="Select Customer"
        searchPlaceholder="Search by customer name, phone or city..."
        options={customerPickerOptions}
        selectedValue={selectedCustomerId}
        emptyText="No customers saved yet. Add a customer with full details first."
        createNewLabel="New Customer"
        onCreateNew={() => transitionSubModal('customerForm')}
        onManageInCatalog={
          onGoCatalog
            ? () => {
                setSubModal(null);
                setCreateOpen(false);
                onGoCatalog('customers', true);
              }
            : undefined
        }
        manageInCatalogLabel="Go to Customers Page →"
        onSelect={(opt) => {
          const found = customers.find((c) => String(c.id) === opt.value);
          if (found) applySelectedCustomer(found);
        }}
        onClose={() => setSubModal(null)}
      />

      <SearchablePickerModal
        visible={subModal === 'productPicker'}
        title="Select Product"
        searchPlaceholder="Search by product name or SKU..."
        options={productPickerOptions}
        selectedValue={selectedProductId}
        emptyText="No products saved yet. Add a product with unit, price & GST first."
        createNewLabel="New Product"
        onCreateNew={() => transitionSubModal('productForm')}
        onManageInCatalog={
          onGoCatalog
            ? () => {
                setSubModal(null);
                setCreateOpen(false);
                onGoCatalog('products', true);
              }
            : undefined
        }
        manageInCatalogLabel="Go to Products Page →"
        onSelect={(opt) => {
          const found = products.find((p) => String(p.id) === opt.value);
          if (found) applySelectedProduct(found);
        }}
        onClose={() => setSubModal(null)}
      />

      <CustomerFormModal
        visible={subModal === 'customerForm'}
        companyId={company.id}
        onClose={() => setSubModal(null)}
        onSaved={(savedCustomer) => {
          setCustomers((prev) => [
            savedCustomer,
            ...prev.filter((c) => c.id !== savedCustomer.id),
          ]);
          applySelectedCustomer(savedCustomer);
          onDataChanged?.();
        }}
      />

      <ProductFormModal
        visible={subModal === 'productForm'}
        companyId={company.id}
        currency={currency}
        onClose={() => setSubModal(null)}
        onSaved={(savedProduct) => {
          setProducts((prev) => [
            savedProduct,
            ...prev.filter((p) => p.id !== savedProduct.id),
          ]);
          applySelectedProduct(savedProduct);
          onDataChanged?.();
        }}
      />
    </View>
  );
}

function DetailRow({
  label,
  value,
  bold,
  color,
}: {
  label: string;
  value: string;
  bold?: boolean;
  color?: string;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.detailRow}>
      <Text
        style={[
          styles.detailRowLabel,
          { color: colors.muted },
          bold && { fontWeight: '700', color: colors.text },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.detailRowVal,
          { color: colors.text },
          bold && { fontSize: 15, fontWeight: '800' },
          color ? { color } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: 'row', gap: 10, padding: 14, paddingBottom: 8 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13 },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: { paddingHorizontal: 14, paddingBottom: 8, gap: 6 },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterText: { fontSize: 11, fontWeight: '700' },
  listContent: { padding: 14, paddingTop: 4, gap: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptySub: { fontSize: 12, textAlign: 'center' },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cardLeft: { flex: 1, paddingRight: 8 },
  invNum: { fontSize: 13, fontWeight: '800' },
  custName: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  dateText: { fontSize: 11, marginTop: 3 },
  cardRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  amount: { fontSize: 15, fontWeight: '800' },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 10, fontWeight: '800' },
  modalWrap: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalBody: { flex: 1, padding: 16 },
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 6,
  },
  inlineNewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  inlineNewText: { fontSize: 11.5, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 6 },
  helperText: { fontSize: 11, marginBottom: 6 },
  rateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginRight: 6,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  row2: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 10,
    marginBottom: 10,
  },
  addLineText: { fontSize: 12, fontWeight: '700' },
  saveBtn: {
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  saveBtnText: { fontSize: 15, fontWeight: '700' },
  detailCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  detailTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  detailSub: { fontSize: 16, fontWeight: '800' },
  metaSmall: { fontSize: 12, marginTop: 2 },
  splitDates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  sectionHeading: { fontSize: 13, fontWeight: '800' },
  itemLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  itemLineName: { fontSize: 13, fontWeight: '700' },
  itemLineAmt: { fontSize: 13, fontWeight: '800' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  detailRowLabel: { fontSize: 12 },
  detailRowVal: { fontSize: 13, fontWeight: '700' },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 13,
  },
  actionRow2: { flexDirection: 'row', gap: 10 },
  outlineDangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700' },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  overlayCard: {
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  overlayBtns: { flexDirection: 'row', gap: 10, marginTop: 10 },
});
