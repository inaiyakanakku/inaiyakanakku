import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Edit,
  Mail,
  MessageCircle,
  Download,
  Printer,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RotateCw,
  PenTool,
  Undo2,
  Redo2,
  Menu,
  MoreVertical,
  Check,
  Settings,
  Sparkles,
  FileText,
  FileSpreadsheet,
  FileCode,
  Layers,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { downloadGeneratedDocumentPdf, sanitizeDocumentHtml } from '@/lib/clientPdfDownload';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  evaluateFilenameFormula,
  getSavedFilenameFormula,
  getSavedDateFormat,
  InvoiceContext,
} from '@/lib/filenameFormula';
import { numberToWords } from '@/lib/numberToWords';
import { generatePaymentQrCode } from '@/lib/qrCodeHelper';
import { getDefaultSettingsForModule, ModuleSettingsState } from '@/components/common/DocumentSettingsModal';
import { notifySuccess, notifyError } from '@/lib/notify';
import {
  DocumentWatermarkDisplay,
  generateWatermarkHtml,
  resolveWatermarkConfig,
  saveModuleDocumentSettings,
  loadModuleDocumentSettings,
} from '@/lib/watermarkHelper';

export interface InvoicePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: any;
  companyName?: string;
  token?: string;
  companyId?: string;
  templateId?: string;
  onEdit?: (invoice: any) => void;
  onOpenSettings?: () => void;
  moduleKey?: string;
  isGstRegistered?: boolean;
}

export function InvoicePreviewModal(props: InvoicePreviewModalProps) {
  if (!props.isOpen || !props.invoice) return null;
  return <InvoicePreviewModalContent {...props} />;
}

function InvoicePreviewModalContent({
  isOpen,
  onClose,
  invoice: initialInvoice,
  companyName = 'AK ENTERPRISES',
  token,
  companyId,
  templateId,
  onEdit,
  onOpenSettings,
  moduleKey = 'INVOICES',
  isGstRegistered = true,
}: InvoicePreviewModalProps) {
  const [invoice, setInvoice] = useState(initialInvoice);
  const [loadingDetails, setLoadingDetails] = useState(false);
  // Available templates and active template selection
  const [availableTemplates, setAvailableTemplates] = useState<Array<{ id: string; name: string; is_default?: boolean }>>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templateId || 'default');
  // Dynamic template rendering
  const [templateHtml, setTemplateHtml] = useState<string | null>(null);
  const [rawTemplateHtml, setRawTemplateHtml] = useState<string | null>(null);
  const [loadingTemplate, setLoadingTemplate] = useState<boolean>(false);
  // Copy selection: Customer, Transport, Supplier, Delivery Challan
  const [selectedCopies, setSelectedCopies] = useState<string[]>(['Customer']);
  const [activeCopy, setActiveCopy] = useState<string>('Customer');
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [sheetHeight, setSheetHeight] = useState<number>(1123);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [hideGstInTotals, setHideGstInTotals] = useState<boolean>(false);
  const [companyLogo, setCompanyLogo] = useState<string>('/ak-millet-snacks-logo.png');
  const [generatedQrUrl, setGeneratedQrUrl] = useState<string>('');
  const [docSettings, setDocSettings] = useState<ModuleSettingsState>(() => {
    const defaults = getDefaultSettingsForModule(moduleKey, companyName);
    const stored = loadModuleDocumentSettings(moduleKey);
    return stored
      ? { ...defaults, ...stored, branding: { ...defaults.branding, ...(stored.branding || {}) } }
      : defaults;
  });
  const documentSheetRef = useRef<HTMLDivElement>(null);

  // ResizeObserver to track dynamic sheet height for stage wrapper
  useEffect(() => {
    if (!documentSheetRef.current) return;
    const updateHeight = () => {
      if (documentSheetRef.current) {
        const h = documentSheetRef.current.offsetHeight;
        if (h > 0) setSheetHeight(h);
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(documentSheetRef.current);
    return () => observer.disconnect();
  }, [templateHtml, loadingTemplate, activeCopy]);

  // Synchronize incoming templateId
  useEffect(() => {
    if (templateId) {
      setSelectedTemplateId(templateId);
    }
  }, [templateId]);

  // Fetch available templates for this module so user can switch before and during preview
  useEffect(() => {
    if (!isOpen) return;
    const fetchTemplates = async () => {
      try {
        const mod = (moduleKey || 'invoices').toLowerCase();
        const res = await fetch(`/api/v1/templates?module=${mod}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data) && json.data.length > 0) {
            setAvailableTemplates(json.data);
            if (!templateId) {
              const def = json.data.find((t: any) => t.is_default);
              if (def) {
                setSelectedTemplateId(def.id);
              } else {
                setSelectedTemplateId(json.data[0].id);
              }
            }
          }
        }
      } catch (err) {
        console.warn('Could not fetch template list for preview modal:', err);
      }
    };
    fetchTemplates();
  }, [isOpen, moduleKey, token, templateId]);

  // Sync and fetch full invoice line items if incomplete
  useEffect(() => {
    setInvoice(initialInvoice);
    if (isOpen) {
      if (companyId) {
        fetch(`/api/v1/companies/${companyId}/logo`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((json) => {
            if (json?.data?.logoUrl) {
              setCompanyLogo(json.data.logoUrl);
            }
          })
          .catch(() => { });
      }

      if (initialInvoice?.id) {
        const hasItems =
          (Array.isArray(initialInvoice.items) && initialInvoice.items.length > 0) ||
          (typeof initialInvoice.items === 'string' &&
            initialInvoice.items.trim() !== '[]' &&
            initialInvoice.items.trim() !== '');

        if (!hasItems) {
          setLoadingDetails(true);
          fetch(`/api/v1/invoices/${initialInvoice.id}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((json) => {
              if (json?.data) {
                setInvoice((prev: any) => ({ ...prev, ...json.data }));
              }
            })
            .catch((err) => console.warn('Could not fetch full invoice details:', err))
            .finally(() => setLoadingDetails(false));
        }
      }

      // Load document settings for active module (supports both lowercase and uppercase keys)
      try {
        const stored = loadModuleDocumentSettings(moduleKey);
        if (stored) {
          setDocSettings((prev) => ({
            ...prev,
            ...stored,
            branding: { ...prev.branding, ...(stored.branding || {}) },
          }));
        }
      } catch { }

      if (token) {
        const upperEntity = String(moduleKey || 'INVOICES').toUpperCase();
        fetch(`/api/v1/layouts?entityType=${upperEntity}&layoutType=DOCUMENT_SETTINGS`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((json) => {
            if (json?.data?.settings) {
              setDocSettings((prev) => ({
                ...prev,
                ...json.data.settings,
                branding: { ...prev.branding, ...(json.data.settings.branding || {}) },
              }));
              saveModuleDocumentSettings(moduleKey, json.data.settings);
            }
          })
          .catch(() => { });
      }

      const handleSettingsUpdated = (e: Event) => {
        const customEvt = e as CustomEvent;
        const updatedMod = customEvt.detail?.moduleKey;
        const updatedSettings = customEvt.detail?.settings;
        if (
          !updatedMod ||
          String(updatedMod).toLowerCase() === String(moduleKey || 'invoices').toLowerCase()
        ) {
          if (updatedSettings) {
            setDocSettings((prev) => ({
              ...prev,
              ...updatedSettings,
              branding: { ...prev.branding, ...(updatedSettings.branding || {}) },
            }));
          }
        }
      };
      window.addEventListener('module_document_settings_updated', handleSettingsUpdated);
      return () => {
        window.removeEventListener('module_document_settings_updated', handleSettingsUpdated);
      };
    }
  }, [isOpen, initialInvoice, token, companyId, moduleKey]);

  const toggleCopy = (copyType: string) => {
    setSelectedCopies((prev) => {
      const exists = prev.includes(copyType);
      if (exists) {
        if (prev.length <= 1) return prev;
        const next = prev.filter((c) => c !== copyType);
        if (activeCopy === copyType) setActiveCopy(next[0]);
        return next;
      } else {
        setActiveCopy(copyType);
        return [...prev, copyType];
      }
    });
  };

  const primaryCopy = activeCopy || selectedCopies[0] || 'Customer';
  const copySubtitleMap: Record<string, string> = {
    Customer: 'ORIGINAL FOR RECIPIENT',
    Transport: 'DUPLICATE FOR TRANSPORTER',
    Supplier: 'TRIPLICATE FOR SUPPLIER',
    'Delivery Challan': 'DELIVERY CHALLAN',
  };
  const copyHeaderTitle = copySubtitleMap[primaryCopy] || 'ORIGINAL FOR RECIPIENT';

  // Evaluate the download filename formula configured by the user
  const formula = getSavedFilenameFormula();
  const dateFormat = getSavedDateFormat();

  const invoiceContext: InvoiceContext = {
    invoiceNumber: invoice.invoice_number || 'INV-2026-001',
    customerName: invoice.customer_name || 'Customer',
    companyName: companyName || 'AK ENTERPRISES',
    issueDate: invoice.issue_date || new Date().toISOString(),
    dueDate: invoice.due_date || invoice.issue_date || new Date().toISOString(),
    grandTotal: String(invoice.grand_total || '0.00'),
    docType: primaryCopy,
  };

  const computedFilename = evaluateFilenameFormula(formula, invoiceContext, dateFormat);
  const finalFilenameWithExt = `${computedFilename}.pdf`;

  // Parse items safely with graceful fallbacks for seeded records
  let itemsList: any[] = [];
  if (Array.isArray(invoice.items) && invoice.items.length > 0) {
    itemsList = invoice.items;
  } else if (typeof invoice.items === 'string' && invoice.items.trim()) {
    try {
      const parsed = JSON.parse(invoice.items);
      if (Array.isArray(parsed) && parsed.length > 0) itemsList = parsed;
    } catch { }
  }

  if (itemsList.length === 0 && invoice.issue_snapshot) {
    let snap = invoice.issue_snapshot;
    if (typeof snap === 'string') {
      try {
        snap = JSON.parse(snap);
      } catch { }
    }
    if (snap?.items && Array.isArray(snap.items) && snap.items.length > 0) {
      itemsList = snap.items;
    }
  }

  if (itemsList.length === 0) {
    const gTotal = Number(invoice.grand_total || 0);
    if (gTotal > 0) {
      itemsList = [
        {
          product_name: invoice.notes?.includes('Ragi')
            ? 'Ragi Laddu & Snacks'
            : invoice.notes?.includes('Wholesale')
              ? 'Wholesale Millet Snacks & Flakes'
              : 'Millet Confectionery Assortment',
          hsn_sac: '1904',
          unit_price: gTotal,
          discount: '0.00',
          quantity: 1,
          unit: 'BOX',
          line_total: gTotal,
        },
      ];
    } else {
      itemsList = [
        {
          product_name: 'kozhukattai White',
          hsn_sac: '',
          unit_price: 12.0,
          discount: '-',
          quantity: 62,
          unit: 'PCS',
          line_total: 744.0,
        },
      ];
    }
  }

  // Normalize customer and contact details
  const customerName = invoice.customer_name || invoice.customer_display_name || 'Customer';
  const billingAddress = (invoice.billing_address || invoice.customer_billing_address || '').trim();
  const customerPhone = (invoice.customer_phone || invoice.phone || '').trim();
  const customerGstin = (invoice.customer_gstin || invoice.gstin || '').trim();
  const customerEmail = (invoice.customer_email || invoice.email || '').trim();

  // Normalize banking details with company default fallbacks
  const invBanking = invoice?.issue_snapshot?.banking || {};
  const bankName = invBanking.bankName || invoice?.bank_name || 'Indian Bank';
  const bankAccountNo = invBanking.accountNumber || invoice?.bank_account_no || '788368647';
  const bankAccountHolder = invBanking.accountHolder || invoice?.bank_account_holder || 'Karunakaran Srinivasan';
  const bankIfsc = invBanking.ifsc || invoice?.bank_ifsc || 'IDIB000R053';
  const bankBranch = invBanking.branch || invoice?.bank_branch || 'RAJAKILPAKKAM';
  const bankUpiId = invBanking.upiId || invBanking.upi_id || invoice?.bank_upi_id || '';
  const bankGpay = invBanking.gpayNumber || invBanking.gpay || invoice?.bank_gpay || '9025978855';
  const bankAccountType = invBanking.accountType || invBanking.account_type || invoice?.bank_account_type || '';
  const rawQrUrl = invBanking.qrCodeUrl || invBanking.qr_code_url || invoice?.payment_qr_url || '';
  const rawQrData = invBanking.qrCodeData || invBanking.qr_code_data || invoice?.payment_qr_data || '';

  // Normalize line items across differing field naming conventions
  const normalizedItems = itemsList.map((it: any, idx: number) => {
    const name = it.productName || it.product_name || it.item_name || it.description || `Item #${idx + 1}`;
    const hsn = it.hsnSac || it.hsn_sac || it.hsn || '';
    const rate = Number(it.unitPrice ?? it.unit_price ?? it.rate ?? it.sellingPrice ?? it.selling_price ?? 0);
    const sellingPrice = Number(it.sellingPrice ?? it.selling_price ?? it.unitPrice ?? it.unit_price ?? it.rate ?? rate);
    const qty = Number(it.quantity ?? it.qty ?? 1);
    const unit = it.unit || 'PCS';
    const discPctRaw = it.discountPercent ?? it.discount_percent;
    const gross = rate * qty;
    let discountStr = '';
    if (discPctRaw !== undefined && discPctRaw !== null && Number(discPctRaw) > 0) {
      const pct = Number(discPctRaw);
      discountStr = `${Number.isInteger(pct) ? pct : Number(pct.toFixed(2))}%`;
    } else if (it.discount !== undefined && it.discount !== null && it.discount !== '' && it.discount !== '-' && it.discount !== '-%') {
      const s = String(it.discount).trim();
      if (s !== '-' && s !== '-%' && s !== '0' && s !== '0%' && s !== '0.00' && s !== '0.00%' && s !== '₹0' && s !== '₹0.00') {
        const num = parseFloat(s.replace(/[^\d.-]/g, ''));
        if (!isNaN(num) && num > 0) {
          if (s.includes('%') && !/[₹$€£]/.test(s)) {
            discountStr = s;
          } else if (/[₹$€£]/.test(s) && gross > 0) {
            const derivedPct = Math.round((num / gross) * 10000) / 100;
            discountStr = `${Number.isInteger(derivedPct) ? derivedPct : Number(derivedPct.toFixed(2))}%`;
          } else if (!/[₹$€£]/.test(s)) {
            discountStr = `${Number.isInteger(num) ? num : Number(num.toFixed(2))}%`;
          } else {
            discountStr = s.replace(/%+$/, '');
          }
        }
      }
    } else if (it.discountAmount && Number(it.discountAmount) > 0) {
      if (gross > 0) {
        const derivedPct = Math.round((Number(it.discountAmount) / gross) * 10000) / 100;
        discountStr = `${Number.isInteger(derivedPct) ? derivedPct : Number(derivedPct.toFixed(2))}%`;
      } else {
        discountStr = `₹${Number(it.discountAmount).toFixed(2)}`;
      }
    }
    const resolvedDiscPct = discPctRaw !== undefined && discPctRaw !== null && Number(discPctRaw) > 0
      ? Number(discPctRaw)
      : (it.discountAmount && Number(it.discountAmount) > 0 && gross > 0
        ? Math.round((Number(it.discountAmount) / gross) * 10000) / 100
        : 0);
    const lineDiscountAmount = Number(
      it.discountAmount ??
      (discPctRaw ? (rate * qty * Number(discPctRaw)) / 100 : 0)
    );
    const lineTotal = Number(it.lineTotal ?? it.amount ?? it.total ?? (rate * qty - lineDiscountAmount));
    const itemIsTaxInclusive = Boolean(it.isTaxInclusive ?? it.is_tax_inclusive ?? false);
    const itemTaxRate = isGstRegistered ? Number(it.taxRate ?? it.tax_rate ?? it.taxPercent ?? 0) : 0;
    const explicitTaxAmount = it.taxAmount ?? it.tax_amount ?? it.totalTax ?? it.total_tax;
    const itemTaxAmount = isGstRegistered
      ? Number(
        explicitTaxAmount !== undefined && explicitTaxAmount !== null
          ? explicitTaxAmount
          : itemTaxRate > 0
            ? itemIsTaxInclusive
              ? Math.round((lineTotal - (lineTotal / (1 + itemTaxRate / 100))) * 100) / 100
              : Math.round(((lineTotal * itemTaxRate) / 100) * 100) / 100
            : 0
      )
      : 0;
    return {
      name,
      hsn,
      rate,
      sellingPrice,
      qty,
      unit,
      discountStr,
      discountPercent: resolvedDiscPct,
      lineDiscountAmount,
      lineTotal,
      taxRate: itemTaxRate,
      taxAmount: itemTaxAmount,
      isTaxInclusive: itemIsTaxInclusive,
    };
  });

  const totalQty = normalizedItems.reduce((sum, it) => sum + Number(it.qty || 1), 0);
  const itemsDiscountSum = normalizedItems.reduce((sum, it) => sum + Number(it.lineDiscountAmount || 0), 0);
  const rawDbDiscount = Number(invoice.discount_total || 0);
  const rawExtraDiscount = Number(invoice.extra_discount || 0);
  const totalDiscount = rawDbDiscount > 0
    ? rawDbDiscount
    : Number((itemsDiscountSum + rawExtraDiscount).toFixed(2));
  const itemDiscountOnly = itemsDiscountSum > 0
    ? itemsDiscountSum
    : Math.max(0, Number((totalDiscount - rawExtraDiscount).toFixed(2)));
  const calculatedGross = normalizedItems.reduce((sum, it) => sum + (it.rate * it.qty), 0);
  const itemsTaxSum = normalizedItems.reduce((sum, it) => sum + Number(it.taxAmount || 0), 0);
  const itemsExclusiveTaxSum = normalizedItems.reduce(
    (sum, it) => sum + (it.isTaxInclusive ? 0 : Number(it.taxAmount || 0)),
    0
  );
  const rawInvTax = Number(invoice.tax_total ?? itemsTaxSum ?? 0);
  const effectiveTaxTotal = isGstRegistered ? rawInvTax : 0;
  const supplierStatePrefix = String(invoice.supplier_state || invoice.company_gstin || '33').trim().slice(0, 2);
  const posPrefix = String(invoice.place_of_supply || '33').trim().slice(0, 2);
  const isInterStatePreview = Boolean(supplierStatePrefix && posPrefix && supplierStatePrefix !== posPrefix);
  const effectiveIgstTotal = isGstRegistered
    ? (Number(invoice.igst_total || 0) > 0 ? Number(invoice.igst_total) : (isInterStatePreview ? effectiveTaxTotal : 0))
    : 0;
  const effectiveCgstTotal = isGstRegistered && !effectiveIgstTotal
    ? (Number(invoice.cgst_total || 0) > 0 ? Number(invoice.cgst_total) : Number((effectiveTaxTotal / 2).toFixed(2)))
    : 0;
  const effectiveSgstTotal = isGstRegistered && !effectiveIgstTotal
    ? (Number(invoice.sgst_total || 0) > 0 ? Number(invoice.sgst_total) : Number((effectiveTaxTotal - effectiveCgstTotal).toFixed(2)))
    : 0;
  const rawGrandWithPossibleTax = Number(invoice.grand_total || 0);
  const rawSubtotalVal = Number(invoice.subtotal || 0);
  const grandTotal = Number(
    !isGstRegistered && rawSubtotalVal > 0 && rawInvTax > 0 && Math.abs((rawSubtotalVal + rawInvTax - totalDiscount) - rawGrandWithPossibleTax) < 1
      ? Math.max(0, rawSubtotalVal - totalDiscount)
      : (rawGrandWithPossibleTax || Math.max(0, (calculatedGross - totalDiscount + (isGstRegistered ? itemsExclusiveTaxSum : 0))) || 744.0)
  );
  const subtotalAmount = Number(
    rawSubtotalVal ||
    Math.max(0, grandTotal - effectiveTaxTotal + totalDiscount) ||
    grandTotal
  );
  const grossTotalAmount = Number(
    calculatedGross > 0 ? calculatedGross : Number((subtotalAmount + totalDiscount).toFixed(2))
  );
  const hasTaxInclusiveItems = isGstRegistered && (
    Boolean(invoice?.issue_snapshot?.financials?.hasTaxInclusiveItems) ||
    normalizedItems.some((it) => Boolean(it.isTaxInclusive))
  );
  const calculatedGrossInclGst = normalizedItems.reduce((sum, it) => {
    const lineGross = Number(it.rate || 0) * Number(it.qty || 1);
    const rate = isGstRegistered ? Number(it.taxRate || 0) : 0;
    return sum + (it.isTaxInclusive || rate <= 0 ? lineGross : Number((lineGross * (1 + rate / 100)).toFixed(2)));
  }, 0);
  const grossTotalInclGstAmount = Number(
    invoice?.issue_snapshot?.financials?.grossTotalInclGst ||
    (calculatedGrossInclGst > 0 ? calculatedGrossInclGst : Number((subtotalAmount + effectiveTaxTotal + totalDiscount).toFixed(2)))
  );
  const amountPaidAmount = Math.max(0, Number(invoice.amount_paid || 0));
  const netAmountPayable = Math.max(0, Number((grandTotal - amountPaidAmount).toFixed(2)));
  const wordsAmount = numberToWords(netAmountPayable).replace(/^(₹|INR\s*)/, '');

  // Generate dynamic bill-amount UPI QR code whenever a UPI ID is present (unless custom non-UPI QR overrides it)
  useEffect(() => {
    const upiTarget = (bankUpiId || (bankGpay.includes('@') ? bankGpay : '')).trim();
    const shouldRegenerate =
      Boolean(upiTarget) &&
      (!rawQrUrl || !rawQrData || /^upi:\/\//i.test(String(rawQrData)) || rawQrUrl.includes('sample-payment-qr'));
    if (upiTarget && shouldRegenerate) {
      const billAmount = Number(netAmountPayable || grandTotal || 0).toFixed(2);
      const billNum = invoice?.invoice_number || invoice?.document_number || 'INV';
      generatePaymentQrCode({
        upiId: upiTarget,
        payeeName: bankAccountHolder || 'Merchant',
        amount: billAmount,
        note: `Bill ${billNum}`,
      })
        .then((res) => setGeneratedQrUrl(res.dataUrl))
        .catch(() => {
          if (rawQrUrl) setGeneratedQrUrl(rawQrUrl);
        });
      return;
    }
    if (rawQrUrl) {
      setGeneratedQrUrl(rawQrUrl);
    }
  }, [rawQrUrl, rawQrData, bankUpiId, bankGpay, bankAccountHolder, netAmountPayable, grandTotal, invoice]);

  // Fetch selected template (or module default) compiled with live invoice context
  useEffect(() => {
    if (!isOpen || !invoice) return;

    let isMounted = true;
    const fetchTemplatePreview = async () => {
      setLoadingTemplate(true);
      try {
        const targetTemplateId = selectedTemplateId || 'default';
        const mod = (moduleKey || 'invoices').toLowerCase();
        const copyTitle = copySubtitleMap[primaryCopy] || 'ORIGINAL FOR RECIPIENT';

        const res = await fetch(`/api/v1/templates/${targetTemplateId}/preview`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            entityId: invoice.id || undefined,
            moduleApiName: mod,
            data: {
              company: {
                gst_enabled: isGstRegistered,
                ...(isGstRegistered ? {} : { gstin: '' }),
              },
              document: {
                copy_title: copyTitle,
                document_number: invoice.invoice_number,
                place_of_supply: invoice.place_of_supply || '33 - Tamil Nadu',
                gross_total: grossTotalAmount.toFixed(2),
                gross_total_incl_gst: grossTotalInclGstAmount.toFixed(2),
                has_tax_inclusive_items: hasTaxInclusiveItems ? 'true' : 'false',
                ...(hideGstInTotals ? { totals_mode: 'no-gst' } : {}),
                subtotal: subtotalAmount.toFixed(2),
                tax_total: effectiveTaxTotal.toFixed(2),
                cgst_total: effectiveCgstTotal.toFixed(2),
                sgst_total: effectiveSgstTotal.toFixed(2),
                igst_total: effectiveIgstTotal.toFixed(2),
                discount_total: totalDiscount.toFixed(2),
                total_discount: totalDiscount.toFixed(2),
                grand_total: grandTotal.toFixed(2),
                amount_paid: amountPaidAmount.toFixed(2),
                already_paid: amountPaidAmount.toFixed(2),
                balance_due: netAmountPayable.toFixed(2),
                net_amount: netAmountPayable.toFixed(2),
                amount_payable: netAmountPayable.toFixed(2),
                amount_in_words: wordsAmount,
              },
              invoices: {
                invoice_number: invoice.invoice_number,
                customer_name: customerName,
                gross_total: grossTotalAmount.toFixed(2),
                subtotal: subtotalAmount.toFixed(2),
                tax_total: effectiveTaxTotal.toFixed(2),
                cgst_total: effectiveCgstTotal.toFixed(2),
                sgst_total: effectiveSgstTotal.toFixed(2),
                igst_total: effectiveIgstTotal.toFixed(2),
                discount_total: totalDiscount.toFixed(2),
                grand_total: grandTotal.toFixed(2),
                amount_paid: amountPaidAmount.toFixed(2),
                already_paid: amountPaidAmount.toFixed(2),
                balance_due: netAmountPayable.toFixed(2),
                net_amount: netAmountPayable.toFixed(2),
              },
              customers: {
                customer_name: customerName,
                address: billingAddress,
                phone: customerPhone,
                gstin: customerGstin,
              },
              lines: normalizedItems.map((it: any, idx: number) => ({
                item_number: idx + 1,
                product_name: it.name,
                description: it.description,
                hsn_code: it.hsn || '-',
                quantity: it.qty,
                uom: it.unit,
                unit_price: it.rate.toFixed(2),
                selling_price: Number(it.sellingPrice ?? it.rate).toFixed(2),
                discount: it.discountStr,
                discount_percent: Number(it.discountPercent || 0),
                discount_amount: Number(it.lineDiscountAmount || 0),
                tax_rate: String(it.taxRate || 0),
                tax_amount: Number(it.taxAmount || 0).toFixed(2),
                is_tax_inclusive: Boolean(it.isTaxInclusive),
                line_total: it.lineTotal.toFixed(2),
              })),
            },
          }),
        });

        if (res.ok) {
          const json = await res.json();
          if (isMounted && (json.data?.html || json.data?.rendered_html)) {
            const raw = json.data.rendered_html || json.data.html;
            setRawTemplateHtml(raw);
            const isSwipeSheet = raw.includes('swipe-invoice-sheet');

            // Honor explicit document margins from CSS (:root { --document-margin: ... } or @page { margin: ... })
            let previewPadding = isSwipeSheet ? '0' : '24px';
            const docMarginMatch = raw.match(/--document-margin\s*:\s*([^;}\s]+)/i);
            const pageMarginMatch = raw.match(/@page\s*\{[^}]*?margin\s*:\s*([^;}]+)[;}]/i);
            if (docMarginMatch) {
              previewPadding = docMarginMatch[1].trim();
            } else if (pageMarginMatch) {
              previewPadding = pageMarginMatch[1].trim();
            }

            let scoped = raw
              .replace(/<!DOCTYPE html>/gi, '')
              .replace(/<html[^>]*>/gi, '')
              .replace(/<\/html>/gi, '')
              .replace(/<head[^>]*>/gi, '')
              .replace(/<\/head>/gi, '')
              .replace(/<body[^>]*>/gi, '<div class="invoice-template-body-wrap">')
              .replace(/<\/body>/gi, '</div>')
              .replace(/\bbody\s*\{([^}]*)\}/gi, (_: string, bodyRules: string) => {
                const cleanedRules = bodyRules.replace(/background(-color)?\s*:\s*[^;]+;?/gi, '');
                return `.invoice-template-render-container, .invoice-template-body-wrap { ${cleanedRules} background: transparent !important; background-color: transparent !important; }`;
              })
              .replace(/\bbody\s*,/gi, '.invoice-template-render-container, .invoice-template-body-wrap,');

            // Clean up clumsy totals formatting:
            // 1. Remove zero discount row so "- ₹0.00" never appears
            if (totalDiscount <= 0) {
              scoped = scoped.replace(/<div\b(?:(?!<\/?div\b)[\s\S])*?Discount:?(?:(?!<\/?div\b)[\s\S])*?(?:-\s*₹?\s*0(?:\.00)?|₹0(?:\.00)?|0\.00)(?:(?!<\/?div\b)[\s\S])*?<\/div>/gi, '');
            }
            // 2. Convert dashed lines in totals to subtle solid lines
            scoped = scoped.replace(/border-bottom:\s*1px\s+dashed\s+(?:#cbd5e1|rgb\(203,\s*213,\s*225\))/gi, 'border-bottom: 1px solid #f1f5f9');
            // 3. Remove double railroad border around Net Total
            scoped = scoped.replace(/border-top:\s*2px\s+solid\s+[^;]+;\s*border-bottom:\s*2px\s+solid\s+[^;]+/gi, 'border-top: 1.5px solid #0f172a; border-bottom: none');
            // 4. Modernize Amount in words
            scoped = scoped.replace(
              /<p\b[^>]*><em>Amount in words:\s*([\s\S]*?)<\/em><\/p>/gi,
              '<div style="font-size: 11px; color: #64748b; margin-top: 8px; line-height: 1.4;"><span style="font-weight: 600; color: #475569;">Amount in words:</span> $1</div>'
            );
            // 5. Ensure legacy .td-item doesn't force font-weight: 600 when user unbolded product names
            scoped = scoped.replace(/\.td-item\s*\{([^}]*?)font-weight:\s*600;?/gi, '.td-item {$1font-weight: inherit;');

            // 5b. Force Bank Details to single vertical column and unhide QR
            scoped = scoped.replace(
              /\.bank-subgrid\s*\{[^}]*grid-template-columns:[^;]+;?[^}]*\}/gi,
              `.bank-subgrid { display: flex; flex-direction: column; gap: 2.5px; font-size: 10px; } .bank-entry { display: flex; align-items: baseline; gap: 4px; } .b-lbl { font-weight: 600; color: #1e293b; min-width: 95px; } .b-val { color: #334155; }`
            );
            scoped = scoped.replace(
              /(<div\b[^>]*?style=["'][^"']*?)display\s*:\s*none;?([^"']*["'][^>]*>[\s\S]*?<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?>)/gi,
              '$1$2'
            );
            scoped = scoped.replace(
              /(class=["'][^"']*bank-qr-col[^"']*["'][^>]*style=["'][^"']*?)display\s*:\s*none;?/gi,
              '$1'
            );
            scoped = scoped.replace(
              /(<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?style=["'][^"']*?)display\s*:\s*none;?/gi,
              '$1'
            );
            scoped = scoped.replace(/(<img\b[^>]*>)(?:\s|&nbsp;)*(?:data-qr-token\s*=\s*(?:"[^"]*"|'[^']*'))+/gi, '$1');
            scoped = scoped.replace(/\sdata-qr-token\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
            scoped = scoped.replace(/\bonerror\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');

            // Replace uncompiled payment_qr tokens or broken/empty src in preview with generatedQrUrl or fallback sample QR
            const fallbackQr = generatedQrUrl || rawQrUrl || '/sample-payment-qr.png';
            scoped = scoped.replace(
              /src=["']\$\{(?:company|document)\.(?:payment_qr_url|payment_qr_code|payment_qr|qr_code_url)\}["']/gi,
              `src="${fallbackQr}"`
            );
            scoped = scoped.replace(
              /src=["']\$\{(?:payment_qr_code|payment_qr)\}["']/gi,
              `src="${fallbackQr}"`
            );
            scoped = scoped.replace(/<img\b[^>]*>/gi, (imgTag: string) => {
              if (!/(?:payment-qr|payment_qr|Scan to Pay)/i.test(imgTag)) return imgTag;
              const isPlaceholderSrc =
                !/\bsrc=["'][^"']+["']/i.test(imgTag) ||
                /\bsrc=["'](?:\s*|\/?(?:sample-payment-qr|placeholder-qr)\.png|\$\{[^}]+\})["']/i.test(imgTag);
              const isAuthoritativeDynamicQr = Boolean(fallbackQr && fallbackQr !== '/sample-payment-qr.png');
              if (!isAuthoritativeDynamicQr && !isPlaceholderSrc) return imgTag;
              if (/\bsrc=["'][^"']*["']/i.test(imgTag)) {
                return imgTag.replace(/\bsrc=(["'])[^"']*\1/i, `src="${fallbackQr}"`);
              }
              return imgTag.replace(/^<img\b/i, `<img src="${fallbackQr}"`);
            });
            scoped = scoped.replace(
              /(<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?)(?:\s*\/?>)/gi,
              `$1 onerror="this.onerror=null;this.src='/sample-payment-qr.png';" />`
            );

            // 5c. When QR code is generated/rendered, no need to show raw UPI ID value
            const hasQrInPreview = /class=["'][^"']*bank-qr-col[^"']*["'][\s\S]*?<img\b[^>]*src=["']data:image/i.test(scoped) || Boolean(generatedQrUrl || rawQrUrl);
            if (hasQrInPreview) {
              scoped = scoped.replace(/<div\b[^>]*class=["'][^"']*(?:bank-upi-row)[^"']*["'][\s\S]*?<\/div>/gi, '');
              scoped = scoped.replace(/<div\b[^>]*class=["'][^"']*bank-entry[^"']*["']>\s*<span\b[^>]*class=["'][^"']*b-lbl[^"']*["']>\s*UPI ID:\s*<\/span>[\s\S]*?<\/div>/gi, '');
              scoped = scoped.replace(/<p\b[^>]*>\s*(?:<strong>)?\s*UPI ID:\s*(?:<\/strong>)?[\s\S]*?<\/p>/gi, '');
              scoped = scoped.replace(/<div\b[^>]*>\s*(?:<strong>)?\s*UPI ID:\s*(?:<\/strong>)?[\s\S]*?<\/div>/gi, '');
            }

            // 6. Clean up empty spans, normalize fixed desktop tables, and size image-text layouts
            scoped = sanitizeDocumentHtml(scoped);

            // Inject authoritative A4 margins, 100% table widths, and end-of-page space
            const extraA4Css = `
              <link rel="stylesheet" href="/fonts/template-fonts.css" />
              <style>
                @import url('https://fonts.googleapis.com/css2?family=Caladea:wght@400;700&family=Carlito:wght@400;700&family=EB+Garamond:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&family=Lato:wght@400;700&family=Libre+Baskerville:wght@400;700&family=Lora:wght@400;500;600;700&family=Manrope:wght@400;500;600;700&family=Merriweather:wght@400;700&family=Montserrat:wght@400;500;600;700&family=Noto+Sans:wght@400;500;600;700&family=Open+Sans:wght@400;600;700&family=Playfair+Display:wght@400;600;700&family=Poppins:wght@400;500;600;700&family=Raleway:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;700&family=Roboto:wght@400;500;700&family=Source+Sans+3:wght@400;500;600;700&display=swap');
                .invoice-template-render-container {
                  width: 100% !important;
                  max-width: 100% !important;
                  min-height: 1123px !important;
                  display: flex !important;
                  flex-direction: column !important;
                  justify-content: flex-start !important;
                  box-sizing: border-box !important;
                  padding: ${previewPadding} !important;
                  background-color: transparent !important;
                  position: relative !important;
                }
                .invoice-template-render-container *,
                .invoice-template-render-container *::before,
                .invoice-template-render-container *::after {
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container [data-component-padding] {
                  box-sizing: border-box !important;
                }
                .invoice-template-body-wrap {
                  width: 100% !important;
                  min-height: 0 !important;
                  display: flex !important;
                  flex-direction: column !important;
                  justify-content: flex-start !important;
                  box-sizing: border-box !important;
                  flex: 1 0 auto !important;
                  margin: 0 !important;
                  padding: 0 !important;
                }
                .invoice-template-render-container,
                .invoice-template-body-wrap,
                .invoice-template-render-container .invoice-template-body-wrap,
                .invoice-template-render-container .swipe-invoice-sheet,
                .invoice-template-render-container .sheet,
                .invoice-template-render-container table:not([data-custom-bg="true"]),
                .invoice-template-render-container thead:not([data-custom-bg="true"]),
                .invoice-template-render-container tbody:not([data-custom-bg="true"]),
                .invoice-template-render-container tfoot:not([data-custom-bg="true"]),
                .invoice-template-render-container tr:not([data-custom-bg="true"]):not([data-alt-row="true"]),
                .invoice-template-render-container td:not([data-custom-bg="true"]):not([data-alt-row="true"]),
                .invoice-template-render-container th:not([data-custom-bg="true"]):not([data-header-theme]),
                .invoice-template-render-container [data-block="table"]:not([data-custom-bg="true"]),
                .invoice-template-render-container [data-block="totals"],
                .invoice-template-render-container [data-block="totals"] > div:not([data-custom-bg="true"]),
                .invoice-template-render-container [data-block="line-items"],
                .invoice-template-render-container [data-block="columns"],
                .invoice-template-render-container [data-block="columns"] > div:not([data-custom-bg="true"]),
                .invoice-template-render-container [data-col="true"]:not([data-custom-bg="true"]),
                .invoice-template-render-container [data-block="image-text"],
                .invoice-template-render-container .totals-bank-grid,
                .invoice-template-render-container .bank-details-box,
                .invoice-template-render-container .bank-content-flex,
                .invoice-template-render-container .left-pane,
                .invoice-template-render-container .right-pane,
                .invoice-template-render-container .header-top-bar,
                .invoice-template-render-container .header-grid,
                .invoice-template-render-container .company-col,
                .invoice-template-render-container .customer-col,
                .invoice-template-render-container .invoice-meta-col,
                .invoice-template-render-container .grand-total-row,
                .invoice-template-render-container .calc-row,
                .invoice-template-render-container .footer-sign-row,
                .invoice-template-render-container .footer-sign-box,
                .invoice-template-render-container .footer-left-notes {
                  background-color: transparent !important;
                  background: transparent !important;
                }

                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: rgb(255,255,255)"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: #ffffff"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:#ffffff"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color: white"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background-color:white"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: #ffffff"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:#ffffff"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: white"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:white"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background: rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle)[style*="background:rgb(255, 255, 255)"]:not([data-custom-bg="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background: #f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background:#f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color: #f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color:#f8fafc"]:not([data-custom-bg="true"]):not([data-alt-row="true"]),
                .invoice-template-render-container *:not(img):not([data-image-uploader="true"]):not(.uploader-plus-circle):not(tr):not(td)[style*="background-color: rgb(250, 250, 250)"]:not([data-custom-bg="true"]):not([data-alt-row="true"]) {
                  background-color: transparent !important;
                  background: transparent !important;
                }

                /* Alternative Row Color preservation in preview */
                .invoice-template-render-container tr[data-alt-row="true"],
                .invoice-template-render-container td[data-alt-row="true"],
                .invoice-template-render-container tr[data-custom-bg="true"],
                .invoice-template-render-container td[data-custom-bg="true"],
                .invoice-template-render-container table[data-zebra="true"] tbody tr:nth-child(even) {
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                .invoice-template-render-container .swipe-invoice-sheet {
                  min-height: 1123px !important;
                  width: 100% !important;
                  max-width: 100% !important;
                  box-sizing: border-box !important;
                  display: flex !important;
                  flex-direction: column !important;
                  justify-content: flex-start !important;
                  margin: 0 auto !important;
                }
                .invoice-template-render-container .swipe-invoice-sheet .footer-sign-row {
                  margin-top: auto !important;
                }
                .invoice-template-render-container p:not([style*="margin"]),
                .invoice-template-render-container h1:not([style*="margin"]),
                .invoice-template-render-container h2:not([style*="margin"]),
                .invoice-template-render-container h3:not([style*="margin"]),
                .invoice-template-render-container h4:not([style*="margin"]) {
                  margin: 0;
                }
                .invoice-template-render-container p:empty {
                  display: none !important;
                  margin: 0 !important;
                }
                .invoice-template-render-container table,
                .invoice-template-render-container [data-block],
                .invoice-template-render-container [data-block="table"],
                .invoice-template-render-container [data-block="line-items"],
                .invoice-template-render-container [data-block="totals"],
                .invoice-template-render-container [data-block="columns"],
                .invoice-template-render-container [data-block="image-text"],
                .invoice-template-render-container [data-block="text"],
                .invoice-template-render-container .header-grid,
                .invoice-template-render-container .items-grid-table,
                .invoice-template-render-container .totals-bank-grid,
                .invoice-template-render-container .footer-sign-row {
                  width: 100% !important;
                  max-width: 100% !important;
                  min-width: 0 !important;
                  box-sizing: border-box !important;
                  table-layout: fixed !important;
                  margin-left: 0 !important;
                  margin-right: 0 !important;
                }
                .invoice-template-render-container table:not([data-block="table"]:not([data-line-items="true"])) {
                  border-collapse: collapse;
                }
                .invoice-template-render-container table[data-block="table"]:not([data-line-items="true"]) {
                  border-collapse: collapse;
                }
                .invoice-template-render-container table[data-border-radius]:not([data-border-radius="0"]):not([data-border-radius=""]),
                .invoice-template-render-container table[style*="border-radius"]:not([style*="border-radius: 0"]):not([style*="border-radius:0"]):not([style*="border-radius: 0px"]):not([style*="border-radius:0px"]) {
                  border-collapse: separate !important;
                  border-spacing: 0 !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container table[data-line-items="true"] {
                  border-collapse: collapse !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"],
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"],
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"] {
                  border-collapse: collapse !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) {
                  border-top: 1.5px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) {
                  border-right: 1.5px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-bottom="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-bottom="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-bottom="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-bottom="false"]) {
                  border-bottom: 1.5px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]),
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) {
                  border-left: 1.5px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-left="false"]) > tbody > tr > td:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-left="false"]) > tbody > tr > td:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-left="false"]) > tbody > tr > td:first-child {
                  border-left: 1px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-right="false"]) > tbody > tr > td:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-right="false"]) > tbody > tr > td:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-right="false"]) > tbody > tr > td:last-child {
                  border-right: 1px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="true"]:not([data-border-style="custom"]):not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="grid"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="vertical"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="outline"]:not([data-outer-top="false"]):not([style*="border-top: none"]):not([style*="border-top:none"]):not([style*="border-top: 0"]) > thead > tr:first-child > th {
                  border-top: 1px solid #94a3b8 !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="false"],
                .invoice-template-render-container table[data-line-items="true"][data-border-style="horizontal"],
                .invoice-template-render-container table[data-line-items="true"][data-border-style="borderless"] {
                  border: none !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:first-child {
                  border-left: none !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="false"] > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="false"] > tbody > tr > td:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="horizontal"] > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="horizontal"] > tbody > tr > td:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="borderless"] > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="borderless"] > tbody > tr > td:last-child {
                  border-right: none !important;
                }
                .invoice-template-render-container table[data-line-items="true"][data-outer-border="false"] > thead > tr:first-child > th,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="horizontal"] > thead > tr:first-child > th,
                .invoice-template-render-container table[data-line-items="true"][data-border-style="borderless"] > thead > tr:first-child > th {
                  border-top: none !important;
                }
                .invoice-template-render-container table[data-outer-top="false"],
                .invoice-template-render-container table[data-line-items="true"][data-outer-top="false"],
                .invoice-template-render-container table[data-outer-top="false"] > thead,
                .invoice-template-render-container table[data-outer-top="false"] > thead > tr:first-child,
                .invoice-template-render-container table[data-outer-top="false"] thead th,
                .invoice-template-render-container table[data-line-items="true"][data-outer-top="false"] > thead > tr:first-child > th,
                .invoice-template-render-container table[data-outer-top="false"] > tbody:first-child > tr:first-child > td,
                .invoice-template-render-container table[data-outer-top="false"] > tbody:first-child > tr:first-child > th,
                .invoice-template-render-container table[data-line-items="true"][style*="border-top: none"],
                .invoice-template-render-container table[data-line-items="true"][style*="border-top:none"],
                .invoice-template-render-container table[data-line-items="true"][style*="border-top: 0"],
                .invoice-template-render-container table[data-line-items="true"][style*="border-top: none"] thead th,
                .invoice-template-render-container table[data-line-items="true"][style*="border-top:none"] thead th,
                .invoice-template-render-container table[data-line-items="true"][style*="border-top: 0"] thead th {
                  border-top: none !important;
                }
                .invoice-template-render-container table[data-outer-right="false"],
                .invoice-template-render-container table[data-line-items="true"][data-outer-right="false"],
                .invoice-template-render-container table[data-outer-right="false"] > thead > tr > th:last-child,
                .invoice-template-render-container table[data-outer-right="false"] > tbody > tr > td:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-right="false"] > thead > tr > th:last-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-right="false"] > tbody > tr > td:last-child {
                  border-right: none !important;
                }
                .invoice-template-render-container table[data-outer-bottom="false"],
                .invoice-template-render-container table[data-line-items="true"][data-outer-bottom="false"] {
                  border-bottom: none !important;
                }
                .invoice-template-render-container table[data-outer-bottom="false"][data-outer-border="true"] > tbody > tr:last-child > td {
                  border-bottom: none !important;
                }
                .invoice-template-render-container table[data-outer-left="false"],
                .invoice-template-render-container table[data-line-items="true"][data-outer-left="false"],
                .invoice-template-render-container table[data-outer-left="false"] > thead > tr > th:first-child,
                .invoice-template-render-container table[data-outer-left="false"] > tbody > tr > td:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-left="false"] > thead > tr > th:first-child,
                .invoice-template-render-container table[data-line-items="true"][data-outer-left="false"] > tbody > tr > td:first-child {
                  border-left: none !important;
                }
                .invoice-template-render-container table[data-h-lines="false"] tbody td,
                .invoice-template-render-container table[data-border-style="vertical"] tbody td,
                .invoice-template-render-container table[data-border-style="outline"] tbody td,
                .invoice-template-render-container table[data-border-style="borderless"] tbody td {
                  border-bottom: none !important;
                }
                .invoice-template-render-container table[data-header-line="false"] thead th {
                  border-bottom: none !important;
                }
                .invoice-template-render-container table[data-v-lines="false"] th:not(:last-child),
                .invoice-template-render-container table[data-v-lines="false"] td:not(:last-child),
                .invoice-template-render-container table[data-border-style="horizontal"] th:not(:last-child),
                .invoice-template-render-container table[data-border-style="horizontal"] td:not(:last-child),
                .invoice-template-render-container table[data-border-style="outline"] th:not(:last-child),
                .invoice-template-render-container table[data-border-style="outline"] td:not(:last-child),
                .invoice-template-render-container table[data-border-style="borderless"] th:not(:last-child),
                .invoice-template-render-container table[data-border-style="borderless"] td:not(:last-child) {
                  border-right: none !important;
                }
                .invoice-template-render-container table td,
                .invoice-template-render-container table th,
                .invoice-template-render-container table tr {
                  box-sizing: border-box !important;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                  vertical-align: top;
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                .invoice-template-render-container table td > *,
                .invoice-template-render-container table th > *,
                .invoice-template-render-container .grid-col > *,
                .invoice-template-render-container [data-col="true"] > *,
                .invoice-template-render-container [data-block="columns"] > div > * {
                  min-width: 0 !important;
                  max-width: 100% !important;
                  box-sizing: border-box !important;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                }
                .invoice-template-render-container td,
                .invoice-template-render-container th {
                  box-sizing: border-box !important;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                  white-space: normal !important;
                  overflow: visible !important;
                  vertical-align: top;
                }
                .invoice-template-render-container th,
                .invoice-template-render-container .items-grid-table th,
                .invoice-template-render-container table[data-line-items="true"] th,
                .invoice-template-render-container thead th {
                  white-space: nowrap !important;
                  word-break: normal !important;
                  overflow-wrap: normal !important;
                  vertical-align: middle !important;
                }
                .invoice-template-render-container .grid-col,
                .invoice-template-render-container .company-col,
                .invoice-template-render-container .customer-col,
                .invoice-template-render-container .invoice-meta-col,
                .invoice-template-render-container [data-col="true"],
                .invoice-template-render-container [data-block="columns"] > div,
                .invoice-template-render-container [data-block="image-text"] > div {
                  min-width: 0 !important;
                  max-width: 100% !important;
                  box-sizing: border-box !important;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                  overflow: hidden !important;
                  vertical-align: top;
                }
                .invoice-template-render-container .company-col {
                  flex: 0 0 35% !important;
                  width: 35% !important;
                  max-width: 35% !important;
                  box-sizing: border-box !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container .customer-col {
                  flex: 0 0 38% !important;
                  width: 38% !important;
                  max-width: 38% !important;
                  box-sizing: border-box !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container .invoice-meta-col {
                  flex: 0 0 27% !important;
                  width: 27% !important;
                  max-width: 27% !important;
                  box-sizing: border-box !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container .company-brand,
                .invoice-template-render-container [data-block="image-text"] {
                  display: flex !important;
                  flex-direction: row !important;
                  align-items: flex-start !important;
                  width: 100% !important;
                  max-width: 100% !important;
                  min-width: 0 !important;
                  gap: 12px !important;
                  overflow: hidden !important;
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container [data-block="image-text"] > span:empty {
                  display: none !important;
                }
                .invoice-template-render-container .company-logo-wrap,
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) > div[data-image-col="true"],
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) > div:has(img),
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) > div:first-of-type {
                  flex: 0 0 54px !important;
                  width: 54px !important;
                  max-width: 54px !important;
                  min-width: 0 !important;
                  height: 54px !important;
                  max-height: 54px !important;
                  min-height: 0 !important;
                  box-sizing: border-box !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container .company-logo-img,
                .invoice-template-render-container .company-logo-wrap img,
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) img {
                  max-width: 54px !important;
                  max-height: 54px !important;
                  width: auto !important;
                  height: auto !important;
                  object-fit: contain !important;
                  margin: 0 !important;
                  float: none !important;
                  display: block !important;
                }
                .invoice-template-render-container .company-text,
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) > div[data-text-col="true"],
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) > div:not(:has(img)),
                .invoice-template-render-container [data-block="image-text"]:not([data-custom-resized="true"]) > div:last-of-type {
                  flex: 1 1 0% !important;
                  min-width: 0 !important;
                  width: auto !important;
                  max-width: calc(100% - 66px) !important;
                  box-sizing: border-box !important;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container [data-block="image-text"][data-custom-resized="true"] > div[data-image-col="true"],
                .invoice-template-render-container [data-block="image-text"][data-custom-resized="true"] > div:first-of-type {
                  min-width: 0 !important;
                  height: auto !important;
                  max-height: none !important;
                  box-sizing: border-box !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container [data-block="image-text"][data-custom-resized="true"] img {
                  max-width: 100% !important;
                  max-height: none !important;
                  object-fit: contain !important;
                  margin: 0 !important;
                  float: none !important;
                  display: block !important;
                }
                .invoice-template-render-container [data-block="image-text"][data-custom-resized="true"] > div[data-text-col="true"],
                .invoice-template-render-container [data-block="image-text"][data-custom-resized="true"] > div:last-of-type {
                  flex: 1 1 0% !important;
                  min-width: 0 !important;
                  width: auto !important;
                  box-sizing: border-box !important;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                  overflow: hidden !important;
                }
                .invoice-template-render-container [data-block="text"] {
                  margin-top: 4px !important;
                  margin-bottom: 14px !important;
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container [data-block="line-items"] {
                  margin-top: 0 !important;
                  margin-bottom: 16px !important;
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container [data-block="line-items"][data-space-after="0"],
                .invoice-template-render-container [data-block="line-items"][data-margin="0"],
                .invoice-template-render-container [data-block="line-items"][style*="margin: 0"],
                .invoice-template-render-container [data-block="line-items"][style*="margin:0"],
                .invoice-template-render-container td [data-block="line-items"],
                .invoice-template-render-container th [data-block="line-items"] {
                  margin-top: 0 !important;
                  margin-bottom: 0 !important;
                  margin: 0 !important;
                }
                .invoice-template-render-container td:has(> [data-block]),
                .invoice-template-render-container th:has(> [data-block]),
                .invoice-template-render-container td:has([data-block="line-items"]),
                .invoice-template-render-container th:has([data-block="line-items"]),
                .invoice-template-render-container td:has([data-block="table"]),
                .invoice-template-render-container th:has([data-block="table"]),
                .invoice-template-render-container td[data-cell-padding="0"],
                .invoice-template-render-container th[data-cell-padding="0"],
                .invoice-template-render-container td[style*="padding: 0"],
                .invoice-template-render-container td[style*="padding:0"],
                .invoice-template-render-container th[style*="padding: 0"],
                .invoice-template-render-container th[style*="padding:0"] {
                  padding: 0 !important;
                }
                .invoice-template-render-container [data-block="totals"],
                .invoice-template-render-container .totals-bank-grid {
                  margin-top: 16px !important;
                  margin-bottom: 0 !important;
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container [data-block="totals"] > div:only-child,
                .invoice-template-render-container [data-block="totals"] > .right-pane:last-child {
                  margin-left: auto !important;
                }
                .invoice-template-render-container .right-pane .calc-row,
                .invoice-template-render-container .right-pane .grand-total-row {
                  display: flex !important;
                  justify-content: space-between !important;
                  align-items: center !important;
                }
                .invoice-template-render-container [data-block="totals"] > div:first-child:not(:last-child):not([style*="margin-left"]),
                .invoice-template-render-container [data-block="bank-details"]:not([style*="margin-left"]),
                .invoice-template-render-container .bank-details-box:not([style*="margin-left"]) {
                  margin-left: 10px !important;
                }
                .invoice-template-render-container [data-block="totals"] > div:last-child:not([style*="margin-right"]),
                .invoice-template-render-container .totals-table:not([style*="margin-right"]) {
                  margin-right: 10px !important;
                }
                .invoice-template-render-container .totals-bank-grid .right-pane .calc-row,
                .invoice-template-render-container .totals-bank-grid .right-pane .grand-total-row {
                  padding-right: 24px !important;
                }
                .invoice-template-render-container [data-block="columns"] {
                  margin-top: 16px !important;
                  margin-bottom: 16px !important;
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container .company-name,
                .invoice-template-render-container .company-address,
                .invoice-template-render-container .company-contact,
                .invoice-template-render-container .customer-name,
                .invoice-template-render-container .customer-address,
                .invoice-template-render-container .customer-phone {
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                  box-sizing: border-box !important;
                }
                .invoice-template-render-container .td-item {
                  font-weight: inherit;
                  word-break: break-word !important;
                  overflow-wrap: break-word !important;
                }
                .invoice-template-render-container [data-block="text"] {
                  box-sizing: border-box !important;
                }
              </style>
            `;
            setTemplateHtml(extraA4Css + scoped);
          }
        } else {
          console.warn('Failed to load compiled template preview from server');
        }
      } catch (err) {
        console.warn('Error fetching template preview:', err);
      } finally {
        if (isMounted) {
          setLoadingTemplate(false);
        }
      }
    };

    fetchTemplatePreview();

    return () => {
      isMounted = false;
    };
  }, [isOpen, invoice?.id, selectedTemplateId, primaryCopy, moduleKey, token, hideGstInTotals]);

  // Generate HTML sheet for client-side print & fallback
  const generatePrintableWindow = (title: string, subTitle: string, copies: string[]) => {
    const printWin = window.open('', '_blank');
    if (!printWin) return;

    const sheetsHtml = copies
      .map((copyName, cIdx) => {
        const sub = copySubtitleMap[copyName] || copySubtitleMap['Customer'];
        return `
        <div class="sheet" style="${cIdx > 0 ? 'page-break-before: always; margin-top: 20px;' : ''} position: relative;">
          ${generateWatermarkHtml(docSettings?.branding)}
          <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 12px;">
            <div style="display: flex; gap: 12px; align-items: center;">
              <img src="${companyLogo || '/ak-millet-snacks-logo.png'}" style="width: 50px; height: 50px; object-fit: contain;" />
              <div>
                <h2 style="margin: 0 0 4px 0; color: #0f172a; font-size: 16px; font-weight: bold;">${companyName}</h2>
                <p style="margin: 0; font-size: 10px; color: #64748b;">No:2, Mailai Ramamurthy Street, Vembuli Nagar, Sembakkam, Chengalpattu</p>
                <p style="margin: 2px 0 0 0; font-size: 10px; color: #64748b;">TAMIL NADU, 600073 | Mobile: +91 9841788855 | Email: akmilletsnacks@gmail.com</p>
              </div>
            </div>
            <div style="text-align: right;">
              <h3 style="margin: 0; color: #2563eb; font-size: 16px; font-weight: bold;">INVOICE</h3>
              <div style="font-size: 9px; font-weight: bold; color: #64748b; letter-spacing: 0.5px;">${sub}</div>
              <div style="margin-top: 6px; font-size: 12px; font-weight: bold;">${invoice.invoice_number}</div>
              <div style="font-size: 10px; color: #64748b;">Date: ${new Date(
          invoice.issue_date || Date.now()
        ).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
            </div>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 12px; padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0; font-size: 11px;">
            <div>
              <strong>Customer Details:</strong><br />
              <span style="font-weight: 600; font-size: 12px;">${customerName}</span>
              ${billingAddress ? `<br /><span style="color: #64748b;">Bill To: ${billingAddress}</span>` : ''}
              ${customerPhone ? `<br /><span style="color: #64748b;">Ph: ${customerPhone}</span>` : ''}
              ${customerGstin ? `<br /><span style="color: #64748b;">GSTIN: ${customerGstin}</span>` : ''}
            </div>
            <div style="text-align: right; min-width: 140px;">
              <div><strong>Invoice #:</strong> ${invoice.invoice_number}</div>
              <div style="margin-top: 3px;"><strong>Date:</strong> ${new Date(
          invoice.issue_date || Date.now()
        ).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
              <div style="margin-top: 3px;"><strong>Due Date:</strong> ${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Same day'}</div>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px; text-align: center;">#</th>
                <th>Item</th>
                <th style="width: 70px; text-align: center;">HSN/SAC</th>
                <th style="width: 80px; text-align: right;">Rate / Item</th>
                <th style="width: 60px; text-align: center;">Disc (%)</th>
                <th style="width: 60px; text-align: center;">Qty</th>
                <th style="width: 90px; text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${normalizedItems
            .map(
              (it, idx) => `
                <tr>
                  <td style="text-align: center;">${idx + 1}</td>
                  <td><strong>${it.name}</strong></td>
                  <td style="text-align: center;">${it.hsn || '-'}</td>
                  <td style="text-align: right;">₹${it.rate.toFixed(2)}</td>
                  <td style="text-align: center;">${it.discountStr}</td>
                  <td style="text-align: center;">${it.qty} ${it.unit}</td>
                  <td style="text-align: right; font-weight: bold;">₹${it.lineTotal.toFixed(2)}</td>
                </tr>
              `
            )
            .join('')}
            </tbody>
          </table>
          <div style="display: flex; justify-content: space-between; margin-top: 12px; border: 1px solid #cbd5e1; font-size: 11px;">
            <div style="padding: 10px; width: 55%; border-right: 1px solid #cbd5e1;">
              <div><strong>Total Items / Qty:</strong> ${normalizedItems.length} / ${totalQty}</div>
              <div style="margin-top: 4px; color: #475569;">
                <strong>Total amount (in words):</strong> INR ${wordsAmount}.
              </div>
              <div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid #e2e8f0;">
                <div style="font-weight: bold; margin-bottom: 4px;">Bank Details:</div>
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
                  <div style="flex: 1; min-width: 0; font-size: 10px; line-height: 1.5;">
                    <div><strong>Bank:</strong> ${bankName}</div>
                    <div><strong>Account Holder:</strong> ${bankAccountHolder}</div>
                    <div><strong>Account #:</strong> ${bankAccountNo}</div>
                    <div><strong>IFSC Code:</strong> ${bankIfsc}</div>
                    <div><strong>Branch:</strong> ${bankBranch}</div>
                    ${bankUpiId && !(generatedQrUrl || rawQrUrl) ? `<div><strong>UPI ID:</strong> <span style="font-family: monospace; color: #7e22ce;">${bankUpiId}</span></div>` : ''}
                    ${bankAccountType ? `<div>${bankAccountType}</div>` : ''}
                    ${bankGpay && bankGpay !== bankUpiId ? `<div><strong>Gpay :</strong> ${bankGpay}</div>` : ''}
                  </div>
                  ${(generatedQrUrl || rawQrUrl) ? `
                    <div style="flex-shrink: 0; text-align: center; margin-left: auto;">
                      <img src="${generatedQrUrl || rawQrUrl}" alt="Scan to Pay" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: block;" onerror="this.onerror=null;this.src='/sample-payment-qr.png';" />
                    </div>
                  ` : ''}
                </div>
              </div>
            </div>

            <div style="padding: 10px; width: 45%;">
              <div style="display: flex; justify-content: space-between; padding-bottom: 4px;">
                <span>Total:</span>
                <span style="font-weight: bold;">₹${subtotalAmount.toFixed(2)}</span>
              </div>
              ${totalDiscount > 0 ? `
              <div style="display: flex; justify-content: space-between; padding: 4px 0; border-top: 1px solid #e2e8f0; color: #b91c1c;">
                <span>Total Discount:</span>
                <span style="font-weight: bold;">₹${totalDiscount.toFixed(2)}</span>
              </div>` : ''}
              <div style="display: flex; justify-content: space-between; padding: 6px 0; border-top: 1px solid #cbd5e1; font-size: 13px; font-weight: bold;">
                <span>Amount Payable:</span>
                <span>₹${grandTotal.toFixed(2)}</span>
              </div>

              <div style="margin-top: 24px; text-align: right;">
                <div style="font-size: 10px; color: #64748b;">For ${companyName}</div>
                <div style="height: 48px; display: flex; align-items: center; justify-content: flex-end;">
                  ${invoice.signature_image_url || invoice.signature_url ? `<img src="${invoice.signature_image_url || invoice.signature_url}" style="max-height: 44px; max-width: 140px; object-fit: contain;" />` : `<svg style="width: 100px; height: 35px;" viewBox="0 0 100 40"><path d="M 10,32 Q 22,8 35,28 T 65,18 Q 80,30 92,12" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round" /></svg>`}
                </div>
                <div style="font-size: 10px; font-weight: 600; color: #475569;">Authorized Signatory</div>
              </div>
            </div>
          </div>
        </div>
      `;
      })
      .join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${title}</title>
          <style>
            @page { size: A4; margin: 12mm; }
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; margin: 0; padding: 16px; font-size: 12px; }
            .sheet { max-width: 800px; margin: 0 auto; border: 1px solid #e2e8f0; padding: 24px; position: relative; background: transparent !important; }
            .watermark { position: absolute; top: 40%; left: 0; right: 0; text-align: center; font-size: 110px; font-weight: 900; transform: rotate(-35deg); pointer-events: none; z-index: 20; letter-spacing: 10px; font-family: monospace; }
            table { width: 100%; border-collapse: collapse; margin-top: 16px; background: transparent !important; background-color: transparent !important; }
            th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; background: transparent !important; background-color: transparent !important; }
            th { font-weight: 600; font-size: 11px; }
            .total-box { margin-top: 16px; border: 1px solid #cbd5e1; padding: 12px; background: transparent !important; }
          </style>
        </head>
        <body>
          ${sheetsHtml}
          <script>
            document.title = "${title}";
            window.print();
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  // Download PDF Handler with selected copy type & formula filename
  const handleDownloadPdf = async (targetCopyParam?: string) => {
    const targetCopy = targetCopyParam || primaryCopy;
    const targetSubtitle = copySubtitleMap[targetCopy] || copyHeaderTitle;
    setDownloading('pdf');

    const copyContext: InvoiceContext = {
      ...invoiceContext,
      docType: targetCopy,
    };
    const targetFilename = evaluateFilenameFormula(formula, copyContext, dateFormat);
    const targetFilenameWithExt = `${targetFilename}.pdf`;

    try {
      // 1. Generate durable snapshot and download styled PDF (Chrome server PDF or high-DPI browser capture)
      const result = await downloadGeneratedDocumentPdf({
        token,
        filename: targetFilename,
        generatePayload: {
          moduleApiName: (moduleKey || 'invoices').toLowerCase(),
          entityId: invoice.id,
          documentNumber: invoice.invoice_number,
          templateId: selectedTemplateId && selectedTemplateId !== 'default' ? selectedTemplateId : undefined,
          data: {
            company: {
              gst_enabled: isGstRegistered,
              ...(isGstRegistered ? {} : { gstin: '' }),
            },
            document: {
              copy_title: targetSubtitle,
              document_number: invoice.invoice_number,
              invoice_number: invoice.invoice_number,
              place_of_supply: invoice.place_of_supply || '33 - Tamil Nadu',
              gross_total: grossTotalAmount.toFixed(2),
              gross_total_incl_gst: grossTotalInclGstAmount.toFixed(2),
              has_tax_inclusive_items: hasTaxInclusiveItems ? 'true' : 'false',
              ...(hideGstInTotals ? { totals_mode: 'no-gst' } : {}),
              subtotal: subtotalAmount.toFixed(2),
              tax_total: effectiveTaxTotal.toFixed(2),
              cgst_total: effectiveCgstTotal.toFixed(2),
              sgst_total: effectiveSgstTotal.toFixed(2),
              igst_total: effectiveIgstTotal.toFixed(2),
              discount_total: totalDiscount.toFixed(2),
              total_discount: totalDiscount.toFixed(2),
              grand_total: grandTotal.toFixed(2),
              amount_paid: amountPaidAmount.toFixed(2),
              already_paid: amountPaidAmount.toFixed(2),
              balance_due: netAmountPayable.toFixed(2),
              net_amount: netAmountPayable.toFixed(2),
              amount_payable: netAmountPayable.toFixed(2),
              amount_in_words: wordsAmount,
              total_items: String(normalizedItems.length),
              total_qty: String(totalQty),
            },
            invoices: {
              invoice_number: invoice.invoice_number,
              customer_name: customerName,
              gross_total: grossTotalAmount.toFixed(2),
              tax_total: effectiveTaxTotal.toFixed(2),
              cgst_total: effectiveCgstTotal.toFixed(2),
              sgst_total: effectiveSgstTotal.toFixed(2),
              igst_total: effectiveIgstTotal.toFixed(2),
              discount_total: totalDiscount.toFixed(2),
              grand_total: grandTotal.toFixed(2),
              subtotal: subtotalAmount.toFixed(2),
              total: grandTotal.toFixed(2),
              amount_paid: amountPaidAmount.toFixed(2),
              already_paid: amountPaidAmount.toFixed(2),
              balance_due: netAmountPayable.toFixed(2),
              net_amount: netAmountPayable.toFixed(2),
            },
            customers: {
              customer_name: customerName,
              name: customerName,
              address: billingAddress,
              billing_address: billingAddress,
              shipping_address: invoice.shipping_address || billingAddress,
              phone: customerPhone,
              gstin: customerGstin,
              email: customerEmail,
            },
            customer: {
              customer_name: customerName,
              name: customerName,
              address: billingAddress,
              billing_address: billingAddress,
              shipping_address: invoice.shipping_address || billingAddress,
              phone: customerPhone,
              gstin: customerGstin,
              email: customerEmail,
            },
            lines: normalizedItems.map((it: any, idx: number) => ({
              item_number: idx + 1,
              product_name: it.name,
              description: it.description,
              hsn_code: it.hsn || '-',
              quantity: it.qty,
              uom: it.unit,
              unit_price: it.rate.toFixed(2),
              selling_price: Number(it.sellingPrice ?? it.rate).toFixed(2),
              discount: it.discountStr,
              discount_percent: Number(it.discountPercent || 0),
              discount_amount: Number(it.lineDiscountAmount || 0),
              tax_rate: String(it.taxRate || 0),
              tax_amount: Number(it.taxAmount || 0).toFixed(2),
              is_tax_inclusive: Boolean(it.isTaxInclusive),
              line_total: it.lineTotal.toFixed(2),
            })),
          },
        },
        orientation: docSettings?.pdfOrientation === 'landscape' ? 'LANDSCAPE' : 'PORTRAIT',
        fallbackHtml: !loadingTemplate && (!targetCopyParam || targetCopyParam === primaryCopy)
          ? rawTemplateHtml || undefined
          : undefined,
        sourceElement:
          !loadingTemplate && (!targetCopyParam || targetCopyParam === primaryCopy)
            ? documentSheetRef.current || undefined
            : undefined,
      });

      if (result.ok) {
        notifySuccess(`Downloaded: ${targetFilenameWithExt}`);
        return;
      }

      // Fallback: Client-side printable PDF generation with correct document title
      generatePrintableWindow(targetFilename, targetSubtitle, [targetCopy]);
      notifySuccess(`Downloaded: ${targetFilenameWithExt}`);
    } catch (err: any) {
      console.warn('Server PDF download error, activating printable fallback:', err);
      generatePrintableWindow(targetFilename, targetSubtitle, [targetCopy]);
      notifySuccess(`Saved: ${targetFilenameWithExt}`);
    } finally {
      setDownloading(null);
    }
  };

  // Download All Copies in a combined multi-page document
  const handleDownloadAllCopies = () => {
    setDownloading('all');
    try {
      const allCopies = ['Customer', 'Transport', 'Supplier', 'Delivery Challan'];
      const combinedFilename = `${computedFilename}_all_copies`;
      generatePrintableWindow(combinedFilename, 'ALL COPIES', allCopies);
      notifySuccess(`Exported all 4 invoice copies`);
    } finally {
      setDownloading(null);
    }
  };

  // Export structured JSON Data
  const handleDownloadJson = () => {
    setDownloading('json');
    try {
      const exportData = {
        invoice_number: invoice.invoice_number,
        issue_date: invoice.issue_date,
        due_date: invoice.due_date || invoice.issue_date,
        status: invoice.status,
        customer: {
          name: customerName,
          phone: customerPhone,
          address: billingAddress,
          gstin: customerGstin,
          place_of_supply: invoice.place_of_supply,
        },
        company: {
          name: companyName,
          phone: '+91 9841788855',
          email: 'akmilletsnacks@gmail.com',
          address: 'No:2, Mailai Ramamurthy Street, Sembakkam, Chengalpattu, TAMIL NADU, 600073',
        },
        financials: {
          subtotal: subtotalAmount,
          tax_total: invoice.tax_total || 0,
          discount_total: totalDiscount,
          grand_total: grandTotal,
          amount_paid: invoice.amount_paid || 0,
          balance_due: invoice.balance_due || 0,
        },
        line_items: normalizedItems.map((it, idx) => ({
          index: idx + 1,
          item_name: it.name,
          hsn_sac: it.hsn || '-',
          unit_price: it.rate,
          quantity: it.qty,
          unit: it.unit,
          discount: it.discountStr,
          total: it.lineTotal,
        })),
        exported_at: new Date().toISOString(),
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${computedFilename}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notifySuccess(`Exported JSON: ${computedFilename}.json`);
    } catch (err: any) {
      notifyError(`JSON export failed: ${err.message}`);
    } finally {
      setDownloading(null);
    }
  };

  // Export line items as CSV Spreadsheet
  const handleDownloadCsv = () => {
    setDownloading('csv');
    try {
      const headers = ['#', 'Item Name', 'HSN/SAC', 'Rate / Item', 'Discount', 'Qty', 'Unit', 'Amount'];
      const rows = normalizedItems.map((it, idx) => [
        idx + 1,
        `"${it.name.replace(/"/g, '""')}"`,
        `"${it.hsn || '-'}"`,
        it.rate.toFixed(2),
        `"${it.discountStr}"`,
        it.qty,
        `"${it.unit}"`,
        it.lineTotal.toFixed(2),
      ]);
      const summaryRows = [
        ['', '', '', '', '', '', 'Subtotal', subtotalAmount.toFixed(2)],
        ['', '', '', '', '', '', 'Discount', totalDiscount.toFixed(2)],
        ['', '', '', '', '', '', 'Grand Total', grandTotal.toFixed(2)],
      ];
      const csvContent = [
        `Invoice Number,${invoice.invoice_number}`,
        `Customer,${customerName}`,
        `Date,${invoice.issue_date}`,
        '',
        headers.join(','),
        ...rows.map((r) => r.join(',')),
        '',
        ...summaryRows.map((r) => r.join(',')),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${computedFilename}_items.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notifySuccess(`Exported CSV: ${computedFilename}_items.csv`);
    } catch (err: any) {
      notifyError(`CSV export failed: ${err.message}`);
    } finally {
      setDownloading(null);
    }
  };

  const handlePrint = () => {
    if (rawTemplateHtml) {
      const printWin = window.open('', '_blank');
      if (printWin) {
        printWin.document.write(rawTemplateHtml);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => {
          printWin.print();
        }, 300);
        return;
      }
    }
    window.print();
  };

  const handleEmail = () => {
    const subject = encodeURIComponent(`Invoice ${invoice.invoice_number} from ${companyName}`);
    const body = encodeURIComponent(
      `Dear ${invoice.customer_name},\n\nPlease find attached invoice ${invoice.invoice_number} for ₹${Number(
        invoice.grand_total || 0
      ).toFixed(2)}.\n\nThank you for your business!\n${companyName}`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const handleWhatsapp = () => {
    const cleanPhone = String(invoice.customer_phone || '918973645044').replace(/[^0-9]/g, '');
    const message = encodeURIComponent(
      `Hello ${invoice.customer_name},\nHere is your invoice *${invoice.invoice_number}* for *₹${Number(
        invoice.grand_total || 0
      ).toFixed(2)}* from ${companyName}.\nDocument: ${computedFilename}`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank');
  };

  const formattedIssueDate = new Date(invoice.issue_date || Date.now()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const formattedDueDate = invoice.due_date
    ? new Date(invoice.due_date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    : formattedIssueDate;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150">
      {/* Backdrop */}
      <div className="fixed inset-0 freeze-screen-backdrop bg-background/80 backdrop-blur-xs" onClick={onClose} />

      {/* Main Modal Card */}
      <div className="relative w-full max-w-5xl bg-card border border-border rounded-2xl shadow-2xl flex flex-col h-[94vh] max-h-[900px] z-10 overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Top Header */}
        <div className="px-5 py-3 border-b border-border flex items-center justify-between bg-card">
          <h2 className="font-bold text-base text-foreground">Invoice Preview</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Promo Banner (Matches Screenshot 1) */}
        <div className="px-5 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 text-foreground">
            <span className="font-medium">Enjoy 15+ Templates, Remove Watermark &amp; more</span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-purple-600 dark:text-purple-400 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              See plans &amp; pricing
            </button>
          </div>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 flex items-center gap-1 cursor-pointer hover:underline"
              title="Configure download filename formula"
            >
              <Settings className="h-3 w-3" />
              <span>Configure File Name ({computedFilename})</span>
            </button>
          )}
        </div>

        {/* Action Toolbar & Copy Selectors */}
        <div className="px-5 py-2.5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-card">
          {/* Left: Template Selector & Copy Checkboxes */}
          <div className="flex flex-wrap items-center gap-3">
            {/* Template Selector Dropdown */}
            {availableTemplates.length > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-muted/40 text-xs shadow-2xs">
                <Sparkles className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span className="font-semibold text-muted-foreground whitespace-nowrap">Template:</span>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className="bg-transparent font-bold text-foreground text-xs focus:outline-none cursor-pointer max-w-[180px] sm:max-w-[240px] truncate"
                >
                  {availableTemplates.map((tmpl) => (
                    <option key={tmpl.id} value={tmpl.id} className="bg-card text-foreground">
                      {tmpl.name} {tmpl.is_default ? '(Default)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Checkboxes: Customer, Transport, Supplier, Delivery Challan */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-foreground">
              {[
                { id: 'Customer', label: 'Customer' },
                { id: 'Transport', label: 'Transport' },
                { id: 'Supplier', label: 'Supplier' },
                { id: 'Delivery Challan', label: 'Delivery Challan' },
              ].map((copy) => {
                const isChecked = selectedCopies.includes(copy.id);
                const isCurrent = primaryCopy === copy.id;
                return (
                  <div
                    key={copy.id}
                    onClick={() => {
                      setActiveCopy(copy.id);
                      if (!selectedCopies.includes(copy.id)) {
                        setSelectedCopies((prev) => [...prev, copy.id]);
                      }
                    }}
                    className={`inline-flex items-center gap-2 cursor-pointer select-none px-2 py-1 rounded-md transition-colors ${isCurrent
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-semibold'
                      : 'hover:bg-accent font-normal'
                      }`}
                  >
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => toggleCopy(copy.id)}
                      aria-label={`Include ${copy.label} copy`}
                    />
                    <span>{copy.label}</span>
                  </div>
                );
              })}
              {isGstRegistered && (
                <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-border bg-muted/30 text-xs font-medium text-foreground cursor-pointer select-none hover:bg-accent transition-colors">
                  <Checkbox
                    checked={hideGstInTotals}
                    onCheckedChange={(checked) => setHideGstInTotals(Boolean(checked))}
                    aria-label="Hide GST in Totals"
                  />
                  <span>Hide GST in Totals</span>
                </label>
              )}
              {loadingDetails && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground animate-pulse ml-2">
                  <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                  <span>Loading items...</span>
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons: Edit, Email, Whatsapp, Download (with dropdown options), Print */}
          <div className="flex items-center gap-2">
            {onEdit && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEdit(invoice)}
                className="h-8 px-3 text-xs gap-1.5 text-amber-800 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 border-amber-300 dark:border-amber-800 font-semibold cursor-pointer"
              >
                <Edit className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleEmail}
              className="h-8 px-3 text-xs gap-1.5 text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 border-blue-300 dark:border-blue-800 font-semibold cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleWhatsapp}
              className="h-8 px-3 text-xs gap-1.5 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 font-semibold cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Whatsapp</span>
            </Button>

            {/* Split Download Action with Layro Pro Dropdown Menu */}
            <div className="flex items-center">
              <Button
                size="sm"
                onClick={() => handleDownloadPdf()}
                disabled={Boolean(downloading) || loadingTemplate}
                className="btn-save h-8 px-3 text-xs gap-1.5 font-semibold rounded-r-none border-r border-black/15 dark:border-white/20 shadow-2xs cursor-pointer"
                title={`Download ${copyHeaderTitle} (${finalFilenameWithExt})`}
              >
                <Download className={`h-3.5 w-3.5 ${downloading === 'pdf' ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Download</span>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    disabled={Boolean(downloading) || loadingTemplate}
                    className="btn-save h-8 px-2 text-xs font-semibold rounded-l-none shadow-2xs cursor-pointer"
                    title="Download options and export formats"
                    aria-label="Download options"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 py-1">
                    PDF Copy Downloads
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => handleDownloadPdf('Customer')}>
                    <FileText className="h-4 w-4 text-blue-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">Customer Copy (Original)</span>
                      <span className="text-[10px] text-muted-foreground">Original for Recipient</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDownloadPdf('Transport')}>
                    <FileText className="h-4 w-4 text-emerald-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">Transporter Copy (Duplicate)</span>
                      <span className="text-[10px] text-muted-foreground">Duplicate for Transporter</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDownloadPdf('Supplier')}>
                    <FileText className="h-4 w-4 text-purple-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">Supplier Copy (Triplicate)</span>
                      <span className="text-[10px] text-muted-foreground">Triplicate for Supplier</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleDownloadPdf('Delivery Challan')}>
                    <FileText className="h-4 w-4 text-amber-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">Delivery Challan</span>
                      <span className="text-[10px] text-muted-foreground">Goods dispatch note</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleDownloadAllCopies}>
                    <Layers className="h-4 w-4 text-indigo-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">All 4 Copies Combined</span>
                      <span className="text-[10px] text-muted-foreground">Multi-page print document</span>
                    </div>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuLabel className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 py-1">
                    Data Exports
                  </DropdownMenuLabel>
                  <DropdownMenuItem onClick={handleDownloadCsv}>
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">Export Line Items (CSV)</span>
                      <span className="text-[10px] text-muted-foreground">Items, quantities and amounts</span>
                    </div>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleDownloadJson}>
                    <FileCode className="h-4 w-4 text-orange-600" />
                    <div className="flex flex-col">
                      <span className="font-semibold text-xs">Download Invoice Data (JSON)</span>
                      <span className="text-[10px] text-muted-foreground">Structured JSON record</span>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="h-8 w-8 p-0 text-foreground hover:bg-accent cursor-pointer"
              title="Print document"
            >
              <Printer className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* PDF Viewer Canvas (Matches Screenshot 1) */}
        <div className="flex-1 bg-slate-800 flex flex-col overflow-hidden">
          {/* PDF Viewer Dark Top Bar */}
          <div className="h-10 bg-[#323639] border-b border-black/40 px-4 flex items-center justify-between text-slate-300 text-xs font-medium select-none shadow-sm">
            <div className="flex items-center gap-3">
              <button type="button" className="p-1 hover:text-white rounded hover:bg-white/10" title="Menu">
                <Menu className="h-4 w-4" />
              </button>
              {/* Configured File Name displayed right here! */}
              <span className="font-mono text-white text-xs font-semibold tracking-wide truncate max-w-xs sm:max-w-md">
                {computedFilename}
              </span>
            </div>

            {/* Page Count & Zoom */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 bg-black/40 px-2 py-0.5 rounded text-[11px] font-mono">
                <span>1</span>
                <span className="text-slate-400">/</span>
                <span>1</span>
              </div>

              <div className="h-4 w-px bg-white/20" />

              <div className="flex items-center gap-1.5 bg-black/40 px-2 py-0.5 rounded text-[11px] font-mono">
                <button
                  type="button"
                  onClick={() => setZoomLevel((prev) => Math.max(50, prev - 10))}
                  className="hover:text-white"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-8 text-center">{zoomLevel}%</span>
                <button
                  type="button"
                  onClick={() => setZoomLevel((prev) => Math.min(150, prev + 10))}
                  className="hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>

              <div className="h-4 w-px bg-white/20" />

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoomLevel(100)}
                  className="p-1 hover:text-white rounded hover:bg-white/10"
                  title="Reset Zoom (100%)"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf()}
                  disabled={Boolean(downloading) || loadingTemplate}
                  className="p-1 hover:text-white rounded hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed"
                  title={`Download ${finalFilenameWithExt}`}
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="p-1 hover:text-white rounded hover:bg-white/10"
                  title="Print"
                >
                  <Printer className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* PDF Viewer Document Body Area */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 bg-slate-700/60 min-h-0">
            <div className="min-w-full w-fit flex flex-col items-center py-1">
              {/* Zoom-Scaled Stage Wrapper (Guarantees exact DOM scroll geometry and prevents border clipping at 100% zoom and above) */}
              <div
                style={{
                  width: `${Math.round(794 * (zoomLevel / 100))}px`,
                  height: `${Math.round(sheetHeight * (zoomLevel / 100))}px`,
                  minHeight: `${Math.round(1123 * (zoomLevel / 100))}px`,
                  position: 'relative',
                  flexShrink: 0,
                }}
              >
                {/* The A4 Invoice Sheet (794px × 1123px standard A4 geometry) */}
                <div
                  ref={documentSheetRef}
                  data-preview-loading={loadingTemplate ? 'true' : undefined}
                  style={{
                    transform: `scale(${zoomLevel / 100})`,
                    transformOrigin: 'top left',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '794px',
                    minWidth: '794px',
                    maxWidth: '794px',
                    minHeight: '1123px',
                  }}
                  className="bg-white text-slate-900 rounded-sm shadow-2xl transition-transform duration-100 flex flex-col justify-start overflow-hidden relative"
                >
                  {/* Document Watermark (Controlled by Document Layout Settings: Image or Text, with custom styles & placement) */}
                  {!templateHtml?.includes('data-watermark=') && (
                    <DocumentWatermarkDisplay config={docSettings?.branding} />
                  )}

                  {loadingTemplate ? (
                    <div className="flex flex-col items-center justify-center p-20 text-slate-400 gap-3 min-h-[500px] my-auto relative z-10">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                      <span className="text-xs font-medium">Rendering selected template layout...</span>
                    </div>
                  ) : templateHtml ? (
                    <div
                      className="invoice-template-render-container w-full bg-transparent text-slate-900 flex-1 flex flex-col justify-start relative z-10"
                      dangerouslySetInnerHTML={{ __html: templateHtml }}
                    />
                  ) : (
                    <div className="p-8 sm:p-10 flex-1 flex flex-col justify-between text-xs space-y-4 relative z-10">

                      {/* Document Inner Content */}
                      <div className="relative z-10 space-y-4 text-xs">
                        {/* Header Title & Subtitle */}
                        <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2">
                          <div className="w-1/3" />
                          <div className="text-center w-1/3">
                            <h1
                              style={{ color: docSettings?.branding?.accentColor || '#2563EB' }}
                              className="text-base font-bold tracking-wider"
                            >
                              {docSettings?.labels?.documentTitle || 'INVOICE'}
                            </h1>
                          </div>
                          <div className="text-right w-1/3">
                            <span className="text-[9px] font-bold tracking-wider text-slate-600 uppercase">
                              {copyHeaderTitle}
                            </span>
                          </div>
                        </div>

                        {/* 3-Column Info Header: Company | Customer | Invoice Details */}
                        <div className="grid grid-cols-1 md:grid-cols-3 border border-slate-300 divide-y md:divide-y-0 md:divide-x divide-slate-300 rounded-sm overflow-hidden text-[11px]">
                          {/* Left: Company Details */}
                          <div className="p-3 space-y-1.5">
                            <div className="flex items-center gap-2.5">
                              <div className="h-12 w-12 shrink-0 flex items-center justify-center">
                                <img
                                  src={companyLogo || '/ak-millet-snacks-logo.png'}
                                  alt={companyName}
                                  className="max-h-12 max-w-12 object-contain"
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = '/ak-millet-snacks-logo.png';
                                  }}
                                />
                              </div>
                              <div>
                                <h3 className="font-bold text-xs text-slate-900 leading-tight">{companyName}</h3>
                                <p className="text-[10px] text-slate-600 leading-tight">
                                  No:2, Mailai Ramamurthy Street , Vembuli Nagar,- Sembakkam, Chengalpattu
                                </p>
                              </div>
                            </div>
                            <div className="text-[10px] text-slate-600 pt-1 leading-snug">
                              <div>TAMIL NADU, 600073</div>
                              <div>Mobile: +91 9841788855</div>
                              <div>Email: akmilletsnacks@gmail.com</div>
                            </div>
                          </div>

                          {/* Center: Customer Details */}
                          <div className="p-3 space-y-1">
                            <div className="font-bold text-[10px] text-slate-500 uppercase tracking-wide">
                              Customer Details:
                            </div>
                            {(() => {
                              const rawCustId =
                                invoice.customer_org_record_id ||
                                invoice.customer_public_id ||
                                invoice.customer_id;
                              const hasCustLink =
                                Boolean(rawCustId) &&
                                !['SHOP_SALES', 'EXISTING_CUST'].includes(String(rawCustId));
                              if (hasCustLink) {
                                return (
                                  <a
                                    href={`#/customers/${encodeURIComponent(String(rawCustId))}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open customer details in new tab"
                                    className="inline-flex items-center gap-1 font-bold text-xs text-slate-900 hover:text-primary hover:underline"
                                  >
                                    <span>{customerName}</span>
                                    <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                                  </a>
                                );
                              }
                              return <div className="font-bold text-xs text-slate-900">{customerName}</div>;
                            })()}
                            {(billingAddress || customerPhone || customerGstin) && (
                              <div className="text-[10px] text-slate-600">
                                {billingAddress && (
                                  <>
                                    <span className="font-semibold text-slate-800">Bill To:</span>
                                    <p className="mt-0.5 leading-snug whitespace-pre-line">
                                      {billingAddress}
                                    </p>
                                  </>
                                )}
                                {customerPhone && <p className="mt-0.5">Ph: {customerPhone}</p>}
                                {customerGstin && <p className="mt-0.5">GSTIN: {customerGstin}</p>}
                              </div>
                            )}
                          </div>

                          {/* Right: Invoice #, Dates */}
                          <div className="p-3 space-y-1.5">
                            <div className="flex justify-between">
                              <span className="text-[10px] font-semibold text-slate-500">Invoice #:</span>
                              <span className="font-mono font-bold text-xs text-slate-900">
                                {invoice.invoice_number || 'INV-2026-001'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[10px] text-slate-500">Invoice Date:</span>
                              <span className="font-medium text-slate-800">{formattedIssueDate}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-[10px] text-slate-500">Due Date:</span>
                              <span className="font-medium text-slate-800">{formattedDueDate}</span>
                            </div>
                          </div>
                        </div>

                        {/* Line Items Table */}
                        <div className="border border-slate-300 rounded-sm overflow-hidden">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-300 text-[11px] font-bold text-slate-700">
                                <th className="py-2 px-3 border-r border-slate-300 w-10 text-center">#</th>
                                <th className="py-2 px-3 border-r border-slate-300">Item</th>
                                <th className="py-2 px-3 border-r border-slate-300 w-24 text-center">HSN/SAC</th>
                                <th className="py-2 px-3 border-r border-slate-300 w-24 text-right">Rate / Item</th>
                                <th className="py-2 px-3 border-r border-slate-300 w-20 text-center">Disc (%)</th>
                                <th className="py-2 px-3 border-r border-slate-300 w-20 text-center">Qty</th>
                                <th className="py-2 px-3 text-right w-24">Amount</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {normalizedItems.map((it: any, idx: number) => (
                                <tr key={idx} className="hover:bg-slate-50/50">
                                  <td className="py-2 px-3 border-r border-slate-300 text-center font-mono text-slate-500">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-300 font-semibold text-slate-800">
                                    {it.name}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-300 text-center font-mono text-slate-500">
                                    {it.hsn || '-'}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-300 text-right font-mono font-bold">
                                    {it.rate.toFixed(2)}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-300 text-center font-mono text-slate-500">
                                    {it.discountStr}
                                  </td>
                                  <td className="py-2 px-3 border-r border-slate-300 text-center font-semibold">
                                    {it.qty} {it.unit}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                                    {it.lineTotal.toFixed(2)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Totals & Bank Details Grid */}
                        <div className="border border-slate-300 rounded-sm divide-y divide-slate-300">
                          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-300">
                            {/* Left: Items Summary & Bank Details */}
                            <div className="p-3 space-y-2 text-[10px]">
                              <div className="text-slate-700 font-semibold">
                                Total Items / Qty: {normalizedItems.length} / {totalQty}
                              </div>
                              <div className="text-slate-600">
                                <span className="font-semibold text-slate-800">Total amount (in words):</span> INR {wordsAmount}.
                              </div>
                              <div className="pt-2 border-t border-slate-200">
                                <div className="font-bold text-slate-900 mb-1">Bank Details:</div>
                                <div className="flex justify-between items-start gap-3">
                                  <div className="flex-1 min-w-0 space-y-0.5 text-slate-700 text-[10px] leading-relaxed">
                                    <div><span className="font-semibold text-slate-900 inline-block w-24">Bank:</span> {bankName}</div>
                                    <div><span className="font-semibold text-slate-900 inline-block w-24">Account Holder:</span> {bankAccountHolder}</div>
                                    <div><span className="font-semibold text-slate-900 inline-block w-24">Account #:</span> {bankAccountNo}</div>
                                    <div><span className="font-semibold text-slate-900 inline-block w-24">IFSC Code:</span> {bankIfsc}</div>
                                    <div><span className="font-semibold text-slate-900 inline-block w-24">Branch:</span> {bankBranch}</div>
                                    {bankUpiId && !(generatedQrUrl || rawQrUrl) && (
                                      <div><span className="font-semibold text-slate-900 inline-block w-24">UPI ID:</span> <span className="font-mono text-purple-700 font-medium">{bankUpiId}</span></div>
                                    )}
                                    {bankAccountType && (
                                      <div className="font-medium text-slate-800">{bankAccountType}</div>
                                    )}
                                    {bankGpay && bankGpay !== bankUpiId && (
                                      <div><span className="font-semibold text-slate-900 inline-block w-24">Gpay :</span> {bankGpay}</div>
                                    )}
                                  </div>
                                  {(generatedQrUrl || rawQrUrl) && (
                                    <div className="shrink-0 text-center ml-auto">
                                      <img
                                        src={generatedQrUrl || rawQrUrl}
                                        alt="Scan to Pay"
                                        className="w-[78px] h-[78px] object-contain border border-slate-300 rounded p-0.5 bg-white shadow-xs block"
                                        onError={(e) => {
                                          (e.target as HTMLImageElement).onerror = null;
                                          (e.target as HTMLImageElement).src = '/sample-payment-qr.png';
                                        }}
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Right: Total Amount Breakdown */}
                            <div className="p-3 flex flex-col justify-between text-[11px]">
                              <div className="space-y-1.5">
                                {isGstRegistered && (hasTaxInclusiveItems || hideGstInTotals) ? (
                                  <>
                                    <div className="flex justify-between items-center py-1">
                                      <span className="font-bold text-slate-700">Total Amount</span>
                                      <span className="font-mono font-bold text-slate-900">
                                        ₹{grossTotalInclGstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </span>
                                    </div>

                                    <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                      <span className="text-slate-600">Discount</span>
                                      <span className="font-mono text-emerald-700">
                                        {totalDiscount > 0
                                          ? `- ₹${totalDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                          : '₹0.00'}
                                      </span>
                                    </div>

                                    {!hideGstInTotals && (
                                      <div className="my-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50/75 space-y-1">
                                        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                          GST Breakup (Post-Discount)
                                        </div>
                                        <div className="flex justify-between items-center">
                                          <span className="text-slate-600">Taxable Total</span>
                                          <span className="font-mono font-semibold text-slate-800">
                                            ₹{subtotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          </span>
                                        </div>
                                        {effectiveIgstTotal > 0 ? (
                                          <div className="flex justify-between items-center">
                                            <span className="text-slate-600">IGST</span>
                                            <span className="font-mono font-semibold text-slate-800">
                                              ₹{effectiveIgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="flex justify-between items-center">
                                              <span className="text-slate-600">CGST</span>
                                              <span className="font-mono font-semibold text-slate-800">
                                                ₹{effectiveCgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                              </span>
                                            </div>
                                            <div className="flex justify-between items-center">
                                              <span className="text-slate-600">SGST</span>
                                              <span className="font-mono font-semibold text-slate-800">
                                                ₹{effectiveSgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                              </span>
                                            </div>
                                          </>
                                        )}
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    <div className="flex justify-between items-center py-1">
                                      <span className="font-bold text-slate-700">{isGstRegistered ? 'Grand Total' : 'Subtotal'}</span>
                                      <span className="font-mono font-bold text-slate-900">
                                        ₹{grossTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </span>
                                    </div>

                                    <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                      <span className="text-slate-600">Discount</span>
                                      <span className="font-mono text-slate-800">
                                        {itemDiscountOnly > 0
                                          ? `- ₹${itemDiscountOnly.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                          : '₹0.00'}
                                      </span>
                                    </div>

                                    {isGstRegistered && (
                                      <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                        <span className="text-slate-600">Taxable Total</span>
                                        <span className="font-mono text-slate-800">
                                          ₹{subtotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                      </div>
                                    )}

                                    <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                      <span className="text-slate-600">Extra Discount</span>
                                      <span className="font-mono text-slate-800">
                                        {rawExtraDiscount > 0
                                          ? `- ₹${rawExtraDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                          : '₹0.00'}
                                      </span>
                                    </div>

                                    {isGstRegistered && (
                                      <>
                                        {effectiveIgstTotal > 0 ? (
                                          <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                            <span className="text-slate-600">IGST</span>
                                            <span className="font-mono text-slate-800">
                                              ₹{effectiveIgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                              <span className="text-slate-600">CGST</span>
                                              <span className="font-mono text-slate-800">
                                                ₹{effectiveCgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                              </span>
                                            </div>
                                            <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                              <span className="text-slate-600">SGST</span>
                                              <span className="font-mono text-slate-800">
                                                ₹{effectiveSgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                              </span>
                                            </div>
                                          </>
                                        )}
                                      </>
                                    )}
                                  </>
                                )}

                                {amountPaidAmount > 0 && isGstRegistered && (hasTaxInclusiveItems || hideGstInTotals) && (
                                  <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                    <span className="text-slate-600">Invoice Total</span>
                                    <span className="font-mono font-semibold text-slate-800">
                                      ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </div>
                                )}

                                {amountPaidAmount > 0 && (
                                  <div className="flex justify-between items-center py-1 border-t border-slate-200">
                                    <span className="text-slate-600">Already Paid</span>
                                    <span className="font-mono text-slate-800">
                                      - ₹{amountPaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </div>
                                )}

                                <div className="flex justify-between items-center py-1.5 border-t border-slate-300 font-bold">
                                  <span className="text-slate-800">
                                    {isGstRegistered && (hasTaxInclusiveItems || hideGstInTotals)
                                      ? (amountPaidAmount > 0 ? 'Total / Balance Due' : 'Total')
                                      : 'Net Amount'}
                                  </span>
                                  <span className="font-mono text-slate-900">
                                    ₹{netAmountPayable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Bottom: Notes & Signature Footer */}
                          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-300">
                            {/* Left: Notes & Terms */}
                            <div className="p-3 text-[10px] text-slate-600 space-y-1">
                              {invoice.notes && (
                                <div>
                                  <span className="font-semibold text-slate-700">Notes:</span>
                                  <p className="mt-0.5 whitespace-pre-line text-slate-600">{invoice.notes}</p>
                                </div>
                              )}
                              {docSettings?.labels?.termsConditions && (
                                <div className={invoice.notes ? 'mt-2 pt-1 border-t border-slate-100' : ''}>
                                  <span className="font-semibold text-slate-700">Terms &amp; Conditions:</span>
                                  <p className="mt-0.5 whitespace-pre-line text-[9px] text-slate-500 leading-tight">
                                    {docSettings.labels.termsConditions}
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* Right: Signature Box */}
                            <div className="p-3 text-right flex flex-col justify-between">
                              <div className="text-[10px] text-slate-600 font-medium">For {companyName}</div>
                              <div className="h-12 flex items-center justify-end my-1">
                                {invoice.signature_image_url || invoice.signature_url ? (
                                  <img
                                    src={invoice.signature_image_url || invoice.signature_url}
                                    alt="Signature"
                                    className="max-h-12 max-w-[140px] object-contain ml-auto"
                                  />
                                ) : (
                                  <svg className="w-28 h-10 ml-auto text-slate-800" viewBox="0 0 100 40">
                                    <path
                                      d="M 10,32 Q 22,8 35,28 T 65,18 Q 80,30 92,12"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                    />
                                  </svg>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-600 font-medium">Authorized Signatory</div>
                            </div>
                          </div>
                        </div>

                        {/* PDF Footer from Module Layout Settings */}
                        {docSettings.branding.pdfFooter && (
                          <div className="pt-2 text-[10px] text-slate-500 text-center border-t border-slate-200">
                            {docSettings.branding.pdfFooter}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
